import { z } from "zod";
import { PRODUCT_CATEGORIES } from "./shop-filters";
import { setItemsSchema } from "./set-items";

export const productSizeInputSchema = z
  .object({
    id: z.string().optional(),
    label: z.string().trim().min(1),
    volumeMl: z.number().int().positive(),
    sku: z.string().trim().min(1),
    price: z.number().int().nonnegative(),
    compareAtPrice: z.number().int().nonnegative().optional(),
    // Grams of the sealed box on a scale. Optional, and null clears a weight that
    // was entered; a size with none falls back to the owner's safety-net weight (or
    // none). Capped so a stray extra digit cannot declare a 22 kg parcel.
    weightGrams: z.number().int().positive().max(20_000).nullable().optional(),
    image: z.string().trim().min(1),
    thumb: z.string().trim().min(1),
  })
  .refine((size) => size.compareAtPrice == null || size.compareAtPrice > size.price, {
    message: "Original price must be higher than the sale price.",
    path: ["compareAtPrice"],
  });

export const productInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug may only contain lowercase letters, numbers and hyphens."),
  name: z.string().trim().min(1),
  fullName: z.string().trim().min(1),
  tagline: z.string().trim().min(1),
  category: z.enum(PRODUCT_CATEGORIES),
  description: z.string().trim().min(1),
  story: z.string().trim().min(1),
  notes: z.object({
    top: z.array(z.string().trim().min(1)),
    heart: z.array(z.string().trim().min(1)),
    base: z.array(z.string().trim().min(1)),
  }),
  concentration: z.string().trim().min(1),
  accent: z.string().trim().min(1),
  images: z.array(z.string().trim().min(1)).min(1),
  bestseller: z.boolean().optional(),
  signature: z.boolean().optional(),
  isNew: z.boolean().optional(),
  // 1 is the very front; null clears it. See the Product model's comment.
  priority: z.number().int().min(1).max(999).nullable().optional(),
  isActive: z.boolean().optional(),
  isSet: z.boolean().optional(),
  setItems: setItemsSchema.optional(),
  // This product's name on the picker that links it to its other versions, and
  // the slugs of those versions. See lib/product-versions.ts.
  versionLabel: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    // Blank clears it. Left out (an update that doesn't touch it) stays left out.
    .transform((label) => (label === undefined ? undefined : label || null)),
  versionSlugs: z.array(z.string().trim().min(1).max(120)).max(12).optional(),
  sizes: z.array(productSizeInputSchema).min(1),
});

const SET_NEEDS_ITEMS = {
  message: "A set needs at least one item listed under \"What's inside\".",
  path: ["setItems"],
};

// Checked on create, and on any update that touches either field. An update
// that only flips isActive leaves both undefined and passes.
function setHasItems(data: { isSet?: boolean; setItems?: unknown[] }): boolean {
  return data.isSet !== true || (data.setItems?.length ?? 0) > 0;
}

const OPTION_OUT_OF_RANGE = {
  message: "An item in the set is assigned to an option that does not exist.",
  path: ["setItems"],
};

// An item's `options` are positions in the option list, so each has to point at
// an option that is actually being saved. Only checkable when the request
// carries both; an update that sends one without the other cannot be judged here.
function optionsExist(data: {
  setItems?: { options?: number[] }[];
  sizes?: unknown[];
}): boolean {
  if (!data.setItems || !data.sizes) return true;
  const count = data.sizes.length;
  return data.setItems.every((item) => (item.options ?? []).every((option) => option < count));
}

export const productCreateSchema = productInputSchema
  .refine(setHasItems, SET_NEEDS_ITEMS)
  .refine(optionsExist, OPTION_OUT_OF_RANGE);

export const productUpdateSchema = productInputSchema
  .partial()
  .extend({
    isArchived: z.boolean().optional(),
  })
  .refine(setHasItems, SET_NEEDS_ITEMS)
  .refine(optionsExist, OPTION_OUT_OF_RANGE);
