"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { useCart, cartCount } from "@/lib/store/cart";
import { useWishlist } from "@/lib/store/wishlist";
import { useHasMounted } from "@/lib/use-has-mounted";
import { useAccountSession } from "@/lib/use-account-session";
import {
  LOCKUP_ASPECT,
  LOCKUP_PATH,
  LOCKUP_VIEWBOX,
  WORDMARK_TRANSFORM,
} from "@/components/home/wordmark-path";
import { MenuPanel } from "./MenuPanel";
import { SearchPanel } from "./SearchPanel";

// The few a visitor reaches for most, along the left of the bar. The rest — and
// Contact, Signature Collections, the account and the saved list — are in the
// menu, which MenuPanel owns.
const NAV_LINKS: { href: string; label: string; wideOnly?: boolean }[] = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  // Opens the shop with the type filter already applied — see the ?type= values
  // in lib/shop-filters.
  { href: "/shop?type=BestSellers", label: "Best Sellers" },
  // Opens the shop on its Inspired tab — see ?filter= in lib/shop-filters. Wide
  // screens only: a fifth link does not fit beside the centred logo below about
  // 1200px (it would crowd the logo off-centre), and the menu has it everywhere.
  { href: "/shop?filter=Inspired", label: "Inspired", wideOnly: true },
  { href: "/about", label: "About" },
];

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

// The bar settles into place when the site first loads: the logo first (where
// there is one), then the links and the icons either side of it. Header lives in the layout, so this
// plays once per visit, not on every page change.
function settle(delay: number) {
  return {
    initial: { opacity: 0, y: -10 },
    animate: { opacity: 1, y: 0 },
    transition: { duration: 0.8, ease: EASE_OUT, delay },
  };
}

