import type { Prisma } from "@prisma/client";

// Separate products that are versions of one thing (the 3-perfume and the
// 5-perfume combo) share a versionGroup, and each one's page offers the others.
//
// What the admin form lists on a product is the rest of its group, and saving
// writes the group back: take a product off the list and it leaves the group
// (so it is unlinked from all of them), add one and it joins. Because the group
// is the link, it is the same from either product's side without anyone having to
// remember to link both.

type Db = Prisma.TransactionClient;

/** Which of these slugs are not a product the admin could link to. */
export async function findMissingVersionSlugs(db: Db, slugs: string[]): Promise<string[]> {
  if (slugs.length === 0) return [];
  const found = await db.product.findMany({
    where: { slug: { in: slugs }, isArchived: false },
    select: { slug: true },
  });
  const have = new Set(found.map((p) => p.slug));
  return slugs.filter((slug) => !have.has(slug));
}

/**
 * Makes `slugs` (plus the product itself) the product's group. Returns the slugs
 * that don't exist, in which case nothing has been changed.
 */
export async function syncVersionGroup(
  db: Db,
  productId: string,
  slugs: string[],
): Promise<{ missing: string[] }> {
  const self = await db.product.findUniqueOrThrow({
    where: { id: productId },
    select: { id: true, slug: true, versionGroup: true },
  });

  const wanted = [...new Set(slugs)].filter((slug) => slug !== self.slug);
  const linked =
    wanted.length > 0
      ? await db.product.findMany({
          where: { slug: { in: wanted }, isArchived: false },
          select: { id: true, slug: true, versionGroup: true },
        })
      : [];
  const found = new Set(linked.map((p) => p.slug));
  const missing = wanted.filter((slug) => !found.has(slug));
  if (missing.length > 0) return { missing };

  const keep = [self.id, ...linked.map((p) => p.id)];

  // Whoever was in this product's group and isn't on the list any more leaves it.
  if (self.versionGroup) {
    await db.product.updateMany({
      where: { versionGroup: self.versionGroup, id: { notIn: keep } },
      data: { versionGroup: null },
    });
  }

  // Alone: no group at all, rather than a group of one.
  if (linked.length === 0) {
    await db.product.update({ where: { id: self.id }, data: { versionGroup: null } });
    return { missing: [] };
  }

  // Linking to a product that already has versions of its own joins the whole
  // family, rather than pulling that product out of it and splitting the rest off.
  const groups = [self.versionGroup, ...linked.map((p) => p.versionGroup)].filter(
    (g): g is string => !!g,
  );
  const group = groups[0] ?? `ver_${crypto.randomUUID()}`;

  const others = [...new Set(groups)].filter((g) => g !== group);
  if (others.length > 0) {
    await db.product.updateMany({ where: { versionGroup: { in: others } }, data: { versionGroup: group } });
  }
  await db.product.updateMany({ where: { id: { in: keep } }, data: { versionGroup: group } });

  return { missing: [] };
}
