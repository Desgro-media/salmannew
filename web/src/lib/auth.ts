import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "sp_admin_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24 * 7; // 7 days

// What .env.example used to ship. This repository is public, so anyone can read
// it, and a token signed with it could be written by anyone.
const PUBLISHED_SECRET = "generate-a-long-random-string";
const MIN_SECRET_LENGTH = 32;

let warnedAboutSecret = false;

export function getSecretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("SESSION_SECRET environment variable is not set.");
  }

  const published = secret === PUBLISHED_SECRET;
  if ((published || secret.length < MIN_SECRET_LENGTH) && !warnedAboutSecret) {
    warnedAboutSecret = true;
    console.warn(
      `[auth] SESSION_SECRET is weak. Set a random value of at least ${MIN_SECRET_LENGTH} characters.`,
    );
  }

  // A live site still on the example value must not sign with it, but refusing
  // would lock everyone out. Mixing in the database address, which holds a
  // password and is private, keeps sign-in working with a key nobody can guess.
  if (published && process.env.NODE_ENV === "production") {
    return createHash("sha256").update(`${secret}\n${process.env.DATABASE_URL}`).digest();
  }

  return new TextEncoder().encode(secret);
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 12);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/**
 * A short fingerprint of the stored password hash, carried in the session. When
 * the password changes the two stop matching, which signs out every session that
 * was opened with the old one. The hash is salted, so this gives nothing away.
 */
export function passwordStamp(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

export interface AdminSession {
  sub: string; // Admin.id
  email: string;
  role: "ADMIN" | "SUPERADMIN" | "DELIVERY";
  /** passwordStamp() of the account when the session was opened. */
  pv: string;
}

export async function createSessionToken(session: AdminSession): Promise<string> {
  return new SignJWT({ email: session.email, role: session.role, pv: session.pv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DURATION_SECONDS}s`)
    .sign(getSecretKey());
}

/**
 * Checks the token's signature, expiry and shape, and nothing else. It cannot
 * know that the account has since been deleted, so anything that grants access
 * must use resolveStaffSession() in lib/staff-session.ts instead.
 */
export async function verifySessionToken(token: string): Promise<AdminSession | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), { algorithms: ["HS256"] });
    if (
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      typeof payload.pv !== "string" ||
      (payload.role !== "ADMIN" && payload.role !== "SUPERADMIN" && payload.role !== "DELIVERY")
    ) {
      return null;
    }
    return { sub: payload.sub, email: payload.email, role: payload.role, pv: payload.pv };
  } catch {
    return null;
  }
}

export const SESSION_COOKIE_MAX_AGE = SESSION_DURATION_SECONDS;
