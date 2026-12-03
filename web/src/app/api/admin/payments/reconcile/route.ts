import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { clearRateLimit, rateLimit } from "@/lib/rate-limit";
import { AUTO_RECONCILE_DAYS, RECONCILE_DAYS, reconcilePayments } from "@/lib/reconcile";
import { RECOVERY_ACTION } from "@/lib/recovered";
import { requireStaff } from "@/lib/staff-session";

// The check of Razorpay for missed payments: ?auto=1 when the orders page asks by
// itself, without it when the admin presses the button. proxy.ts guards
// /api/admin/:path* and requireStaff checks again here.

export const dynamic = "force-dynamic";
// Reading a few months of payments is several calls to Razorpay.
export const maxDuration = 60;

export async function POST(request: Request) {
  const auto = new URL(request.url).searchParams.get("auto") === "1";
  // Opening a page is not a staff action worth a line in the log; a recovery is, below.
  const staff = await requireStaff(request, "admin", { record: !auto });
  if (staff instanceof NextResponse) return staff;

  if (auto && (await rateLimit(["autoPaymentCheck", "all"]))) {
    return NextResponse.json({ skipped: true, recovered: [], needsLook: [], unmatched: [] });
  }

  try {
    const result = await reconcilePayments(auto ? AUTO_RECONCILE_DAYS : RECONCILE_DAYS);

    // Marking money as received deserves a line of its own, one per order.
    for (const order of result.recovered) {
      await audit(request, {
        action: RECOVERY_ACTION,
        actorId: staff.sub,
        actorEmail: staff.email,
        target: `${order.orderNumber} ${order.paymentId}`,
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[razorpay] could not check payments", error);
    // A check that failed does not count: the next visit tries again.
    if (auto) await clearRateLimit("autoPaymentCheck", "all");
    return NextResponse.json(
      { error: "The check with Razorpay didn't finish. It's safe to try again." },
      { status: 502 },
    );
  }
}
