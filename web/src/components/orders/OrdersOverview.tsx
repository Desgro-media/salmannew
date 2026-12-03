import Link from "next/link";
import { clsx } from "clsx";
import { formatPrice, SHOP_TIME_ZONE } from "@/lib/format";
import { ALL_ORDER_STATUSES, ORDER_STATUS_LABEL, OrderStatus } from "@/lib/order-status";
import { PaymentMethod, PaymentStatus } from "@/lib/payment-status";
import { isFiltering, ordersHref, type OrderFilter, type StageFilter } from "@/lib/order-filters";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: SHOP_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export interface OrderListRow {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  total: number;
  createdAt: Date;
  customerFullName: string;
  customerEmail: string;
  /** Added by the Razorpay payment check. */
  recovered?: boolean;
  items: { id: string; name: string; sizeLabel: string; quantity: number }[];
}

export function OrdersOverview({
  orders,
  counts,
  basePath,
  filters,
}: {
  /** Every placed order: what the figures at the top count. */
  orders: OrderListRow[];
  counts: { status: OrderStatus; _count: { _all: number } }[];
  basePath: string;
  /** Admin only: makes the figures clickable and lists just what the filter matches. */
  filters?: { current: OrderFilter; matching: OrderListRow[]; panel: React.ReactNode };
}) {
  const countFor = new Map(counts.map((row) => [row.status, row._count._all]));
  // Anything not yet delivered or cancelled still needs someone to act on it.
  const openCount = orders.filter(
    (o) => o.status !== OrderStatus.DELIVERED && o.status !== OrderStatus.CANCELLED,
  ).length;

  const shown = filters ? filters.matching : orders;

  // A figure is "on" only when it is the whole filter, so the list below holds
  // exactly as many orders as it says.
  const current = filters?.current;
  const isOn = (stage: StageFilter | undefined) =>
    Boolean(current) && current!.stage === stage && !current!.pay && !current!.date && !current!.q;

  const tiles: { label: string; value: number; stage: StageFilter | undefined }[] = [
    { label: "Total", value: orders.length, stage: undefined },
    { label: "In progress", value: openCount, stage: "open" },
    { label: "Delivered", value: countFor.get(OrderStatus.DELIVERED) ?? 0, stage: OrderStatus.DELIVERED },
    { label: "Cancelled", value: countFor.get(OrderStatus.CANCELLED) ?? 0, stage: OrderStatus.CANCELLED },
  ];

  return (
    <div>
      <div className="grid grid-cols-2 gap-px overflow-hidden border border-line bg-line sm:grid-cols-4">
        {tiles.map(({ label, value, stage }) => {
          const on = isOn(stage);
          const body = (
            <>
              <p className="text-2xl font-black">{value}</p>
              <p className={clsx("mt-0.5 text-xs uppercase tracking-[0.1em]", on ? "text-paper" : "text-ink-soft")}>
                {label}
              </p>
            </>
          );
          return filters ? (
            <Link
              key={label}
              href={ordersHref({ stage })}
              scroll={false}
              aria-current={on ? "true" : undefined}
              className={clsx("block px-6 py-5", on ? "bg-ink text-paper" : "bg-paper hover:bg-paper-2")}
            >
              {body}
            </Link>
          ) : (
            <div key={label} className="bg-paper px-6 py-5">
              {body}
            </div>
          );
        })}
      </div>

      <div className="mt-6 flex flex-wrap gap-2 text-xs text-ink-soft">
        {ALL_ORDER_STATUSES.map((status) => {
          const on = isOn(status);
          const body = (
            <>
              {ORDER_STATUS_LABEL[status]}:{" "}
              <strong className={on ? "text-paper" : "text-ink"}>{countFor.get(status) ?? 0}</strong>
            </>
          );
          return filters ? (
            <Link
              key={status}
              href={ordersHref({ stage: status })}
              scroll={false}
              aria-current={on ? "true" : undefined}
              className={clsx(
                "flex min-h-11 items-center gap-1 border px-3 md:min-h-0 md:px-2.5 md:py-1",
                on ? "border-ink bg-ink text-paper" : "border-line hover:border-ink",
              )}
            >
              {body}
            </Link>
          ) : (
            <span key={status} className="border border-line px-2.5 py-1">
              {body}
            </span>
          );
        })}
      </div>

      {filters && <div className="mt-6">{filters.panel}</div>}

      {shown.length === 0 ? (
        <p className="mt-10 text-sm text-ink-soft">
          {filters && isFiltering(filters.current)
            ? "No orders match this filter."
            : "No orders have been placed yet."}
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-line border-y border-line">
          {shown.map((order) => (
            <li key={order.id}>
              {/* Stacks on phones rather than wrapping: a wrapped
                  justify-between row drops the right-hand column to its own
                  line but keeps it right-aligned, which reads as a stray
                  indent halfway down the card. */}
              <Link
                href={`${basePath}/${order.id}`}
                className="flex flex-col gap-2 py-4 transition-colors hover:bg-paper-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4 sm:py-5"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="font-mono text-sm font-bold">{order.orderNumber}</span>
                    <span
                      className={clsx(
                        "rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em]",
                        order.status === OrderStatus.DELIVERED && "bg-ink text-paper",
                        order.status === OrderStatus.CANCELLED && "bg-red-700 text-paper",
                        order.status !== OrderStatus.DELIVERED &&
                          order.status !== OrderStatus.CANCELLED &&
                          "border border-line text-ink-soft",
                      )}
                    >
                      {ORDER_STATUS_LABEL[order.status]}
                    </span>
                    {order.paymentMethod === PaymentMethod.COD && (
                      <span className="rounded-full border border-ink px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em]">
                        {order.paymentStatus === PaymentStatus.COD_PENDING
                          ? "COD · cash due"
                          : "COD"}
                      </span>
                    )}
                    {order.paymentStatus === PaymentStatus.REFUNDED && (
                      <span className="rounded-full border border-red-700 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-red-700">
                        Refunded
                      </span>
                    )}
                    {order.recovered && (
                      <span className="rounded-full bg-gold px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-ink">
                        Found by payment check
                      </span>
                    )}
                  </div>
                  {/* long addresses have to wrap rather than widen the row */}
                  <p className="mt-1.5 break-words text-sm">
                    {order.customerFullName}{" "}
                    <span className="text-ink-soft">· {order.customerEmail}</span>
                  </p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {order.items
                      .map((item) => `${item.quantity} × ${item.name} (${item.sizeLabel})`)
                      .join(", ")}
                  </p>
                </div>

                {/* side by side under the details on a phone, stacked in the
                    right-hand column once there is room for one */}
                <div className="flex items-baseline gap-3 sm:shrink-0 sm:flex-col sm:items-end sm:gap-0 sm:text-right">
                  <p className="text-sm font-bold">{formatPrice(order.total)}</p>
                  <p className="text-xs text-ink-soft sm:mt-1">
                    {dateFormatter.format(order.createdAt)}
                  </p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
