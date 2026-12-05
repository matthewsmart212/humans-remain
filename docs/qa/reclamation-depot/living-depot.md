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
