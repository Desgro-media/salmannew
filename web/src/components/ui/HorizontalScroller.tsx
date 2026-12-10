"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { clsx } from "clsx";

// Spreading cards across the row with justify-center / -end / -around / -evenly
// looks right until there are more cards than fit. A flex row that overflows then
// pushes the extra off BOTH ends, and the start of a scroller can't be scrolled to,
// so the first card is cut off for good (and the ← button never appears, because
// the row is already "at the left"). Pass `centered` instead: it centres the cards
// only while they all fit.
const UNSAFE_JUSTIFY = /(^|[\s:])justify-(center|end|around|evenly)\b/;

export function HorizontalScroller({
  children,
  className,
  centered = false,
}: {
  children: ReactNode;
  className?: string;
  /** centre the cards on wider screens while they all fit; a row that overflows starts at the left */
  centered?: boolean;
}) {
  if (process.env.NODE_ENV !== "production" && className && UNSAFE_JUSTIFY.test(className)) {
    console.error(
      `HorizontalScroller: "${className}" would cut off the first card once the row overflows. Use the \`centered\` prop instead.`,
    );
  }
  const ref = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  function updateScrollState() {
    const el = ref.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }

  useEffect(() => {
    updateScrollState();
    window.addEventListener("resize", updateScrollState);
    return () => window.removeEventListener("resize", updateScrollState);
  }, []);

  function scrollByAmount(direction: 1 | -1) {
    ref.current?.scrollBy({ left: direction * ref.current.clientWidth * 0.85, behavior: "smooth" });
  }

  return (
    <div className="relative">
      {/* Only sideways gestures are left to the row. A plain data-lenis-prevent
          also hands it the up/down wheel, which then fights the smooth scroll
          still in progress: the page freezes and drops input whenever the
          cursor passes over a row. */}
      <div
        ref={ref}
        data-lenis-prevent-horizontal
        onScroll={updateScrollState}
        className={clsx(
          "no-scrollbar flex gap-5 overflow-x-auto overflow-y-hidden pb-4",
          // Auto margins on the first and last card share out the spare room when
          // there is some, and are zero when there isn't (a flex item's auto margin
          // never goes negative), so an overflowing row just starts at the left.
          centered && "sm:[&>:first-child]:ml-auto sm:[&>:last-child]:mr-auto",
          className,
        )}
      >
        {children}
      </div>

      {canScrollLeft && (
        <button
          type="button"
          onClick={() => scrollByAmount(-1)}
          aria-label="Scroll left"
          className="absolute left-0 top-32 z-20 hidden h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-paper text-ink shadow-[0_8px_20px_rgba(19,17,16,0.12)] transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-paper md:flex"
        >
          ←
        </button>
      )}
      {canScrollRight && (
        <button
          type="button"
          onClick={() => scrollByAmount(1)}
          aria-label="Scroll right"
          className="absolute right-0 top-32 z-20 hidden h-11 w-11 translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-paper text-ink shadow-[0_8px_20px_rgba(19,17,16,0.12)] transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-paper md:flex"
        >
          →
        </button>
      )}
    </div>
  );
}
