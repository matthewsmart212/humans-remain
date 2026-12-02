"""Compare two complete --yard-audit captures, including their real camera geometry.

Usage: python scripts/report-depot-yard-audit.py BEFORE AFTER OUTPUT.pdf
Needs Pillow, NumPy and ReportLab. Source PNGs are never painted over.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from reportlab import rl_config
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas


def read(root, part):
    return json.loads((root / (part + '.json')).read_text())


def photo(root, group, name):
    return Image.open(root / group / (name + '.png')).convert('RGB')


rl_config.useA85 = 0  # PDF supports binary JPEG streams directly.


def image_bytes(image, quality=79):
    data = io.BytesIO()
    image.save(data, format='JPEG', quality=quality, optimize=True)
    data.seek(0)
    return ImageReader(data)


def transition_error(root, frame, frames, group='landmarks'):
    """Register both screen views in world coordinates before measuring the change."""
    paired = frame['id'].replace('-zoom-out', '-zoom-in').replace('-pending', '-ready')
    companion = frames[paired]
    a = photo(root, group, frame['id'])
    b = photo(root, group, companion['id'])
    ax, ay, aw, ah = frame['bounds']
    bx, by, bw, bh = companion['bounds']
    aligned = b.transform(a.size, Image.Transform.AFFINE,
                          (aw / bw, 0, (ax - bx) * a.width / bw,
                           0, ah / bh, (ay - by) * a.height / bh),
                          resample=Image.Resampling.BICUBIC)
    # Restrict the comparison to the shared interior and measure at four-screen-
    # pixel scale, so subpixel filtering does not dominate a visible art change.
    crop = (12, 12, a.width - 12, a.height - 12)
    def sampled(im):
        region = im.crop(crop).filter(ImageFilter.GaussianBlur(2))
        return np.asarray(region.resize((region.width // 4, region.height // 4),
                                        Image.Resampling.BOX), dtype=np.float32)
    residual = np.abs(sampled(a) - sampled(aligned)).mean(axis=2)
    return float(residual.mean()), float(np.percentile(residual, 95))


def mosaic(root, group, matrix):
    extent_x, extent_y = matrix['extent']
    width = 1150
    scale = width / extent_x
    image = Image.new('RGB', (width, round(extent_y * scale)), '#222728')
    # Paste only the middle portion of each view. This preserves registration
    # in overlaps and keeps the full outer edge of each boundary camera.
    frames = matrix['frames']
    for i, frame in enumerate(frames):
        x, y, w, h = frame['bounds']
        row, col = frame['row'], frame['col']
        right = frames[i + 1]['bounds'][0] if col + 1 < matrix['cols'] else None
        below = frames[i + matrix['cols']]['bounds'][1] if row + 1 < matrix['rows'] else None
        left = (frames[i - 1]['bounds'][0] + w + x) / 2 if col else x
        top = (frames[i - matrix['cols']]['bounds'][1] + h + y) / 2 if row else y
        right = (right + x + w) / 2 if right is not None else x + w
        bottom = (below + y + h) / 2 if below is not None else y + h
        dest = tuple(round(k * scale) for k in (left, top, right, bottom))
        original = photo(root, group, frame['id'])
        box = tuple(round(k) for k in ((left - x) * original.width / w, (top - y) * original.height / h,
                                       (right - x) * original.width / w, (bottom - y) * original.height / h))
        image.paste(original.crop(box).resize((dest[2] - dest[0], dest[3] - dest[1]), Image.Resampling.LANCZOS), dest[:2])
    return image


PAGE_W, PAGE_H = 800, 660
MARGIN = 26
GAP = 12
COLUMN = (PAGE_W - MARGIN * 2 - GAP) / 2
CARD_H = COLUMN * 590 / 1280
INK = '#182323'
MUTED = '#50655e'


class AuditReport:
    def __init__(self, output):
        self.c = Canvas(str(output), pagesize=(PAGE_W, PAGE_H), pageCompression=1)
        self.c.setTitle('Reclamation Yard | Walking-camera audit')
        self.c.setAuthor('Humans Remain')
        self.c.setSubject('Matched gameplay captures, streamed image transitions and full walking-route coverage')
        self.page = 0
        self.bookmarks = set()

    def text(self, x, y, s, size=10, bold=False, color=INK):
        self.c.setFillColor(HexColor(color))
        self.c.setFont('Helvetica-Bold' if bold else 'Helvetica', size)
        self.c.drawString(x, PAGE_H - y, s)

    def picture(self, im, x, y, width, height, quality=79):
        self.c.drawImage(image_bytes(im, quality), x, PAGE_H - y - height, width=width, height=height)

    def start(self, title, subtitle):
        if self.page:
            self.c.showPage()
        self.page += 1
        chapter = title
        if title.startswith('Surface camera survey'):
            chapter = 'Surface survey (70 cameras)'
        elif title.startswith('Underground camera survey'):
            chapter = 'Underground survey (12 cameras)'
        elif title.startswith('Editable scenery'):
            chapter = 'Removal controls and exposed ground'
        if chapter not in self.bookmarks:
            self.bookmarks.add(chapter)
            key = 'page-' + str(self.page)
            self.c.bookmarkPage(key)
            self.c.addOutlineEntry(chapter, key)
        self.c.setFillColor(HexColor('#f8f6ee'))
        self.c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
        self.text(MARGIN, 22, 'HUMANS REMAIN  /  RECLAMATION YARD', 8, True, MUTED)
        self.text(MARGIN, 50, title, 23, True)
        self.text(MARGIN, 68, subtitle, 10, False, MUTED)
        self.text(PAGE_W - 48, PAGE_H - 11, str(self.page), 8, False, MUTED)

    def frame(self, root, group, name, x, y, width=COLUMN, keep=750):
        im = photo(root, group, name)
        im.thumbnail((keep, 1000), Image.Resampling.LANCZOS)
        self.picture(im, x, y, width, width * im.height / im.width, 72 if keep <= 800 else 82)

    def pair(self, before, after, group, name, top, keep=750):
        self.frame(before, group, name, MARGIN, top, keep=keep)
        self.frame(after, group, name, MARGIN + COLUMN + GAP, top, keep=keep)

    def columns(self, top):
        self.text(MARGIN, top, 'BEFORE', 8, True, MUTED)
        self.text(MARGIN + COLUMN + GAP, top, 'AFTER', 8, True, MUTED)


def cover(report, after, yard, shaft, route, passage):
    report.start('Walking-camera coverage', 'Daylight gameplay at 1280 x 590. Each labelled rectangle is an overlapping camera footprint.')
    def panel(group, data, trace, x, top, width):
        image = mosaic(after, group, data)
        ex, ey = data['extent']
        factor = width / ex
        height = ey * factor
        report.picture(image, x, top, width, height)
        canvas = report.c
        canvas.saveState()
        canvas.translate(x, PAGE_H - top)
        canvas.scale(factor, -factor)
        canvas.setStrokeColor(HexColor('#fff5c9'))
        canvas.setLineWidth(.65 / factor)
        for f in data['frames']:
            xx, yy, ww, hh = f['bounds']
            canvas.rect(xx, yy, ww, hh, stroke=1, fill=0)
        if trace:
            path = canvas.beginPath()
            path.moveTo(*trace[0])
            for pt in trace[1:]:
                path.lineTo(*pt)
            for color, line in [('#172d39', 2.4), ('#59e0d5', 1.25)]:
                canvas.setStrokeColor(HexColor(color))
                canvas.setLineWidth(line / factor)
                canvas.drawPath(path)
        canvas.restoreState()
        for f in data['frames']:
            xx, yy, ww, hh = f['bounds']
            xp, yp = x + (xx + ww / 2) * factor, top + (yy + hh / 2) * factor
            canvas.setFillColor(HexColor('#172323'))
            canvas.roundRect(xp - 7, PAGE_H - yp - 4, 14, 8, 1.3, fill=1, stroke=0)
            report.text(xp - 5, yp + 2.5, f['id'], 6, True, '#ffffff')
        return top + height
    panel('yard', yard, route['trace'], MARGIN, 85, 530)
    panel('shaft', shaft, passage['trace'], 572, 85, 202)
    report.text(572, 217, 'Underground passage', 13, True)
    report.text(572, 235, '12 cameras across the full scene.', 9)
    report.text(572, 250, 'The teal path joins the street stair', 9)
    report.text(572, 264, 'and the inner salvage hatch.', 9)
    report.text(572, 300, 'Surface route', 13, True)
    report.text(572, 318, f"{sum(s['reachable'] for s in route['sectors'])} of {len(route['sectors'])} sectors visited on foot.", 9)
    report.text(572, 333, f"{route['steps']:,} ordinary movement steps.", 9)
    report.text(572, 348, 'One continuous run from the latch.', 9)
    report.text(MARGIN, 475, 'How to read the photographs', 17, True)
    lines = [
        'The nine landmark pages compare the same registered camera before and after the changes. The next rows show ordinary motion.',
        'Each zoom comparison crosses the detail switch at the same footing and clock tick. Smaller residuals mean less art substitution.',
        'The surface and shaft matrices cover scenery behind buildings and cliffs as well as playable floor. Panned cells are identified.',
        'The final pages distinguish ordinary gameplay from diagnostic camera passes with editable objects removed.',
    ]
    for i, line in enumerate(lines):
        report.text(MARGIN, 497 + 19 * i, line, 10)
    submitted = {key for f in yard['frames'] for key in f['sources']}
    plants = {name for f in yard['frames'] for name in f.get('plants', [])}
    fixtures = {name for f in yard['frames'] for name in f.get('fixtures', [])}
    pages = sum(k.startswith('depotGroundTile-') for k in submitted)
    landmarks = sum(k.startswith('depotWalk-') for k in submitted)
    report.text(MARGIN, 584, f'The surface cameras drew {pages} terrain tiles, {landmarks} independent landmarks, '
                f'{len(fixtures)} service fixture types and {len(plants)} individual registered plants.', 10, True)
    report.text(MARGIN, 608, 'Source frames and bounds can be regenerated with scripts/check-depot-render.mjs --yard-audit.', 9, False, MUTED)


LANDMARK_NOTES = {
    '01': 'The open wire and gate reveal the shelf, cargo and ground inside the stores enclosure.',
    '02': 'The hazard-pattern gate closes across the same opening when the survivor stands back in the forecourt.',
    '03': 'The crane meets its base and the house has continuous lower walls. Oil storage and lamps stand on the court.',
    '04': 'The blurred marks beside the grand stair became individual cases. Removing their placement exposes the earth.',
    '05': 'The exchange tables, bins, roof supports and wheels meet the raised terrace without the old blurred boxes.',
    '06': 'The stocked shelves stand separately, with individual grounded stone groups visible in the grass to their right.',
    '07': 'The long sorting sheds meet their posts beside a recessed inspection trench. The separate hatch remains usable.',
    '08': 'The grated entry and elbow meet the retaining wall. The pipe mouth sits above the catchment in the woodland.',
    '09': 'The two patrols stand outside the hazard leaves. A masked survivor outline remains visible behind closed steel.',
}


def compare_landmarks(report, before, after):
    frames = [{x['id']: x for x in read(root, 'landmarks')['frames']} for root in (before, after)]
    standings = [f for key, f in frames[1].items() if key[:2].isdigit() and key.endswith('-standing')]
    measurements = {}
    for f in standings:
        name = f['id'].removesuffix('-standing')
        title = f['title'].replace('crate outline', 'apron')
        report.start(title, f"Landmark {name[:2]}     Survey footing {f['feet'][0]:.1f}, {f['feet'][1]:.1f}     Standing zoom {f['zoom']:.2f}")
        report.columns(85)
        report.pair(before, after, 'landmarks', f['id'], 90, 1280)
        report.text(MARGIN, 286, 'After walking with the ordinary movement input', 12, True)
        report.pair(before, after, 'landmarks', name + '-moving', 297, 990)
        report.text(MARGIN, 495, 'Pinch transition at the same position', 12, True)
        values = [transition_error(root, mode[name + '-zoom-out'], mode) for root, mode in zip((before, after), frames)]
        measurements[name] = values
        for i, (root, val) in enumerate(zip((before, after), values)):
            x = MARGIN + i * (COLUMN + GAP)
            report.text(x, 515, f"Registered mean change {val[0]:.2f} / 255     95th percentile {val[1]:.1f}", 10)
            for j, direction in enumerate(['zoom-out', 'zoom-in']):
                w = (COLUMN - 6) / 2
                report.frame(root, 'landmarks', name + '-' + direction, x + j * (w + 6), 524, w, 500)
                report.text(x + j * (w + 6), 623, 'Below threshold' if j == 0 else 'Above threshold', 9, False, MUTED)
        report.text(MARGIN, 644, LANDMARK_NOTES[name[:2]], 9, False, MUTED)
    return measurements


def terrace_returns(report, before, after):
    report.start('West and east terrace returns',
                 'The two rail-topped wall runs follow the terrain around the ends of the raised northern court.')
    report.columns(88)
    for i, (name, label) in enumerate([('C1', 'Western return'), ('C7', 'Eastern return')]):
        y = 112 + i * 240
        report.text(MARGIN, y, name + '    ' + label, 12, True)
        report.pair(before, after, 'yard', name, y + 9, keep=1280)
    report.text(MARGIN, 577, 'The earlier straight collision lines cut across the faded ground. The restored stone piers and rails now follow their surveyed feet.', 9)
    report.text(MARGIN, 596, 'The same continuous input replay visits all 70 surface sectors using the revised wall and equipment collisions.', 9)


def grid(report, before, after, group, title):
    data = read(after, group)
    for start in range(0, len(data['frames']), 3):
        cells = data['frames'][start:start + 3]
        report.start(title + '   ' + cells[0]['id'] + ' - ' + cells[-1]['id'],
                     'Both captures use the same registered walking-scale camera. Labels give footing or the panned-camera centre.')
        report.columns(85)
        for n, cell in enumerate(cells):
            top = 101 + n * 185
            xy = cell['feet'] if cell['mode'] == 'player-follow' else [cell['bounds'][i] + cell['bounds'][i+2]/2 for i in (0, 1)]
            report.text(MARGIN, top, f"{cell['id']}    {cell['mode'].replace('-', ' ')}    {xy[0]:.0f}, {xy[1]:.0f}", 9, True)
            report.pair(before, after, group, cell['id'], top + 4, 650)


def streaming(report, before, after):
    frames = [{x['id']: x for x in read(root, 'streaming')['frames']} for root in (before, after)]
    pending = [f for f in frames[1].values() if f['id'].endswith('-pending')]
    measures = {}
    for start in range(0, len(pending), 3):
        report.start('First frame after a pan',
                     'The same walking camera renders once with local detail images delayed and again when they arrive.')
        report.text(MARGIN, 84, 'AFTER  /  LOCAL DETAIL PENDING', 8, True, MUTED)
        report.text(MARGIN + COLUMN + GAP, 84, 'AFTER  /  LOCAL DETAIL READY', 8, True, MUTED)
        for i, frame in enumerate(pending[start:start+3]):
            old, new = (transition_error(root, scene[frame['id']], scene, 'streaming')
                        for root, scene in zip((before, after), frames))
            name = frame['id'].removesuffix('-pending')
            measures[name] = [old, new]
            y = 102 + i * 184
            report.text(MARGIN, y, f"{name}     Registered mean change (0-255)    Before {old[0]:.2f}    After {new[0]:.2f}", 9, True)
            report.frame(after, 'streaming', frame['id'], MARGIN, y + 4, keep=690)
            report.frame(after, 'streaming', name + '-ready', MARGIN + COLUMN + GAP, y + 4, keep=690)
    return measures


def diagnostics(report, before, after):
    baseline = {x['id']: x for x in read(before, 'occlusion')['frames']}
    current = read(after, 'occlusion')['frames']
    poses = [x for x in current if 'visibleBodyPixels' in x]
    for start in range(0, len(poses), 3):
        report.start('Actor depth and visibility', 'Actor-only pixel controls compare the visible body and masked outline against a second render at the same position.')
        report.columns(85)
        for i, frame in enumerate(poses[start:start+3]):
            top = 102 + i * 185
            for k, data in enumerate([baseline[frame['id']], frame]):
                label = frame['id'].replace('-', ' ')
                report.text(MARGIN + k * (COLUMN + GAP), top,
                            f"{label}    Body {data['visibleBodyPixels']} px    Outline {data['outlinePixels']} px", 9, True)
            report.pair(before, after, 'occlusion', frame['id'], top + 3, 750)
    for frame in current:
        if not frame.get('removed'):
            continue
        item = frame['id'].removesuffix('-removed')
        report.start('Editable scenery   /   ' + item.replace('-', ' '),
                     'The top row shows ordinary gameplay. The lower row removes the same placed objects from both scene layouts.')
        report.columns(87)
        report.pair(before, after, 'placements', item + '-present', 94, 1050)
        report.text(MARGIN, 303, 'After removing the editable scenery', 13, True)
        report.pair(before, after, 'placements', item + '-removed', 316, 1050)
        report.text(MARGIN, 521, 'Removed placements', 10, True)
        report.text(MARGIN, 539, ', '.join(x.removeprefix('railworks-') for x in frame['removed']), 10)


def contacts(report, after):
    traced = read(after, 'contacts')
    fs = traced['fixtures']
    report.start('Cargo, equipment and lamp contact',
                 'The normal collision engine tested each actor position with the prop in place and again after its removal.')
    report.text(MARGIN, 105, 'Fixture', 11, True)
    report.text(355, 105, 'Survey footing', 11, True)
    report.text(487, 105, 'Blocked by this object', 11, True)
    report.text(655, 105, 'Walkable', 11, True)
    for i, f in enumerate(fs):
        y = 131 + i * 24
        label = f['id'].removeprefix('railworks-service-').rsplit('-', 2)[0].replace('-', ' ')
        report.text(MARGIN, y, label, 10)
        report.text(355, y, f"{f['foot'][0]:.0f}, {f['foot'][1]:.0f}", 10)
        report.text(487, y, f"{f['blockedByThisObject']} / {f['samples']}", 10)
        report.text(655, y, f"{f['open']} / {f['samples']}", 10)
    report.text(MARGIN, 571, 'Samples form a 12 x 15 grid through each painted bounding box using a survivor collision radius of 19 world units.', 10)
    fixed = ', '.join(f"({c['foot'][0]}, {c['foot'][1]})" for c in traced['fixedCases'])
    report.text(MARGIN, 615, f'The three fixed cases inside the store fence also block independently at {fixed}.', 10, True)
    report.text(MARGIN, 590, 'Other scene geometry can also block a point. Only positions freed by removing this specific object count in the third column.', 9)


def replay(report, after):
    for group, label, data in [('route', 'Continuous yard walk', read(after, 'route')),
                               ('passage', 'Street hatch to salvage hatch', read(after, 'passage'))]:
        for start in range(0, len(data['frames']), 6):
            chunk = data['frames'][start:start + 6]
            report.start(label, 'These frames come from the same uninterrupted movement replay. Step counts identify successive positions.')
            for i, f in enumerate(chunk):
                x = MARGIN + i % 2 * (COLUMN + GAP)
                y = 95 + i // 2 * 184
                report.text(x, y, f"{f['id']}    Step {f['step']:,}", 9, True)
                report.frame(after, group, f['id'], x, y + 5, keep=715)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('before', type=Path)
    parser.add_argument('after', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--check-transitions', action='store_true',
                        help='Fail if a photographed pinch switches to a visibly different painting')
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    r = AuditReport(args.output)
    before, after = args.before, args.after
    cover(r, after, read(after, 'yard'), read(after, 'shaft'), read(after, 'route'), read(after, 'passage'))
    measures = compare_landmarks(r, before, after)
    terrace_returns(r, before, after)
    grid(r, before, after, 'yard', 'Surface camera survey')
    grid(r, before, after, 'shaft', 'Underground camera survey')
    first_frames = streaming(r, before, after)
    diagnostics(r, before, after)
    contacts(r, after)
    replay(r, after)
    r.c.save()
    print(f"{r.page} pages, {args.output.stat().st_size:,} bytes")
    print(json.dumps({'pinch': measures, 'pending': first_frames}, indent=2))
    if args.check_transitions:
        # All nine original substitutions exceeded 6 mean and 22 at p95.
        # The allowed margin retains normal sampling/LOD differences in fine
        # grass, leaves and gridwork at slightly different camera scales.
        failures = [name for name, (_, (mean, p95)) in measures.items()
                    if mean > 3 or p95 > 10]
        waiting_failures = [name for name, (_, (mean, p95)) in first_frames.items()
                            if mean > 2.5 or p95 > 8]
        if failures or waiting_failures:
            raise SystemExit('Visible art substitution on pinch ' + str(failures)
                             + ' or on arrival of a local texture ' + str(waiting_failures))


if __name__ == '__main__':
    main()
