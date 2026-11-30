import Link from "next/link";
import { LogoutButton } from "@/components/admin/LogoutButton";
import { requireStaffPage } from "@/lib/staff-session";

const NAV_LINKS = [
  { href: "/admin", label: "Products" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/products/new", label: "New Product" },
  { href: "/admin/product-codes", label: "Product Codes" },
  { href: "/admin/reviews", label: "Reviews" },
  { href: "/admin/delivery-boys", label: "Delivery Boys" },
  { href: "/admin/policies", label: "Policies" },
  { href: "/admin/settings", label: "Settings" },
];

export default async function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireStaffPage("admin");

  return (
    <div className="min-h-screen pt-16 md:pt-20">
      <div className="border-b border-line bg-paper">
        {/* Five links and a logout do not fit one phone-width row — that forced
            the whole admin area to ~576px and left every page pannable
            sideways. The bar wraps instead: brand and logout hold the top row,
            the links drop to their own scrollable strip beneath. A strip rather
            than a hamburger, because five destinations do not justify hiding
            them behind a tap. */}
        {/* Phones: a 1fr-auto-1fr grid, so the brand is optically centred on the
            top row no matter how wide the logout button is — centring it with
            margins instead would drift as that button's label changes. Logout
            takes the right cell, the links span a second row. From md up the
            grid switches to the original single flex row and the cell
            assignments below go inert. */}
        <div className="container-grid grid grid-cols-[1fr_auto_1fr] items-center gap-x-3 gap-y-1 py-3 md:flex md:justify-between md:gap-8 md:py-5">
          <Link
            href="/admin"
            // Sits toward the top of its cell rather than centred on the logout
            // button's midline. Achieved by aligning the text within the box
            // instead of nudging the box itself, so the 44px touch target stays
            // where it is.
            className="col-start-2 row-start-1 flex min-h-11 items-start justify-center pt-1.5 text-sm font-black uppercase tracking-[0.14em] md:min-h-0 md:items-center md:pt-0 md:justify-start"
          >
            Admin
          </Link>

          <div className="col-start-3 row-start-1 justify-self-end md:order-last md:justify-self-auto">
            <LogoutButton />
          </div>

          <nav className="col-span-3 row-start-2 w-full md:row-start-auto md:w-auto md:min-w-0 md:flex-1">
            {/* Wraps rather than scrolls sideways: short links fit a couple of
                rows, and every destination stays visible. A scroll strip would
                clip the last one behind an edge nobody thinks to swipe. The
                links only share one row from xl, where all of them fit. */}
            <ul className="flex flex-wrap items-center gap-x-1 gap-y-0 md:gap-x-6 md:gap-y-3 xl:flex-nowrap">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    // min-h-11 gives a 44px touch target on phones; reset from
                    // md up so the desktop bar keeps its original density.
                    className="flex min-h-11 items-center whitespace-nowrap rounded px-2.5 text-xs font-medium uppercase tracking-[0.1em] text-ink-soft transition-colors hover:bg-paper-2 hover:text-ink md:min-h-0 md:px-0 md:hover:bg-transparent"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
      <div className="container-grid py-8 md:py-10">{children}</div>
    </div>
  );
}
