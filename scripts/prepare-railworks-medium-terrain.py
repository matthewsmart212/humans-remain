"""Build the 1× and 2× district textures directly from the final 6× walking tiles.

Run from the repository root after finishing the walking ground. The full district
uses matching normal and bare textures at each whole-district detail level.
Optional positional arguments select the source and destination directories for art QA.
"""
from argparse import ArgumentParser
from pathlib import Path
from tempfile import TemporaryDirectory

from PIL import Image

ART = Path('public/survival/reclamation-depot-v13')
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


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path, nargs='?', default=ART)
    parser.add_argument('destination', type=Path, nargs='?', default=ART)
    args = parser.parse_args()
    args.destination.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=args.destination, prefix='.railworks-medium-') as staging:
        for bare, name in [(False, 'yard-medium'), (True, 'bare-medium')]:
            terrain = walking_terrain(args.source, bare)
            path = Path(staging) / f'{name}.webp'
            terrain.save(path, quality=91, method=5, alpha_quality=100)
            # A single downsampled source keeps every prop footprint, rail and
            # pavement course in the same location throughout a zoom change.
            overview = terrain.resize((COLS * CELL, ROWS * CELL), Image.Resampling.LANCZOS)
            overview.save(Path(staging) / ('bare-yard.webp' if bare else 'yard.webp'),
                          quality=94, method=5, alpha_quality=100)
        for path in sorted(Path(staging).glob('*.webp')):
            destination = args.destination / path.name
            path.replace(destination)
            print(f'{destination} ({destination.stat().st_size:,} bytes)')


if __name__ == '__main__':
    main()
