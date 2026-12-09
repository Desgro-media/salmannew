import { NextResponse } from "next/server";
import { getProductsNewestFirst } from "@/lib/products";
import { productFromPrice, productTypeLabel } from "@/lib/shop-filters";
import { cutoutSrc } from "@/lib/product-image";
import type { Product } from "@/lib/types";

// What the header's search box asks as you type. It searches the live catalogue
// (what the shop lists: not archived, not switched off) rather than a copy kept
// in the browser, so a product the admin adds, renames or takes off is reflected
// within the minute the rest of the storefront is.
//
// With nothing typed it returns the best sellers, so opening the box is never an
// empty panel.

const MAX_RESULTS = 6;
const MAX_QUERY_LENGTH = 60;

// Where in the product the words are looked for, best match first. A name hit
// outranks a hit buried in the description, so typing "oud" puts Oud ahead of
// everything that merely mentions it.
function fields(product: Product): string[][] {
  return [
    [product.name, product.fullName, product.slug.replace(/-/g, " ")],
    [product.category, productTypeLabel(product), product.tagline],
    [...product.notes.top, ...product.notes.heart, ...product.notes.base],
    [product.description],
  ];
}

/** 0 = best. null = does not match every word typed. */
function rank(product: Product, words: string[]): number | null {
  const tiers = fields(product).map((group) => group.join(" ").toLowerCase());
  let worst = 0;
  let best = Infinity;
  for (const word of words) {
    const tier = tiers.findIndex((text) => text.includes(word));
    if (tier === -1) return null;
    worst = Math.max(worst, tier);
    best = Math.min(best, tier);
  }
  // A name that starts with what was typed is the closest thing to an exact hit.
  const startsWithName = product.name.toLowerCase().startsWith(words[0]) ? -1 : 0;
  return worst * 10 + best + startsWithName;
}

export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get("q") ?? "";
  const query = raw.trim().toLowerCase().slice(0, MAX_QUERY_LENGTH);
  const products = await getProductsNewestFirst();

  let matches: Product[];
  if (!query) {
    const popular = products.filter((product) => product.bestseller);
    matches = (popular.length > 0 ? popular : products).slice(0, MAX_RESULTS);
  } else {
    const words = query.split(/\s+/).filter(Boolean);
    matches = products
      .map((product) => ({ product, score: rank(product, words) }))
      .filter((entry): entry is { product: Product; score: number } => entry.score !== null)
      .sort((a, b) => a.score - b.score)
      .slice(0, MAX_RESULTS)
      .map((entry) => entry.product);
  }

  return NextResponse.json(
    {
      popular: !query,
      results: matches.map((product) => ({
        slug: product.slug,
        name: product.name,
        type: productTypeLabel(product),
        tagline: product.tagline,
        image: cutoutSrc(product.images[0] ?? ""),
        from: product.sizes.length > 0 ? productFromPrice(product) : null,
      })),
    },
    // The catalogue only changes when an admin edits it, so a shared copy for a
    // minute is as fresh as the pages themselves, and typing the same thing twice
    // does not go back to the database.
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
