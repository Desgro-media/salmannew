import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { calculateShipping, ESTIMATED_DELIVERY_DAYS } from "@/lib/shipping";
import { getStoreSettings } from "@/lib/store-settings";
import { codAvailability } from "@/lib/cod";
import { formatDeliveryDate, formatPrice } from "@/lib/format";
import { notifyOwnerAfterResponse, reportPurchaseAfterResponse } from "@/lib/payments";
import { sendToPostbridgeAfterResponse } from "@/lib/postbridge-orders";
import { metaCapiConfig, readBrowserSignals } from "@/lib/meta-capi";
import { orderPayloadSchema } from "@/lib/order-schema";
import { rateLimit } from "@/lib/rate-limit";
import { requestIp } from "@/lib/request-ip";
import { createRazorpayOrder, razorpayKeyId, toPaise } from "@/lib/razorpay";
import { verifyCustomerSessionToken, CUSTOMER_SESSION_COOKIE_NAME } from "@/lib/customer-auth";
import type { CustomerDetails } from "@/lib/types";

/**
 * Opens a checkout. Two paths, chosen by `paymentMethod`:
 *
 * ONLINE writes the order as PENDING and hands the browser what it needs to open
 * the Razorpay modal.
 *
 * The order row is created *before* payment on purpose. The webhook identifies
 * an order by its Razorpay order id, so a row has to exist to be found — and a
 * customer who pays and then loses their connection must still end up with an
 * order. The cost is a PENDING row per abandoned checkout, which is the honest
 * record of what happened and is filtered out of the fulfilment queue.
 *
 * Nothing here is customer-visible yet: the RECEIVED checkpoint is raised by
 * markOrderPaid(), so an unpaid order has an empty timeline and cannot be
 * tracked.
 *
 * COD has no gateway and nothing to wait for, so the order is real immediately:
 * it is written as COD_PENDING with its RECEIVED checkpoint in the same
 * transaction, and the owner is told straight away. The cash arrives at the
 * door, when the courier marks it delivered (see codPaymentChange).
 */
