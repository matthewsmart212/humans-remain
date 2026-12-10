#!/usr/bin/env node
// Local rehearsal only. This uses normal player movement but doesn't simulate a full game session.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { build } from 'esbuild';

const usage = 'Usage: node scripts/check-environment-yard-route.mjs --world <snapshot.json> [--at <start simulation seconds>]';
const playerRadius = 19;
const route = [
  ['Upper foundry', 915, 411],
  ['East service stair', 1005, 535],
  ['Freight sorter aisle', 1020, 586],
  ['Lower press aisle', 845, 598],
  ['Cooling belt pickup', 801, 576],
  ['Rail-side viewing apron', 1011, 674],
];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const snap = number => Number(number.toFixed(3));

function segmentDistance(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return distance(p, {x: a.x + t * dx, y: a.y + t * dy});
}

async function rehearse({ world, at }) {
  const path = resolve(world);
  const text = readFileSync(path);
  const saved = JSON.parse(text);
  assert((Number.isSafeInteger(saved.revision) && saved.revision >= 0 || saved.schemaVersion === 1 && typeof saved.updatedAt === 'string') && Array.isArray(saved.layout?.items)
    && Array.isArray(saved.records), 'Use a bundled or downloaded published snapshot with layout.items and artwork records.');
  const modules = ['depot-space', 'studio-play', 'survival-engine', 'authored-world', 'imported-art', 'outdoor-terrain',
    'yard-residents', 'camp-lighting', 'robot-yard-track', 'robot-yard-works-cycle', 'robot-yard-rail-operations',
    'robot-yard-downhill-line', 'world-layout'];
  const result = await build({
    stdin: { contents: modules.map(name => "export * from './src/" + name + "';").join('\n'),
      resolveDir: fileURLToPath(new URL('../', import.meta.url)) },
    bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error',
  });
  const game = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
  game.installImportedArt(saved.records);
  const checked = game.validateLayout(saved.layout);
  assert(checked.layout && !checked.errors.length, checked.errors.join(' '));
  const session = game.createCampPlaySession(game.prepareAuthoredWorld(checked.layout), undefined, 'survival');
  session.outdoorReady = new Set(game.OUTDOOR_TILES.map(tile => tile.key));
  game.setWorldTimeOfDay(session, 'day', true);
  session.tick = Math.round(at / game.STEP);
  console.log(JSON.stringify({
    snapshot: path, snapshotSha: createHash('sha256').update(text).digest('hex'),
    layoutRevision: saved.revision ?? null, layoutUpdatedAt: saved.updatedAt ?? saved.layout.updatedAt ?? null,
    mode: 'day, survival movement; one local spawn at upper foundry', startSeconds: snap(session.tick * game.STEP),
  }));
  const [start, ...targets] = route.map(([name, u, v]) => ({ name, ...game.yardPoint(u, v) }));
  const blocked = ({ x, y }) => game.worldBlocked(session, x, y, playerRadius);
  assert(!blocked(start), start.name + ': starting footing is blocked');
  Object.assign(session.player, { x: start.x, y: start.y });
  game.stepYardResidents(session);
  function stationStatus() {
    const time = session.tick * game.STEP;
    const works = game.yardWorksAt(time);
    return {
      at: snap(time), furnace: works.furnace.phase, cooling: works.stations.cooling.active,
      coolingBeltMoving: game.yardDownhillBeltAt(works.time).active,
      rail: game.yardRailOperationAt(time).phase,
    };
  }
  console.log(JSON.stringify({ waypoint: start.name, inputFrames: 0, ...stationStatus() }));
  let totalFrames = 0;
  for (const target of targets) {
    assert(!blocked(target), target.name + ': target is blocked');
    const from = { x: session.player.x, y: session.player.y };
    const samples = Math.max(1, Math.ceil(distance(from, target) / 5));
    const points = Array.from({ length: samples + 1 }, (_, i) => ({
      x: from.x + (target.x - from.x) * i / samples,
      y: from.y + (target.y - from.y) * i / samples,
    }));
    const straight = points.every(p => !blocked(p));
    const path = straight ? [] : game.pathTo(from, target, session, Infinity, 28);
    assert(straight || path.length, target.name + ': no route found');
    let frames = 0, travelled = 0;
    for (const point of [...path, target]) {
      const limit = 360 + Math.ceil(distance(session.player, point) / 3);
      for (let i = 0; i < limit && distance(session.player, point) > 12; i++) {
        const {x, y} = session.player, d = distance(session.player, point);
        game.movePlayer(session, { x: (point.x - x) / d, y: (point.y - y) / d });
        session.tick++;
        game.stepYardResidents(session);
        frames++;
        travelled += distance(session.player, {x, y});
      }
      assert(distance(session.player, point) < 18, target.name + ': stopped early (' + snap(distance(session.player, point)) + ' away)');
    }
    assert(frames > 0 && travelled > 0, target.name + ': no actual movement');
    totalFrames += frames;
    console.log(JSON.stringify({
      waypoint: target.name, inputFrames: frames, travelled: snap(travelled), ...stationStatus(),
      feet: { x: snap(session.player.x), y: snap(session.player.y) },
    }));
  }
  // Stand clear of both surveyed tracks, not just clear of static collisions.
  const railClearance = Math.min(...game.yardRailSurvey.flatMap(track => track.slice(1).map(([u,v], i) =>
    segmentDistance(session.player, game.yardPoint(...track[i]), game.yardPoint(u,v)))));
  assert(railClearance >= playerRadius + game.yardRailGauge * game.yardUnit / 2, 'Final footing overlaps the track envelope');
  console.log(JSON.stringify({ result: 'pass', inputFrames: totalFrames, railCenterlineClearance: snap(railClearance) }));
}

try {
  const { values } = parseArgs({ options: { world: { type: 'string' }, at: { type: 'string', default: '19.6' }, help: { type: 'boolean' } } });
  if (values.help) console.log(usage);
  else {
    if (!values.world?.trim()) throw new Error(usage);
    const at = Number(values.at);
    assert(values.at.trim() && Number.isFinite(at) && at >= 0 && at <= 3600, '--at must be simulation seconds between 0 and 3600');
    await rehearse({ world: values.world, at });
  }
} catch (error) {
  console.error('Yard route rehearsal failed: ' + error.message);
  process.exitCode = 1;
}
