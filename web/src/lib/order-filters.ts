import { ORDER_STATUS_LABEL, OrderStatus } from "@/lib/order-status";
import { PaymentMethod, PaymentStatus } from "@/lib/payment-status";

/**
 * The filters on /admin/orders, kept in the address so that any figure elsewhere
 * in the admin can link to exactly the orders behind it.
 *
 * The search form offers only the few choices in SIMPLE_PAY_FILTERS. The rest of
 * PAY_FILTERS are reached by clicking a figure on the dashboard.
 *
 * `pay` with `stage: "not-cancelled"` describes the same orders the sales figures
 * add up (SOLD_ORDER_FILTER in purchase-stats.ts), so a clicked amount and the
 * total of the list it opens agree. Change one, change the other.
 *
 * Pure functions with no database import. They apply to the orders the page has
 * already loaded, which never include unpaid checkouts.
 */

export const PAY_FILTERS = {
  online: "Paid online",
  cod: "Cash on delivery",
  refunded: "Refunded",
  recovered: "Found by payment check",
  sales: "All sales",
  paid: "Money received",
  razorpay: "Online, through Razorpay",
  unrecorded: "Online, no Razorpay payment",
  "cod-collected": "COD, cash collected",
  "cod-due": "COD, cash to collect",
} as const;

export type PayFilter = keyof typeof PAY_FILTERS;

export const SIMPLE_PAY_FILTERS: PayFilter[] = ["online", "cod", "refunded", "recovered"];

export const STAGE_FILTERS = {
  open: "In progress",
  "not-cancelled": "Not cancelled",
  ...ORDER_STATUS_LABEL,
} as const;

export type StageFilter = keyof typeof STAGE_FILTERS;

export interface OrderFilter {
  pay?: PayFilter;
  stage?: StageFilter;
  /** One day, "YYYY-MM-DD" in India. */
  date?: string;
  /** Part of an order number, customer name, email or phone number. */
  q?: string;
}

export interface FilterableOrder {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId: string | null;
  customerFullName: string;
  customerEmail: string;
  customerPhone: string;
  createdAt: Date;
  /** Added by the Razorpay payment check (lib/recovered.ts). */
  recovered?: boolean;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_SEARCH = 100;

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
  const { pay, stage, q } = params;
  return {
    pay: typeof pay === "string" && Object.hasOwn(PAY_FILTERS, pay) ? (pay as PayFilter) : undefined,
    stage: typeof stage === "string" && Object.hasOwn(STAGE_FILTERS, stage) ? (stage as StageFilter) : undefined,
    date: validDay(params.date),
    q: typeof q === "string" ? q.trim().slice(0, MAX_SEARCH) || undefined : undefined,
  };
}

export function isFiltering(filter: OrderFilter): boolean {
  return Boolean(filter.pay || filter.stage || filter.date || filter.q);
}

export function ordersHref(filter: OrderFilter): string {
  const query = new URLSearchParams();
  for (const key of ["q", "pay", "date", "stage"] as const) {
    const value = filter[key];
    if (value) query.set(key, value);
  }
  return query.size === 0 ? "/admin/orders" : `/admin/orders?${query}`;
}

/** Where the filter and its list start on the orders page. */
export const RESULTS_ANCHOR = "results";

/** For links from another page: opens the orders page scrolled to what matched. */
export function ordersResultsHref(filter: OrderFilter): string {
  return `${ordersHref(filter)}#${RESULTS_ANCHOR}`;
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
    case "recovered":
      return order.recovered === true;
  }
}

function matchesStage(status: OrderStatus, stage: StageFilter): boolean {
  if (stage === "open") return status !== OrderStatus.DELIVERED && status !== OrderStatus.CANCELLED;
  if (stage === "not-cancelled") return status !== OrderStatus.CANCELLED;
  return status === stage;
}

function matchesSearch(order: FilterableOrder, q: string): boolean {
  const needle = q.toLowerCase();
  const text = [order.orderNumber, order.customerFullName, order.customerEmail];
  if (text.some((value) => value.toLowerCase().includes(needle))) return true;

  // A phone number is typed with or without spaces and +91, so compare digits.
  if (!/^\+?[\d\s-]+$/.test(q)) return false;
  const digits = q.replace(/\D/g, "");
  const wanted = digits.length > 10 ? digits.slice(-10) : digits;
  return wanted.length >= 4 && order.customerPhone.replace(/\D/g, "").includes(wanted);
}

export function matchesFilter(order: FilterableOrder, filter: OrderFilter): boolean {
  const at = order.createdAt.getTime();
  return (
    (!filter.pay || matchesPay(order, filter.pay)) &&
    (!filter.stage || matchesStage(order.status, filter.stage)) &&
    (!filter.date || (at >= startOfDay(filter.date) && at < startOfDay(filter.date) + DAY_MS)) &&
    (!filter.q || matchesSearch(order, filter.q))
  );
}

export interface OrderSums {
  /** Orders in the list. */
  count: number;
  /** Of those, the ones that are not sales: cancelled or refunded. */
  notSales: number;
  notSalesTotal: number;
  /** Money from the rest, which is what the sales figures count. */
  total: number;
  items: number;
  /** Shipping and cash-on-delivery fees. */
  charges: number;
}

export function sumOrders(
  orders: {
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    total: number;
    shipping: number;
    codFee: number;
    items: { price: number; quantity: number }[];
  }[],
): OrderSums {
  const sums: OrderSums = { count: orders.length, notSales: 0, notSalesTotal: 0, total: 0, items: 0, charges: 0 };
  for (const order of orders) {
    if (order.status === OrderStatus.CANCELLED || order.paymentStatus === PaymentStatus.REFUNDED) {
      sums.notSales += 1;
      sums.notSalesTotal += order.total;
      continue;
    }
    sums.total += order.total;
    sums.charges += order.shipping + order.codFee;
    for (const item of order.items) sums.items += item.price * item.quantity;
  }
  return sums;
}
