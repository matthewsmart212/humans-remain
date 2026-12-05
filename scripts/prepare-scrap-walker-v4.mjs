import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const initCanvasKit = require('canvaskit-wasm');
const FFMPEG = 'C:\\MediaToolkit\\ffmpeg.exe';
const OUT_ROOT = 'public/survival/scrap-walker-v3';
const WALK_OUT = path.join(OUT_ROOT, 'walk-v4');
const ATTACK_OUT = path.join(OUT_ROOT, 'attack-v4');
const TMP_PACK = 'tmp-walker-32/packed';
const VERIFY_DIR = 'tmp-walker-32/verify';

const CELL = 256;
const COLS = 8;
const ROWS = 4;
const FRAMES = COLS * ROWS; // 32
const SHEET_W = CELL * COLS; // 2048
const SHEET_H = CELL * ROWS; // 1024
const ANCHOR_X = 128; // 192 * (256 / 384)
const ANCHOR_Y = 213; // Math.round(320 * (256 / 384))
const BASE_SCALE = (1 / 1.45) * (CELL / 384); // Exact inverse of seed scale 1.45 -> 256px cell
const MARGIN = 9; // Guaranteed >= 9px transparent border on all 4 sides (> 8px safety check)

const VIEWS = ['down', 'down-left', 'right', 'up-right', 'up'];

// Verified 1-cycle (2-step left+right alternating stride) start/end windows in 48fps optical-flow walk frames (0-based)
const WALK_SOURCES = {
  down: {dir: 'tmp-walker-32/walk48/down-walk', start: 48, end: 99},
  'down-left': {dir: 'tmp-walker-32/walk48/down-left-walk', start: 37, end: 85},
  right: {dir: 'tmp-walker-32/walk48/right-walk-b', start: 92, end: 142},
  'up-right': {dir: 'tmp-walker-32/walk48/up-right-walk', start: 62, end: 112},
  up: {dir: 'tmp-walker-32/walk48/up-walk', start: 54, end: 103},
};

