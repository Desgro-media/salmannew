import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { PLACED_ORDER_FILTER } from "@/lib/payments";
import { OrdersOverview } from "@/components/orders/OrdersOverview";
import { CheckPayments } from "@/components/admin/CheckPayments";
import { UnpaidCheckouts } from "@/components/admin/UnpaidCheckouts";
import { RECONCILE_DAYS } from "@/lib/reconcile";
import { OrderFilters } from "@/components/admin/OrderFilters";
import { matchesFilter, parseOrderFilter, sumOrders } from "@/lib/order-filters";
import { recoveredOrders } from "@/lib/recovered";
import { requireStaffPage } from "@/lib/staff-session";

export const dynamic = "force-dynamic";

/** Enough to find a recent one; abandoned checkouts would otherwise grow without end. */
const UNPAID_SHOWN = 50;
const UNPAID_FILTER: Prisma.OrderWhereInput = { paymentStatus: { in: ["PENDING", "FAILED"] } };

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireStaffPage("admin");

  const params = await searchParams;
  const filter = parseOrderFilter(params);

  const [placed, counts, unpaidCount, unpaid, recovered] = await Promise.all([
    prisma.order.findMany({
      where: PLACED_ORDER_FILTER,
      orderBy: { createdAt: "desc" },
      include: {
        items: { select: { id: true, name: true, sizeLabel: true, quantity: true, price: true } },
      },
    }),
    prisma.order.groupBy({
      by: ["status"],
      where: PLACED_ORDER_FILTER,
      _count: { _all: true },
    }),
    // Listed apart from the queue (see UnpaidCheckouts). A number climbing here
    // is worth noticing — it usually means payments are failing rather than that
    // customers changed their minds.
    prisma.order.count({ where: UNPAID_FILTER }),
    prisma.order.findMany({
      where: UNPAID_FILTER,
      orderBy: { createdAt: "desc" },
      take: UNPAID_SHOWN,
      select: {
        id: true,
        orderNumber: true,
        paymentStatus: true,
        total: true,
        createdAt: true,
        customerFullName: true,
      },
    }),
    recoveredOrders(),
  ]);

  const orders = placed.map((order) => ({ ...order, recovered: recovered.has(order.orderNumber) }));
  const matching = orders.filter((order) => matchesFilter(order, filter));

  return (
    <div>
      <div>
        <h1 className="text-3xl font-black tracking-tight">Orders</h1>
        <p className="mt-1 text-sm text-ink-soft">
          Open an order to move it through packing, shipping and delivery. Each
          change is stamped and shown on the customer&rsquo;s tracking page.
        </p>
      </div>

      <div className="mt-8 space-y-4">
        <CheckPayments days={RECONCILE_DAYS} />
        <UnpaidCheckouts rows={unpaid} total={unpaidCount} open={params.unpaid === "1"} />
      </div>

      <div className="mt-8">
        <OrdersOverview
          orders={orders}
          counts={counts}
          basePath="/admin/orders"
          filters={{
            current: filter,
            matching,
            panel: <OrderFilters filter={filter} sums={sumOrders(matching)} />,
          }}
        />
      </div>
    </div>
  );
}
