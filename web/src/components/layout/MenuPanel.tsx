"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLenis } from "lenis/react";

// Every page of the shop, in one list. The header's own row carries only the
// handful a visitor reaches for most; this is the whole map, so nothing is a
// hunt. Both Best Sellers and Signature Collections open the shop with the type
// filter already applied — see the ?type= values in lib/shop-filters. Inspired
// opens it on that tab, through ?filter=.
const MENU_LINKS = [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop" },
  { href: "/shop?type=BestSellers", label: "Best Sellers" },
  { href: "/shop?type=Signature", label: "Signature Collections" },
  { href: "/shop?filter=Inspired", label: "Inspired" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

interface Props {
  open: boolean;
  onClose: () => void;
  /** undefined while the session is still loading, null when logged out */
  account: { fullName: string } | null | undefined;
  wishlistCount: number;
}

export function MenuPanel({ open, onClose, account, wishlistCount }: Props) {
  const lenis = useLenis();

  // The page behind stays put while the menu is open.
  useEffect(() => {
    if (!open) return;
    lenis?.stop();
    return () => lenis?.start();
  }, [open, lenis]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const secondary = [
    {
      href: account ? "/account" : "/account/login",
      label: account ? `Hi, ${account.fullName.split(" ")[0]}` : "Login / Sign Up",
    },
    { href: "/wishlist", label: wishlistCount > 0 ? `Saved (${wishlistCount})` : "Saved" },
    { href: "/track", label: "Track Your Order" },
  ];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="fixed inset-0 z-[60] bg-ink/50"
            onClick={onClose}
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="fixed right-0 top-0 z-[70] flex h-full w-full max-w-md flex-col bg-paper shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-5">
              <h2 className="eyebrow">Menu</h2>
              <button
                onClick={onClose}
                aria-label="Close menu"
                className="text-2xl leading-none"
              >
                &times;
              </button>
            </div>

            <nav data-lenis-prevent className="flex flex-1 flex-col overflow-y-auto px-6 py-8">
              <ul>
                {MENU_LINKS.map((link, i) => (
                  <motion.li
                    key={link.label}
                    initial={{ opacity: 0, y: 18 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.6,
                      ease: [0.16, 1, 0.3, 1],
                      delay: 0.15 + i * 0.06,
                    }}
                    className="border-b border-line/70"
                  >
                    <Link
                      href={link.href}
                      onClick={onClose}
                      className="group flex items-baseline gap-4 py-4 text-3xl font-medium tracking-tight transition-colors hover:text-gold-ink"
                    >
                      <span className="eyebrow w-6 text-ink/40">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="transition-transform duration-300 group-hover:translate-x-1">
                        {link.label}
                      </span>
                    </Link>
                  </motion.li>
                ))}
              </ul>

              <motion.ul
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.55 }}
                className="mt-10 flex flex-col gap-4"
              >
                {secondary.map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      onClick={onClose}
                      className="eyebrow transition-colors hover:text-gold-ink"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </motion.ul>
            </nav>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
