import Link from "next/link";
import { formatPrice, SHOP_TIME_ZONE } from "@/lib/format";
import { PAYMENT_STATUS_LABEL, type PaymentStatus } from "@/lib/payment-status";

const stampFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: SHOP_TIME_ZONE,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export interface UnpaidRow {
  id: string;
  orderNumber: string;
  paymentStatus: PaymentStatus;
  total: number;
  createdAt: Date;
  customerFullName: string;
}

/**
 * Checkouts with no payment recorded. Kept apart from the packing queue so nothing
 * unpaid gets shipped, but listed, so that no order in the database is invisible.
 * Closed by default and needs no client JavaScript.
 */
export function UnpaidCheckouts({ rows, total, open }: { rows: UnpaidRow[]; total: number; open?: boolean }) {
  if (total === 0) return null;

  return (
    <details open={open} className="border border-line bg-paper">
      <summary className="flex min-h-14 cursor-pointer items-center px-4 py-3 text-xs font-semibold uppercase tracking-[0.1em] hover:bg-paper-2/60 sm:px-6">
        Unpaid checkouts ({total}) &mdash; do not ship
      </summary>
      <div className="border-t border-line px-4 py-3 sm:px-6">
        <p className="text-xs text-ink-soft">
          Started but not marked as paid. Most are people who left without paying.
          {total > rows.length && ` Showing the newest ${rows.length}.`}
        </p>
        <ul className="mt-3 divide-y divide-line border-t border-line">
          {rows.map((order) => (
            <li key={order.id}>
              <Link
                href={`/admin/orders/${order.id}`}
                className="flex flex-col gap-1 py-3 text-sm hover:bg-paper-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
              >
                <span className="min-w-0 break-words">
                  <span className="font-mono font-bold">{order.orderNumber}</span> · {order.customerFullName}
                </span>
                <span className="text-xs text-ink-soft sm:shrink-0">
                  {PAYMENT_STATUS_LABEL[order.paymentStatus]} · {formatPrice(order.total)} ·{" "}
                  {stampFormatter.format(order.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
