# Patches locomotion v3

The existing painted rescue robot now has stronger weight transfer, torso lean,
helmet/beacon follow-through, and lifted-boot recovery/ankle roll. This is an
articulation pass over the existing poses, preserving the character design.
Both gaits retain eight directions and 24 distinct phases per direction.

Walk cycles cover 104 world units and run cycles 128. The previous speed-dependent
160–200-unit stride made the actor travel too far for the painted steps. Speed
now changes cadence while each gait keeps its stride length. The saved 112-unit
phase clock remains compatible; turns retain phase and gait changes still wait
for a shared footfall. Run entry uses 355 units/second, with exit at 305, avoiding
a short startup sprint during a small catch-up.

The v3 textures have new URLs and native offline bindings. The original v2 URLs
remain available to older clients. Geometry, visible character scale, and the
40 MiB decoded locomotion texture budget are unchanged. The lamp coordinates
are regenerated with the painted motion rather than left at their old positions.

## Rebuild

`npm ci` installs the pinned Sharp development dependency. Run:

```sh
node scripts/build-patch-locomotion.mjs
node scripts/check-patch-animation.mjs --output=/tmp/patch-motion-rendered
node scripts/check-patch-quest.mjs
npm run typecheck
npm --prefix native run typecheck
npm run build
```

The generator verifies its frozen source checksums in
`artwork-archive/patch-locomotion-v3/`. To generate an isolated art review without
changing runtime metadata, supply both `--output=/tmp/patch-art` and
`--metadata=/tmp/patch-metadata`; `--proof=/tmp/patch-proof` adds enlarged samples
and the source/output hashes and measured sole positions.

## Review and checks

[Production motion video](patch-locomotion-v3/locomotion.mp4) shows all eight
directions of both gaits for eight seconds, using the actual renderer captures.
The 60 fps H.264 preview samples walking at 240 world units/second and running
at 400, giving 2.31 and 3.125 full cycles/second respectively.
[Quarter-cycle contact sheet](patch-locomotion-v3/contact.webp) shows phases
0, 6, 12 and 18 for every direction and gait.

Reviewed before/after contact samples across all eight facings, including both
side views and the front/back views, at enlarged and game scale. The production
renderer checks all 384 moving frames for correct crops, transparent gutters,
opaque limbs, distinct feet, smooth adjacent changes and cycle seams, matching
beacon positions, and browser/native paint and pixel parity. The quest checks
exercise real follower movement at four steady approach speeds, startup,
acceleration/braking, gait transitions, turns, stops, and old saved clocks.

These checks use the web and native Skia APIs; a physical iPhone was not tested.
