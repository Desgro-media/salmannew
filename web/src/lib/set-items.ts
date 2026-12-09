import { z } from "zod";

// This file reaches the browser, where Zod would otherwise test whether it may
// use eval. The Content-Security-Policy forbids it, and though Zod copes, each
// test is reported as a violation and would bury a real one.
z.config({ jitless: true });
import type { SetItem } from "./types";

// What's inside a gift set. Stored as a JSON column, so this schema is the only
// thing standing between the database and the page: the admin API validates
// with it on the way in, and the storefront re-parses with it on the way out.
export const setItemSchema = z.object({
  name: z.string().trim().min(1),
  size: z.string().trim().min(1),
  productSlug: z.string().trim().min(1).optional(),
  options: z.array(z.number().int().min(0)).optional(),
});

export const setItemsSchema = z.array(setItemSchema);

/** Reads the stored JSON, dropping anything malformed rather than failing the page. */
export function parseSetItems(value: unknown): SetItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const parsed = setItemSchema.safeParse(item);
    return parsed.success ? [parsed.data] : [];
  });
}

/**
 * The items in the box for one option of a set. An item with no `options` is in
 * all of them; otherwise it is only in the options it names. Used by the product
 * page so choosing "3 Perfumes" lists three perfumes, not the five of the bigger box.
 */
export function itemsForOption(items: SetItem[], optionIndex: number): SetItem[] {
  return items.filter(
    (item) => !item.options || item.options.length === 0 || item.options.includes(optionIndex),
  );
}