export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = orderPayloadSchema.safeParse(json);

  if (!parsed.success) {
    // Going over a size limit is something a real customer can do, so it gets
    // the limit's own wording rather than the catch-all.
    const overLimit = parsed.error.issues.find(
      (issue) => issue.code === "too_big" && issue.path[0] === "items",
    );
    return NextResponse.json(
      { error: overLimit?.message ?? "Missing items or customer details." },
      { status: 400 },
    );
  }

  const { items, customer, paymentMethod } = parsed.data;

  const ip = requestIp(request);
  const limited = await rateLimit(["orderIp", ip]);
  if (limited) return limited;

  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(CUSTOMER_SESSION_COOKIE_NAME)?.value;
  const customerSession = sessionToken ? await verifyCustomerSessionToken(sessionToken) : null;

  // Re-resolve authoritative prices from the DB — never trust a client-sent
  // price, since the request body is fully attacker-controlled.
  const sizes = await prisma.productSize.findMany({
    where: { id: { in: items.map((item) => item.sizeId) } },
    include: { product: true },
  });
  const sizeById = new Map(sizes.map((size) => [size.id, size]));

  for (const item of items) {
    if (!sizeById.has(item.sizeId)) {
      return NextResponse.json(
        { error: `Unknown product size: ${item.sizeId}` },
        { status: 400 },
      );
    }
    // A cart can outlive the product being switched off (out of stock) or
    // retired, so the bag may still hold it; the order must not go through.
    const size = sizeById.get(item.sizeId)!;
    if (!size.product.isActive || size.product.isArchived || size.isArchived) {
      return NextResponse.json(
        {
          error: `${size.product.name} (${size.label}) is currently out of stock. Please remove it from your bag to continue.`,
        },
        { status: 409 },
      );
    }
  }

  const subtotal = items.reduce((sum, item) => {
    const size = sizeById.get(item.sizeId)!;
    return sum + size.price * item.quantity;
  }, 0);
  // Read here, not taken from the client: the summary the browser rendered may
  // predate an admin changing the rate, and the charge must follow the current
  // setting rather than a stale page.
  const settings = await getStoreSettings();
  const shipping = calculateShipping(subtotal, settings);

  const orderNumber = `SP-${Date.now().toString(36).toUpperCase()}`;
  const estimatedDeliveryDate = new Date(Date.now() + ESTIMATED_DELIVERY_DAYS * 24 * 60 * 60 * 1000);

  const orderLines = {
    create: items.map((item) => {
      const size = sizeById.get(item.sizeId)!;
      return {
        productId: size.productId,
        sizeId: size.id,
        name: size.product.name,
        sizeLabel: size.label,
        price: size.price,
        image: size.image,
        quantity: item.quantity,
        sku: size.sku,
      };
    }),
  };

  // Kept on the order for Meta's Conversions API, because an online order may be
  // settled later by Razorpay's webhook, which has no browser to ask. Only read
  // while that is switched on, so the store holds no more about a visitor than
  // it did before.
  const browserSignals = metaCapiConfig() ? readBrowserSignals(request) : {};

  /** Everything both payment methods write, so the two paths cannot drift apart. */
  const sharedOrderData = {
    ...browserSignals,
    orderNumber,
    subtotal,
    shipping,
    customerId: customerSession?.sub,
    customerFullName: customer.fullName,
    customerEmail: customer.email,
    customerPhone: customer.phone,
    customerAddress: customer.address,
    customerCity: customer.city,
    customerState: customer.state,
    customerPincode: customer.pincode,
    estimatedDelivery: estimatedDeliveryDate,
    items: orderLines,
  } satisfies Omit<Prisma.OrderUncheckedCreateInput, "total">;

  async function saveOrder(data: Prisma.OrderUncheckedCreateInput) {
    return prisma.$transaction(async (tx) => {
      const created = await tx.order.create({ data });

      // Keep the account's saved details in sync with the latest checkout, so
      // it prefills correctly next time.
      if (customerSession) {
        await tx.customer.update({
          where: { id: customerSession.sub },
          data: {
            fullName: customer.fullName,
            phone: customer.phone,
            address: customer.address,
            city: customer.city,
            state: customer.state,
            pincode: customer.pincode,
          },
        });
      }

      return created;
    });
  }

  if (paymentMethod === "COD") {
    // The browser hides the option when it is unavailable, but that is a
    // courtesy, not a control — the request can name COD regardless.
    const availability = codAvailability(subtotal + shipping, settings);
    if (!availability.available) {
      return NextResponse.json(
        {
          error:
            availability.reason === "disabled"
              ? "Cash on delivery isn't available right now. Please pay online."
              : `Cash on delivery is available on orders up to ${formatPrice(
                  settings.codMaxOrderValue,
                )}. Please pay online.`,
        },
        { status: 400 },
      );
    }

    // Nobody has paid anything, so the courier is working from these details
    // alone. Online checkout lets a sloppy phone number through because the
    // gateway has already proved the customer is real; here it is the only
    // thing standing between a parcel and a wrong door.
    const badContact = invalidCodContact(customer);
    if (badContact) {
      return NextResponse.json({ error: badContact }, { status: 400 });
    }

    // Counted only for an order that is otherwise about to be placed. The phone
    // is reduced to its last ten digits so +91 or spacing cannot dodge the count.
    const codLimited = await rateLimit(
      ["codIp", ip],
      ["codPhone", customer.phone.replace(/\D/g, "").slice(-10)],
    );
    if (codLimited) return codLimited;

    const codFee = settings.codFee;
    const total = subtotal + shipping + codFee;

    const order = await saveOrder({
      ...sharedOrderData,
      total,
      codFee,
      paymentMethod: "COD",
      paymentStatus: "COD_PENDING",
      // The customer's timeline starts here rather than at payment, since
      // there is no payment to wait for. Written with the order, so a COD order
      // can never exist without its first checkpoint.
      statusEvents: { create: { status: "RECEIVED" } },
    });

    reportPurchaseAfterResponse(order.id);

    notifyOwnerAfterResponse({
      orderNumber,
      paymentMethod: "COD",
      subtotal,
      shipping,
      codFee,
      total,
      customerFullName: customer.fullName,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerAddress: customer.address,
      customerCity: customer.city,
      customerState: customer.state,
      customerPincode: customer.pincode,
      items: orderLines.create.map((line) => ({
        name: line.name,
        sizeLabel: line.sizeLabel,
        quantity: line.quantity,
        price: line.price,
      })),
    });

    // A COD order is real from this moment, so it goes to PostBridge now.
    sendToPostbridgeAfterResponse(order.id);

    return NextResponse.json({
      orderId: order.orderNumber,
      estimatedDelivery: formatDeliveryDate(order.estimatedDelivery),
      total,
    });
  }

  const total = subtotal + shipping;

  // Before the row, so a gateway outage leaves no orphan PENDING order behind.
  let razorpayOrder;
  try {
    razorpayOrder = await createRazorpayOrder({
      amountInPaise: toPaise(total),
      receipt: orderNumber,
      // Surfaced in the Razorpay dashboard, which is where reconciliation
      // actually happens when someone asks about a specific payment.
      notes: { orderNumber, customerEmail: customer.email },
    });
  } catch (error) {
    console.error("[razorpay] could not create order", error);
    return NextResponse.json(
      { error: "Payment could not be started. Please try again in a moment." },
      { status: 502 },
    );
  }

  const order = await saveOrder({
    ...sharedOrderData,
    total,
    razorpayOrderId: razorpayOrder.id,
  });

  return NextResponse.json({
    orderId: order.orderNumber,
    razorpayOrderId: razorpayOrder.id,
    // Echoed from Razorpay rather than recomputed, so the modal can only ever
    // display the figure the gateway will actually charge.
    amount: razorpayOrder.amount,
    currency: razorpayOrder.currency,
    keyId: razorpayKeyId(),
    prefill: {
      name: customer.fullName,
      email: customer.email,
      contact: customer.phone,
    },
  });
}

/**
 * The extra checks a COD order gets, as a customer-facing message — or null when
 * the details are good enough to send a courier to.
 *
 * Deliberately loose on the phone (digits only, with room for a +91 prefix and
 * the spaces and dashes people type) and strict on the pincode, which is always
 * six digits in India and is what routes the parcel.
 */
function invalidCodContact(customer: CustomerDetails): string | null {
  const phoneDigits = customer.phone.replace(/\D/g, "");
  if (phoneDigits.length < 10 || phoneDigits.length > 13) {
    return "Enter a valid phone number — the delivery partner will call it before arriving.";
  }
  if (!/^\d{6}$/.test(customer.pincode)) {
    return "Enter a valid 6-digit pincode so we can deliver to you.";
  }
  return null;
}
