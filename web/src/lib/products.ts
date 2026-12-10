import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import type { Product } from "./types";
import { parseSetItems } from "./set-items";
import { INSPIRED_CATEGORY, NON_PERFUME_CATEGORIES, productFromPrice } from "./shop-filters";

// Archived sizes are withheld from every storefront read: a retired size still
// has to exist for the orders that reference it, but must not be offered for
// sale or priced on a card.
const productWithSizes = Prisma.validator<Prisma.ProductDefaultArgs>()({
  include: { sizes: { where: { isArchived: false }, orderBy: { volumeMl: "asc" } } },
});

// What the shop lists: not archived, and not switched off in the admin. The
// product page itself still loads a switched-off product (by slug, below) so a
// shared link shows "out of stock" rather than a 404.
const LISTED = { isArchived: false, isActive: true } satisfies Prisma.ProductWhereInput;

type ProductRow = Prisma.ProductGetPayload<typeof productWithSizes>;

function toProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    fullName: row.fullName,
    tagline: row.tagline,
    category: row.category,
    description: row.description,
    story: row.story,
    notes: {
      top: row.notesTop,
      heart: row.notesHeart,
      base: row.notesBase,
    },
    concentration: row.concentration,
    accent: row.accent,
    images: row.images,
    sizes: row.sizes.map((size) => ({
      id: size.id,
      label: size.label,
      volumeMl: size.volumeMl,
      sku: size.sku,
      price: size.price,
      compareAtPrice: size.compareAtPrice ?? undefined,
      image: size.image,
      thumb: size.thumb,
    })),
    bestseller: row.bestseller,
    signature: row.signature,
    isNew: row.isNew,
    priority: row.priority,
    isSet: row.isSet,
    setItems: row.isSet ? parseSetItems(row.setItems) : [],
    available: row.isActive,
    versionGroup: row.versionGroup ?? undefined,
    versionLabel: row.versionLabel ?? undefined,
  };
}

