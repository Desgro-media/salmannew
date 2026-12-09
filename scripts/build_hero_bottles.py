"""Cut one hero-sized bottle image per product for the homepage hero, which
turns through the single perfumes one at a time.

The hero wants the *widest* bottle shot we have for each scent: the studio
photos come in a tall slim view and, for most scents, a squarer three-quarter
view, and the squarer one is what the hero's layout is built around. This picks
whichever transparent cutout of a product has the widest bottle, crops it tight
to the bottle (the catalogue cutouts carry a lot of empty padding, which would
throw off the hero's centring and sizing), and writes it as a lossless-ish WebP
so 17 of them do not add 15 MB to the repo.

Reads:  web/public/products/<slug>/<n>.png   (the full-size cutouts, not -thumb)
Writes: web/public/hero/bottles/<slug>.webp
Prints: the width x height of each, which web/src/lib/hero-bottles.ts needs.

Re-run it after adding a product, then add its line to hero-bottles.ts.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / "web" / "public"
SRC = ROOT / "products"
OUT = ROOT / "hero" / "bottles"

# Shown at up to ~660 CSS px tall and ~400 wide, so 1700 tall / 1000 wide covers
# a 2x screen with room to spare without shipping the 1400px-wide originals.
MAX_W = 1000
MAX_H = 1700

OUT.mkdir(parents=True, exist_ok=True)

for folder in sorted(p for p in SRC.iterdir() if p.is_dir()):
    best = None  # (ratio, image)
    for path in sorted(folder.glob("*.png")):
        if path.stem.endswith("-thumb"):
            continue
        im = Image.open(path).convert("RGBA")
        bbox = im.getchannel("A").getbbox()
        if not bbox:
            continue
        im = im.crop(bbox)
        ratio = im.width / im.height
        if best is None or ratio > best[0]:
            best = (ratio, im, path.name)
    if best is None:
        print(f"{folder.name}: no cutout, skipped")
        continue

    ratio, im, source = best
    scale = min(MAX_W / im.width, MAX_H / im.height, 1.0)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    im.save(OUT / f"{folder.name}.webp", "WEBP", quality=92, alpha_quality=100, method=6)
    print(f"{folder.name:14s} from {source:6s} ratio {ratio:.2f}  -> {im.width} x {im.height}")