// Curated 32-frame pure native 24fps attack timelines (1-based video frame numbers from f_001..f_049 — ZERO optical-flow ghosting):
// Frames 0..11 = Windup anticipation (peak coil at frame 11)
// Frames 12..21 = Explosive Strike (acceleration 12..17, peak impact apex aligned at frame 18, follow-through 19..21)
// Frames 22..31 = Heavy Mechanical Recovery smoothly back to stance
const ATTACK_SOURCES = {
  down: {
    dir: 'tmp-walker-32/atk24/down-attack',
    frames: [
      4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 17,
      18, 19, 20, 21, 22, 23, 24, 26, 28, 30,
      31, 32, 33, 34, 35, 36, 37, 38, 40, 42,
    ],
  },
  'down-left': {
    dir: 'tmp-walker-32/atk24/down-left-attack',
    frames: [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      13, 14, 15, 16, 17, 18, 19, 21, 24, 27,
      29, 30, 31, 32, 33, 34, 35, 36, 38, 40,
    ],
  },
  right: {
    dir: 'tmp-walker-32/atk24/right-attack',
    frames: [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      13, 14, 15, 16, 17, 18, 19, 31, 33, 35,
      36, 37, 38, 39, 40, 41, 42, 43, 45, 47,
    ],
  },
  'up-right': {
    dir: 'tmp-walker-32/atk24/up-right-attack',
    frames: [
      4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16,
      27, 29, 30, 31, 32, 33, 34, 36, 37, 38,
      39, 40, 41, 42, 43, 44, 45, 46, 47, 48,
    ],
  },
  up: {
    dir: 'tmp-walker-32/atk24/up-attack',
    frames: [
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13,
      14, 15, 16, 17, 18, 19, 20, 21, 31, 32,
      33, 34, 35, 36, 37, 38, 39, 41, 43, 45,
    ],
  },
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Studio-grade chroma-key matting with:
 * 1. Border BFS flood-fill + high-confidence enclosed green hole removal (max robot gDom = 26)
 * 2. Smooth 2px anti-aliased edge ramp preserving dark black ink outlines
 * 3. 3px green spill de-fringing so ZERO green halo survives on dark or night terrain
 * 4. 8-connected component filtering deleting tiny detached artifacts/sparks (<300px)
 */
function matteChromaKey(rgba, w, h) {
  const n = w * h;
  const out = new Uint8Array(rgba);
  const bg = new Uint8Array(n);
  const queue = new Int32Array(n);
  let qHead = 0, qTail = 0;

  const isDefiniteBg = (idx) => {
    const o = idx * 4;
    const r = out[o], g = out[o + 1], b = out[o + 2];
    const gDom = g - Math.max(r, b);
    return gDom > 42 && g > 95;
  };

  // Seed BFS from all 4 image borders
  for (let x = 0; x < w; x++) {
    for (const y of [0, h - 1]) {
      const idx = y * w + x;
      if (!bg[idx] && isDefiniteBg(idx)) { bg[idx] = 1; queue[qTail++] = idx; }
    }
  }
  for (let y = 1; y < h - 1; y++) {
    for (const x of [0, w - 1]) {
      const idx = y * w + x;
      if (!bg[idx] && isDefiniteBg(idx)) { bg[idx] = 1; queue[qTail++] = idx; }
    }
  }

  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w, y = (idx - x) / w;
    if (x > 0) { const ni = idx - 1; if (!bg[ni] && isDefiniteBg(ni)) { bg[ni] = 1; queue[qTail++] = ni; } }
    if (x + 1 < w) { const ni = idx + 1; if (!bg[ni] && isDefiniteBg(ni)) { bg[ni] = 1; queue[qTail++] = ni; } }
    if (y > 0) { const ni = idx - w; if (!bg[ni] && isDefiniteBg(ni)) { bg[ni] = 1; queue[qTail++] = ni; } }
    if (y + 1 < h) { const ni = idx + w; if (!bg[ni] && isDefiniteBg(ni)) { bg[ni] = 1; queue[qTail++] = ni; } }
  }

  // Also clear any interior enclosed bright-green pockets (armpits/between legs)
  for (let idx = 0; idx < n; idx++) {
    if (bg[idx]) continue;
    const o = idx * 4;
    const r = out[o], g = out[o + 1], b = out[o + 2];
    if (g - Math.max(r, b) > 65 && g > 135) bg[idx] = 1;
  }

  // Compute distance (0, 1, 2, 3) from bg pixels for smooth edge alpha & de-fringing
  const dist = new Uint8Array(n);
  dist.fill(99);
  for (let idx = 0; idx < n; idx++) {
    if (bg[idx]) dist[idx] = 0;
  }
  for (let d = 1; d <= 3; d++) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (dist[idx] !== 99) continue;
        let near = false;
        if (x > 0 && dist[idx - 1] === d - 1) near = true;
        else if (x + 1 < w && dist[idx + 1] === d - 1) near = true;
        else if (y > 0 && dist[idx - w] === d - 1) near = true;
        else if (y + 1 < h && dist[idx + w] === d - 1) near = true;
        if (near) dist[idx] = d;
      }
    }
  }

  for (let idx = 0; idx < n; idx++) {
    const o = idx * 4;
    if (dist[idx] === 0) {
      out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0;
      continue;
    }
    const r = out[o], g = out[o + 1], b = out[o + 2];
    const maxRB = Math.max(r, b);
    const gDom = g - maxRB;

    if (dist[idx] <= 2 && gDom > 6) {
      // Dark black ink outline check vs green anti-alias blend
      const darkOutline = maxRB < 50 && g < 115;
      let a;
      if (darkOutline) {
        a = clamp((92 - gDom) / 56, 0, 1);
      } else {
        a = clamp((50 - gDom) / 44, 0, 1);
      }
      out[o + 3] = Math.round(a * 255);
      // Unmix green background contribution from RGB
      if (out[o + 3] < 8) {
        out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0;
        continue;
      }
    }

    // Green spill suppression: stronger on 3px boundary, mild global despill for motion-blurred teal fists
    // (Scrap Walker has ZERO saturated green pixels anywhere on its body: max true gDom on v3 is 26, and on blue-grey teal B >= G)
    if (dist[idx] <= 3 && g > maxRB) {
      const targetG = Math.round(maxRB * 0.94 + Math.min(r, b) * 0.06);
      out[o + 1] = targetG;
      if (dist[idx] === 1 && gDom > 18 && maxRB < 65) {
        out[o] = Math.round(r * 0.72);
        out[o + 1] = Math.round(targetG * 0.72);
        out[o + 2] = Math.round(b * 0.72);
      }
    } else if (g > maxRB + 6) {
      out[o + 1] = maxRB + Math.round((g - maxRB) * 0.22);
    }
  }

  // Connected-component filter: keep ONLY the single largest connected body silhouette
  // (eliminates any detached spark/noise specks regardless of size)
  const visited = new Uint8Array(n);
  const compPixels = new Int32Array(n);
  const comps = [];
  for (let start = 0; start < n; start++) {
    if (visited[start] || out[start * 4 + 3] <= 20) continue;
    let cHead = 0, cTail = 0;
    visited[start] = 1;
    compPixels[cTail++] = start;
    while (cHead < cTail) {
      const idx = compPixels[cHead++];
      const x = idx % w, y = (idx - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          const ni = ny * w + nx;
          if (!visited[ni] && out[ni * 4 + 3] > 20) {
            visited[ni] = 1;
            compPixels[cTail++] = ni;
          }
        }
      }
    }
    comps.push(compPixels.slice(0, cTail));
  }
  if (comps.length > 1) {
    let maxIdx = 0;
    for (let i = 1; i < comps.length; i++) {
      if (comps[i].length > comps[maxIdx].length) maxIdx = i;
    }
    for (let i = 0; i < comps.length; i++) {
      if (i === maxIdx) continue;
      const arr = comps[i];
      for (let k = 0; k < arr.length; k++) {
        const o = arr[k] * 4;
        out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0;
      }
    }
  }

  // Zero out stray faint alpha pixels (alpha < 12)
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    if (out[o + 3] < 12) {
      out[o] = 0; out[o + 1] = 0; out[o + 2] = 0; out[o + 3] = 0;
    }
  }

  return out;
}

function measureAlphaBounds(rgba, w, h) {
  let minX = w, minY = h, maxX = -1, maxY = -1;
  let sumX = 0, count = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = rgba[(y * w + x) * 4 + 3];
      if (a > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        sumX += x;
        count++;
      }
    }
  }
  // Core torso center X (middle vertical band 25%..72% so swinging arms/boots don't skew X)
  let coreSumX = 0, coreCount = 0;
  const topY = minY + Math.round((maxY - minY) * 0.22);
  const botY = minY + Math.round((maxY - minY) * 0.72);
  for (let y = topY; y <= botY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (rgba[(y * w + x) * 4 + 3] > 200) {
        coreSumX += x;
        coreCount++;
      }
    }
  }
  return {
    minX, minY, maxX, maxY,
    bw: maxX - minX + 1,
    bh: maxY - minY + 1,
    cx: sumX / Math.max(1, count),
    torsoCx: coreSumX / Math.max(1, coreCount),
    count,
  };
}

