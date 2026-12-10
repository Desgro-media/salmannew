import type { Product } from "./types";
import { categoryLabel, comparePriority, productKind } from "./shop-filters";

// The homepage hero shows one of the single perfumes, a different one each time
// the page is loaded. Each needs a background-removed bottle shot cropped to the
// bottle itself, which is not something a product record can promise — admin
// uploads are ordinary photos — so the shots are a fixed set, made by
// scripts/build_hero_bottles.py into public/hero/bottles/<slug>.webp, and this
// lists them with their pixel sizes.
//
// A perfume with no entry here is simply never shown; nothing breaks. After
// adding a product, re-run the script and add its line.
const HERO_BOTTLES: Record<string, { width: number; height: number }> = {
  akhdar: { width: 924, height: 1700 },
  blue: { width: 1000, height: 1686 },
  imperial: { width: 927, height: 1700 },
  kiano: { width: 995, height: 1700 },
  latheer: { width: 559, height: 1700 },
  lather: { width: 1000, height: 1698 },
  love: { width: 875, height: 1700 },
  orchid: { width: 957, height: 1700 },
  oud: { width: 936, height: 1700 },
  "oud-lavender": { width: 1000, height: 1612 },
  "prive-black": { width: 595, height: 1700 },
  "prive-green": { width: 594, height: 1700 },
  "prive-oud": { width: 615, height: 1700 },
  "prive-red": { width: 602, height: 1700 },
  "prive-white": { width: 619, height: 1700 },
  "prive-yellow": { width: 605, height: 1700 },
  sweet: { width: 910, height: 1700 },
};

/** Everything the hero shows for one perfume. Plain data, so it can cross to the client. */
export interface HeroSlide {
  slug: string;
  name: string;
  /** the scent family, as shown to customers ("Woody", "Privé") */
  family: string;
  concentration: string;
  tagline: string;
  description: string;
  image: { src: string; width: number; height: number };
}

/**
 * The slides, in the order successive page loads show them.
 *
 * Only perfumes, the house's own and the inspired range: gift sets, bakhoor and
 * body lotion are other kinds of product and are left out by productKind, the
 * same rule the shop's tabs use, so it follows whatever the admin sets rather
 * than a list kept here. Products the owner has given a priority go first, in
 * that order; then best sellers —
 * they are the ones the shop owner flags as the face of the range, and the
 * first slide is the one a first-time visitor sees — then the rest in
 * catalogue order.
 */
export function getHeroSlides(products: Product[]): HeroSlide[] {
  const slides = products
    .filter((product) => {
      const kind = productKind(product);
      return (kind === "perfume" || kind === "inspired") && product.slug in HERO_BOTTLES;
    })
    .map((product, order) => ({ product, order }))
    .sort(
      (a, b) =>
        comparePriority(a.product, b.product) ||
        Number(b.product.bestseller === true) - Number(a.product.bestseller === true) ||
        a.order - b.order,
    );

  return slides.map(({ product }) => {
    const { width, height } = HERO_BOTTLES[product.slug];
    return {
      slug: product.slug,
      name: product.name,
      family: categoryLabel(product.category),
      concentration: product.concentration,
      tagline: product.tagline,
      description: product.description,
      image: { src: `/hero/bottles/${product.slug}.webp`, width, height },
    };
  });
}
