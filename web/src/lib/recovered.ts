import { prisma } from "@/lib/db";

/**
 * Which orders the Razorpay payment check brought back. Read from the audit log,
 * which gets one line per recovery with "<order number> <payment id>" as its
 * target, so no column had to be added and recoveries made before this was shown
 * are marked too.
 */

export const RECOVERY_ACTION = "RECOVER_PAYMENT";

/** Order number → when the check added it. */
export async function recoveredOrders(): Promise<Map<string, Date>> {
  const lines = await prisma.auditLog.findMany({
    where: { action: RECOVERY_ACTION },
    select: { target: true, createdAt: true },
  });
  return new Map(lines.map((line) => [(line.target ?? "").split(" ")[0], line.createdAt]));
}

export async function recoveredAt(orderNumber: string): Promise<Date | null> {
  const line = await prisma.auditLog.findFirst({
    where: { action: RECOVERY_ACTION, target: { startsWith: `${orderNumber} ` } },
    select: { createdAt: true },
  });
  return line?.createdAt ?? null;
}
