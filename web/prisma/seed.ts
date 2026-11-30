import bcrypt from "bcryptjs";
import { prisma } from "../src/lib/db";
import { products } from "./seed-data";
import { SIZE_WEIGHTS_GRAMS } from "./size-weights";

async function seedSuperadmin() {
  const email = process.env.SEED_SUPERADMIN_EMAIL;
  const password = process.env.SEED_SUPERADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "SEED_SUPERADMIN_EMAIL and SEED_SUPERADMIN_PASSWORD must be set (see .env.example) before seeding.",
    );
  }

  // The old example password is public along with this repository, so it and any
  // short one are only allowed for a database on this machine.
  if (password.length < 12 || password === "change-me-before-seeding") {
    const host = new URL(process.env.DATABASE_URL ?? "").hostname;
    if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) {
      throw new Error(
        "SEED_SUPERADMIN_PASSWORD must be your own password of at least 12 characters.",
      );
    }
    console.warn("Weak SEED_SUPERADMIN_PASSWORD: allowed for a local database only.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await prisma.admin.upsert({
    where: { email },
    update: { passwordHash, role: "SUPERADMIN" },
    create: { email, passwordHash, role: "SUPERADMIN" },
  });

  console.log(`Seeded superadmin: ${email}`);
}

async function seedProducts() {
  for (const product of products) {
    const row = await prisma.product.upsert({
      where: { slug: product.slug },
      update: {
        name: product.name,
        fullName: product.fullName,
        tagline: product.tagline,
        category: product.category,
        description: product.description,
        story: product.story,
        notesTop: product.notes.top,
        notesHeart: product.notes.heart,
        notesBase: product.notes.base,
        concentration: product.concentration,
        accent: product.accent,
        images: product.images,
        bestseller: product.bestseller ?? false,
        signature: product.signature ?? false,
        isNew: product.isNew ?? false,
      },
      create: {
        slug: product.slug,
        name: product.name,
        fullName: product.fullName,
        tagline: product.tagline,
        category: product.category,
        description: product.description,
        story: product.story,
        notesTop: product.notes.top,
        notesHeart: product.notes.heart,
        notesBase: product.notes.base,
        concentration: product.concentration,
        accent: product.accent,
        images: product.images,
        bestseller: product.bestseller ?? false,
        signature: product.signature ?? false,
        isNew: product.isNew ?? false,
      },
    });

    for (const size of product.sizes) {
      await prisma.productSize.upsert({
        where: { sku: size.sku },
        update: {
          productId: row.id,
          label: size.label,
          volumeMl: size.volumeMl,
          price: size.price,
          compareAtPrice: size.compareAtPrice,
          image: size.image,
          thumb: size.thumb,
          weightGrams: SIZE_WEIGHTS_GRAMS[size.sku],
        },
        create: {
          id: size.id,
          productId: row.id,
          label: size.label,
          volumeMl: size.volumeMl,
          sku: size.sku,
          weightGrams: SIZE_WEIGHTS_GRAMS[size.sku],
          price: size.price,
          compareAtPrice: size.compareAtPrice,
          image: size.image,
          thumb: size.thumb,
        },
      });
    }
  }

  console.log(`Seeded ${products.length} products.`);
}

async function main() {
  await seedSuperadmin();
  await seedProducts();
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
