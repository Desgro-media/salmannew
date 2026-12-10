// Shapes here intentionally mirror what a real database schema would look like
// (Product / ProductVariant / Order / OrderItem) so the swap from static data
// to a real backend later is a data-source change, not a type change.

import type { ProductCategory } from "./shop-filters";

export interface FragranceNotes {
  top: string[];
  heart: string[];
  base: string[];
}

export interface ProductSize {
  id: string;
  label: string;
  volumeMl: number;
  sku: string;
  price: number;
  compareAtPrice?: number;
  image: string;
  thumb: string;
}

/** One thing inside a gift set, as listed on its product page. */
export interface SetItem {
  name: string;
  /** free text: "50 ml", "3 ml attar", "25 g" */
  size: string;
  /** set when the item is also sold on its own, so the page can link to it */
  productSlug?: string;
  /**
   * Which of the set's options this item is in, as 0-based positions in the
   * option list (the same order the photos and prices are paired in). Left out,
   * or empty, the item is in every option — which is all a set with one option,
   * or with the same contents in each, ever needs.
   */
  options?: number[];
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  fullName: string;
  tagline: string;
  category: ProductCategory;
  description: string;
  story: string;
  notes: FragranceNotes;
  concentration: string;
  accent: string;
  images: string[];
  sizes: ProductSize[];
  bestseller?: boolean;
  signature?: boolean;
  isNew?: boolean;
  /** pins the product to the front of every list: 1 is first; empty means none */
  priority?: number | null;
  /** a gift set: several items sold together under one price */
  isSet?: boolean;
  setItems?: SetItem[];
  /** false when the admin has switched the product off (e.g. out of stock) */
  available?: boolean;
  /** products sharing this are versions of one another; see getProductVersions */
  versionGroup?: string;
  /** this product's name on the version picker, e.g. "5 Perfumes" */
  versionLabel?: string;
}

export interface CartLine {
  productSlug: string;
  sizeId: string;
  name: string;
  sizeLabel: string;
  price: number;
  /**
   * The original, crossed-out price, kept only so the bag and checkout can show
   * the saving the product page promised. Display only: the server prices an
   * order from its own catalogue and its schema drops this field. Carts saved
   * before it existed simply lack it, and show no strike.
   */
  compareAtPrice?: number;
  image: string;
  quantity: number;
  sku: string;
}

export interface CustomerDetails {
  fullName: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

export interface OrderPayload {
  items: CartLine[];
  customer: CustomerDetails;
  subtotal: number;
}

export interface OrderConfirmation {
  orderId: string;
  estimatedDelivery: string;
}

/**
 * A cash-on-delivery order is confirmed the moment it is placed, so unlike an
 * online order there is no payment step to wait on. `total` is the server's
 * figure — items, delivery and any COD fee — because that, not the cart's
 * preview, is what the customer will be asked to hand over.
 */
export interface CodOrderConfirmation extends OrderConfirmation {
  total: number;
}

/**
 * What the browser needs to open the Razorpay modal. `keyId` is the publishable
 * half of the key pair and is meant to be seen by the client; it is sent in the
 * response rather than inlined as a NEXT_PUBLIC_ build-time variable so that
 * rotating a key or moving between test and live is a server env change alone.
 */
export interface CheckoutSession {
  orderId: string;
  razorpayOrderId: string;
  amount: number;
  currency: string;
  keyId: string;
  prefill: { name: string; email: string; contact: string };
}
