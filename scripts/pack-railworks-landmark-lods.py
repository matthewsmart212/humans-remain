"""Downsample each final walking sprite into its registered editor and map frames."""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ART = ROOT / "public/survival"
OLD = ART / "reclamation-depot-v12"
OUT = ART / "reclamation-depot-v13"
SRC = ROOT / "src"
frames = json.loads((SRC / "railworks-survey-atlas.json").read_text())
width = max(x + w + 2 for x, _, w, _ in frames.values())
height = max(y + h + 2 for _, y, _, h in frames.values())
atlas = Image.new("RGBA", (width, height))
revised = []
OUT.mkdir(parents=True, exist_ok=True)
for name, (x, y, w, h) in frames.items():
    file = name + ".webp"
    master = OUT / file
    if master.is_file():
        revised.append(name)
    else:
        master = OLD / file
    with Image.open(master) as im:
        assert im.size == (w * 8, h * 8), master
        art = im.convert("RGBA")
        # Pillow resamples RGBA with premultiplied alpha to keep gutters clean.
        atlas.paste(art.resize((w, h), Image.Resampling.LANCZOS), (x, y))
        art.resize((w * 4, h * 4), Image.Resampling.LANCZOS).save(
            OUT / ("preview-" + file), quality=91, method=5, alpha_quality=100)
atlas.save(OUT / "landmarks-overview.webp", lossless=True, method=5)
(SRC / "railworks-revised-landmarks.json").write_text(json.dumps(sorted(revised), indent=1) + "\n")
