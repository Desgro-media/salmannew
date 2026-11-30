import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { ALL_ORDER_STATUSES, isRedundantChange } from "@/lib/order-status";
import { codPaymentChange } from "@/lib/cod";
import { PLACED_ORDER_FILTER } from "@/lib/payments";
import { cancelAtPostbridgeAfterResponse } from "@/lib/postbridge-orders";
import { requireStaff } from "@/lib/staff-session";

// proxy.ts guards /api/delivery/:path* to DELIVERY-role sessions and
// requireStaff checks again here, which also says who made the change.

const patchSchema = z.object({
  status: z.enum(ALL_ORDER_STATUSES),
  // Optional customer-visible line shown against this checkpoint.
  note: z.string().trim().max(280).optional(),
});

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const staff = await requireStaff(request, "delivery");
  if (staff instanceof NextResponse) return staff;

  const { id } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pick a valid status. Notes are limited to 280 characters." },
      { status: 400 },
    );
  }

  const { status, note } = parsed.data;

  const order = await prisma.order.findFirst({
    where: { id, ...PLACED_ORDER_FILTER },
    select: { id: true, status: true, paymentMethod: true, paymentStatus: true },
  });
  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  // Re-selecting the same stage would append a duplicate checkpoint to the
  // customer's timeline for no reason. A note-only update is still allowed.
  if (isRedundantChange(order.status, status) && !note) {
    return NextResponse.json(
      { error: `This order is already marked ${status.toLowerCase().replace(/_/g, " ")}.` },
      { status: 409 },
    );
  }

  // The order's current stage and its history have to move together, or a
  // failure between them would leave a timeline that disagrees with the badge.
  // For a cash-on-delivery order the same write also settles (or un-settles) the
  // payment, because delivery is the moment the cash changes hands.
  await prisma.$transaction([
    prisma.order.update({ where: { id }, data: { status, ...codPaymentChange(order, status) } }),
    prisma.orderStatusEvent.create({
      data: {
        orderId: id,
        status,
        note: note || null,
        adminId: staff.sub,
      },
    }),
  ]);

  // Same as the admin route: a cancelled order must not be collected by India Post.
  if (status === "CANCELLED") cancelAtPostbridgeAfterResponse(id);

  return NextResponse.json({ ok: true, status });
}
