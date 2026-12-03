import { NextResponse } from "next/server";
import { loadProductCodeRows, toCsv } from "@/lib/product-code-list";
import { requireStaff } from "@/lib/staff-session";
import { SHOP_TIME_ZONE } from "@/lib/format";

// Access is enforced by proxy.ts, which guards /api/admin/:path* — same as the
// other admin routes.
//
// The product codes as a spreadsheet file. Retired products and sizes are left
// out unless ?retired=1, because they are not for sale and PostBridge has no use
// for them.

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const staff = await requireStaff(request, "admin");
  if (staff instanceof NextResponse) return staff;

  const includeRetired = new URL(request.url).searchParams.get("retired") === "1";
  const rows = await loadProductCodeRows({ includeRetired });
  const day = new Intl.DateTimeFormat("en-CA", { timeZone: SHOP_TIME_ZONE }).format(new Date());

  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="salman-perfumes-product-codes-${day}.csv"`,
      // A list that must be current the moment a product is added.
      "Cache-Control": "no-store",
    },
  });
}
