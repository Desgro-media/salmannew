import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatPrice, SHOP_TIME_ZONE } from "@/lib/format";
import { PLACED_ORDER_FILTER } from "@/lib/payments";
import { ORDER_STATUS_LABEL, OrderStatus } from "@/lib/order-status";
import { PaymentMethod, PaymentStatus } from "@/lib/payment-status";
import { OrderStatusControl } from "@/components/admin/OrderStatusControl";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { requireStaffPage } from "@/lib/staff-session";

export const dynamic = "force-dynamic";

const stampFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: SHOP_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export default async function DeliveryOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaffPage("delivery");

  const { id } = await params;

  const order = await prisma.order.findFirst({
    where: { id, ...PLACED_ORDER_FILTER },
    include: {
      items: true,
      statusEvents: {
        orderBy: { createdAt: "asc" },
        include: { admin: { select: { email: true } } },
      },
    },
  });

  if (!order) notFound();

  return (
    <div>
      <Link
        href="/delivery"
        className="inline-flex min-h-11 items-center text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft hover:text-ink md:min-h-0"
      >
        ← All orders
      </Link>

      <div className="mt-4 flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h1 className="font-mono text-3xl font-black tracking-tight">{order.orderNumber}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            Placed {stampFormatter.format(order.createdAt)} · currently{" "}
            <strong className="text-ink">{ORDER_STATUS_LABEL[order.status]}</strong>
          </p>
        </div>
        <p className="text-2xl font-black">{formatPrice(order.total)}</p>
      </div>

      {/* The one thing a courier must not miss: this parcel is carrying a bill.
          Shown above the status buttons because marking it Delivered is what
          records the cash as collected. */}
      {order.paymentMethod === PaymentMethod.COD &&
        order.status !== OrderStatus.CANCELLED &&
        (order.paymentStatus === PaymentStatus.COD_PENDING ? (
          <div role="note" className="mt-8 border-2 border-ink bg-paper px-6 py-5">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft">
              Cash on delivery
            </p>
            <p className="mt-1 text-2xl font-black">Collect {formatPrice(order.total)}</p>
            <p className="mt-1 text-sm text-ink-soft">
              Take the cash at the door, then mark the order Delivered. That records
              the payment as received.
            </p>
          </div>
        ) : (
          <div role="note" className="mt-8 border border-line bg-paper-2 px-6 py-4 text-sm">
            <strong>Cash on delivery</strong> — {formatPrice(order.total)} collected.
          </div>
        ))}

      <div className="mt-8 border border-line bg-paper-2 px-6 py-6">
        <OrderStatusControl
          orderId={order.id}
          currentStatus={order.status}
          orderNumber={order.orderNumber}
          endpoint={`/api/delivery/orders/${order.id}`}
        />
      </div>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="eyebrow text-ink-soft">Customer Sees</p>
          <OrderTimeline
            status={order.status}
            events={order.statusEvents}
            className="mt-5"
          />
        </div>

        <div className="lg:col-span-7">
          <p className="eyebrow text-ink-soft">Items</p>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-4 py-3 text-sm">
                <span>
                  {item.quantity} × {item.name}{" "}
                  <span className="text-ink-soft">({item.sizeLabel})</span>
                  <br />
                  <span className="font-mono text-xs text-ink-soft">{item.sku}</span>
                </span>
                <span className="shrink-0 font-semibold">
                  {formatPrice(item.price * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-ink-soft">Subtotal</dt>
              <dd>{formatPrice(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-soft">Shipping</dt>
              <dd>{order.shipping === 0 ? "Free" : formatPrice(order.shipping)}</dd>
            </div>
            {order.codFee > 0 && (
              <div className="flex justify-between">
                <dt className="text-ink-soft">Cash on delivery fee</dt>
                <dd>{formatPrice(order.codFee)}</dd>
              </div>
            )}
            <div className="flex justify-between font-bold">
              <dt>Total</dt>
              <dd>{formatPrice(order.total)}</dd>
            </div>
          </dl>

          <p className="eyebrow mt-8 text-ink-soft">Ship To</p>
          <address className="mt-3 text-sm not-italic">
            {order.customerFullName}
            <br />
            {order.customerAddress}
            <br />
            {order.customerCity}, {order.customerState} – {order.customerPincode}
            <br />
            <span className="text-ink-soft">
              {order.customerEmail} · {order.customerPhone}
            </span>
          </address>

          <p className="eyebrow mt-8 text-ink-soft">Change Log</p>
          <ul className="mt-3 space-y-2 text-xs text-ink-soft">
            {order.statusEvents.map((event) => (
              <li key={event.id}>
                <strong className="text-ink">{ORDER_STATUS_LABEL[event.status]}</strong> ·{" "}
                {stampFormatter.format(event.createdAt)} ·{" "}
                {event.admin?.email ?? "system (checkout)"}
                {event.note && <> · &ldquo;{event.note}&rdquo;</>}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
