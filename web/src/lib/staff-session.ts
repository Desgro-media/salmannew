import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import {
  SESSION_COOKIE_NAME,
  passwordStamp,
  verifySessionToken,
  type AdminSession,
} from "@/lib/auth";

export type StaffArea = "admin" | "delivery";

/**
 * The one test of whether a staff session still counts: a good token, for an
 * account that still exists, with the same role and the same password it had
 * when the session was opened. So deleting a delivery account, or changing a
 * password, takes effect on the next request and not when the token expires.
 */
export async function resolveStaffSession(token: string | undefined): Promise<AdminSession | null> {
  if (!token) return null;
  const session = await verifySessionToken(token);
  if (!session) return null;

  const account = await prisma.admin.findUnique({
    where: { id: session.sub },
    select: { role: true, passwordHash: true },
  });
  if (!account || account.role !== session.role) return null;
  if (passwordStamp(account.passwordHash) !== session.pv) return null;

  return session;
}

export function mayEnter(session: AdminSession, area: StaffArea): boolean {
  return area === "delivery" ? session.role === "DELIVERY" : session.role !== "DELIVERY";
}

async function currentSession() {
  const cookieStore = await cookies();
  return resolveStaffSession(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

/**
 * Call first in every staff API handler. proxy.ts only reads the token; this is
 * where the account is checked, and it holds even if the proxy is skipped by a
 * mistake in its matcher or a framework bug.
 *
 * Anything other than a read is written to the audit log. Pass `record: false`
 * for a request that only looks something up despite being a POST.
 *
 *   const staff = await requireStaff(request, "admin");
 *   if (staff instanceof NextResponse) return staff;
 */
export async function requireStaff(
  request: Request,
  area: StaffArea,
  { record = true }: { record?: boolean } = {},
): Promise<AdminSession | NextResponse> {
  const session = await currentSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!mayEnter(session, area)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (record && request.method !== "GET") {
    await audit(request, {
      action: request.method,
      actorId: session.sub,
      actorEmail: session.email,
    });
  }

  return session;
}

/**
 * The same check for dashboard pages. Call it first in every page, not only in
 * the layout: a layout does not run again when moving between its pages.
 */
export async function requireStaffPage(area: StaffArea): Promise<AdminSession> {
  const session = await currentSession();
  if (!session || !mayEnter(session, area)) redirect(`/${area}/login`);
  return session;
}
