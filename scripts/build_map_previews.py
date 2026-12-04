#!/usr/bin/env python3
"""Download the supplied Fandom map thumbnails and bake centered white map labels into them."""

from __future__ import annotations

import io
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE_FILE = ROOT / "scripts" / "map-preview-sources.json"
OUTPUT_DIR = ROOT / "assets" / "map-previews"

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
FONT_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation2/LiberationSans-Bold.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
]


def load_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for candidate in FONT_CANDIDATES:
        if Path(candidate).is_file():
            return ImageFont.truetype(candidate, size=size)
    return ImageFont.load_default(size=size)


def download_image(url: str) -> bytes:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Referer": "https://marvelrivals.fandom.com/wiki/Maps",
            "Accept": "image/avif,image/webp,image/apng,image/png,image/*,*/*;q=0.8",
        },
    )
    last_error: Exception | None = None
    for attempt in range(1, 5):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                content_type = response.headers.get("Content-Type", "")
                data = response.read()
                if not content_type.lower().startswith("image/"):
                    raise RuntimeError(
                        f"Expected image content from {url}, got {content_type!r}"
                    )
                if len(data) < 2_000:
                    raise RuntimeError(f"Image response was unexpectedly small ({len(data)} bytes)")
                return data
        except Exception as exc:  # Retry transient CDN throttling/errors.
            last_error = exc
            if attempt < 4:
                time.sleep(attempt * 2)
    raise RuntimeError(f"Could not download {url}: {last_error}") from last_error


def bake_centered_label(image: Image.Image, label: str) -> Image.Image:
    image = image.convert("RGB")
    width, height = image.size
    draw = ImageDraw.Draw(image)
    display = label.strip().upper()

    # Start with a bold headline size and shrink long labels until they fit.
    font_size = max(16, min(32, round(width * 0.072)))
    max_text_width = width * 0.90
    while font_size > 12:
        font = load_font(font_size)
        bounds = draw.textbbox((0, 0), display, font=font, stroke_width=2)
        if (bounds[2] - bounds[0]) <= max_text_width:
            break
        font_size -= 1
    else:
        font = load_font(12)

    center = (width // 2, height // 2)
    # A compact dark outline keeps the white title legible over both bright
    # architecture and dark scenery, matching the supplied Valorant-style sample.
    draw.text(
        center,
        display,
        font=font,
        anchor="mm",
        fill=(255, 255, 255),
        stroke_width=max(2, round(font_size * 0.075)),
        stroke_fill=(10, 15, 22),
    )
    return image


def main() -> int:
    if not SOURCE_FILE.exists():
        raise FileNotFoundError(f"Missing source manifest: {SOURCE_FILE}")

    entries = json.loads(SOURCE_FILE.read_text(encoding="utf-8"))
    if not isinstance(entries, list) or len(entries) != 18:
        raise ValueError(f"Expected exactly 18 map sources, found {len(entries) if isinstance(entries, list) else 'non-list'}")

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    seen: set[str] = set()
    for index, entry in enumerate(entries, start=1):
        map_id = str(entry["id"]).strip()
        label = str(entry["label"]).strip()
        url = str(entry["url"]).strip()
        if not map_id or map_id in seen or not label or not url.startswith("https://static.wikia.nocookie.net/"):
            raise ValueError(f"Invalid or duplicate map source at position {index}: {entry!r}")
        seen.add(map_id)

        raw = download_image(url)
        with Image.open(io.BytesIO(raw)) as source:
            source.load()
            image = bake_centered_label(source.copy(), label)

        destination = OUTPUT_DIR / f"{map_id}.webp"
        image.save(destination, format="WEBP", quality=93, method=6)
        print(
            f"[{index:02d}/18] {map_id}: {image.width}x{image.height}, "
            f"{destination.stat().st_size:,} bytes"
        )

    written = sorted(OUTPUT_DIR.glob("*.webp"))
    if len(written) != 18:
        raise RuntimeError(f"Expected 18 generated previews, found {len(written)}")
    print(f"Created {len(written)} locally stored, labeled map previews.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
