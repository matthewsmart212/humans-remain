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
