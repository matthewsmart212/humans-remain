# Living Reclamation Depot

## Production layout

The existing walls, stairs, entrances and surveyed railway are retained. The
depot reads as a former human site repurposed by machines. The electrical annex
is accessed from the east service aisle: its old south frontage is now a closed
brick wall, with the transformer and controls set into the side opening.

The rail shuttle follows the registered siding and turnout, taking cargo out
through the east gate. One simulation clock coordinates the stop, conveyor,
hoist, wagon and tender. The articulated service arm uses the existing painted
steel, with its base fixed to the ground. The shift is ambient: rail vehicles do
not damage or trap the player, and the scene works with reduced motion enabled.

## Review in normal play

1. From the east crossing, watch the coupled wagon and powered carrier clear the
   wall opening in both directions.
2. Walk under the gantry and watch one loading cycle. Check that the grab meets
   the cargo, the cargo goes onto the wagon, and the tender attends the controls.
3. Walk up the service stair and approach the annex from the east. The worker
   should be visible at the controls. Recheck the three existing entrances.
4. In reduced motion, check legibility and that the yard is still traversable.

```sh
node scripts/check-depot-layout.mjs
node scripts/check-yard-residents.mjs
node scripts/check-robot-yard-rail-operations.mjs
node scripts/check-yard-gantry-operations.mjs
node scripts/check-yard-pivot-arm.mjs
node scripts/check-depot-render.mjs .qa/living-yard --working-shift
```

Use `--shift-frames` as well for a short frame sequence from the actual game
renderer. The render check does not replace a physical iPhone performance run.

## Fabrication shift

The lower apron now contains a separate fabrication shed and a walking-scale
jig. The same bogie art is rendered once, with a shared anchor and depth through
feed, welding, handcart delivery, cradle, hoist, rail deck, and exterior unload.
The empty handcart returns under the same worker, and the returning rail wagon
shows its open deck and reversed lamps. This is ambient simulation, not a
production inventory or a train hazard. Existing world walls, tracks, stairs,
and room identities are preserved. The previous Engine Shed is now a Rail
Service Shop with an unobstructed, registered inspection rail and no painted
locomotive in either view.

Verify clearance, a complete shift sampled at 60 Hz, sparks emitted only on
contact, and actual shared-engine captures of the loading and empty return:

```sh
node scripts/check-yard-fabrication-cycle.mjs
node scripts/check-yard-fabrication-art.mjs
node scripts/check-yard-gantry-operations.mjs
node scripts/check-robot-yard-rail-operations.mjs
node scripts/check-depot-layout.mjs
node scripts/check-depot-render.mjs .qa/fabrication --factory-only
```

## Reclamation Works: three working tiers

- **Lower yard:** the rail service shop prepares running gear; the welding
  shed builds heavy bogies; the packing canopy and lower sorter handle the
  inspected plates. The full-size shuttle takes staged plates alongside its
  heavy load when stock is available, unloads outside and returns empty.
- **Middle works:** a loaded skip rises from below the retaining wall. The
  empty skip returns down the same shaft. Ore travels to the feed hopper,
  the furnace pours into two different molds, and the press and lathe finish
  plates and actuator housings. Powered trays take each part to the parcel
  lift, without cutting across either public staircase.
- **Upper works:** the separate Calibration Annex checks both products.
  Housings go into restoration stock; plates enter the covered descent
  chute. Factory Control has a lever operator and grants the railway's
  movement authority before departure and return. The Restoration Hall and
  existing quest/room IDs are unchanged.

The work uses existing simulation time, clear footpaths and registered
colliders rather than altering the shell or painting over walk lanes. It is
an ambient loop, not a player inventory or damage simulation. Finish and
inspect separate machine stops at normal zoom, then look at the visible
loaded/empty wagon pair before accepting a cut. Image captures use actual
shared Skia rendering; they are not physical iPhone frame-time data. The night work pools are fixed to the fixtures so machinery animation does not rebuild the light map.

