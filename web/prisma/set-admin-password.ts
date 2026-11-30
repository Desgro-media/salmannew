// Changes the password of one existing staff account, and nothing else. Sessions
// opened with the old password stop working at once.
//
// Use this, not seed.ts: the seed also overwrites the product catalogue.
//
// Every value is given on purpose and .env is not read, so the database being
// changed is always the one you named. In PowerShell, from web/:
//
//   $env:DATABASE_URL="postgresql://..."; $env:ADMIN_EMAIL="you@example.com"
//   $env:ADMIN_NEW_PASSWORD="a long password only you know"
//   npx tsx prisma/set-admin-password.ts
//   Remove-Item Env:DATABASE_URL, Env:ADMIN_NEW_PASSWORD
import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";

const MIN_LENGTH = 12;

async function main() {
  const { DATABASE_URL, ADMIN_EMAIL, ADMIN_NEW_PASSWORD } = process.env;
  if (!DATABASE_URL || !ADMIN_EMAIL || !ADMIN_NEW_PASSWORD) {
    throw new Error("Set DATABASE_URL, ADMIN_EMAIL and ADMIN_NEW_PASSWORD first.");
  }
  if (ADMIN_NEW_PASSWORD.length < MIN_LENGTH || ADMIN_NEW_PASSWORD === "change-me-before-seeding") {
    throw new Error(`Choose your own password of at least ${MIN_LENGTH} characters.`);
  }

  console.log(`Database: ${new URL(DATABASE_URL).host}`);

  // update, not upsert: a mistyped email must fail, not create a second admin.
  const account = await prisma.admin.update({
    where: { email: ADMIN_EMAIL },
    data: { passwordHash: await bcrypt.hash(ADMIN_NEW_PASSWORD, 12) },
    select: { email: true, role: true },
  });
  console.log(`Password changed for ${account.email} (${account.role}).`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
