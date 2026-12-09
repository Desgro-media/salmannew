-- Products that are versions of one another (the 3-perfume and the 5-perfume
-- combo) share a versionGroup; versionLabel is a product's name in that picker.
-- Both are optional, so every existing product is unchanged.
ALTER TABLE "Product" ADD COLUMN     "versionGroup" TEXT,
ADD COLUMN     "versionLabel" TEXT;

CREATE INDEX "Product_versionGroup_idx" ON "Product"("versionGroup");
