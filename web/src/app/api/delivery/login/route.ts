import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  createSessionToken,
  passwordStamp,
  verifyPassword,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_MAX_AGE,
} from "@/lib/auth";
import { audit } from "@/lib/audit";
import { clearRateLimit, rateLimit, type LimitCheck } from "@/lib/rate-limit";
import { isRememberedDevice, rememberDevice } from "@/lib/trusted-device";
import { requestIp } from "@/lib/request-ip";

const loginSchema = z.object({
  email: z.string().trim().max(254).email(),
  password: z.string().min(1).max(4096),
});

export async function POST(request: Request) {
  const json = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(json);

  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  const { email, password } = parsed.data;

  // Before the password is looked at, so a blocked guesser learns nothing.
  const ip = requestIp(request);
  const pair = `${ip}|${email}`;
  const checks: LimitCheck[] = [
    ["staffLoginIp", ip],
    ["staffLoginPair", pair],
  ];
  if (!(await isRememberedDevice(email))) checks.push(["staffLoginEmail", email]);
  const limited = await rateLimit(...checks);
  if (limited) {
    if (!(await rateLimit(["blockedLogIp", ip]))) {
      await audit(request, { action: "login.blocked", actorEmail: email });
    }
    return limited;
  }

  const admin = await prisma.admin.findUnique({ where: { email } });

  // This portal is delivery-only — an ADMIN/SUPERADMIN account authenticating
  // here would otherwise get a valid DELIVERY-shaped session for the wrong
  // person, since role isn't part of the login credentials themselves.
  if (
    !admin ||
    admin.role !== "DELIVERY" ||
    !(await verifyPassword(password, admin.passwordHash))
  ) {
    await audit(request, { action: "login.failed", actorEmail: email });
    return NextResponse.json({ error: "Invalid credentials." }, { status: 401 });
  }

  await clearRateLimit("staffLoginPair", pair);
  await audit(request, { action: "login.ok", actorId: admin.id, actorEmail: admin.email });

  let token: string;
  try {
    token = await createSessionToken({
      sub: admin.id,
      email: admin.email,
      role: admin.role,
      pv: passwordStamp(admin.passwordHash),
    });
  } catch (err) {
    console.error("Failed to create delivery session token:", err);
    return NextResponse.json(
      { error: "Server misconfiguration — session signing failed." },
      { status: 500 },
    );
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_COOKIE_MAX_AGE,
  });

  await rememberDevice(admin.email);

  return NextResponse.json({ email: admin.email, role: admin.role });
}