export async function getAllProducts(): Promise<Product[]> {
  const rows = await prisma.product.findMany({
    where: LISTED,
    include: productWithSizes.include,
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toProduct);
}

// The homepage rows and the shop grid lead with whatever was added last, so a
// new scent shows up at the front instead of past the scroll. getAllProducts
// stays oldest-first for everything else — the footer and about page lean on
// that order. id breaks ties: cuids sort by creation time,
// and rows seeded in one batch can share a createdAt.
export async function getProductsNewestFirst(): Promise<Product[]> {
  const rows = await prisma.product.findMany({
    where: LISTED,
    include: productWithSizes.include,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return rows.map(toProduct);
}

// How many of the latest scents count as "new arrivals". One number shared by
// the homepage row and the shop's New Arrivals filter, so the two always agree.
export const NEW_ARRIVALS_COUNT = 8;

// New arrivals are the latest NEW_ARRIVALS_COUNT scents by when they were added,
// with the owner's prioritised products placed in front of them. A prioritised
// product is always in the row, however old it is, and takes the first slots
// (1 before 2 before 3, equal numbers newest first); the rest of the row is the
// newest of everything else. The total stays NEW_ARRIVALS_COUNT, so the row and
// the shop's New Arrivals filter, which both read this, always agree.
export async function getNewArrivals(): Promise<Product[]> {
  const [pinnedRows, latestRows] = await Promise.all([
    prisma.product.findMany({
      where: { ...LISTED, priority: { not: null } },
      include: productWithSizes.include,
      orderBy: [{ priority: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      take: NEW_ARRIVALS_COUNT,
    }),
    prisma.product.findMany({
      where: LISTED,
      include: productWithSizes.include,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: NEW_ARRIVALS_COUNT,
    }),
  ]);

  const pinnedIds = new Set(pinnedRows.map((row) => row.id));
  return [...pinnedRows, ...latestRows.filter((row) => !pinnedIds.has(row.id))]
    .slice(0, NEW_ARRIVALS_COUNT)
    .map(toProduct);
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  const row = await prisma.product.findUnique({
    where: { slug },
    include: productWithSizes.include,
  });
  return row ? toProduct(row) : undefined;
}

/** One button on the version picker: a product, and whether it's the page being viewed. */
export interface ProductVersion {
  slug: string;
  label: string;
  /** the cheapest option's price, or null if it has none to show */
  from: number | null;
  current: boolean;
}

// The other versions of a product (the 5-perfume combo's 3-perfume sibling), plus
// the product itself so the picker can show where you are. Empty when there is
// nothing to choose between. Siblings the shop doesn't list (archived, or switched
// off) are left out, so a visitor is never offered a page that can't be bought from.
// Cheapest first, which puts a smaller pack before a bigger one.
export async function getProductVersions(current: Product): Promise<ProductVersion[]> {
  if (!current.versionGroup) return [];

  const rows = await prisma.product.findMany({
    where: { ...LISTED, versionGroup: current.versionGroup, slug: { not: current.slug } },
    include: productWithSizes.include,
  });
  const siblings = rows.map(toProduct).filter((p) => p.sizes.length > 0);
  if (siblings.length === 0) return [];

  return [current, ...siblings]
    .map((p) => ({
      slug: p.slug,
      label: p.versionLabel || p.name,
      from: p.sizes.length > 0 ? productFromPrice(p) : null,
      current: p.slug === current.slug,
    }))
    .sort((a, b) => (a.from ?? Infinity) - (b.from ?? Infinity) || a.label.localeCompare(b.label));
}

// "You might also like". This used to be the first three products by creation
// date, so every product page recommended the same three. Now it is ranked per
// product:
//   1. the same scent family (a Musk suggests other Musks);
//   2. the same line (me. or Privé);
//   3. everything else, with gift sets — and, on a perfume's page, bakhoor and
//      body lotion — last.
// A gift set page is the other way round: other sets first, then scents.
// A bakhoor, body lotion or inspired page suggests others of its own kind first
// (the same "family"), then perfumes, then the other non-perfume kind.
//
// Within a rank, candidates are taken in catalogue order starting just after the
// product being viewed and wrapping round. That keeps the choice stable (the
// page is cached, so it must not be random) while giving each product its own
// neighbours instead of one shared list.
export async function getRelatedProducts(
  current: Pick<Product, "slug" | "category" | "isSet">,
  count = 4,
): Promise<Product[]> {
  const all = await getProductsNewestFirst();
  const start = Math.max(
    0,
    all.findIndex((p) => p.slug === current.slug),
  );
  const isPrive = (p: Pick<Product, "category">) => p.category === "Prive";
  const isNonPerfume = (p: Pick<Product, "category">) => NON_PERFUME_CATEGORIES.includes(p.category);
  const isInspired = (p: Pick<Product, "category">) => p.category === INSPIRED_CATEGORY;

  const rank = (p: Product): number => {
    if (current.isSet) return p.isSet ? 0 : 1;
    if (p.isSet) return 3;
    if (p.category === current.category) return 0;
    // A perfume's page should suggest perfumes before incense or lotion, and a
    // bakhoor page perfumes before lotion. (Same-category was handled above.)
    if (isNonPerfume(p)) return 3;
    // The inspired range is a line of its own: it suggests itself first (same
    // category, above), and sits with the other lines from the house's own perfumes.
    if (isInspired(p) !== isInspired(current)) return 2;
    return isPrive(p) === isPrive(current) ? 1 : 2;
  };

  return all
    .map((product, index) => ({
      product,
      rank: rank(product),
      distance: (index - start + all.length) % all.length,
    }))
    .filter(({ product }) => product.slug !== current.slug)
    .sort((a, b) => a.rank - b.rank || a.distance - b.distance)
    .slice(0, count)
    .map(({ product }) => product);
}
