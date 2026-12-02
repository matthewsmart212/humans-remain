"""Build the 2× district terrain textures from the approved surveys and 6× walking tiles.

Run from the repository root after finishing the walking ground. The full district
uses one normal or bare texture between the small survey and the tiled walking view.
Optional positional arguments select the source and destination directories for art QA.
"""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image, ImageFilter

ART = Path('public/survival/reclamation-depot-v12')
COLS, ROWS = 6, 4
CELL = 256
WALK_SCALE = 6
MEDIUM_SCALE = 2
GUTTER = 2


def walking_terrain(source, bare):
    side = CELL * WALK_SCALE
    size = (COLS * side, ROWS * side)
    stitched = Image.new('RGBA', size)
    for row in range(ROWS):
        for col in range(COLS):
            edge = col in (0, COLS - 1) or row in (0, ROWS - 1)
            ground = source / f'ground-{col}-{row}.webp'
            bare_tile = source / f'bare-{col}-{row}.webp'
            # All edge cells and any planted interior cell have an explicit
            # cleared plate. Ordinary interior paving is shared across modes.
            path = bare_tile if bare and (edge or bare_tile.is_file()) else ground
            with Image.open(path) as tile:
                left = GUTTER if col else 0
                top = GUTTER if row else 0
                core = tile.crop((left, top, left + side, top + side))
                stitched.paste(core, (col * side, row * side))
    # A 3:1 Lanczos sample reaches beyond each tile's two native gutter pixels.
    # Strip all gutters first, then let the kernel span real neighbouring cores.
    # Pillow premultiplies RGBA while resampling the feathered outer boundary.
    return stitched.resize((COLS * CELL * MEDIUM_SCALE, ROWS * CELL * MEDIUM_SCALE),
                           Image.Resampling.LANCZOS)


def registered_terrain(source, bare):
    walking = walking_terrain(source, bare).convert('RGBa')
    survey_name = 'bare-yard.webp' if bare else 'yard.webp'
    with Image.open(source / survey_name) as overview:
        survey = overview.convert('RGBA').resize(walking.size, Image.Resampling.LANCZOS).convert('RGBa')

    # The 2× view still reads as the approved survey. Keep its cobble grouping
    # and moss pattern in the band resolvable at 1×, and keep the walking paint's
    # finer mortar, pitting and rail grain. A weaker broad correction also
    # preserves the survey's palette as this texture takes over at 1.15×.
    result = np.array(walking, dtype=np.float32)
    for radius, fraction in ((7.0, .20), (2.1, .12), (.68, .66)):
        blur = ImageFilter.GaussianBlur(radius)
        approved = np.asarray(survey.filter(blur), dtype=np.int16)
        detail = np.asarray(walking.filter(blur), dtype=np.int16)
        result[..., :3] += fraction * (approved[..., :3] - detail[..., :3])
    alpha = np.asarray(survey)[..., 3]
    result[..., :3] = np.clip(result[..., :3], 0, alpha[..., None])
    result[..., 3] = alpha
    premultiplied = Image.frombytes('RGBa', walking.size, np.rint(result).astype('uint8').tobytes())
    return premultiplied.convert('RGBA')


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', default=ART)
    parser.add_argument('destination', type=Path, nargs='?', default=ART)
    args = parser.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.destination, prefix='.railworks-medium-') as staging:
        for bare, name in [(False, 'yard-medium'), (True, 'bare-medium')]:
            terrain = registered_terrain(args.source, bare)
            path = Path(staging) / f'{name}.webp'
            terrain.save(path, quality=88, method=5, alpha_quality=100)
        for path in sorted(Path(staging).glob('*.webp')):
            destination = args.destination / path.name
            path.replace(destination)
            print(f'{destination}: {terrain.width}×{terrain.height}, {destination.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
