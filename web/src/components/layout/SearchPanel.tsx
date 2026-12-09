"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLenis } from "lenis/react";
import { formatPrice } from "@/lib/format";

interface SearchResult {
  slug: string;
  name: string;
  type: string;
  tagline: string;
  image: string;
  from: number | null;
}

// Wait this long after the last keystroke before asking, so typing a word is one
// request, not one per letter.
const TYPING_PAUSE_MS = 180;

export function SearchPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const lenis = useLenis();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [popular, setPopular] = useState(true);
  const [failed, setFailed] = useState(false);
  // The answer on screen belongs to this query. Until it matches what is typed,
  // "no results" would be a claim about the previous text.
  const [answered, setAnswered] = useState<string | null>(null);

  // The page behind stays put while the panel is open.
  useEffect(() => {
    if (!open) return;
    lenis?.stop();
    return () => lenis?.start();
  }, [open, lenis]);

  // Every way out — Escape, the backdrop, the ×, picking a result — goes
  // through here, so the box is always empty the next time it opens.
  const close = useCallback(() => {
    setQuery("");
    setAnswered(null);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(
      async () => {
        try {
          const res = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, {
            signal: controller.signal,
          });
          if (!res.ok) throw new Error(String(res.status));
          const data: { popular: boolean; results: SearchResult[] } = await res.json();
          setResults(data.results);
          setPopular(data.popular);
          setFailed(false);
          setAnswered(query.trim());
        } catch (error) {
          if ((error as Error).name !== "AbortError") setFailed(true);
        }
      },
      // The first look, with nothing typed, is not waiting on anyone's typing.
      query === "" ? 0 : TYPING_PAUSE_MS,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Enter goes to the best match; with nothing matching, to the whole shop.
    const first = answered === query.trim() ? results[0] : undefined;
    close();
    router.push(first ? `/product/${first.slug}` : "/shop");
  }

  const searching = query.trim() !== "" && answered !== query.trim();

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
            onClick={close}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Search the collection"
            initial={{ y: "-100%" }}
            animate={{ y: 0 }}
            exit={{ y: "-100%" }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-x-0 top-0 z-[70] bg-paper shadow-2xl"
          >
            <div className="container-grid pb-8 pt-5 md:pb-10 md:pt-7">
              <form onSubmit={submit} className="flex items-center gap-4 border-b border-ink pb-3">
                <SearchIcon />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  // type="text", not "search": the latter draws the browser's own clear
                  // button beside ours. inputMode keeps the search key on a phone.
                  type="text"
                  inputMode="search"
                  enterKeyHint="search"
                  placeholder="Search a scent, a note, a name…"
                  aria-label="Search"
                  autoComplete="off"
                  maxLength={60}
                  className="min-w-0 flex-1 bg-transparent text-xl outline-none placeholder:text-ink/40 md:text-3xl"
                />
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close search"
                  className="text-2xl leading-none"
                >
                  &times;
                </button>
              </form>

              <div data-lenis-prevent className="mt-6 max-h-[60vh] overflow-y-auto overscroll-contain">
                <p className="eyebrow mb-3 text-ink/55">
                  {failed
                    ? "Search is unavailable"
                    : popular && !searching
                      ? "Best sellers"
                      : searching
                        ? "Searching…"
                        : `${results.length} ${results.length === 1 ? "result" : "results"}`}
                </p>

                {failed ? (
                  <p className="py-6 text-sm text-ink-soft">
                    Something went wrong. Try again in a moment, or{" "}
                    <Link href="/shop" onClick={close} className="underline underline-offset-4">
                      browse the whole shop
                    </Link>
                    .
                  </p>
                ) : !searching && results.length === 0 ? (
                  <p className="py-6 text-sm text-ink-soft">
                    Nothing matches “{query.trim()}”. Try a note, like oud or rose.{" "}
                    <Link href="/shop" onClick={close} className="underline underline-offset-4">
                      Browse the whole shop
                    </Link>
                  </p>
                ) : (
                  <ul className="grid gap-x-10 md:grid-cols-2 lg:grid-cols-3">
                    {results.map((result) => (
                      <li key={result.slug} className="border-b border-line">
                        <Link
                          href={`/product/${result.slug}`}
                          onClick={close}
                          className="group flex items-center gap-4 py-3"
                        >
                          <span className="relative h-16 w-14 shrink-0">
                            {result.image && (
                              <Image
                                src={result.image}
                                alt=""
                                fill
                                sizes="56px"
                                className="object-contain"
                              />
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-base font-medium group-hover:text-gold-ink">
                              {result.name}
                            </span>
                            <span className="block truncate text-xs text-ink/60">
                              {result.type} · {result.tagline}
                            </span>
                          </span>
                          {result.from !== null && (
                            <span className="shrink-0 text-sm text-ink/70">
                              {formatPrice(result.from)}
                            </span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

function SearchIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden className="shrink-0">
      <circle cx="10.75" cy="10.75" r="6.25" stroke="currentColor" strokeWidth="1.5" />
      <path d="m15.5 15.5 4.75 4.75" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
