import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

interface Limit {
  max: number;
  windowSeconds: number;
}

const MINUTE = 60;
const HOUR = 60 * MINUTE;

/**
 * Every limit in one place. They are set to stop a script, not to be noticed by a
 * person: Indian mobile networks put many customers behind one shared address,
 * and staff sometimes place several orders for walk-in customers.
 */
export const LIMITS = {
  // Staff accounts can change prices and see every customer. The per-email figure
  // catches guessing spread over many addresses; a browser that has signed in to
  // that account before skips it (lib/trusted-device.ts).
  staffLoginIp: { max: 30, windowSeconds: 15 * MINUTE },
  staffLoginPair: { max: 10, windowSeconds: 15 * MINUTE },
  staffLoginEmail: { max: 50, windowSeconds: 15 * MINUTE },
  customerLoginIp: { max: 60, windowSeconds: 15 * MINUTE },
  customerLoginPair: { max: 10, windowSeconds: 15 * MINUTE },
  customerLoginEmail: { max: 100, windowSeconds: 15 * MINUTE },
  // One audit line per blocked address per window, so a script that keeps
  // knocking cannot fill the database.
  blockedLogIp: { max: 1, windowSeconds: 15 * MINUTE },
  signupIp: { max: 20, windowSeconds: HOUR },
  // Order numbers are timestamps, so this is what stops them being walked.
  trackIp: { max: 60, windowSeconds: 15 * MINUTE },
  orderIp: { max: 60, windowSeconds: HOUR },
  // Cash on delivery costs nothing to place and a real parcel to honour, and each
  // one emails the owner, so it is held tighter than paying online.
  codIp: { max: 20, windowSeconds: HOUR },
  codPhone: { max: 10, windowSeconds: 24 * HOUR },
  reviewCustomer: { max: 30, windowSeconds: HOUR },
  photoCustomer: { max: 40, windowSeconds: HOUR },
  photoIp: { max: 60, windowSeconds: HOUR },
  // Not about abuse: the orders page asks Razorpay by itself, and once every few
  // minutes is plenty however often it is opened.
  autoPaymentCheck: { max: 1, windowSeconds: 5 * MINUTE },
} satisfies Record<string, Limit>;

export type LimitName = keyof typeof LIMITS;
export type LimitCheck = [LimitName, string];

function keyFor(name: LimitName, who: string): string {
  return createHash("sha256").update(`${name}:${who.toLowerCase()}`).digest("hex");
}

/** Counts one attempt. Returns the seconds to wait if that put it over, else 0. */
async function hit(name: LimitName, who: string): Promise<number> {
  const { max, windowSeconds } = LIMITS[name];
  const key = keyFor(name, who);
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowSeconds * 1000);

  // One statement, so two requests arriving together cannot both read the old
  // count and slip through. The values are bound parameters, not spliced text.
  const [row] = await prisma.$queryRaw<{ count: number; wait: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, ${resetAt.toISOString()}::timestamp)
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${now.toISOString()}::timestamp
                     THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${now.toISOString()}::timestamp
                       THEN ${resetAt.toISOString()}::timestamp ELSE "RateLimit"."resetAt" END
    RETURNING "count",
      CEIL(EXTRACT(EPOCH FROM ("resetAt" - ${now.toISOString()}::timestamp)))::int AS "wait"
  `;

  // Now and then, clear out counters nobody needs any more.
  if (Math.random() < 0.01) {
    await prisma.rateLimit.deleteMany({ where: { resetAt: { lt: now } } });
  }

  return row.count > max ? Math.max(1, row.wait) : 0;
}

/**
 * Counts an attempt against each limit in turn, and returns the 429 to send as
 * soon as one is exceeded (null when the request may go ahead). Stopping at the
 * first means an already-blocked address stops adding to the shared counters.
 *
 * If the counter itself fails, the request is allowed and the fault logged: a
 * problem with this table must never be what stops the shop taking orders.
 */
export async function rateLimit(...checks: LimitCheck[]): Promise<NextResponse | null> {
  try {
    for (const [name, who] of checks) {
      const wait = await hit(name, who);
      if (wait > 0) {
        const minutes = Math.ceil(wait / 60);
        return NextResponse.json(
          {
            error: `Too many attempts. Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
          },
          { status: 429, headers: { "Retry-After": String(wait) } },
        );
      }
    }
  } catch (error) {
    console.error("[rate-limit] could not count an attempt", error);
  }
  return null;
}

/** Forgets one counter, so a correct password wipes the earlier mistakes. */
export async function clearRateLimit(name: LimitName, who: string): Promise<void> {
  try {
    await prisma.rateLimit.deleteMany({ where: { key: keyFor(name, who) } });
  } catch (error) {
    console.error("[rate-limit] could not clear a counter", error);
  }
}