```sh
node scripts/check-robot-yard-works-cycle.mjs
node scripts/check-yard-works-residents.mjs
node scripts/check-yard-works-staging.mjs
node scripts/check-yard-works-dispatch.mjs
node scripts/check-yard-works-integration.mjs
node scripts/check-yard-works-walkthrough.mjs
node scripts/check-depot-layout.mjs
node scripts/check-depot-render.mjs .qa/works --works-only --works-portrait
node scripts/check-depot-render.mjs .qa/works-night --works-night-only
```


## Approved reference art pass

The reference is represented by independent layered assets: central mine
headframe with separate rotating wheel and skip, the wider covered chute,
cast-brick furnace with a four-frame firebox, four lit assembly bays, copper
power plant, watch tower, the blue calibration rig and different cargo racks.
The lower-yard earth tiles share one weathered track-and-mud projection but
retain their original alpha survey. No foliage, walls, player or freight are
painted into the terrain. The workshop shunter moves on its own registered
branch, stopping before the turnout; the freight train remains independent.

Verify the full view against the supplied reference, then walk the stairs,
machine bay fronts, lower loading apron and east rail opening. Check cargo
during the casting, inspection and return stages rather than judging one
idle overview.

```sh
node scripts/check-yard-works-integration.mjs
node scripts/check-yard-works-walkthrough.mjs
node scripts/check-depot-render.mjs .qa/reference --reference-brief
node scripts/check-depot-render.mjs .qa/reference-night --works-night-only
```


## Walking-zoom polish

- The mine skip stays in the shaft opening. Its spokes and two cables follow
  the same drive, the ore sits inside the tilting skip, and an empty skip returns.
  Two separate stockpile trips fill the gaps between furnace charges so the
  shaft doesn't appear abandoned. Reduced Motion keeps a readable still.
- Walkers carry the same part in their painted grip or push the actual
  handcart. The staging loader sets the plates down on the surveyed wagon
  deck while stopped, so the freight has only one visible owner.
- The shed and buffer rails register to both painted railheads. Turnout
  hardware follows their geometry; the east gate and foot crossing stay open.
- The muddy lower apron recovers actual pre-reference texture detail in
  existing high-resolution pages. Bounds, original alpha masks and streaming
  memory are unchanged; the distant fallback stays compact.

```sh
node scripts/check-yard-mine-lift.mjs
node scripts/check-yard-works-haul.mjs
node scripts/check-yard-works-freight-loader.mjs
node scripts/check-robot-yard-rail-operations.mjs
node scripts/check-yard-earth-detail.mjs
node scripts/check-depot-layout.mjs
node scripts/check-depot-render.mjs .qa/polish-mine --polish-mine
node scripts/check-depot-render.mjs .qa/polish-cargo --polish-cargo
node scripts/check-depot-render.mjs .qa/polish-rails --polish-rails
```


## Open ore-to-ingot line

The upgraded mine's caged skip tips into the riveted hopper on the upper
landing. A separate open slat belt climbs to the furnace inlet; the moving
ore rides the same registered surface as the slats. Only the trestle feet
collide, and the covered chute remains the downstream stock route.

The furnace's mounted crucible pours into two actual rectangular ingot
pockets. As each cast solidifies it becomes a silver ingot rather than a
finished part. A Walker picks each one up from its mold, delivers it to the
press or lathe, and the die contact swaps its material while it is hidden
under the tool. Finished work goes through inspection, with the steel plate
batch carried to the stopped wagon by the export loader. The native Reduced
Motion preference still keeps the machines readable without running them.

```sh
node scripts/check-yard-ore-conveyor.mjs
node scripts/check-yard-ingot-casting.mjs
node scripts/check-yard-works-haul.mjs
node scripts/check-yard-works-freight-loader.mjs
node scripts/check-yard-works-walkthrough.mjs
node scripts/check-depot-render.mjs .qa/line --line-proof
```
