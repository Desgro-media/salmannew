import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { sniffImageFile } from "@/lib/image-type";
import { requireStaff } from "@/lib/staff-session";

export const runtime = "nodejs";

const MAX_PRODUCT_IMAGE_BYTES = 20 * 1024 * 1024;

export async function POST(request: Request) {
  const staff = await requireStaff(request, "admin");
  if (staff instanceof NextResponse) return staff;

  const formData = await request.formData().catch(() => null);
  const file = formData?.get("file");

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }

  if (file.size > MAX_PRODUCT_IMAGE_BYTES) {
    return NextResponse.json(
      { error: `Images must be under ${MAX_PRODUCT_IMAGE_BYTES / (1024 * 1024)} MB.` },
      { status: 413 },
    );
  }

  const type = await sniffImageFile(file);
  if (!type) {
    return NextResponse.json(
      { error: "Product images must be JPEG, PNG, WebP, AVIF or GIF." },
      { status: 415 },
    );
  }

  // Both the name and the content type come from what the file turned out to be.
  const filename = `${randomUUID()}.${type.extension}`;

  if (process.env.BLOB_READ_WRITE_TOKEN) {
    const blob = await put(`products/${filename}`, file, {
      access: "public",
      contentType: type.mime,
    });
    return NextResponse.json({ url: blob.url });
  }

  // Local dev fallback when no Vercel Blob store is attached: write to
  // public/uploads so the upload flow works without cloud credentials.
  // Vercel deployments always have BLOB_READ_WRITE_TOKEN set and take the
  // branch above — public/ writes don't persist on Vercel's runtime.
  const uploadsDir = path.join(process.cwd(), "public", "uploads");
  await mkdir(uploadsDir, { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(uploadsDir, filename), buffer);
  return NextResponse.json({ url: `/uploads/${filename}` });
}
