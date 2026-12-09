import { ProductForm } from "@/components/admin/ProductForm";
import { getLinkableProducts, getVersionCandidates } from "@/lib/admin-products";
import { requireStaffPage } from "@/lib/staff-session";

// Reads the catalogue for the gift-set "What's inside" picker, so it must not
// be frozen at build time.
export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  await requireStaffPage("admin");

  const [catalog, versionCandidates] = await Promise.all([getLinkableProducts(), getVersionCandidates()]);
  return (
    <div>
      <h1 className="text-3xl font-black tracking-tight">New Product</h1>
      <div className="mt-8">
        <ProductForm catalog={catalog} versionCandidates={versionCandidates} />
      </div>
    </div>
  );
}
