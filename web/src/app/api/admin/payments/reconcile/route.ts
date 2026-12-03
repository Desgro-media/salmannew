import { NextResponse } from "next/server";
import { audit } from "@/lib/audit";
import { reconcilePayments } from "@/lib/reconcile";
import { requireStaff } from "@/lib/staff-session";

// The admin's "check Razorpay for missed payments". proxy.ts guards
// /api/admin/:path* and requireStaff checks again here.

export const dynamic = "force-dynamic";
// Reading a few months of payments is several calls to Razorpay.
export const maxDuration = 60;

export async function POST(request: Request) {
  const staff = await requireStaff(request, "admin");
  if (staff instanceof NextResponse) return staff;

  try {
    const result = await reconcilePayments();

    // Marking money as received deserves a line of its own, one per order.
    for (const order of result.recovered) {
      await audit(request, {
        action: "RECOVER_PAYMENT",
        actorId: staff.sub,
        actorEmail: staff.email,
        target: `${order.orderNumber} ${order.paymentId}`,
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("[razorpay] could not check payments", error);
    return NextResponse.json(
      { error: "The check with Razorpay didn't finish. It's safe to try again." },
      { status: 502 },
    );
  }
}