export function Header() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  // Two search buttons, one per layout, and only one of them is ever on screen.
  const searchPhoneRef = useRef<HTMLButtonElement>(null);
  const searchDesktopRef = useRef<HTMLButtonElement>(null);
  const items = useCart((s) => s.items);
  const toggleCart = useCart((s) => s.toggle);
  const wishlistSlugs = useWishlist((s) => s.slugs);
  const account = useAccountSession();
  const mounted = useHasMounted();
  const count = mounted ? cartCount(items) : 0;
  const wishlistCount = mounted ? wishlistSlugs.length : 0;

  // Lenis drives scroll from rAF, so this fires every frame. Comparing against
  // a ref keeps it a plain read on all but the two frames that cross the
  // threshold, instead of a setState call 60+ times a second.
  const scrolledRef = useRef(false);
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 24;
      if (next === scrolledRef.current) return;
      scrolledRef.current = next;
      setScrolled(next);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Closing a panel hands focus back to the button that opened it, so keyboard
  // users are not dropped at the top of the page.
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuButtonRef.current?.focus();
  }, []);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    // offsetParent is null for the one hidden by the breakpoint.
    const visible = searchDesktopRef.current?.offsetParent
      ? searchDesktopRef.current
      : searchPhoneRef.current;
    visible?.focus();
  }, []);

  return (
    // No backdrop-blur here on purpose: this header is fixed, so a backdrop
    // filter forces the compositor to re-sample and blur the strip behind it
    // on every scrolled frame — at 2x DPR on a Retina display that is the
    // single most expensive thing on the page. At 97% opacity the blur was
    // invisible anyway.
    <header
      className={clsx(
        "fixed inset-x-0 top-0 z-50 transition-colors duration-500",
        scrolled
          ? "bg-paper/97 border-b border-line"
          : "bg-transparent border-b border-transparent",
      )}
    >
      {/* Three equal-weight columns so the logo sits dead centre whatever is
          either side of it, as in the reference. */}
      <div className="container-grid grid h-16 grid-cols-[1fr_auto_1fr] items-center md:h-20">
        <div className="flex items-center justify-self-start">
          <motion.nav
            {...settle(0.2)}
            aria-label="Main"
            className="eyebrow hidden items-center gap-8 md:flex lg:gap-10"
          >
            {NAV_LINKS.map((link) => (
              <Link
                // Keyed by label, not href: more than one entry points at the
                // shop's All chip.
                key={link.label}
                href={link.href}
                className={`relative py-1 transition-colors after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-0 after:bg-ink after:transition-all hover:text-gold-ink hover:after:w-full${
                  link.wideOnly ? " hidden xl:inline" : ""
                }`}
              >
                {link.label}
              </Link>
            ))}
          </motion.nav>

          {/* On a phone the left is where the search goes; the links are in the
              menu. */}
          <motion.button
            {...settle(0.2)}
            ref={searchPhoneRef}
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            aria-haspopup="dialog"
            className="flex items-center md:hidden"
          >
            <SearchIcon />
          </motion.button>
        </div>

        {/* The middle slot. On the homepage, while its hero is at the top, the
            hero puts the perfume's name here instead of the logo (the hero draws
            it, in its own font, over this empty slot), so the logo steps aside.
            It is back on every other page and as soon as the homepage is
            scrolled, when the bar turns solid and the name has gone. */}
        <div className="flex justify-center">
          <AnimatePresence>
            {(pathname !== "/" || scrolled) && (
              <motion.div
                key="logo"
                {...settle(0.05)}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
              >
                <Link
                  href="/"
                  className="relative inline-flex shrink-0 items-center"
                  aria-label="Salman Perfumes — home"
                >
                  {/* The lockup's own outlines rather than SALMAN / PERFUMES set in
                      the UI sans. One path for both lines, because nothing here
                      animates per letter — the hero is the only place that needs
                      them apart. */}
                  <span
                    className="relative block h-6 shrink-0 text-ink md:h-7"
                    style={{ aspectRatio: LOCKUP_ASPECT }}
                  >
                    <svg
                      viewBox={LOCKUP_VIEWBOX}
                      className="h-full w-full"
                      aria-hidden
                      focusable="false"
                    >
                      <path
                        transform={WORDMARK_TRANSFORM}
                        fillRule="evenodd"
                        fill="currentColor"
                        d={LOCKUP_PATH}
                      />
                    </svg>
                  </span>
                </Link>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <motion.div
          {...settle(0.3)}
          className="flex items-center gap-5 justify-self-end md:gap-6"
        >
          <button
            ref={searchDesktopRef}
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            aria-haspopup="dialog"
            className="hidden items-center md:flex"
          >
            <SearchIcon />
          </button>

          <Link
            href="/wishlist"
            className="relative hidden items-center md:flex"
            aria-label="Open wishlist"
          >
            <HeartIcon />
            <AnimatePresence>
              {wishlistCount > 0 && (
                <motion.span
                  key={wishlistCount}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  className="absolute -right-2.5 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-paper"
                >
                  {wishlistCount}
                </motion.span>
              )}
            </AnimatePresence>
          </Link>

          <button
            onClick={toggleCart}
            className="relative flex items-center"
            aria-label="Open cart"
          >
            <BagIcon />
            <AnimatePresence>
              {count > 0 && (
                <motion.span
                  key={count}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                  className="absolute -right-2.5 -top-2 flex h-4 w-4 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-paper"
                >
                  {count}
                </motion.span>
              )}
            </AnimatePresence>
          </button>

          <button
            ref={menuButtonRef}
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="flex items-center"
          >
            <MenuIcon />
          </button>
        </motion.div>
      </div>

      <SearchPanel open={searchOpen} onClose={closeSearch} />
      <MenuPanel
        open={menuOpen}
        onClose={closeMenu}
        account={account}
        wishlistCount={wishlistCount}
      />
    </header>
  );
}

function SearchIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="10.75" cy="10.75" r="6.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="m15.5 15.5 4.75 4.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

// Three lines with the middle one short and pulled to the right — the mark the
// reference uses for its menu, rather than three even bars.
function MenuIcon() {
  return (
    <svg width="22" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 7h18M10 12h11M3 17h18"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

function HeartIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 8h12l-1 12.5a1 1 0 0 1-1 .9H8a1 1 0 0 1-1-.9L6 8Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M9 8V6a3 3 0 0 1 6 0v2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
