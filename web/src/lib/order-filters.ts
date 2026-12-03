import { ALL_ORDER_STATUSES, ORDER_STATUS_LABEL, OrderStatus } from "@/lib/order-status";
import { PaymentMethod, PaymentStatus } from "@/lib/payment-status";

/**
 * The filters on /admin/orders, kept in the address so that any figure elsewhere
 * in the admin can link to exactly the orders behind it.
 *
 * `pay` with `stage: "not-cancelled"` describes the same orders the sales figures
 * add up (SOLD_ORDER_FILTER in purchase-stats.ts), so a clicked amount and the
 * total of the list it opens agree. Change one, change the other.
 *
 * Pure functions with no database import. They apply to the orders the page has
 * already loaded, which never include unpaid checkouts.
 */

export const PAY_FILTERS = {
  sales: "Paid or cash on delivery",
  paid: "Money received",
  online: "Online",
  razorpay: "Online, through Razorpay",
  unrecorded: "Online, no Razorpay payment",
  cod: "Cash on delivery",
  "cod-collected": "COD, cash collected",
  "cod-due": "COD, cash to collect",
  refunded: "Refunded",
} as const;

export const STAGE_FILTERS = {
  open: "In progress",
  "not-cancelled": "Not cancelled",
  ...ORDER_STATUS_LABEL,
} as const;

export type PayFilter = keyof typeof PAY_FILTERS;
export type StageFilter = keyof typeof STAGE_FILTERS;

/** The stage choices in the order the dropdown lists them. */
export const STAGE_OPTIONS: StageFilter[] = ["open", "not-cancelled", ...ALL_ORDER_STATUSES];

export interface OrderFilter {
  pay?: PayFilter;
  stage?: StageFilter;
  /** First and last day to include, "YYYY-MM-DD" in India. */
  from?: string;
  to?: string;
}

export interface FilterableOrder {
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId: string | null;
  createdAt: Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Midnight at the start of that day in India, which has no daylight saving. */
function startOfDay(day: string): number {
  return Date.parse(`${day}T00:00:00+05:30`);
}

function validDay(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  return Number.isNaN(startOfDay(value)) ? undefined : value;
}

/** Reads the address. Anything unrecognised is ignored rather than refused. */
export function parseOrderFilter(params: Record<string, string | string[] | undefined>): OrderFilter {
  const { pay, stage } = params;
  return {
    pay: typeof pay === "string" && Object.hasOwn(PAY_FILTERS, pay) ? (pay as PayFilter) : undefined,
    stage: typeof stage === "string" && Object.hasOwn(STAGE_FILTERS, stage) ? (stage as StageFilter) : undefined,
    from: validDay(params.from),
    to: validDay(params.to),
  };
}

export function isFiltering(filter: OrderFilter): boolean {
  return Boolean(filter.pay || filter.stage || filter.from || filter.to);
}

/** Where the filter and its list start on the orders page. */
export const RESULTS_ANCHOR = "results";

/** For links from another page: opens the orders page scrolled to what matched. */
export function ordersResultsHref(filter: OrderFilter): string {
  return `${ordersHref(filter)}#${RESULTS_ANCHOR}`;
}

export function ordersHref(filter: OrderFilter): string {
  const query = new URLSearchParams();
  for (const key of ["pay", "stage", "from", "to"] as const) {
    const value = filter[key];
    if (value) query.set(key, value);
  }
  return query.size === 0 ? "/admin/orders" : `/admin/orders?${query}`;
}

function matchesPay(order: FilterableOrder, pay: PayFilter): boolean {
  const received = order.paymentStatus === PaymentStatus.PAID;
  const due = order.paymentStatus === PaymentStatus.COD_PENDING;
  const online = order.paymentMethod === PaymentMethod.ONLINE;

  switch (pay) {
    case "sales":
      return received || due;
    case "paid":
      return received;
    case "online":
      return online && received;
    case "razorpay":
      return online && received && order.razorpayOrderId !== null;
    case "unrecorded":
      return online && received && order.razorpayOrderId === null;
    case "cod":
      return !online && (received || due);
    case "cod-collected":
      return !online && received;
    case "cod-due":
      return !online && due;
    case "refunded":
      return order.paymentStatus === PaymentStatus.REFUNDED;
  }
}

function matchesStage(status: OrderStatus, stage: StageFilter): boolean {
  if (stage === "open") return status !== OrderStatus.DELIVERED && status !== OrderStatus.CANCELLED;
  if (stage === "not-cancelled") return status !== OrderStatus.CANCELLED;
  return status === stage;
}

export function matchesFilter(order: FilterableOrder, filter: OrderFilter): boolean {
  const at = order.createdAt.getTime();
  return (
    (!filter.pay || matchesPay(order, filter.pay)) &&
    (!filter.stage || matchesStage(order.status, filter.stage)) &&
    (!filter.from || at >= startOfDay(filter.from)) &&
    (!filter.to || at < startOfDay(filter.to) + DAY_MS)
  );
}

export interface OrderSums {
  count: number;
  total: number;
  items: number;
  shipping: number;
  codFees: number;
}

export function sumOrders(
  orders: { total: number; shipping: number; codFee: number; items: { price: number; quantity: number }[] }[],
): OrderSums {
  const sums: OrderSums = { count: orders.length, total: 0, items: 0, shipping: 0, codFees: 0 };
  for (const order of orders) {
    sums.total += order.total;
    sums.shipping += order.shipping;
    sums.codFees += order.codFee;
    for (const item of order.items) sums.items += item.price * item.quantity;
  }
  return sums;
}
