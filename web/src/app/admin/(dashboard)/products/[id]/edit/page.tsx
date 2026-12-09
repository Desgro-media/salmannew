import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { ProductForm } from "@/components/admin/ProductForm";
import { getLinkableProducts, getVersionCandidates, getVersionSlugs } from "@/lib/admin-products";
import { requireStaffPage } from "@/lib/staff-session";

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaffPage("admin");

  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    // Archived sizes are deliberately excluded here — the PATCH route treats
    // their absence from the submitted form as intentional (see its comment),
    // and showing them as ordinary editable "Size" cards misleads the admin
    // into thinking a retired SKU/price is still live.
    include: { sizes: { where: { isArchived: false }, orderBy: { volumeMl: "asc" } } },
  });

  if (!product) notFound();

  const [catalog, versionCandidates, versionSlugs] = await Promise.all([
    getLinkableProducts(product.id),
    getVersionCandidates(product.id),
    getVersionSlugs(product),
  ]);

  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight">Edit {product.name}</h1>
      <div className="mt-8">
        <ProductForm
          productId={product.id}
          initial={{ ...product, versionSlugs }}
          catalog={catalog}
          versionCandidates={versionCandidates}
        />
      </div>
    </div>
  );
}
