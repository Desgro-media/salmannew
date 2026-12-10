import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductBySlug, getProductVersions, getRelatedProducts } from "@/lib/products";
import { ProductGallery } from "@/components/product/ProductGallery";
import { AddToCartPanel } from "@/components/product/AddToCartPanel";
import { TrustBadges } from "@/components/product/TrustBadges";
import { ProductSelectionProvider } from "@/lib/product-selection-context";
import { NotesPyramid } from "@/components/product/NotesPyramid";
import { AccordionItem } from "@/components/ui/Accordion";
import { ProductCard } from "@/components/product/ProductCard";
import { ProductReviews } from "@/components/product/ProductReviews";
import { ViewContent } from "@/components/analytics/ViewContent";
import { Reveal } from "@/components/motion/Reveal";
import { productKind, productTypeLabel } from "@/lib/shop-filters";
import { SetContents } from "@/components/product/SetContents";
import { VersionPicker } from "@/components/product/VersionPicker";
import { formatPrice } from "@/lib/format";
import { getStoreSettings } from "@/lib/store-settings";
import { getPolicy } from "@/lib/policies/store";
import { POLICY_PAGES } from "@/lib/policies/pages";

// Products are admin-managed in the DB now, so params can't be enumerated
// statically at build time. ISR keeps pages fast while picking up admin
// edits within a minute (see revalidatePath calls in the admin product API).
export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) return {};
  return {
    title: `${product.fullName} — Salman Perfumes`,
    description: product.description,
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();

  const settings = await getStoreSettings();
  const returnsPolicy = await getPolicy("returns");

  const related = await getRelatedProducts(product, 4);
  const versions = await getProductVersions(product);

  // The size the page opens on, and so the price a visitor sees first.
  const openingSize = product.sizes[0];

  // Bakhoor and body lotion have no spray to describe, and may have no fragrance
  // notes either; an empty Top / Heart / Base pyramid would just be three blank
  // rows. A lotion gets its own usage text below; bakhoor gets none. Inspired
  // perfumes are perfumes, so they are described like one.
  const kind = productKind(product);
  const hasNotes = product.notes.top.length + product.notes.heart.length + product.notes.base.length > 0;

  return (
    <div className="pt-16 md:pt-20">
      {openingSize && product.available !== false && (
        <ViewContent
          sku={openingSize.sku}
          name={product.name}
          price={openingSize.price}
        />
      )}
      <div className="container-grid py-4 text-xs text-ink-soft">
        <span>Shop</span> <span className="mx-1.5">/</span>{" "}
        <span className="text-ink">{product.name}</span>
      </div>

      <ProductSelectionProvider>
        {/* Two rows on the left, one tall column on the right. The gallery is
            capped at ~440px but the buying column runs on past it, so left of
            the accordions there used to be a screen of empty paper; the reviews
            now fill it. Rows are placed explicitly rather than left to
            auto-flow so the source order — gallery, then everything you need to
            buy, then reviews — is what a single-column phone gets. */}
        <div className="container-grid grid grid-cols-1 gap-12 pb-24 md:grid-cols-12 md:gap-8 md:pb-32">
          <div className="md:col-span-7 md:col-start-1 md:row-start-1">
            <ProductGallery
              images={product.images}
              name={product.fullName}
              accent={product.accent}
              sizeCount={product.sizes.length}
            />
          </div>

          <div className="md:col-span-4 md:col-start-9 md:row-span-2 md:row-start-1">
            <span className="inline-block rounded-full bg-paper-2 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
              {productTypeLabel(product)}
            </span>
            <h1 className="mt-3 text-4xl font-black tracking-tight">
              {product.name}
            </h1>
            <p className="mt-2 text-ink-soft">{product.tagline}</p>

            {versions.length > 1 && <VersionPicker versions={versions} />}

            <div className="mt-8">
              <AddToCartPanel product={product} />
              <TrustBadges showCod={settings.codEnabled} />
            </div>

            <p className="mt-8 leading-relaxed text-ink-soft">
              {product.description}
            </p>

            {(product.isSet || hasNotes) && (
              <div className="mt-8">
                {product.isSet ? (
                  <SetContents
                    items={product.setItems ?? []}
                    accent={product.accent}
                    optionCount={product.sizes.length}
                  />
                ) : (
                  <NotesPyramid notes={product.notes} accent={product.accent} />
                )}
              </div>
            )}

            <div className="mt-6 flex flex-col gap-3">
              <AccordionItem title="The Story" defaultOpen>
                {product.story}
              </AccordionItem>
              <AccordionItem title="Shipping & Returns">
                {settings.shippingFee === 0
                  ? "Shipping is free on every order."
                  : `Free shipping on orders over ${formatPrice(settings.freeShippingThreshold)}; ${formatPrice(settings.shippingFee)} below that.`}{" "}
                {returnsPolicy.summary}
                <span className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                  {[POLICY_PAGES.shipping, POLICY_PAGES.returns].map((policy) => (
                    <Link key={policy.slug} href={policy.path} className="font-semibold underline underline-offset-4">
                      {policy.title}
                    </Link>
                  ))}
                </span>
              </AccordionItem>
              {kind === "lotion" && (
                <AccordionItem title="How to Use">
                  Smooth onto clean, dry skin and massage in until absorbed. Best
                  used after a bath or shower. For external use only; keep away
                  from your eyes and from broken skin, and stop using it if it
                  irritates.
                </AccordionItem>
              )}
              {(kind === "perfume" || kind === "inspired" || kind === "set") && (
                <AccordionItem title="How to Apply">
                  Spray on pulse points — wrists, neck, behind the ears. Eau de
                  Parfum concentration lasts 6–8 hours; avoid rubbing the skin
                  after application.
                </AccordionItem>
              )}
            </div>
          </div>

          <div className="md:col-span-7 md:col-start-1 md:row-start-2">
            <ProductReviews productId={product.id} productName={product.name} />
          </div>
        </div>
      </ProductSelectionProvider>

      {related.length > 0 && (
        <section className="container-grid border-t border-line py-20 md:py-28">
          <Reveal>
            <p className="eyebrow text-ink-soft">Keep Exploring</p>
            <h2 className="mt-3 text-3xl font-black tracking-tight md:text-4xl">
              You Might Also Like
            </h2>
          </Reveal>
          <div className="mt-12 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 lg:gap-6">
            {related.map((p, i) => (
              <Reveal key={p.id} delay={i * 0.08}>
                <ProductCard product={p} />
              </Reveal>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
