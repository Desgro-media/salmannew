import Link from "next/link";
import { formatPrice } from "@/lib/format";
import {
  PAY_FILTERS,
  STAGE_FILTERS,
  STAGE_OPTIONS,
  RESULTS_ANCHOR,
  isFiltering,
  type OrderFilter,
  type OrderSums,
} from "@/lib/order-filters";

// 16px on phones: anything smaller makes iOS Safari zoom the page in on focus.
const FIELD =
  "mt-1 min-h-11 w-full border border-line bg-paper px-2 py-2 text-base outline-none focus:border-ink sm:text-sm";
const LABEL = "block text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft";

/** A plain GET form: the filter lives in the address and needs no client JavaScript. */
export function OrderFilters({ filter, sums }: { filter: OrderFilter; sums: OrderSums }) {
  return (
    <div id={RESULTS_ANCHOR} className="scroll-mt-24 border border-line bg-paper-2 px-4 py-4 sm:px-6">
      {/* Keyed on the filter so the fields reset when a clicked figure changes it. */}
      <form
        key={JSON.stringify(filter)}
        action={`/admin/orders#${RESULTS_ANCHOR}`}
        className="grid grid-cols-2 items-end gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]"
      >
        <label className="col-span-2 sm:col-span-1">
          <span className={LABEL}>Payment</span>
          <select name="pay" defaultValue={filter.pay ?? ""} className={FIELD}>
            <option value="">All</option>
            {Object.entries(PAY_FILTERS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2 sm:col-span-1">
          <span className={LABEL}>Stage</span>
          <select name="stage" defaultValue={filter.stage ?? ""} className={FIELD}>
            <option value="">All</option>
            {STAGE_OPTIONS.map((value) => (
              <option key={value} value={value}>
                {STAGE_FILTERS[value]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={LABEL}>From</span>
          <input type="date" name="from" defaultValue={filter.from ?? ""} className={FIELD} />
        </label>
        <label>
          <span className={LABEL}>To</span>
          <input type="date" name="to" defaultValue={filter.to ?? ""} className={FIELD} />
        </label>
        <button
          type="submit"
          className="col-span-2 flex min-h-11 items-center justify-center border border-ink bg-ink px-5 text-xs font-semibold uppercase tracking-[0.1em] text-paper hover:opacity-90 lg:col-span-1"
        >
          Filter
        </button>
      </form>

      <p role="status" className="mt-3 text-sm">
        <strong>
          {sums.count} order{sums.count === 1 ? "" : "s"} · {formatPrice(sums.total)}
        </strong>{" "}
        <span className="text-ink-soft">
          = {formatPrice(sums.items)} items + {formatPrice(sums.shipping)} shipping +{" "}
          {formatPrice(sums.codFees)} COD fees
        </span>
        {isFiltering(filter) && (
          <>
            {" "}
            <Link href="/admin/orders" className="ml-2 font-semibold underline">
              Clear filter
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
