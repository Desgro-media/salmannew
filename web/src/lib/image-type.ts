// What an uploaded file really is, read from its first bytes. The filename and the
// content type are both chosen by whoever sends the request, so neither can say
// whether a "photo.jpg" is a photo or a web page.
//
// SVG is deliberately absent: it is a document that can carry scripts.

export interface ImageType {
  extension: "jpg" | "png" | "webp" | "gif" | "avif";
  mime: string;
}

/** Enough of the file to recognise every type below. */
export const IMAGE_HEADER_BYTES = 32;

function text(bytes: Uint8Array, from: number, to: number): string {
  return String.fromCharCode(...bytes.subarray(from, to));
}

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((byte, i) => bytes[i] === byte);
}

export function sniffImage(bytes: Uint8Array): ImageType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return { extension: "jpg", mime: "image/jpeg" };
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { extension: "png", mime: "image/png" };
  }
  if (text(bytes, 0, 4) === "RIFF" && text(bytes, 8, 12) === "WEBP") {
    return { extension: "webp", mime: "image/webp" };
  }
  if (text(bytes, 0, 6) === "GIF87a" || text(bytes, 0, 6) === "GIF89a") {
    return { extension: "gif", mime: "image/gif" };
  }
  // An AVIF names itself either as the main brand or in the compatible list after it.
  if (text(bytes, 4, 8) === "ftyp" && /avif|avis/.test(text(bytes, 8, IMAGE_HEADER_BYTES))) {
    return { extension: "avif", mime: "image/avif" };
  }
  return null;
}

export async function sniffImageFile(file: File): Promise<ImageType | null> {
  return sniffImage(new Uint8Array(await file.slice(0, IMAGE_HEADER_BYTES).arrayBuffer()));
}
