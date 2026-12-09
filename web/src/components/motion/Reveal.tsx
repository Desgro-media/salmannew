"use client";

import { useCallback, type CSSProperties, type ReactNode } from "react";

// One observer for every Reveal on the page. The homepage alone has dozens, and a
// Framer Motion component for each — its own observer, its own animated values,
// its own JavaScript animation on the main thread — was a real share of the
// startup and scroll cost. Here a block is just an element with an attribute
// switched on; the fade-up itself is a CSS transition (see [data-reveal] in
// globals.css), which the browser runs off the main thread.
//
// The margin is the same as before: a block counts as in view once it is 10% of
// the viewport inside the top or bottom edge, so it is not revealed while only a
// sliver peeks in.
let shared: IntersectionObserver | null = null;

function observer(): IntersectionObserver {
  if (!shared) {
    shared = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-revealed", "");
          // Once only: a block that has appeared stays.
          shared?.unobserve(entry.target);
        }
      },
      { rootMargin: "-10% 0px -10% 0px" },
    );
  }
  return shared;
}

export function Reveal({
  children,
  delay = 0,
  className,
  as: Tag = "div",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "span" | "li";
}) {
  // A stable callback ref, so a parent re-rendering does not tear the
  // observation down and set it up again.
  const attach = useCallback((el: HTMLElement | null) => {
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      // Nothing to wait for with: show it.
      el.setAttribute("data-revealed", "");
      return;
    }
    if (el.hasAttribute("data-revealed")) return;
    const io = observer();
    io.observe(el);
    return () => io.unobserve(el);
  }, []);

  return (
    <Tag
      ref={attach}
      data-reveal=""
      className={className}
      style={delay ? ({ "--reveal-delay": `${delay}s` } as CSSProperties) : undefined}
    >
      {children}
    </Tag>
  );
}
