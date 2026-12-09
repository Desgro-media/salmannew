import { prisma } from "./db";

/** Everything an admin could link a product to as another version of it (any kind, not itself). */
export async function getVersionCandidates(excludeId?: string) {
  return prisma.product.findMany({
    where: { isArchived: false, ...(excludeId && { id: { not: excludeId } }) },
    select: { slug: true, name: true, fullName: true },
    orderBy: { name: "asc" },
  });
}

/** The slugs of the other products in a product's version group. */
export async function getVersionSlugs(product: { id: string; versionGroup: string | null }): Promise<string[]> {
  if (!product.versionGroup) return [];
  const rows = await prisma.product.findMany({
    where: { versionGroup: product.versionGroup, id: { not: product.id }, isArchived: false },
    select: { slug: true },
    orderBy: { name: "asc" },
  });
  return rows.map((row) => row.slug);
}

/** Products a gift set's "What's inside" rows can link to: everything that isn't itself a set. */
export async function getLinkableProducts(excludeId?: string) {
  return prisma.product.findMany({
    where: { isArchived: false, isSet: false, ...(excludeId && { id: { not: excludeId } }) },
    select: { slug: true, name: true, fullName: true },
    orderBy: { name: "asc" },
  });
}
