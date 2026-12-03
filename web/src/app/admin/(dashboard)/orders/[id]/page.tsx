import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { formatPrice, SHOP_TIME_ZONE } from "@/lib/format";
import { ORDER_STATUS_LABEL } from "@/lib/order-status";
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/payment-status";
import { OrderStatusControl } from "@/components/admin/OrderStatusControl";
import { ShippingPanel } from "@/components/admin/ShippingPanel";
import { OrderTimeline } from "@/components/orders/OrderTimeline";
import { isPostbridgeEnabled } from "@/lib/postbridge";
import { isShippable, loadShipment } from "@/lib/postbridge-orders";
import { requireStaffPage } from "@/lib/staff-session";
import { recoveredAt } from "@/lib/recovered";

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

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaffPage("admin");

  const { id } = await params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      items: true,
      statusEvents: {
        orderBy: { createdAt: "asc" },
        include: { admin: { select: { email: true } } },
      },
    },
  });

  if (!order) notFound();

  const foundAt = await recoveredAt(order.orderNumber);

  // Only reaches PostBridge when the order has a tracking number to look up.
  const shipment = await loadShipment(order);

  return (
    <div>
      <Link
        href="/admin/orders"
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

      {foundAt && (
        <p className="mt-6 border border-ink bg-gold/15 px-4 py-3 text-sm">
          <strong>Found by payment check on {stampFormatter.format(foundAt)}.</strong> The customer had
          paid, but the order had not appeared. It was not sent to PostBridge automatically, so check
          it has not already been shipped.
        </p>
      )}

      {(order.paymentStatus === "PENDING" || order.paymentStatus === "FAILED") && (
        <p role="alert" className="mt-6 border border-red-700 px-4 py-3 text-sm text-red-700">
          <strong>Not marked as paid, so don&rsquo;t ship this yet.</strong> If the customer says
          they paid, use &ldquo;Check last 90 days&rdquo; on the All orders page.
        </p>
      )}

      <div className="mt-8 border border-line bg-paper-2 px-6 py-6">
        <OrderStatusControl
          orderId={order.id}
          currentStatus={order.status}
          orderNumber={order.orderNumber}
        />
      </div>

      <div className="mt-6 border border-line bg-paper-2 px-6 py-6">
        <ShippingPanel
          orderId={order.id}
          orderNumber={order.orderNumber}
          enabled={isPostbridgeEnabled()}
          shippable={isShippable(order)}
          sync={order.postbridgeSync}
          pbStatus={order.postbridgeStatus}
          error={order.postbridgeError}
          syncedLabel={order.postbridgeSyncedAt ? stampFormatter.format(order.postbridgeSyncedAt) : null}
          weightGrams={order.postbridgeWeightGrams}
          shipment={shipment}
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

          {/* The Razorpay ids are the whole point of this block: when a
              customer disputes a charge, these are what the dashboard is
              searched by. */}
          <p className="eyebrow mt-8 text-ink-soft">Payment</p>
          <dl className="mt-3 space-y-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">Method</dt>
              <dd className="font-semibold">{PAYMENT_METHOD_LABEL[order.paymentMethod]}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-ink-soft">Status</dt>
              <dd className="font-semibold">
                {order.paymentStatus === "PAID" && order.paidAt
                  ? `Paid · ${stampFormatter.format(order.paidAt)}`
                  : PAYMENT_STATUS_LABEL[order.paymentStatus]}
              </dd>
            </div>
            {order.razorpayPaymentId && (
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Payment ID</dt>
                <dd className="break-all font-mono text-xs">{order.razorpayPaymentId}</dd>
              </div>
            )}
            {order.razorpayOrderId && (
              <div className="flex justify-between gap-4">
                <dt className="text-ink-soft">Razorpay order</dt>
                <dd className="break-all font-mono text-xs">{order.razorpayOrderId}</dd>
              </div>
            )}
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
