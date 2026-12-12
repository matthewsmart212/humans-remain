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
// The gate, crossing and stair flights must be passable in a straight line.
// A detour through a different flight would hide a broken landing.
const route = [
  ['South approach', 716, 1040],
  ['Open gate', 716, 906, 'direct'],
  ['Level crossing', 725, 825, 'crossing'],
  ['Central stair foot', 747, 685, 'direct'],
  ['Central stair landing', 747, 520, 'direct'],
  ['Upper stair foot', 759, 388, 'direct'],
  ['Restoration Hall', 760, 245, 'direct'],
  ['Upper promenade westbound', 618, 266],
  ['Signal cabin', 322, 247],
  ['Upper promenade eastbound', 618, 266],
  ['Upper stair landing', 760, 245],
  ['Middle terrace', 759, 388, 'direct'],
  ['Foundry apron', 905, 482],
  ['Salvage bay', 470, 510],
  ['West stair landing', 410, 510],
  ['West stair foot', 410, 682, 'direct'],
  ['Depot entrance', 475, 754],
  ['Press aisle', 795, 747],
  ['Press frontage', 809, 803],
  ['Wagon approach', 1015, 803, 'direct'],
  ['Press and wagon gap', 1015, 750, 'direct'],
  ['Crane pickup', 1035, 742, 'direct'],
  ['Crane service lane', 1280, 702],
  ['Loading apron', 1365, 735],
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
  const modules = ['depot-space', 'yard-approach', 'studio-play', 'survival-engine', 'authored-world', 'imported-art', 'outdoor-terrain',
    'yard-residents', 'camp-lighting', 'robot-yard-track', 'yard-shell-collision', 'depot-layout', 'world-layout'];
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
    mode: 'day, survival movement from outside the south gate', startSeconds: snap(session.tick * game.STEP),
  }));
  const stops = route.map(([name, u, v, leg]) => ({ name, leg, ...game.yardPoint(u, v) }));
  const [start, ...approach] = game.yardTrail.slice(0,-1).map(([x,y],i)=>({
    name:'Approach '+(i+1),leg:'direct',...game.depotPoint(x,y),
  }));
  const targets = [...approach, ...stops];
  const gate = game.yardPoint(716,1013), corner = game.depotPoint(12800,-6200);
  assert(distance(gate,corner)<1e-6,'The south gate must meet the original northeast corner');
  const crossing = targets.find(target => target.leg === 'crossing');
  const blocked = ({ x, y }) => game.worldBlocked(session, x, y, playerRadius);
  const crossed = (a, b) => game.depotCrossed(a.x, a.y, b.x, b.y, playerRadius);
  const railRadius = game.yardRailGauge * game.yardUnit / 2;
  const rails = game.yardRailSurvey.flatMap(track => track.slice(1).map(([u,v], i) =>
    [game.yardPoint(...track[i]), game.yardPoint(u,v)]));
  assert(rails.length && railRadius > 0, 'Expected surveyed railway and positive gauge');
  function railDistance(p) {
    let nearest = Infinity;
    for (const [a, b] of rails) nearest = Math.min(nearest, segmentDistance(p, a, b));
    return nearest;
  }
  // Only the short tail disappearing beneath the culvert meets the perimeter.
  const culvert = game.yardPoint(1345,895);
  assert(distance(rails.at(-1)[1], culvert) < game.yardUnit, 'Railway misses the culvert');
  for (const [a, b] of rails) {
    if (distance(b, culvert) > 50 * game.yardUnit)
      assert(!game.yardShellCrossed(a.x, a.y, b.x, b.y, railRadius), 'Track envelope intersects masonry');
  }
  // Negative controls catch a missing or disabled shell even on an empty layout.
  for (const [u,v] of [[650,955],[785,955],[518,576],[689,328],[822,570],[484,606],[1345,913]]) {
    const wall = game.yardPoint(u,v);
    assert(game.yardShellBlocked(wall.x, wall.y, playerRadius) && blocked(wall), 'Missing wall at ' + [u,v]);
  }
  for (const [u,v] of [[758,150],[314,411],[1001,465],[1354,439],[890,763],[1200,771],[1100,796]]) {
    const fixture = game.yardPoint(u,v);
    assert(!game.yardShellBlocked(fixture.x, fixture.y, playerRadius) && blocked(fixture), 'Missing fixture at ' + [u,v]);
  }
  assert(!blocked(start), start.name + ': starting footing is blocked');
  Object.assign(session.player, { x: start.x, y: start.y });
  game.stepYardResidents(session);
  console.log(JSON.stringify({ waypoint: start.name, inputFrames: 0, at: snap(session.tick * game.STEP) }));
  let totalFrames = 0;
  for (const target of targets) {
    assert(!blocked(target), target.name + ': target is blocked');
    const from = { x: session.player.x, y: session.player.y };
    const samples = Math.max(1, Math.ceil(distance(from, target) / 5));
    const points = Array.from({ length: samples + 1 }, (_, i) => ({
      x: from.x + (target.x - from.x) * i / samples,
      y: from.y + (target.y - from.y) * i / samples,
    }));
    const straight = !crossed(from, target) && points.every(p => !blocked(p));
    if (target.leg) assert(straight, target.name + ': direct walking lane is blocked');
    const path = straight ? [] : game.pathTo(from, target, session, Infinity, 28);
    assert(straight || path.length, target.name + ': no route found');
    let frames = 0, travelled = 0;
    for (const point of [...path, target]) {
      const limit = 360 + Math.ceil(distance(session.player, point) / 3);
      for (let i = 0; i < limit && distance(session.player, point) > 12; i++) {
        const {x, y} = session.player, d = distance(session.player, point);
        game.movePlayer(session, { x: (point.x - x) / d, y: (point.y - y) / d });
        assert(!blocked(session.player) && !crossed({x,y}, session.player), target.name + ': movement clipped through a wall or fixture');
        if (distance(session.player, crossing) > 24 * game.yardUnit) {
          assert(railDistance(session.player) >= playerRadius + railRadius, target.name + ': left the walkway for the rails');
        }
        session.tick++;
        game.stepYardResidents(session);
        frames++;
        travelled += distance(session.player, {x, y});
      }
      assert(distance(session.player, point) < 18, target.name + ': stopped early (' + snap(distance(session.player, point)) + ' away)');
    }
    assert(frames > 0 && travelled > 0, target.name + ': no actual movement');
    const clearance = railDistance(session.player);
    if (target.leg === 'crossing') assert(clearance <= railRadius, 'Level crossing misses the surveyed railway');
    else assert(clearance >= playerRadius + railRadius, target.name + ': standing position overlaps the track envelope');
    totalFrames += frames;
    console.log(JSON.stringify({
      waypoint: target.name, inputFrames: frames, travelled: snap(travelled), at: snap(session.tick * game.STEP),
      railCenterlineClearance: snap(clearance),
      feet: { x: snap(session.player.x), y: snap(session.player.y) },
    }));
  }
  console.log(JSON.stringify({ result: 'pass', inputFrames: totalFrames, railCenterlineClearance: snap(railDistance(session.player)) }));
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
