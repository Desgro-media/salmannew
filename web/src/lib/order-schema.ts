import { z } from "zod";

// Size limits throughout: the request body is anyone's to write, and an unbounded
// one can overflow the order total, fill the database or stall the server.
export const MAX_QUANTITY_PER_LINE = 99;
export const MAX_ORDER_LINES = 50;

export const customerDetailsSchema = z.object({
  fullName: z.string().trim().min(1).max(100),
  email: z.string().trim().max(254).email(),
  phone: z.string().trim().min(1).max(20),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  pincode: z.string().trim().min(1).max(12),
});

export const cartLineSchema = z.object({
  productSlug: z.string().min(1).max(200),
  sizeId: z.string().min(1).max(100),
  name: z.string().min(1).max(300),
  sizeLabel: z.string().min(1).max(100),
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
  sku: z.string().min(1).max(100),
});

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
