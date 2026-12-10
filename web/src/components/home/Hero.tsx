"use client";

import Link from "next/link";
import Image, { getImageProps } from "next/image";
import { Playfair_Display } from "next/font/google";
import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import type { HeroSlide } from "@/lib/hero-bottles";

// The high-contrast serif the giant background word and the perfume's name are
// set in. Declared here rather than in the root layout so only the homepage pays
// for the file — next/font scopes a font to the module that imports it, and
// preloads it only for the routes that render that module.
const serif = Playfair_Display({
  subsets: ["latin"],
  weight: "500",
  display: "swap",
});

// Declared once so the image the browser is told to expect and the one that is
// rendered are the same candidate — see preloadSlide.
const BOTTLE_SIZES = "(min-width: 1024px) 360px, (min-width: 640px) 300px, 220px";

const WORD = ["S", "A", "L", "M", "A", "N"];

// Which perfume the last page load showed, so the next load can show the one
// after it.
const LAST_SLIDE_KEY = "salman-hero-last-slide";

// How long after the sequence starts it has certainly finished — the last piece
// (the badge) lands at 2.4s — and the bottle's idle float may begin. Held back so
// the float does not stack on top of the opening.
const SEQUENCE_MS = 3200;

// Chosen once per page load and then held, so going to another page and back
// within the same visit does not change the perfume under the visitor; only a
// reload does. A module variable rather than state because it has to outlive
// the component, which remounts on every return to the homepage.
let slideForThisLoad: number | null = null;

/**
 * The perfume this page load shows: the one after whichever the previous load
 * showed, so reloading walks through the whole range instead of landing on the
 * same one twice in a row. A first-ever visit gets the first slide, which is the
 * lead best seller. Where the browser will not let the page remember (private
 * browsing), the first slide is the answer too.
 */
function chooseSlide(count: number): number {
  if (count < 2) return 0;
  if (slideForThisLoad !== null && slideForThisLoad < count) return slideForThisLoad;
  let next = 0;
  try {
    const raw = window.localStorage.getItem(LAST_SLIDE_KEY);
    const last = raw === null ? NaN : Number(raw);
    if (Number.isInteger(last) && last >= 0) next = (last + 1) % count;
    window.localStorage.setItem(LAST_SLIDE_KEY, String(next));
  } catch {
    // Storage is switched off; the first perfume is a fine answer.
  }
  slideForThisLoad = next;
  return next;
}

// A start time (seconds) for one piece of the opening sequence. The pieces and
// their motion live in globals.css (.hero-rise, .hero-bottle, .hero-fade); this is
// only when each one begins.
function startsAt(seconds: number, extra?: Record<string, string>): CSSProperties {
  return { "--d": `${seconds}s`, ...extra } as CSSProperties;
}

// The tall slim bottles (Privé, Latheer) would look dwarfed beside the squarer
// ones at the same height, so they are drawn taller — not in proportion to the
// difference, which would make them towers, only enough to carry equal weight.
const REFERENCE_RATIO = 0.58;
function sizeFactor(image: { width: number; height: number }): number {
  const ratio = image.width / image.height;
  return Math.min(1.2, Math.max(0.92, Math.pow(REFERENCE_RATIO / ratio, 0.35)));
}

/**
 * Asks the browser for the same image file the slide's <Image> will use, and
 * resolves once it has arrived (or after a few seconds, so a slow connection
 * only costs a delay, never a hero that waits for ever). That is what stops the
 * bottle popping in half-drawn: nothing is shown until its picture is cached.
 */
function preloadSlide(slide: HeroSlide): Promise<void> {
  return new Promise((resolve) => {
    const { props } = getImageProps({
      src: slide.image.src,
      alt: "",
      width: slide.image.width,
      height: slide.image.height,
      sizes: BOTTLE_SIZES,
    });
    const img = document.createElement("img");
    const finish = () => resolve();
    img.onload = finish;
    img.onerror = finish;
    img.sizes = BOTTLE_SIZES;
    if (props.srcSet) img.srcset = props.srcSet;
    img.src = props.src;
    if (img.complete) finish();
    setTimeout(finish, 3000);
  });
}

