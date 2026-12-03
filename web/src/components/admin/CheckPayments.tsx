"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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

type Reply = ReconcileResult & { skipped?: boolean };

type State =
  | { kind: "checking" }
  | { kind: "error"; message: string }
  | { kind: "done"; auto: boolean; reply: Reply };

async function askRazorpay(auto: boolean): Promise<State> {
  try {
    const res = await fetch(`/api/admin/payments/reconcile${auto ? "?auto=1" : ""}`, { method: "POST" });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body) {
      return {
        kind: "error",
        message: typeof body?.error === "string" ? body.error : "That didn't work. Try again.",
      };
    }
    return { kind: "done", auto, reply: body };
  } catch {
    return { kind: "error", message: "Could not reach the server. Try again." };
  }
}

function statusLine(state: State, toLookAt: number): string {
  if (state.kind === "checking") return "Checking Razorpay…";
  if (state.kind === "error") return "";
  const { reply, auto } = state;
  if (reply.skipped) return "Checked a few minutes ago.";
  const found = reply.recovered.length > 0 || toLookAt > 0;
  if (auto) return found ? "Checked just now." : "Checked just now: nothing missed.";
  const checked = `${reply.paymentsChecked} Razorpay payment${reply.paymentsChecked === 1 ? "" : "s"} checked.`;
  return found ? checked : `Nothing missed. ${checked}`;
}

/**
 * Asks Razorpay which unpaid orders it was in fact paid for, and brings them
 * back: by itself when the page is opened (recent payments), and on the button
 * (further back).
 */
export function CheckPayments({ days }: { days: number }) {
  const router = useRouter();
  const [state, setState] = useState<State>({ kind: "checking" });
  const started = useRef(false);

  const finish = useCallback(
    (next: State) => {
      setState(next);
      // Only when the list can have changed. A failed check may have stopped part-way.
      if (next.kind === "error" || (next.kind === "done" && (next.reply.recovered?.length ?? 0) > 0)) {
        router.refresh();
      }
    },
    [router],
  );

  useEffect(() => {
    // Development runs effects twice; one check is enough.
    if (started.current) return;
    started.current = true;
    void askRazorpay(true).then(finish);
  }, [finish]);

  function checkNow() {
    setState({ kind: "checking" });
    void askRazorpay(false).then(finish);
  }

  const reply = state.kind === "done" && !state.reply.skipped ? state.reply : null;
  const full = state.kind === "done" && !state.auto ? reply : null;
  // The automatic check speaks up about what it added, and about money it could not
  // add by itself. A refund is settled business, so only the button lists those.
  const toLookAt = full
    ? full.needsLook
    : (reply?.needsLook.filter((order) => order.reason !== "refunded") ?? []);

  return (
    <div className="border border-line bg-paper-2 px-4 py-4 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold">Missed payments are checked automatically when you open this page.</p>
          <p role="status" className="mt-0.5 text-xs text-ink-soft">
            {statusLine(state, toLookAt.length)} Payments from the last 15 minutes are left to arrive on their own.
          </p>
        </div>
        <button
          type="button"
          onClick={checkNow}
          disabled={state.kind === "checking"}
          className="flex min-h-11 shrink-0 items-center justify-center border border-ink bg-ink px-4 text-xs font-semibold uppercase tracking-[0.06em] text-paper transition-colors hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Check last {days} days
        </button>
      </div>

      {state.kind === "error" && (
        <p role="alert" className="mt-3 text-sm font-medium text-red-700">
          {state.message}
        </p>
      )}

      {reply && reply.recovered.length > 0 && (
        <div role="alert" className="mt-4 border border-ink bg-gold/15 px-4 py-3 text-sm">
          <p className="font-bold">
            {reply.recovered.length === 1
              ? "1 missed order was just added."
              : `${reply.recovered.length} missed orders were just added.`}{" "}
            Check {reply.recovered.length === 1 ? "it" : "each one"} and ship it: nothing was sent to PostBridge.
          </p>
          <ul className="mt-2 space-y-1">
            {reply.recovered.map((order) => (
              <li key={order.id}>
                <Link href={`/admin/orders/${order.id}`} className="font-mono font-bold underline">
                  {order.orderNumber}
                </Link>{" "}
                · {order.customerFullName} · {formatPrice(order.total)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {toLookAt.length > 0 && (
        <div className="mt-4 text-sm">
          <p className="font-semibold">Check these yourself (not added):</p>
          <ul className="mt-1 space-y-1">
            {toLookAt.map((order) => (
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

      {full && full.unmatched.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-semibold">
            {full.unmatched.length} Razorpay payment{full.unmatched.length === 1 ? "" : "s"} with no order on this
            website
          </summary>
          <ul className="mt-1 space-y-1 text-ink-soft">
            {full.unmatched.map((payment) => (
              <li key={payment.paymentId} className="break-all">
                <span className="font-mono">{payment.paymentId}</span> · {formatPrice(payment.amount)} ·{" "}
                {stampFormatter.format(new Date(payment.paidAt))}
              </li>
            ))}
          </ul>
        </details>
      )}

      {full?.truncated && (
        <p className="mt-3 text-sm text-ink-soft">
          There were more payments than one check reads, so older ones were not looked at.
        </p>
      )}
    </div>
  );
}
