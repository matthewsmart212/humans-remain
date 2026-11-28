# Patches locomotion source

The source sheets and lamp coordinates are the unmodified rescue-v2 inputs from
`b56127f9767a36e795c48ab9aed0ea663bbe897d`. Retain these inputs: rebaking a runtime
atlas would filter the artwork again. The generator verifies their SHA-256 hashes.

Run `npm ci` and `node scripts/build-patch-locomotion.mjs` from the repository root.
This builds the two runtime v3 atlases and their registered lamp metadata. The
geometry stays at 24 phases, eight directions, 156 × 168 cells, 12 columns and 16
rows per gait. The source artwork and the original 112-unit saved phase clock are
preserved.

The pass adds impact compression at the flexible waist, coherent shoulder and
helmet rotations, head follow-through, and extra ankle roll and recovery on
already elevated shoes. The lowest source soles retain their original stance;
back-facing flight poses with little remaining height margin receive less extra
articulation. Frames are
sampled once from the frozen inputs with premultiplied cubic filtering; poses are
never blended together. WebP uses quality 96 and lossless alpha.

For an isolated review build:

```sh
node scripts/build-patch-locomotion.mjs --output=/tmp/patch-review --proof=/tmp/patch-proof
```

The custom output directory also receives the metadata; the runtime source files
are not changed. `--proof` writes enlarged before/after frames for right and
down-right, plus input/output checksums and measured source sole positions. The
production animation checks remain the authority for gutters, opacity, registered
lamps, and rendering parity.