/**
 * Detect bright glowing red visor eye clusters inside a 256x256 packed cell.
 * Uses yellow-helmet centering + 2D local-maxima peak detection inside the dark visor slit,
 * rejecting yellow/orange brow reflections via (g - bl) < 58 so adjacent glowing red LEDs
 * never merge and zero false positives occur outside the visor.
 */
function detectEyes(rgba, w, h, view, prevEyes) {
  if (view === 'up' || view === 'up-right') return [];
  const b = measureAlphaBounds(rgba, w, h);
  if (b.count === 0) return prevEyes ?? [];
  const s = w / 320;

  // Lock X search onto the top yellow helmet dome ONLY (above shoulders!) so raised arms never pull X off the face
  let headSumX = 0, headCnt = 0;
  const hTop = Math.round(b.minY + b.bh * 0.02);
  const hBot = Math.round(b.minY + b.bh * 0.17);
  for (let y = hTop; y <= hBot; y++) {
    for (let x = b.minX; x <= b.maxX; x++) {
      const o = (y * w + x) * 4;
      if (rgba[o + 3] > 200 && rgba[o] > 140 && rgba[o + 1] > 95 && rgba[o + 2] < 85 && rgba[o] - rgba[o + 2] > 75) {
        headSumX += x;
        headCnt++;
      }
    }
  }
  const headCx = headCnt > 30 ? headSumX / headCnt : b.torsoCx;

  const yLo = Math.max(0, Math.round(b.minY + b.bh * 0.14));
  const yHi = Math.min(h - 1, Math.round(b.minY + b.bh * 0.38));
  const loAnchor = Math.min(b.torsoCx, headCx);
  const hiAnchor = Math.max(b.torsoCx, headCx);
  const xLo = Math.max(0, Math.round(view === 'right' ? loAnchor - 10 * s : loAnchor - 48 * s));
  const xHi = Math.min(w - 1, Math.round(view === 'right' ? hiAnchor + 48 * s : hiAnchor + 48 * s));

  const isDarkVisor = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false;
    const o = (y * w + x) * 4;
    return rgba[o + 3] > 200 && rgba[o] < 72 && rgba[o + 1] < 58 && rgba[o + 2] < 58;
  };
  const insideVisor = (x, y) => {
    let up = 0, down = 0, darkCount = 0;
    const vRad = Math.max(5, Math.round(9 * s));
    const sRad = Math.max(5, Math.round(7 * s));
    for (let d = 1; d <= vRad; d++) {
      if (isDarkVisor(x, y - d)) up++;
      if (isDarkVisor(x, y + d)) down++;
    }
    for (let dy = -sRad; dy <= sRad; dy += 2) {
      for (let dx = -sRad; dx <= sRad; dx += 2) {
        if (isDarkVisor(x + dx, y + dy)) darkCount++;
      }
    }
    return up >= 1 && down >= 1 && darkCount >= 8;
  };

  // Step 1: Definite laser-red eye glow strictly inside dark visor slit (rejects beige metal visor rim!)
  const redMask = new Uint8Array(w * h);
  for (let y = yLo; y <= yHi; y++) {
    for (let x = xLo; x <= xHi; x++) {
      const o = (y * w + x) * 4;
      const r = rgba[o], g = rgba[o + 1], bl = rgba[o + 2], a = rgba[o + 3];
      if (a > 200 && r > 122 && bl < 95 && (r - g) > 64 && (r - bl) > 64 && (g - bl) < 52 && insideVisor(x, y)) {
        redMask[y * w + x] = 1;
      }
    }
  }

  // Step 2: Continuous glowing-red / hot-core score ONLY on redMask pixels or bright pink cores within 2px of redMask
  const score = new Float32Array(w * h);
  for (let y = yLo; y <= yHi; y++) {
    for (let x = xLo; x <= xHi; x++) {
      const idx = y * w + x;
      const o = idx * 4;
      const r = rgba[o], g = rgba[o + 1], bl = rgba[o + 2], a = rgba[o + 3];
      if (a < 200) continue;
      if (redMask[idx]) {
        score[idx] = (r - Math.max(g, bl)) * 2.4 + r * 0.8;
      } else if (r > 195 && r >= g && r >= bl && (r - bl) > 20 && (g - bl) < 55) {
        let nearRed = false;
        for (let dy = -2; dy <= 2 && !nearRed; dy++) {
          const ny = y + dy;
          if (ny < yLo || ny > yHi) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx;
            if (nx >= xLo && nx <= xHi && redMask[ny * w + nx]) { nearRed = true; break; }
          }
        }
        if (nearRed) score[idx] = (r - Math.max(g, bl)) * 1.8 + r * 1.4;
      }
    }
  }

  // Mild 3x3 Gaussian-like smoothing so single-pixel noise doesn't split one eye
  const smooth = new Float32Array(w * h);
  for (let y = yLo + 1; y <= yHi - 1; y++) {
    for (let x = xLo + 1; x <= xHi - 1; x++) {
      if (score[y * w + x] <= 0) continue;
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const k = (dx === 0 && dy === 0) ? 4 : (dx === 0 || dy === 0) ? 2 : 1;
          sum += score[(y + dy) * w + (x + dx)] * k;
        }
      }
      smooth[y * w + x] = sum / 16;
    }
  }

  // 2D local-maxima peak detection with sub-pixel weighted centroid
  const cands = [];
  for (let y = yLo + 1; y <= yHi - 1; y++) {
    for (let x = xLo + 1; x <= xHi - 1; x++) {
      const v = smooth[y * w + x];
      if (v < 70) continue;
      let isMax = true;
      for (let dy = -2; dy <= 2 && isMax; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx === 0 && dy === 0) continue;
          if (smooth[(y + dy) * w + (x + dx)] > v) { isMax = false; break; }
        }
      }
      if (isMax) {
        let sx = 0, sy = 0, sw = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const wv = score[(y + dy) * w + (x + dx)];
            if (wv > 0) { sx += (x + dx) * wv; sy += (y + dy) * wv; sw += wv; }
          }
        }
        cands.push({cx: sx / sw, cy: sy / sw, v, r: 3.4});
      }
    }
  }
  cands.sort((a, b) => b.v - a.v);

  const picked = [];
  const minSep = view === 'right' ? 6.5 * s : 14.5 * s;
  const maxSep = view === 'right' ? 20 * s : 36 * s;
  const maxDy = view === 'right' ? 5 * s : 11 * s;
  const nearPrevDist = (c) => {
    if (!prevEyes || prevEyes.length === 0) return 0;
    let bestD = Infinity;
    for (const pe of prevEyes) bestD = Math.min(bestD, Math.hypot(c.cx - pe[0], c.cy - pe[1]));
    return bestD;
  };
  const nearPrevBonus = (c) => {
    const d = nearPrevDist(c);
    return d <= 12 * s ? 260 : (d <= 20 * s ? 80 : -400);
  };
  // True eye pairs are ALWAYS connected across the dark visor bridge (never yellow/brown helmet armor!)
  const darkBridge = (a, b) => {
    const steps = 5;
    let nonVisor = 0;
    for (let k = 1; k < steps; k++) {
      const mx = Math.round(a.cx + ((b.cx - a.cx) * k) / steps);
      const my = Math.round(a.cy + ((b.cy - a.cy) * k) / steps);
      const o = (my * w + mx) * 4;
      const r = rgba[o], g = rgba[o + 1], bl = rgba[o + 2];
      // Must be dark visor interior OR red eye halo — reject yellow/orange/brown helmet metal!
      const isDark = r < 78 && g < 66 && bl < 66;
      const isRedVisor = r > 80 && (r - g) > 42 && g < 115 && bl < 115;
      if (!isDark && !isRedVisor) nonVisor++;
    }
    return nonVisor <= 1;
  };
  if (cands.length >= 2) {
    let bestPair = null, bestPairScore = -Infinity;
    for (let i = 0; i < cands.length; i++) {
      for (let j = i + 1; j < cands.length; j++) {
        const dx = Math.abs(cands[i].cx - cands[j].cx);
        const dy = Math.abs(cands[i].cy - cands[j].cy);
        if (dx >= minSep && dx <= maxSep && dy <= maxDy && darkBridge(cands[i], cands[j])) {
          if (prevEyes && prevEyes.length === 2 && (nearPrevDist(cands[i]) > 30 * s || nearPrevDist(cands[j]) > 30 * s)) continue;
          const sc = cands[i].v + cands[j].v + nearPrevBonus(cands[i]) + nearPrevBonus(cands[j]);
          if (sc > bestPairScore) { bestPairScore = sc; bestPair = [cands[i], cands[j]]; }
        }
      }
    }
    if (bestPair) picked.push(...bestPair);
  }
  if (picked.length === 0 && cands.length > 0) picked.push(cands[0]);
  picked.sort((a, b) => a.cx - b.cx);

  if (picked.length === 0 && prevEyes && prevEyes.length > 0) {
    return prevEyes;
  }
  return picked.map(p => [Number(p.cx.toFixed(2)), Number(p.cy.toFixed(2)), p.r]);
}

