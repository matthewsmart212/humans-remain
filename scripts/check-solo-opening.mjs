import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const sources = ['authored-world', 'imported-art', 'studio-play', 'studio-combat', 'survival-engine',
 'field-kit', 'loot-chest', 'quick-items', 'world-layout', 'player-gear', 'run-progression',
 'chest-inventory', 'station-access', 'expedition-inventory', 'scene-travel', 'run-save'];
const bundle = await build({
 stdin:{contents:sources.map(id => `export * from './src/${id}';`).join('\n'), resolveDir:process.cwd()},
 platform:'node', bundle:true, format:'esm', write:false,
});
const game = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const snapshot = JSON.parse(readFileSync(process.argv[2] ?? 'native/assets/world-snapshot.json', 'utf8'));
game.installImportedArt(snapshot.records);
const layout = game.prepareAuthoredWorld(snapshot.layout);
const fresh = (map = layout) => game.createCampPlaySession(map, undefined, 'survival');
const step = (w, x = 0, y = 0, held = false) => game.stepCampPlaySession(w, {x,y}, false, held);
const kit = new game.FieldKitController();
function tap(w) {
 assert(kit.press(w, kit.sample(w).action));
 kit.release();
}

// The Survival starter has no legacy bat. Check actual results, not just button labels.
for (const tool of [null, 'woodenKnife', 'scrapKnife']) {
 const w = fresh();
 assert.equal(w.tools.bat, false);
 if (tool) {
  game.gear(w).bag[tool] = 1;
  assert(game.selectQuickItem(w, tool));
 }
 const enemy = game.spawnCombatEnemyAt(w, 'scrap-walker', {x:w.player.x + 72, y:w.player.y});
 tap(w);
 assert(enemy.hp < enemy.maxHp, `${tool ?? 'Fists'} must land a hit in Survival`);
 if (tool) assert.equal(enemy.maxHp - enemy.hp, game.GEAR[tool].damage);
 assert(!game.attack(w), 'Cooldown still applies');
}

const w = fresh(), chest = game.campLootChest(w);
assert.equal(game.nearbyLootChest(w), null, 'The chest is not in range from spawn');
for (let i = 0; i < 40; i++) step(w, 0, 1);
assert(w.player.y < chest.y && !game.worldBlocked(w, w.player.x, w.player.y));
assert.equal(game.nearbyLootChest(w)?.id, chest.id, 'Approach from spawn without circling behind the fire');
tap(w);
assert(!w.stationPanel, 'The opening animation still plays');
for (let i = 0; i < game.LOOT_CHEST_OPEN_TICKS + game.LOOT_CHEST_REVEAL_HOLD_TICKS; i++) step(w);
assert.equal(w.stationPanel, 'rare-cache');
assert.equal(game.takeAllLootChestRewards(w), 3);
w.stationPanel = undefined;
Object.assign(w.player, {x:chest.x, y:chest.y + 65});
tap(w);
assert.equal(w.stationPanel, 'rare-cache', 'The original approach still works');
assert.equal(game.takeAllLootChestRewards(w), 0, 'Both sides share the same supplies');

// Keep the player still after chopping. Logs should be a single Collect away.
const tree = game.newPlacement('art_tree_oak_forked', 900, 1000);
const grove = fresh({...game.emptyLayout(), spawn:{x:900,y:1072}, items:[tree]});
game.gear(grove).bag.woodenAxe = 1;
assert(game.selectQuickItem(grove, 'woodenAxe'));
assert(kit.press(grove, kit.sample(grove).action));
for (let i = 0; i < 400 && !grove.loot.some(l => l.sourceTreeId); i++) step(grove, 0, 0, true);
kit.release();
assert(!game.pickupTarget(grove), 'Logs cannot be taken in flight');
for (let i = 0; i < 60; i++) step(grove);
const logs = game.pickupTarget(grove);
assert(logs && logs.sourceTreeId === tree.id && !game.worldBlocked(grove, logs.x, logs.y, 12));
tap(grove);
assert.equal(grove.bag.pallets, 4);
assert(!game.pickupTarget(grove));
console.log('PASS Survival punches and knives, starter chest from both sides, reachable log drops.');

// Open the HQ chest using the actual starter kit. A warehouse only stores building materials.
w.stationPanel = undefined;
assert(game.selectQuickItem(w, 'woodenAxe'));
Object.assign(w.player, game.headquartersDock(game.headquartersBench(w)));
assert(game.openHeadquarters(w));
assert(!game.openHeadquartersStorage(w), 'The ruined shelter has no working storage');
assert.equal(game.addInventory(w, 'pallets', 4), 4);
assert(game.restoreCampBuilding(w, 'headquarters'));
assert(!game.transferGear(w, 'woodenAxe', false), 'Viewing plans does not open storage');
assert(game.openHeadquartersStorage(w));
assert.equal(kit.sample(w).stationPanel, 'storage');
assert.equal(game.moveChestItem(w, 'woodenAxe', 'pack', 1), 1);
assert.equal(w.player.equipped, null);
assert.equal(game.moveChestItem(w, 'woodenAxe', 'pack', 1), 0);
assert(game.chestItems(w, 'chest').some(item => item.id === 'woodenAxe'));
const travel = new game.SceneTravel(w, {pin(){}, prepare:async () => {}, ready:() => true});
const save = game.decodeRun(game.encodeRun(travel));
const restored = save.worlds.find(([id]) => id === save.currentId)[1];
assert(!restored.stationPanel && game.openHeadquarters(restored) && game.openHeadquartersStorage(restored));
const scrap = game.addInventory(restored, 'scrap', 999);
assert.equal(game.moveChestItem(restored, 'woodenAxe', 'chest', 1), 0, 'Pack full');
assert.equal(game.moveChestItem(restored, 'scrap', 'pack', 'all'), scrap);
assert.equal(game.storedCount(restored, 'scrap'), scrap);
assert.equal(game.moveChestItem(restored, 'woodenAxe', 'chest', 1), 1);
assert.equal(game.gear(restored).bag.woodenAxe, 1);
restored.player.x += 1200;
assert.equal(game.moveChestItem(restored, 'woodenAxe', 'pack', 1), 0, 'A stale panel cannot transfer gear');
assert(!kit.sample(restored).stationPanel, 'Moving out of reach closes the chest');
console.log('PASS Repaired HQ access, gear storage across reload, capacity and distance checks.');
