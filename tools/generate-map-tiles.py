"""Download source maps and generate Deep Zoom tile pyramids."""

from __future__ import annotations

import argparse
import math
import shutil
import urllib.request
from pathlib import Path

from PIL import Image


MAPS = {
    "Lumotarina": "https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru/maps/Lumotarina.jpg",
    "Noktarina": "https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru/maps/Noktarina%20(w%20captions).jpg",
}


def download_source(name: str, url: str, directory: Path) -> Path:
    source = directory / f"{name}.jpg"
    if source.exists():
        return source
    print(f"Downloading {name}...")
    request = urllib.request.Request(url, headers={"User-Agent": "Lumotarina map tile generator"})
    with urllib.request.urlopen(request) as response, source.open("wb") as output:
        shutil.copyfileobj(response, output)
    return source


def generate_pyramid(name: str, source: Path, output: Path, tile_size: int, quality: int) -> None:
    with Image.open(source) as original:
        image = original.convert("RGB")
        width, height = image.size
        max_level = math.ceil(math.log2(max(width, height)))
        map_directory = output / name
        tile_directory = map_directory / f"{name}_files"
        tile_directory.mkdir(parents=True, exist_ok=True)

        for level in range(max_level + 1):
            scale = 2 ** (max_level - level)
            level_width = max(1, math.ceil(width / scale))
            level_height = max(1, math.ceil(height / scale))
            level_image = image.resize((level_width, level_height), Image.Resampling.LANCZOS)
            level_directory = tile_directory / str(level)
            level_directory.mkdir(exist_ok=True)

            for top in range(0, level_height, tile_size):
                for left in range(0, level_width, tile_size):
                    tile = level_image.crop((left, top, min(left + tile_size, level_width), min(top + tile_size, level_height)))
                    tile.save(level_directory / f"{left // tile_size}_{top // tile_size}.jpg", quality=quality, optimize=True)
            level_image.close()

        dzi = f'''<?xml version="1.0" encoding="UTF-8"?>
<Image TileSize="{tile_size}" Overlap="0" Format="jpg" xmlns="http://schemas.microsoft.com/deepzoom/2008">
  <Size Width="{width}" Height="{height}" />
</Image>
'''
        (map_directory / f"{name}.dzi").write_text(dzi, encoding="ascii")
        print(f"{name}: {width}x{height}, levels 0-{max_level}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("map-tiles"), help="Output directory for S3 upload")
    parser.add_argument("--tile-size", type=int, default=512)
    parser.add_argument("--quality", type=int, default=90)
    args = parser.parse_args()

    source_directory = args.output / "_sources"
    source_directory.mkdir(parents=True, exist_ok=True)
    for name, url in MAPS.items():
        source = download_source(name, url, source_directory)
        generate_pyramid(name, source, args.output, args.tile_size, args.quality)


if __name__ == "__main__":
    main()