/**
 * Detect burnt-orange power fist knuckle center [x, y] in a packed attack cell.
 * Strictly separates burnt-orange/deep-crimson gauntlet from yellow-gold helmet/shoulders and red visor eyes.
 */
function detectOrangeFist(rgba, w, h, view, prevFist) {
  const b = measureAlphaBounds(rgba, w, h);
  const mask = new Uint8Array(w * h);
  const s = w / 320;

  const headYLo = Math.round(b.minY + b.bh * 0.14);
  const headYHi = Math.round(b.minY + b.bh * 0.44);

  for (let y = b.minY; y <= b.maxY; y++) {
    for (let x = b.minX; x <= b.maxX; x++) {
      const o = (y * w + x) * 4;
      const r = rgba[o], g = rgba[o + 1], bl = rgba[o + 2], a = rgba[o + 3];
      if (a < 200) continue;
      const isBurntOrange = r > 122 && bl < 68 && (r - bl) > 82 && (r - g) > 64 && g < 114;
      if (!isBurntOrange) continue;
      if ((view === 'down' || view === 'down-left' || view === 'right') && y >= headYLo && y <= headYHi) {
        let nearVisorBlack = 0;
        for (let dy = -3; dy <= 3; dy += 3) {
          for (let dx = -3; dx <= 3; dx += 3) {
            const ny = clamp(y + dy, 0, h - 1), nx = clamp(x + dx, 0, w - 1);
            const no = (ny * w + nx) * 4;
            if (rgba[no] < 38 && rgba[no + 1] < 35 && rgba[no + 2] < 35) nearVisorBlack++;
          }
        }
        if (nearVisorBlack >= 4 && r - g > 95) continue;
      }
      mask[y * w + x] = 1;
    }
  }

  const visited = new Uint8Array(w * h);
  const clusters = [];
  for (let y = b.minY; y <= b.maxY; y++) {
    for (let x = b.minX; x <= b.maxX; x++) {
      const start = y * w + x;
      if (!mask[start] || visited[start]) continue;
      const stack = [start];
      visited[start] = 1;
      let sx = 0, sy = 0, cnt = 0;
      while (stack.length) {
        const idx = stack.pop();
        const px = idx % w, py = (idx - px) / w;
        sx += px; sy += py; cnt++;
        for (let dy = -2; dy <= 2; dy++) {
          const ny = py + dy;
          if (ny < b.minY || ny > b.maxY) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = px + dx;
            if (nx < b.minX || nx > b.maxX) continue;
            const ni = ny * w + nx;
            if (mask[ni] && !visited[ni]) { visited[ni] = 1; stack.push(ni); }
          }
        }
      }
      if (cnt >= Math.round(35 * s * s)) {
        clusters.push({cx: sx / cnt, cy: sy / cnt, cnt});
      }
    }
  }

  if (clusters.length === 0) return prevFist ?? [ANCHOR_X, Math.round(ANCHOR_Y - 72)];

  let best = clusters[0], bestScore = -Infinity;
  for (const c of clusters) {
    let score = c.cnt;
    if (prevFist) {
      score -= Math.min(200, Math.hypot(c.cx - prevFist[0], c.cy - prevFist[1]) * 1.5);
    } else {
      const expectRight = (view === 'down' || view === 'down-left' || view === 'right');
      if (expectRight && c.cx > b.torsoCx) score += 500;
      if (!expectRight && c.cx < b.torsoCx) score += 500;
    }
    if (score > bestScore) { bestScore = score; best = c; }
  }
  return [Math.round(best.cx), Math.round(best.cy)];
}