export function Hero({ slides }: { slides: HeroSlide[] }) {
  const sectionRef = useRef<HTMLElement>(null);
  // Cached on hover instead of read per mousemove: getBoundingClientRect()
  // forces a synchronous layout, and doing that on every pointer event is the
  // one thing in this section that can stall a frame on a slow device.
  const rectRef = useRef<DOMRect | null>(null);
  const reduceMotion = useReducedMotion();

  // The server draws the first slide, because it cannot know which one this
  // visitor is due. Nothing is visible yet when the browser swaps to the right
  // one, so there is no flash: see `phase`.
  const [index, setIndex] = useState(0);
  // Nothing is shown until the page is ready to be shown: the bottle's picture
  // and the serif have both arrived. Starting the sequence earlier means the
  // bottle pops into a half-played animation, or the word draws in a fallback
  // font and then jumps — which is exactly how the old hero "came out of nowhere".
  //   wait — everything hidden, as the server drew it
  //   in   — the opening sequence is playing (CSS, see globals.css)
  //   done — it has finished; the idle float may begin
  const [phase, setPhase] = useState<"wait" | "in" | "done">("wait");
  const ready = phase !== "wait";

  const slide: HeroSlide | undefined = slides[index];

  useEffect(() => {
    let alive = true;
    const chosen = chooseSlide(slides.length);
    const target = slides[chosen];
    const fonts = document.fonts?.ready ?? Promise.resolve();
    const picture = target ? preloadSlide(target) : Promise.resolve();
    const giveUp = new Promise((resolve) => setTimeout(resolve, 2500));
    Promise.race([Promise.all([fonts, picture]), giveUp]).then(() => {
      if (!alive) return;
      setIndex(chosen);
      setPhase("in");
    });
    return () => {
      alive = false;
    };
  }, [slides]);

  useEffect(() => {
    if (phase !== "in") return;
    const timer = setTimeout(() => setPhase("done"), SEQUENCE_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  // The glow and the float never stop, so they are paused whenever the hero is
  // off screen (see data-hero-idle in globals.css). Written straight to the DOM:
  // this is not something the markup needs to re-render for.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      section.toggleAttribute("data-hero-idle", !entry.isIntersecting);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end start"],
  });
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.9]);
  const opacity = useTransform(scrollYProgress, [0, 1], [1, 0.2]);
  const y = useTransform(scrollYProgress, [0, 1], [0, 60]);
  // The name hands its place to the logo as soon as the header turns solid (it
  // does at 24px of scroll), so the two are never both on screen.
  const titleOpacity = useTransform(scrollYProgress, [0, 0.04], [1, 0]);

  const mvX = useMotionValue(0);
  const mvY = useMotionValue(0);
  const springX = useSpring(mvX, { stiffness: 60, damping: 18, mass: 0.6 });
  const springY = useSpring(mvY, { stiffness: 60, damping: 18, mass: 0.6 });
  // Two depths, moving in opposite directions: the bottle follows the cursor and
  // the word behind it drifts the other way, which is what makes the word read
  // as sitting a long way back rather than printed on the page. The bottle also
  // leans a little further as the cursor moves, around the 10° it rests at.
  const bottleX = useTransform(springX, [-1, 1], [-18, 18]);
  const bottleY = useTransform(springY, [-1, 1], [-12, 12]);
  const bottleLean = useTransform(springX, [-1, 1], [5, 15]);
  const wordX = useTransform(springX, [-1, 1], [14, -14]);
  const wordY = useTransform(springY, [-1, 1], [8, -8]);

  function handleMouseEnter(e: MouseEvent<HTMLElement>) {
    if (reduceMotion) return;
    rectRef.current = e.currentTarget.getBoundingClientRect();
  }

  function handleMouseMove(e: MouseEvent<HTMLElement>) {
    if (reduceMotion) return;
    const rect = rectRef.current ?? e.currentTarget.getBoundingClientRect();
    mvX.set(((e.clientX - rect.left) / rect.width) * 2 - 1);
    mvY.set(((e.clientY - rect.top) / rect.height) * 2 - 1);
  }

  function handleMouseLeave() {
    rectRef.current = null;
    mvX.set(0);
    mvY.set(0);
  }

  return (
    <section
      ref={sectionRef}
      data-hero={phase}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="relative flex min-h-[100svh] flex-col overflow-hidden pt-20 pb-8 md:pt-24 md:pb-10"
    >
      {/* The perfume's name, top and centre — where the reference puts its
          brand. It sits in the header's middle slot: the header drops its logo
          there while the hero is at the top of the page (see Header), and this
          fills the same band, the same height as the header's row. It is part
          of the hero rather than the header so it uses the hero's font and
          scrolls away with it. The mask is what lets the name rise into place
          rather than just fade. */}
      <motion.div
        style={{ opacity: titleOpacity }}
        className="pointer-events-none absolute inset-x-0 top-0 z-10 flex h-16 items-center justify-center md:h-20"
      >
        {slide && (
          <div className="overflow-hidden py-1">
            <h2
              style={startsAt(1, { "--rise": "115%", "--dur": "1s" })}
              className={`hero-rise ${serif.className} whitespace-nowrap pl-[0.3em] text-[0.95rem] uppercase leading-tight tracking-[0.3em] text-ink sm:text-base lg:text-[1.2rem]`}
            >
              {slide.name}
            </h2>
          </div>
        )}
      </motion.div>

      {/* The stage. This wrapper is scroll-scaled and faded; will-change keeps it
          on its own composited layer so that is a cheap matrix change on every
          scrolled frame instead of a re-raster of the giant word. */}
      <motion.div
        style={{ scale, opacity, y, willChange: "transform, opacity" }}
        className="relative flex flex-1 items-center justify-center"
      >
        {/* Warm glow behind the bottle — the light the reference throws around its
            flask. First in the stage so the word is painted over it rather than
            washed out by it. A gradient that already fades to transparent, so it
            needs no blur, and it only ever animates opacity, which the
            compositor handles for free. */}
        <div
          aria-hidden
          className="hero-glow pointer-events-none absolute left-1/2 top-1/2 h-[76vh] w-[min(66vh,100vw)] -translate-x-1/2 -translate-y-1/2"
        >
          <div
            className="hero-pulse h-full w-full rounded-full"
            style={{
              background:
                "radial-gradient(closest-side, rgba(255,196,28,0.28), rgba(255,196,28,0) 70%)",
              willChange: "opacity",
            }}
          />
        </div>

        {/* The word behind everything. Real text, so it is also the page's h1,
            but painted as a fade: the gradient is clipped to the letters, dark
            at the cap line and almost gone at the baseline, which is what lets
            the bottle in front of it read as lit and the word as atmosphere.
            Each letter rises out of its own mask in turn. Sized in vw so six
            letters always span about the same share of the width, whatever the
            screen. */}
        <motion.div
          style={{ x: wordX, y: wordY, willChange: "transform" }}
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          <h1
            aria-label="Salman Perfumes — Eau de Parfum"
            className={`${serif.className} flex select-none whitespace-nowrap text-[22vw] leading-none tracking-[0.02em]`}
            // The text box is taller than the caps; nudge so the capitals, not
            // the line box, sit on the stage's centre line.
            style={{ transform: "translateY(-2%)" }}
          >
            {WORD.map((letter, i) => (
              <span key={i} aria-hidden className="block overflow-hidden">
                <span
                  className="hero-rise block bg-clip-text text-transparent"
                  style={{
                    ...startsAt(0.1 + i * 0.08),
                    backgroundImage:
                      "linear-gradient(to bottom, rgba(19,17,16,0.28) 0%, rgba(19,17,16,0.16) 55%, rgba(19,17,16,0.05) 100%)",
                  }}
                >
                  {letter}
                </span>
              </span>
            ))}
          </h1>
        </motion.div>

        {/* The bottle. Layers, each owning one transform with its own lifetime,
            so nothing fights over the property: pointer parallax (L1), the idle
            float (L2), the lean (L3), and inside them the perfume itself, which
            also carries the opening move. The float is CSS on purpose: it never
            stops, so it must not need JavaScript on every frame. */}
        <motion.div
          style={{ x: bottleX, y: bottleY, willChange: "transform" }}
          // Sized off viewport height, not width: the bottle is tall and narrow,
          // so height is what decides whether it clears the header above and the
          // text row below. This box is the same for every perfume; each one is
          // drawn inside it at its own proportions.
          className="relative aspect-[0.62] h-[34vh] max-h-[400px] sm:h-[42vh] sm:max-h-[470px] lg:h-[47vh] lg:max-h-[540px]"
        >
          {/* L2 — idle float (see --animate-hero-float in globals.css). */}
          <div
            style={{ willChange: "transform" }}
            className={`relative h-full w-full motion-reduce:animate-none ${
              phase === "done" ? "animate-hero-float" : ""
            }`}
          >
            {/* L3 — the lean. Rests at 10° like the reference and follows the
                cursor from there. */}
            <motion.div
              style={{ rotate: reduceMotion ? 10 : bottleLean, willChange: "transform" }}
              className="relative flex h-full w-full items-center justify-center"
            >
              {slide && (
                <div
                  className="hero-bottle relative"
                  style={{
                    height: `${sizeFactor(slide.image) * 100}%`,
                    aspectRatio: `${slide.image.width} / ${slide.image.height}`,
                  }}
                >
                  {/* The bottle's soft shadow: a gradient painted once, not a
                      `filter: drop-shadow` on the picture. A filter is a blur the
                      GPU has to run again on every frame the bottle moves — the
                      whole opening, and then the float for as long as the page is
                      open — and on a phone's GPU, at three times the pixel
                      density, that was the heaviest thing in the hero. This is
                      cheap because it never changes: it travels with the bottle
                      as a layer. Offset downward like the light is from above. */}
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -inset-x-[20%] -bottom-[24%] top-[30%]"
                    style={{
                      background:
                        "radial-gradient(closest-side, rgba(19,17,16,0.36), rgba(19,17,16,0.2) 50%, rgba(19,17,16,0.07) 80%, rgba(19,17,16,0) 100%)",
                    }}
                  />
                  {/* Clicking the bottle opens its page. Not clickable until it is
                      visible, so an invisible bottle never catches a click. */}
                  <Link
                    href={`/product/${slide.slug}`}
                    aria-label={`View ${slide.name}`}
                    className={`group relative block h-full w-full ${ready ? "" : "pointer-events-none"}`}
                  >
                    <Image
                      src={slide.image.src}
                      alt={`${slide.name} by Salman Perfumes`}
                      width={slide.image.width}
                      height={slide.image.height}
                      priority
                      sizes={BOTTLE_SIZES}
                      className="h-full w-full select-none transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                      draggable={false}
                    />
                  </Link>
                </div>
              )}
            </motion.div>
          </div>
        </motion.div>
      </motion.div>

      {/* bottom row. The left block's height is reserved for the longest
          description, so the perfume that happens to be showing never changes
          how tall the page is. */}
      <div className="container-grid relative z-10 flex items-end justify-between gap-4 sm:gap-6">
        <div className="flex min-h-[9.25rem] max-w-[14rem] flex-col justify-end sm:min-h-[11.5rem] sm:max-w-[24rem]">
          {slide && (
            <div className="hero-fade" style={startsAt(1.3)}>
              <p className="line-clamp-4 text-pretty text-[12.5px] leading-[1.65] text-ink/65 sm:line-clamp-5 sm:text-sm">
                <span className="font-medium text-ink">{slide.name} by Salman Perfumes</span> –{" "}
                {/* The short line on a phone, where the full description would
                    run to eight lines in a column this narrow. */}
                <span className="sm:hidden">{slide.tagline}</span>
                <span className="hidden sm:inline">{slide.description}</span>
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
                <Link
                  href={`/product/${slide.slug}`}
                  className="group inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink hover:text-gold-ink"
                >
                  Shop Now
                  <span className="transition-transform duration-300 group-hover:translate-x-1">
                    →
                  </span>
                </Link>
                {/* The way into the Inspired range from the front page. Always
                    there, whichever perfume is showing; shorter on a phone, where
                    the column is narrow. */}
                <Link
                  href="/shop?filter=Inspired"
                  className="group inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink/65 hover:text-gold-ink"
                >
                  <span className="sm:hidden">Inspired</span>
                  <span className="hidden sm:inline">Shop Inspired</span>
                  <span className="transition-transform duration-300 group-hover:translate-x-1">
                    →
                  </span>
                </Link>
              </div>
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-3 whitespace-nowrap text-right">
          {/* Where the reference has its avatar: the gold mark on the brand's
              black, in a ring. */}
          <span
            aria-hidden
            style={startsAt(1.6)}
            className="hero-fade flex h-11 w-11 items-center justify-center rounded-full bg-ink ring-1 ring-line ring-offset-2 ring-offset-paper sm:h-12 sm:w-12"
          >
            {/* Drawn about 15px wide, so ask for a file that size. Without `sizes`
                Next assumes it fills the viewport and serves the 1920px-wide
                original, which the browser then has to decode in full. */}
            <Image
              src="/logo/mark-gold-transparent.png"
              alt=""
              width={1406}
              height={2628}
              sizes="32px"
              className="h-[58%] w-auto"
            />
          </span>
          <div className="min-h-[2.6rem]">
            {slide && (
              <div className="hero-fade" style={startsAt(1.45)}>
                <p className="text-[12.5px] font-medium text-ink sm:text-sm">{slide.family}</p>
                <p className="text-[12.5px] text-ink/65 sm:text-sm">{slide.concentration}</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
