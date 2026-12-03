import { prisma } from "@/lib/db";
import { settleOrder } from "@/lib/payments";
import { listRazorpayPayments, toPaise, type RazorpayPayment } from "@/lib/razorpay";

/**
 * Compares what Razorpay actually received with what this site recorded.
 *
 * An order is only marked paid when the customer's browser or Razorpay's webhook
 * says so. If both miss, the money has arrived but the order stays PENDING or
 * FAILED and is left out of the admin's queue. Razorpay is the record of the
 * money, so this asks it.
 */

/** How far back a check looks. */
export const RECONCILE_DAYS = 90;

const PAGE_SIZE = 100;
const MAX_PAGES = 30;

/** Why an unpaid order with money against it was left alone, for a person to decide. */
export type ReviewReason = "refunded" | "not-captured" | "amount-differs";

export interface ReconcileResult {
  paymentsChecked: number;
  /** True if there were more payments than one check reads. */
  truncated: boolean;
  /** Were unpaid here, are paid in Razorpay, and are now marked paid. */
  recovered: {
    id: string;
    orderNumber: string;
    customerFullName: string;
    total: number;
    paymentId: string;
  }[];
  needsLook: {
    id: string;
    orderNumber: string;
    total: number;
    paymentId: string;
    reason: ReviewReason;
  }[];
  /** Money received against a Razorpay order that no order on this site has. */
  unmatched: { paymentId: string; amount: number; paidAt: string }[];
}

type Verdict =
  | { kind: "paid"; payment: RazorpayPayment }
  | { kind: ReviewReason; payment: RazorpayPayment };

/**
 * What one order's payment attempts add up to. Only a captured payment in rupees,
 * for at least the order total, with nothing refunded, counts as paid. Null means
 * no money was ever taken.
 */
export function judgePayments(totalRupees: number, payments: RazorpayPayment[]): Verdict | null {
  const untouched = (p: RazorpayPayment) => p.status === "captured" && p.amount_refunded === 0;

  const paid = payments.find(
    (p) => untouched(p) && p.currency === "INR" && p.amount >= toPaise(totalRupees),
  );
  if (paid) return { kind: "paid", payment: paid };

  const refunded = payments.find(
    (p) => p.status === "refunded" || (p.status === "captured" && p.amount_refunded > 0),
  );
  if (refunded) return { kind: "refunded", payment: refunded };

  const different = payments.find(untouched);
  if (different) return { kind: "amount-differs", payment: different };

  const held = payments.find((p) => p.status === "authorized");
  if (held) return { kind: "not-captured", payment: held };

  return null;
}

async function recentPayments(from: number) {
  const payments: RazorpayPayment[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const batch = await listRazorpayPayments({ from, count: PAGE_SIZE, skip: page * PAGE_SIZE });
    payments.push(...batch);
    if (batch.length < PAGE_SIZE) return { payments, truncated: false };
  }
  return { payments, truncated: true };
}

/**
 * Marks as paid every unpaid order Razorpay holds the money for. Safe to run any
 * number of times. It deliberately sends nothing: no email, no PostBridge, no Meta.
 */
export async function reconcilePayments(now: Date = new Date()): Promise<ReconcileResult> {
  const from = Math.floor(now.getTime() / 1000) - RECONCILE_DAYS * 24 * 60 * 60;
  const { payments, truncated } = await recentPayments(from);

  const byOrder = new Map<string, RazorpayPayment[]>();
  for (const payment of payments) {
    if (!payment.order_id) continue;
    byOrder.set(payment.order_id, [...(byOrder.get(payment.order_id) ?? []), payment]);
  }

  const orders = await prisma.order.findMany({
    where: { razorpayOrderId: { in: [...byOrder.keys()] } },
    select: {
      id: true,
      orderNumber: true,
      customerFullName: true,
      total: true,
      paymentStatus: true,
      razorpayOrderId: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const result: ReconcileResult = {
    paymentsChecked: payments.length,
    truncated,
    recovered: [],
    needsLook: [],
    unmatched: [],
  };

  for (const order of orders) {
    if (order.paymentStatus !== "PENDING" && order.paymentStatus !== "FAILED") continue;

    const razorpayOrderId = order.razorpayOrderId!;
    const verdict = judgePayments(order.total, byOrder.get(razorpayOrderId)!);
    if (!verdict) continue;

    const { id, orderNumber, customerFullName, total } = order;
    const paymentId = verdict.payment.id;

    if (verdict.kind !== "paid") {
      result.needsLook.push({ id, orderNumber, total, paymentId, reason: verdict.kind });
      continue;
    }

    const settled = await settleOrder({
      razorpayOrderId,
      razorpayPaymentId: paymentId,
      // When the customer paid, not when it was found.
      paidAt: new Date(verdict.payment.created_at * 1000),
    });
    // False if the webhook got there in the meantime.
    if (settled?.justPaid) {
      result.recovered.push({ id, orderNumber, customerFullName, total, paymentId });
    }
  }

  const known = new Set(orders.map((order) => order.razorpayOrderId));
  for (const [razorpayOrderId, attempts] of byOrder) {
    if (known.has(razorpayOrderId)) continue;
    for (const payment of attempts) {
      if (payment.status !== "captured" || payment.amount_refunded > 0) continue;
      result.unmatched.push({
        paymentId: payment.id,
        amount: payment.amount / 100,
        paidAt: new Date(payment.created_at * 1000).toISOString(),
      });
    }
  }

  return result;
}
