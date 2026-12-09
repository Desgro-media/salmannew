import Link from "next/link";
import { clsx } from "clsx";
import { formatPrice } from "@/lib/format";
import type { ProductVersion } from "@/lib/products";

// Separate products that are versions of one thing (the 3-perfume and the
// 5-perfume combo) each get their own photos, contents and price, so unlike the
// size buttons these are links to another page. The one you are on is marked and
// not a link.
export function VersionPicker({ versions }: { versions: ProductVersion[] }) {
  return (
    <div className="mt-6">
      <p className="eyebrow text-ink-soft">Choose a version</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {versions.map((version) => {
          const classes = clsx(
            "inline-flex items-baseline gap-2 rounded-full border px-5 py-2.5 text-sm font-semibold transition-colors duration-300",
            version.current ? "border-ink bg-ink text-paper" : "border-line text-ink hover:border-ink",
          );
          const content = (
            <>
              {version.label}
              {version.from !== null && (
                <span className="text-xs font-normal opacity-70">{formatPrice(version.from)}</span>
              )}
            </>
          );
          return version.current ? (
            <span key={version.slug} aria-current="page" className={classes}>
              {content}
            </span>
          ) : (
            <Link key={version.slug} href={`/product/${version.slug}`} className={classes}>
              {content}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
