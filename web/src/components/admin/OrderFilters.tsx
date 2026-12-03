import Link from "next/link";
import { formatPrice } from "@/lib/format";
import {
  PAY_FILTERS,
  RESULTS_ANCHOR,
  SIMPLE_PAY_FILTERS,
  STAGE_FILTERS,
  isFiltering,
  type OrderFilter,
  type OrderSums,
} from "@/lib/order-filters";

// 16px on phones: anything smaller makes iOS Safari zoom the page in on focus.
const FIELD =
  "mt-1 min-h-11 w-full border border-line bg-paper px-3 py-2 text-base outline-none focus:border-ink sm:text-sm";
const LABEL = "block text-xs font-semibold text-ink";

function orders(n: number): string {
  return `${n} order${n === 1 ? "" : "s"}`;
}

/**
 * "Find an order": a search box, one menu and one date. A plain GET form, so the
 * search lives in the address and needs no client JavaScript.
 *
 * It searches every order, whatever stage tile was clicked before, so a search
 * never comes up empty for a reason that is out of sight.
 */
export function OrderFilters({ filter, sums }: { filter: OrderFilter; sums: OrderSums }) {
  // A choice that arrived from a dashboard figure still has to show in the menu.
  const choices =
    filter.pay && !SIMPLE_PAY_FILTERS.includes(filter.pay) ? [...SIMPLE_PAY_FILTERS, filter.pay] : SIMPLE_PAY_FILTERS;
  const stage = filter.stage && filter.stage !== "not-cancelled" ? STAGE_FILTERS[filter.stage] : null;
  const onlyNotSales = sums.count > 0 && sums.notSales === sums.count;

  return (
    <div id={RESULTS_ANCHOR} className="scroll-mt-24 border border-line bg-paper-2 px-4 py-4 sm:px-6">
      {/* Keyed on the filter so the fields reset when a clicked figure changes it. */}
      <form
        key={JSON.stringify(filter)}
        action={`/admin/orders#${RESULTS_ANCHOR}`}
        className="grid grid-cols-1 items-end gap-3 md:grid-cols-[2fr_1.2fr_1fr_auto]"
      >
        <label>
          <span className={LABEL}>Find an order</span>
          <input
            type="search"
            name="q"
            defaultValue={filter.q ?? ""}
            placeholder="Order number, name or phone"
            className={FIELD}
          />
        </label>
        <label>
          <span className={LABEL}>Show</span>
          <select name="pay" defaultValue={filter.pay ?? ""} className={FIELD}>
            <option value="">All orders</option>
            {choices.map((value) => (
              <option key={value} value={value}>
                {PAY_FILTERS[value]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={LABEL}>Order date</span>
          <input type="date" name="date" defaultValue={filter.date ?? ""} className={FIELD} />
        </label>
        <button
          type="submit"
          className="flex min-h-11 items-center justify-center border border-ink bg-ink px-6 text-xs font-semibold uppercase tracking-[0.1em] text-paper hover:opacity-90"
        >
          Search
        </button>
      </form>

      <div role="status" className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <div>
          <p className="text-base font-bold">
            {stage && <span className="font-normal text-ink-soft">{stage}: </span>}
            {orders(sums.count)} · {formatPrice(onlyNotSales ? sums.notSalesTotal : sums.total)}
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">
            {onlyNotSales ? (
              "Cancelled or refunded, so not counted as sales."
            ) : (
              <>
                Items {formatPrice(sums.items)} + delivery and COD charges {formatPrice(sums.charges)}
                {sums.notSales > 0 &&
                  `. ${sums.notSales} cancelled or refunded ${sums.notSales === 1 ? "order is" : "orders are"} listed but not added.`}
              </>
            )}
          </p>
        </div>
        {isFiltering(filter) && (
          <Link
            href="/admin/orders"
            className="flex min-h-11 items-center border border-line bg-paper px-4 text-xs font-semibold uppercase tracking-[0.06em] hover:border-ink"
          >
            Show all orders
          </Link>
        )}
      </div>
    </div>
  );
}
