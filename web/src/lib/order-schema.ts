import { z } from "zod";

// Size limits throughout: the request body is anyone's to write, and an unbounded
// one can overflow the order total, fill the database or stall the server. They
// sit far above anything a real order needs, so no genuine customer meets one.
export const MAX_QUANTITY_PER_LINE = 999;
export const MAX_ORDER_LINES = 100;

export const customerDetailsSchema = z.object({
  fullName: z.string().trim().min(1).max(200),
  email: z.string().trim().max(254).email(),
  // Room for two numbers, which people do enter.
  phone: z.string().trim().min(1).max(60),
  address: z.string().trim().min(1).max(1000),
  city: z.string().trim().min(1).max(200),
  state: z.string().trim().min(1).max(200),
  pincode: z.string().trim().min(1).max(20),
});

export const cartLineSchema = z.object({
  productSlug: z.string().min(1).max(500),
  sizeId: z.string().min(1).max(100),
  name: z.string().min(1).max(500),
  sizeLabel: z.string().min(1).max(200),
  price: z.number(),
  image: z.string().min(1).max(2000),
  quantity: z
    .number()
    .int()
    .positive()
    .max(
      MAX_QUANTITY_PER_LINE,
      `You can order up to ${MAX_QUANTITY_PER_LINE} of one item. Contact us for a bulk order.`,
    ),
  sku: z.string().min(1).max(200),
});

const FIELD_NAMES: Record<string, string> = {
  fullName: "name",
  email: "email",
  phone: "phone number",
  address: "address",
  city: "city",
  state: "state",
  pincode: "pincode",
};

/**
 * What to tell a customer whose order is over a size limit, naming what to
 * change. Null when the fault is something else.
 */
export function overLimitMessage(
  issues: readonly { code?: string; path: PropertyKey[]; message: string }[],
): string | null {
  for (const issue of issues) {
    if (issue.code !== "too_big") continue;
    const [group, field] = issue.path.map(String);
    if (group === "customer" && FIELD_NAMES[field]) {
      return `Your ${FIELD_NAMES[field]} is too long. Please shorten it.`;
    }
    // The two cart limits carry their own wording.
    if (group === "items" && (issue.path.length === 1 || String(issue.path[2]) === "quantity")) {
      return issue.message;
    }
  }
  return null;
}

export const orderPayloadSchema = z.object({
  items: z
    .array(cartLineSchema)
    .min(1)
    .max(MAX_ORDER_LINES, `An order can hold up to ${MAX_ORDER_LINES} different items.`),
  customer: customerDetailsSchema,
  subtotal: z.number(),
  // Defaults to ONLINE so a browser still running the checkout bundle from
  // before COD existed keeps working through a deploy.
  paymentMethod: z.enum(["ONLINE", "COD"]).default("ONLINE"),
});
