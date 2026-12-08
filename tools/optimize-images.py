#!/usr/bin/env python3
"""Generate responsive WebP previews without modifying original portfolio images.

Requires Python 3 and Pillow with WebP support:
    python -m pip install Pillow
    python tools/optimize-images.py

Run from any directory. Outputs assets/images/optimized/ and image-manifest.json.
The site can link to the original files while using previews in image src/srcset.
"""

import json
from pathlib import Path

from PIL import Image, ImageOps, features


ROOT = Path(__file__).resolve().parents[1]
IMAGES = ROOT / "assets" / "images"
OUTPUT = IMAGES / "optimized"
WIDTHS = (480, 960)
QUALITY = 82


def generate():
    if not features.check("webp"):
        raise RuntimeError("This Pillow installation does not support WebP.")

    manifest = {}
    originals = [
        path for path in sorted(IMAGES.rglob("*"))
        if path.suffix.lower() in {".jpg", ".jpeg", ".png"}
        and OUTPUT not in path.parents
    ]

    for original in originals:
        relative = original.relative_to(IMAGES)
        with Image.open(original) as source:
            # Correct camera orientation before resizing; preserve aspect ratio.
            image = ImageOps.exif_transpose(source)
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
            width, height = image.size
            variants = []

            for target_width in sorted({min(limit, width) for limit in WIDTHS}):
                target_height = max(1, round(height * target_width / width))
                preview = image.resize(
                    (target_width, target_height), Image.Resampling.LANCZOS
                )
                destination = (
                    OUTPUT / relative.parent / f"{original.stem}-{target_width}.webp"
                )
                destination.parent.mkdir(parents=True, exist_ok=True)
                color_profile = source.info.get("icc_profile")
                save_options = {"icc_profile": color_profile} if color_profile else {}
                preview.save(
                    destination, "WEBP", quality=QUALITY, method=6, **save_options
                )

                # Read the encoded output to catch failed or corrupted generation.
                with Image.open(destination) as encoded:
                    encoded.load()
                    if encoded.size != (target_width, target_height):
                        raise RuntimeError(f"Unexpected dimensions: {destination}")

                variants.append({
                    "path": destination.relative_to(ROOT).as_posix(),
                    "width": target_width,
                    "height": target_height,
                    "bytes": destination.stat().st_size,
                })

            manifest[original.relative_to(ROOT).as_posix()] = {
                "width": width,
                "height": height,
                "bytes": original.stat().st_size,
                "variants": variants,
            }

    manifest_path = IMAGES / "image-manifest.json"
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    original_bytes = sum(item["bytes"] for item in manifest.values())
    large_bytes = sum(item["variants"][-1]["bytes"] for item in manifest.values())
    small_bytes = sum(item["variants"][0]["bytes"] for item in manifest.values())
    print(f"Generated previews for {len(manifest)} original images.")
    print(f"Originals: {original_bytes:,} bytes")
    print(f"Largest previews: {large_bytes:,} bytes ({1 - large_bytes / original_bytes:.1%} smaller)")
    print(f"Smallest previews: {small_bytes:,} bytes ({1 - small_bytes / original_bytes:.1%} smaller)")
    print(f"Manifest: {manifest_path.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    generate()
