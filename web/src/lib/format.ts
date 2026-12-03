const currencyFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

/**
 * The shop's time zone. The database stores UTC and the server runs in UTC, so a
 * date formatted without naming a zone shows up 5½ hours behind India, and an
 * order placed before 5.30 in the morning shows the previous day. Every date
 * formatter on the site names this.
 */
export const SHOP_TIME_ZONE = "Asia/Kolkata";

export function formatPrice(value: number): string {
  return currencyFormatter.format(value);
}

/** "5 November" — the form the confirmation screen quotes a delivery date in. */
export function formatDeliveryDate(date: Date): string {
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "long", timeZone: SHOP_TIME_ZONE });
}
