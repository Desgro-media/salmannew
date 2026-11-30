import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { getSecretKey } from "@/lib/auth";

// Remembers a browser that has signed in to a staff account before. The limit on
// attempts against one email, from any address, exists to slow down guessing; but
// without this, anyone who knows the owner's email could keep the owner locked
// out just by failing on purpose. A remembered browser skips that one limit and
// is still held to the per-address ones. This grants no access: the password is
// asked for as before.

const COOKIE_NAME = "sp_staff_device";
const AUDIENCE = "staff-device";
const MAX_AGE_SECONDS = 60 * 60 * 24 * 180;

export async function rememberDevice(email: string): Promise<void> {
  const token = await new SignJWT({ email: email.toLowerCase() })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUDIENCE)
    .setExpirationTime(`${MAX_AGE_SECONDS}s`)
    .sign(getSecretKey());

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function isRememberedDevice(email: string): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      audience: AUDIENCE,
    });
    return payload.email === email.toLowerCase();
  } catch {
    return false;
  }
}
