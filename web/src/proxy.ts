import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { mayEnter, resolveStaffSession, type StaffArea } from "@/lib/staff-session";

const PUBLIC_PATHS = new Set([
  "/admin/login",
  "/api/admin/login",
  "/delivery/login",
  "/api/delivery/login",
  // Signing out only clears the cookie, and has to work for a session that has
  // already been revoked, or the stale cookie could never be got rid of.
  "/api/admin/logout",
  "/api/delivery/logout",
]);

// Two disjoint staff areas share one session cookie/role system, but a
// DELIVERY session must never reach admin-only routes (product/review
// management, other staff accounts) and vice versa. Everything below decides
// which area a path belongs to and which roles may use it.
function areaOf(pathname: string): StaffArea {
  return pathname.startsWith("/delivery") || pathname.startsWith("/api/delivery")
    ? "delivery"
    : "admin";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const area = areaOf(pathname);
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  // If the account cannot be checked, nobody gets in.
  const session = await resolveStaffSession(token).catch((error) => {
    console.error("[proxy] could not check the staff session", error);
    return null;
  });

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL(`/${area}/login`, request.url));
  }

  if (!mayEnter(session, area)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    // Redirect to the area this session's own role belongs to, not the area
    // it just tried to reach — otherwise a DELIVERY session hitting /admin
    // would be sent right back to /admin and loop.
    const ownHome = session.role === "DELIVERY" ? "/delivery" : "/admin";
    return NextResponse.redirect(new URL(ownHome, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*", "/delivery/:path*", "/api/delivery/:path*"],
};