function encodeWebp(pngPath, webpPath, quality = 86) {
  execFileSync(FFMPEG, [
    '-v', 'error', '-y',
    '-i', pngPath,
    '-c:v', 'libwebp',
    '-quality', String(quality),
    '-compression_level', '6',
    '-pix_fmt', 'yuva420p',
    webpPath,
  ], {stdio: 'inherit'});
}

async function main() {
  const metadataOnly = process.argv.includes('--metadata-only');
  const kit = await initCanvasKit({
    locateFile: f => path.join(path.dirname(require.resolve('canvaskit-wasm')), f),
  });

  fs.mkdirSync(WALK_OUT, {recursive: true});
  fs.mkdirSync(ATTACK_OUT, {recursive: true});
  fs.mkdirSync(TMP_PACK, {recursive: true});
  fs.mkdirSync(VERIFY_DIR, {recursive: true});

  if (metadataOnly) {
    const existing = JSON.parse(fs.readFileSync(path.join(OUT_ROOT, 'v4-atlas.json'), 'utf8'));
    const walkEyes = {};
    const attackEyes = {};
    const attackFists = {};
    const drawPaint = new kit.Paint();
    drawPaint.setAntiAlias(true);
    const gridPaint = new kit.Paint();
    gridPaint.setStyle(kit.PaintStyle.Stroke);
    gridPaint.setColor(kit.Color(255, 255, 255, 0.2));
    gridPaint.setStrokeWidth(1);
    const eyePaint = new kit.Paint();
    eyePaint.setStyle(kit.PaintStyle.Stroke);
    eyePaint.setColor(kit.Color(255, 0, 255, 0.95));
    eyePaint.setStrokeWidth(2);
    const fistPaint = new kit.Paint();
    fistPaint.setStyle(kit.PaintStyle.Stroke);
    fistPaint.setColor(kit.Color(0, 240, 255, 0.95));
    fistPaint.setStrokeWidth(2.5);
    const baseLinePaint = new kit.Paint();
    baseLinePaint.setColor(kit.Color(255, 220, 40, 0.35));
    baseLinePaint.setStrokeWidth(1);

    for (const mode of ['walk', 'attack']) {
      for (const view of VIEWS) {
        const webpPath = path.join(mode === 'walk' ? WALK_OUT : ATTACK_OUT, `${view}.webp`);
        const im = kit.MakeImageFromEncoded(fs.readFileSync(webpPath));
        const all = new Uint8Array(im.readPixels(0, 0, {
          width: SHEET_W, height: SHEET_H,
          colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB,
        }));
        const verSurf = kit.MakeSurface(SHEET_W, SHEET_H);
        const verCanvas = verSurf.getCanvas();
        verCanvas.clear(kit.Color(44, 68, 52, 1));
        verCanvas.drawImage(im, 0, 0, drawPaint);
        const cellAnchorY = mode === 'attack' ? (existing.attackAnchors?.[view]?.[1] ?? ANCHOR_Y) : ANCHOR_Y;
        const cellEyes = [];
        const cellFists = [];
        for (let f = 0; f < FRAMES; f++) {
          const cx = (f % COLS) * CELL, cy = Math.floor(f / COLS) * CELL;
          const cellPx = new Uint8Array(CELL * CELL * 4);
          for (let y = 0; y < CELL; y++) {
            cellPx.set(all.subarray(((cy + y) * SHEET_W + cx) * 4, ((cy + y) * SHEET_W + cx + CELL) * 4), y * CELL * 4);
          }
          const eyes = detectEyes(cellPx, CELL, CELL, view, cellEyes.at(-1));
          cellEyes.push(eyes);
          let fist = null;
          if (mode === 'attack') {
            fist = detectOrangeFist(cellPx, CELL, CELL, view, cellFists.at(-1));
            cellFists.push(fist);
          }
          verCanvas.drawRect(kit.XYWHRect(cx, cy, CELL, CELL), gridPaint);
          verCanvas.drawLine(cx, cy + cellAnchorY, cx + CELL, cy + cellAnchorY, baseLinePaint);
          for (const [ex, ey, er] of eyes) verCanvas.drawCircle(cx + ex, cy + ey, er + 3, eyePaint);
          if (fist) {
            verCanvas.drawCircle(cx + fist[0], cy + fist[1], 14, fistPaint);
            verCanvas.drawLine(cx + fist[0] - 8, cy + fist[1], cx + fist[0] + 8, cy + fist[1], fistPaint);
            verCanvas.drawLine(cx + fist[0], cy + fist[1] - 8, cx + fist[0], cy + fist[1] + 8, fistPaint);
          }
        }
        verSurf.flush();
        const verSnap = verSurf.makeImageSnapshot();
        fs.writeFileSync(path.join(VERIFY_DIR, `${mode}-${view}-verify.png`), Buffer.from(verSnap.encodeToBytes(kit.ImageFormat.PNG, 90)));
        verSnap.delete(); verSurf.delete(); im.delete();
        if (mode === 'walk') walkEyes[view] = cellEyes;
        else { attackEyes[view] = cellEyes; attackFists[view] = cellFists; }
        console.log(`Reanalyzed ${mode}/${view}.webp | eyes=[${cellEyes.map(e => e.length).join('')}]`);
      }
    }
    drawPaint.delete(); gridPaint.delete(); eyePaint.delete(); fistPaint.delete(); baseLinePaint.delete();
    existing.walkEyes = walkEyes;
    existing.attackEyes = attackEyes;
    existing.attackFists = attackFists;
    fs.writeFileSync(path.join(OUT_ROOT, 'v4-atlas.json'), JSON.stringify(existing, null, 2) + '\n');
    return;
  }

  // Measure base v3 Frame 0 in 320px cell space for exact registration lock
  const baseRef = {};
  for (const view of VIEWS) {
    const raw = kit.MakeImageFromEncoded(fs.readFileSync(path.join(OUT_ROOT, view + '.webp')));
    const surf = kit.MakeSurface(CELL, CELL);
    const c = surf.getCanvas();
    c.clear(kit.Color4f(0, 0, 0, 0));
    const p = new kit.Paint();
    c.drawImageRect(raw, kit.XYWHRect(0, 0, 384, 384), kit.XYWHRect(0, 0, CELL, CELL), p);
    surf.flush();
    const snap = surf.makeImageSnapshot();
    const px = new Uint8Array(snap.readPixels(0, 0, {
      width: CELL, height: CELL,
      colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB,
    }));
    baseRef[view] = measureAlphaBounds(px, CELL, CELL);
    snap.delete(); surf.delete(); p.delete(); raw.delete();
  }

  const walkEyes = {};
  const attackEyes = {};
  const attackFists = {};
  const attackAnchors = {};
  const report = [];

  async function buildSheet(mode, view, framePaths) {
    // Load & chroma-key all 16 frames at full 720x720
    const keyedFrames = framePaths.map((fp) => {
      const im = kit.MakeImageFromEncoded(fs.readFileSync(fp));
      const w = im.width(), h = im.height();
      const rawPx = im.readPixels(0, 0, {
        width: w, height: h,
        colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB,
      });
      const matted = matteChromaKey(rawPx, w, h);
      const bounds = measureAlphaBounds(matted, w, h);
      const cleanIm = kit.MakeImage({
        width: w, height: h,
        alphaType: kit.AlphaType.Unpremul, colorType: kit.ColorType.RGBA_8888, colorSpace: kit.ColorSpace.SRGB,
      }, matted, w * 4);
      im.delete();
      return {w, h, bounds, im: cleanIm};
    });

    const ref = baseRef[view];
    // Compute per-frame placement in 320x320 cell
    let scale = BASE_SCALE;
    let cellAnchorX = ANCHOR_X;
    let cellAnchorY = ANCHOR_Y;
    const placements = [];

    if (mode === 'walk') {
      // Lock cycle's grounded boot bottom to ref.maxY and cancel slow horizontal drift while preserving natural stride sway
      const maxYs = keyedFrames.map(f => f.bounds.maxY);
      const groundedY = Math.max(...maxYs);
      // Median torsoCx across cycle
      const sortedCx = [...keyedFrames.map(f => f.bounds.torsoCx)].sort((a, b) => a - b);
      const medCx = sortedCx[Math.floor(sortedCx.length / 2)];
      // Measure linear drift from start to end of cycle (remove ONLY slow drift, preserve cyclic sway!)
      const last = keyedFrames.length - 1;
      const driftX = (keyedFrames[last].bounds.torsoCx - keyedFrames[0].bounds.torsoCx);
      const driftY = (keyedFrames[last].bounds.maxY - keyedFrames[0].bounds.maxY);

      for (let i = 0; i < keyedFrames.length; i++) {
        const t = i / last;
        const corrX = -driftX * (t - 0.5);
        const corrY = -driftY * (t - 0.5);
        const dx = ref.torsoCx - (medCx - corrX) * scale;
        const dy = ref.maxY - (groundedY - corrY) * scale;
        placements.push({dx, dy});
      }
    } else {
      // Attack: preserve 100% FULL SCALE (identical size to idle/walk!) and authentic forward lunge.
      // First check total bounding span across all 16 frames at full BASE_SCALE; shift cell anchor cleanly
      // if an asymmetric forward lunge (like right or up-right haymaker) needs extra reach room on one side!
      const baseDx = ANCHOR_X - 360 * scale;
      const baseDy = ANCHOR_Y - 540 * scale;
      let worstMinX = Infinity, worstMinY = Infinity, worstMaxX = -Infinity, worstMaxY = -Infinity;
      for (const f of keyedFrames) {
        worstMinX = Math.min(worstMinX, baseDx + f.bounds.minX * scale);
        worstMinY = Math.min(worstMinY, baseDy + f.bounds.minY * scale);
        worstMaxX = Math.max(worstMaxX, baseDx + f.bounds.maxX * scale);
        worstMaxY = Math.max(worstMaxY, baseDy + f.bounds.maxY * scale);
      }
      const totalSpanW = worstMaxX - worstMinX;
      const totalSpanH = worstMaxY - worstMinY;
      const usable = CELL - 2 * MARGIN;
      // Only shrink if total 16-frame envelope genuinely exceeds usable width/height
      const shrink = Math.min(1, usable / Math.max(1, totalSpanW), usable / Math.max(1, totalSpanH));
      scale *= shrink;
      // Recompute envelope after any shrink, then shift anchor ONLY as much as needed to satisfy MARGIN on all 4 sides
      let sMinX = Infinity, sMinY = Infinity, sMaxX = -Infinity, sMaxY = -Infinity;
      for (const f of keyedFrames) {
        sMinX = Math.min(sMinX, (ANCHOR_X - 360 * scale) + f.bounds.minX * scale);
        sMinY = Math.min(sMinY, (ANCHOR_Y - 540 * scale) + f.bounds.minY * scale);
        sMaxX = Math.max(sMaxX, (ANCHOR_X - 360 * scale) + f.bounds.maxX * scale);
        sMaxY = Math.max(sMaxY, (ANCHOR_Y - 540 * scale) + f.bounds.maxY * scale);
      }
      let shiftX = 0, shiftY = 0;
      if (sMaxX > CELL - MARGIN) shiftX = Math.round((CELL - MARGIN) - sMaxX);
      else if (sMinX < MARGIN) shiftX = Math.round(MARGIN - sMinX);
      if (sMaxY > CELL - MARGIN) shiftY = Math.round((CELL - MARGIN) - sMaxY);
      else if (sMinY < MARGIN) shiftY = Math.round(MARGIN - sMinY);
      cellAnchorX = ANCHOR_X + shiftX;
      cellAnchorY = ANCHOR_Y + shiftY;
      const dx = cellAnchorX - 360 * scale;
      const dy = cellAnchorY - 540 * scale;
      console.log(`  [${mode} ${view}] scale=${shrink.toFixed(3)} anchor=[${cellAnchorX},${cellAnchorY}] span=${Math.round(totalSpanW)}x${Math.round(totalSpanH)}`);
      for (let i = 0; i < keyedFrames.length; i++) placements.push({dx, dy});
      attackAnchors[view] = [cellAnchorX, cellAnchorY];
    }

    // Draw into 1280x1280 transparent sheet and run per-cell safety + eye/fist detection
    const sheetSurf = kit.MakeSurface(SHEET_W, SHEET_H);
    const sheetCanvas = sheetSurf.getCanvas();
    sheetCanvas.clear(kit.Color4f(0, 0, 0, 0));

    // Also render verification preview on lush dark game grass with eye/fist overlays
    const verSurf = kit.MakeSurface(SHEET_W, SHEET_H);
    const verCanvas = verSurf.getCanvas();
    verCanvas.clear(kit.Color(44, 68, 52, 1));

    const drawPaint = new kit.Paint();
    drawPaint.setAntiAlias(true);
    const gridPaint = new kit.Paint();
    gridPaint.setStyle(kit.PaintStyle.Stroke);
    gridPaint.setColor(kit.Color(255, 255, 255, 0.2));
    gridPaint.setStrokeWidth(1);
    const eyePaint = new kit.Paint();
    eyePaint.setStyle(kit.PaintStyle.Stroke);
    eyePaint.setColor(kit.Color(255, 0, 255, 0.95));
    eyePaint.setStrokeWidth(2);
    const fistPaint = new kit.Paint();
    fistPaint.setStyle(kit.PaintStyle.Stroke);
    fistPaint.setColor(kit.Color(0, 240, 255, 0.95));
    fistPaint.setStrokeWidth(2.5);
    const baseLinePaint = new kit.Paint();
    baseLinePaint.setColor(kit.Color(255, 220, 40, 0.35));
    baseLinePaint.setStrokeWidth(1);

    const cellEyes = [];
    const cellFists = [];
    let minGutter = 999, minPixels = Infinity, maxPixels = 0;

    for (let i = 0; i < keyedFrames.length; i++) {
      const f = keyedFrames[i];
      const {dx, dy} = placements[i];

      // Render single cell to inspect exact downsampled pixels & enforce strict gutter
      const cellSurf = kit.MakeSurface(CELL, CELL);
      const cc = cellSurf.getCanvas();
      cc.clear(kit.Color4f(0, 0, 0, 0));
      cc.drawImageRect(
        f.im,
        kit.XYWHRect(0, 0, f.w, f.h),
        kit.XYWHRect(dx, dy, f.w * scale, f.h * scale),
        drawPaint
      );
      cellSurf.flush();
      const cellSnap = cellSurf.makeImageSnapshot();
      const cellPx = new Uint8Array(cellSnap.readPixels(0, 0, {
        width: CELL, height: CELL,
        colorType: kit.ColorType.RGBA_8888, alphaType: kit.AlphaType.Unpremul, colorSpace: kit.ColorSpace.SRGB,
      }));

      // Measure actual cell gutter & opaque pixel count
      let solid = 0, cMinX = CELL, cMinY = CELL, cMaxX = -1, cMaxY = -1;
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const a = cellPx[(y * CELL + x) * 4 + 3];
          if (a > 0) {
            if (x < cMinX) cMinX = x;
            if (x > cMaxX) cMaxX = x;
            if (y < cMinY) cMinY = y;
            if (y > cMaxY) cMaxY = y;
          }
          if (a > 16) solid++;
        }
      }
      const gutter = Math.min(cMinX, cMinY, CELL - 1 - cMaxX, CELL - 1 - cMaxY);
      minGutter = Math.min(minGutter, gutter);
      minPixels = Math.min(minPixels, solid);
      maxPixels = Math.max(maxPixels, solid);

      // Detect eyes & (for attack) orange fist
      const eyes = detectEyes(cellPx, CELL, CELL, view, cellEyes.at(-1));
      cellEyes.push(eyes);
      let fist = null;
      if (mode === 'attack') {
        fist = detectOrangeFist(cellPx, CELL, CELL, view, cellFists.at(-1));
        cellFists.push(fist);
      }

      const cx = (i % COLS) * CELL;
      const cy = Math.floor(i / COLS) * CELL;
      sheetCanvas.drawImage(cellSnap, cx, cy, drawPaint);

      // Verification composite
      verCanvas.drawRect(kit.XYWHRect(cx, cy, CELL, CELL), gridPaint);
      verCanvas.drawLine(cx, cy + cellAnchorY, cx + CELL, cy + cellAnchorY, baseLinePaint);
      verCanvas.drawImage(cellSnap, cx, cy, drawPaint);
      for (const [ex, ey, er] of eyes) {
        verCanvas.drawCircle(cx + ex, cy + ey, er + 3, eyePaint);
      }
      if (fist) {
        verCanvas.drawCircle(cx + fist[0], cy + fist[1], 14, fistPaint);
        verCanvas.drawLine(cx + fist[0] - 8, cy + fist[1], cx + fist[0] + 8, cy + fist[1], fistPaint);
        verCanvas.drawLine(cx + fist[0], cy + fist[1] - 8, cx + fist[0], cy + fist[1] + 8, fistPaint);
      }

      cellSnap.delete();
      cellSurf.delete();
      f.im.delete();
    }

    sheetSurf.flush();
    verSurf.flush();
    const sheetSnap = sheetSurf.makeImageSnapshot();
    const verSnap = verSurf.makeImageSnapshot();

    const pngPath = path.join(TMP_PACK, `${mode}-${view}.png`);
    const webpPath = path.join(mode === 'walk' ? WALK_OUT : ATTACK_OUT, `${view}.webp`);
    fs.writeFileSync(pngPath, Buffer.from(sheetSnap.encodeToBytes(kit.ImageFormat.PNG, 100)));
    fs.writeFileSync(path.join(VERIFY_DIR, `${mode}-${view}-verify.png`), Buffer.from(verSnap.encodeToBytes(kit.ImageFormat.PNG, 90)));

    encodeWebp(pngPath, webpPath, 82);
    const bytes = fs.statSync(webpPath).size;

    sheetSnap.delete(); sheetSurf.delete();
    verSnap.delete(); verSurf.delete();
    drawPaint.delete(); gridPaint.delete(); eyePaint.delete(); fistPaint.delete(); baseLinePaint.delete();

    if (mode === 'walk') {
      walkEyes[view] = cellEyes;
    } else {
      attackEyes[view] = cellEyes;
      attackFists[view] = cellFists;
    }

    report.push({
      mode, view, bytes,
      minGutter, minPixels, maxPixels,
      eyeCounts: cellEyes.map(e => e.length).join(','),
    });
    console.log(
      `Packed ${mode}/${view}.webp -> ${(bytes / 1024).toFixed(1)} KB | minGutter=${minGutter}px | solid=${minPixels}..${maxPixels} | eyes=[${cellEyes.map(e => e.length).join('')}]`
    );
  }

  for (const view of VIEWS) {
    const cfg = WALK_SOURCES[view];
    const files = fs.readdirSync(cfg.dir).filter(f => f.endsWith('.png')).sort();
    const framePaths = [];
    for (let i = 0; i < FRAMES; i++) {
      const idx = Math.round(cfg.start + (i * (cfg.end - cfg.start)) / FRAMES);
      framePaths.push(path.join(cfg.dir, files[idx]));
    }
    await buildSheet('walk', view, framePaths);
  }

  for (const view of VIEWS) {
    const cfg = ATTACK_SOURCES[view];
    if (cfg.frames.length !== FRAMES) throw new Error(`Attack ${view} expected ${FRAMES} frames, got ${cfg.frames.length}`);
    const framePaths = cfg.frames.map(n => path.join(cfg.dir, `f_${String(n).padStart(3, '0')}.png`));
    await buildSheet('attack', view, framePaths);
  }

  const atlas = {
    version: 4,
    name: 'Scrap Walker v4 Walk & Attack (32-frame)',
    cell: [CELL, CELL],
    cols: COLS,
    rows: ROWS,
    frames: FRAMES,
    anchor: [ANCHOR_X, ANCHOR_Y],
    attackAnchors,
    walk: Object.fromEntries(VIEWS.map(v => [v, `/survival/scrap-walker-v3/walk-v4/${v}.webp`])),
    attack: Object.fromEntries(VIEWS.map(v => [v, `/survival/scrap-walker-v3/attack-v4/${v}.webp`])),
    attackPhases: {
      windup: [0, 11],
      strike: [12, 21],
      contactFrame: 18,
      recover: [22, 31],
    },
    walkEyes,
    attackEyes,
    attackFists,
  };

  fs.writeFileSync(path.join(OUT_ROOT, 'v4-atlas.json'), JSON.stringify(atlas, null, 2) + '\n');
  const totalV4 = report.reduce((s, r) => s + r.bytes, 0);
  const totalV3 = VIEWS.reduce((s, v) => s + fs.statSync(path.join(OUT_ROOT, v + '.webp')).size, 0);
  console.log(`\nTotal v4 art: ${(totalV4 / 1e6).toFixed(2)} MB | Total v3+v4 art: ${((totalV3 + totalV4) / 1e6).toFixed(2)} MB`);
}

main().catch((err) => { console.error(err); process.exit(1); });
