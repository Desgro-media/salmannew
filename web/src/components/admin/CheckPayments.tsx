"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatPrice, SHOP_TIME_ZONE } from "@/lib/format";
import type { ReconcileResult, ReviewReason } from "@/lib/reconcile";

const REASON: Record<ReviewReason, string> = {
  refunded: "refunded in Razorpay",
  "not-captured": "authorised in Razorpay but not captured, so the money is not collected",
  "amount-differs": "the amount received is different from the order total",
};

const stampFormatter = new Intl.DateTimeFormat("en-IN", {
  timeZone: SHOP_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** Asks Razorpay which unpaid orders it was in fact paid for, and brings them back. */
export function CheckPayments({ days }: { days: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReconcileResult | null>(null);

  async function check() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/admin/payments/reconcile", { method: "POST" });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        setError(typeof body?.error === "string" ? body.error : "That didn't work. Try again.");
      } else {
        setResult(body);
      }
      // Refreshed either way: a check that stopped part-way may still have brought some back.
      router.refresh();
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="border border-line bg-paper-2 px-6 py-6">
      <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft">Missed payments</p>
      <p className="mt-2 max-w-2xl text-sm text-ink-soft">
        A customer paid but the order isn&rsquo;t listed? This checks the last {days} days of
        Razorpay payments and adds any such order back. It sends no email and nothing to
        PostBridge, so open each one it finds and ship it from there.
      </p>
      <button
        type="button"
        onClick={check}
        disabled={busy}
        className="mt-4 flex min-h-11 items-center border border-ink bg-ink px-3.5 text-xs font-semibold uppercase tracking-[0.06em] text-paper transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-0 md:py-1.5"
      >
        {busy ? "Checking Razorpay…" : "Check Razorpay for missed payments"}
      </button>

      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">
          {error}
        </p>
      )}

      {result && (
        <div role="status" className="mt-4 space-y-4 text-sm">
          <p className="font-semibold">
            {result.recovered.length === 0
              ? "No missed payments to add."
              : `${result.recovered.length} order${result.recovered.length === 1 ? "" : "s"} added back to the list.`}{" "}
            <span className="font-normal text-ink-soft">
              {result.paymentsChecked} Razorpay payment{result.paymentsChecked === 1 ? "" : "s"} checked.
            </span>
          </p>

          {result.recovered.length > 0 && (
            <ul className="space-y-1">
              {result.recovered.map((order) => (
                <li key={order.id}>
                  <Link href={`/admin/orders/${order.id}`} className="font-mono font-bold underline">
                    {order.orderNumber}
                  </Link>{" "}
                  · {order.customerFullName} · {formatPrice(order.total)}
                </li>
              ))}
            </ul>
          )}

          {result.needsLook.length > 0 && (
            <div>
              <p className="font-semibold">Check these yourself (not added):</p>
              <ul className="mt-1 space-y-1">
                {result.needsLook.map((order) => (
                  <li key={order.id}>
                    <Link href={`/admin/orders/${order.id}`} className="font-mono font-bold underline">
                      {order.orderNumber}
                    </Link>{" "}
                    · {formatPrice(order.total)} · {REASON[order.reason]}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {result.unmatched.length > 0 && (
            <details>
              <summary className="cursor-pointer font-semibold">
                {result.unmatched.length} Razorpay payment{result.unmatched.length === 1 ? "" : "s"} with
                no order on this website
              </summary>
              <ul className="mt-1 space-y-1 text-ink-soft">
                {result.unmatched.map((payment) => (
                  <li key={payment.paymentId} className="break-all">
                    <span className="font-mono">{payment.paymentId}</span> · {formatPrice(payment.amount)} ·{" "}
                    {stampFormatter.format(new Date(payment.paidAt))}
                  </li>
                ))}
              </ul>
            </details>
          )}

          {result.truncated && (
            <p className="text-ink-soft">There were more payments than one check reads, so older ones were not looked at.</p>
          )}
        </div>
      )}
    </div>
  );
}
