# Build an environment in Humans Remain

The brief is the only creative input needed: **purpose, location, focal point, mood and desired player experience**. Keep the existing React Native / Expo / Skia game, world editor and controls. Derive scale and rendering constraints from the project rather than asking Matthew to set them. Ask only if two plausible directions would materially change the result.

**Proof location:** the upper foundry, the separate downhill conveyor and receiving table, the lower tools, and the rail-side apron. The existing structures, entrances, gates, stairs and rail alignments are deliberate. Their activity registers in game code, not in a flat painting. The proof repurposes the approved art, with light wear below the receiver rather than a new building, layout, or texture package.

## The production loop

1. **Lock the reference and plan the play space.** Read the [art standard](ENVIRONMENT-ART-STANDARD.md) and [curated palette](../tools/environment/asset-palette.json). Identify the shipped assets to keep, the landmark, the first read on entering, the principal route and an unobstructed alternate. Draw the assembly sketch at the actual camera projection. Give each building, prop and effect a reason to be there. Use Hunter and Patch at their current scale.
2. **Record the baseline.** Save the exact source commit and copy the intended world. Download production for a live-world review, or use an explicitly named private candidate or bundled offline world. They are not interchangeable. Keep the same recipe for the first and final captures. Read and reuse the registered art, source pixels, contacts and footprints. Split new art into terrain, structure, foreground, moving pieces and props; keep plants individually placeable. Paint new artwork only to fill a gap. Blender is optional for consistent construction reference or motion, not a new runtime. Export transparent rasters in register with the painted scene.
3. **Assemble a copy.** Use existing placements and default asset contracts; script additions or targeted edits to exact IDs. Review the difference before importing into the editor. Set feet, layer, occlusion and collision at the playable contacts; do not move geometry merely to make one screenshot nicer. Code-authored machinery, masonry and rail use their actual registration modules, not invented editor IDs. Use bounded changes to those modules only when needed.
4. **Review the game, not the illustration.** Run the real movement rehearsal on a fresh session, then compare overview, normal walk scale (and close zoom for contacts), day and night, and near-side/far-side positions. Watch the same load when it enters, moves, is received and the carrier returns. Include clear ground beside the route; don't let smoke, decorations or clutter hide the work. If the terrain changed, add paired normal-layer frames with and without just the editable plants, and inspect seams and edges. For an animated piece confirm footing, anchors, stable sizing and no frame cutoff.
5. **Correct and publish deliberately.** Keep accepted details. Fix each real failure, repeat the relevant fixed captures, then rerun the connected route/tests. Check dimensions, streamed vs resident images and effect density; use hardware timing before making iPhone performance claims. Check build and actual live deployment independently of successful world publication. The final review includes actual renders and short movement footage, with any skipped checks named.

## Commands

From the repository root after `npm ci` and Git LFS hydration (a 130-byte pointer is not a renderable image):

```sh
mkdir -p .qa/environment
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world \
  -o .qa/environment/published.json
npm run env:world -- validate --world .qa/environment/published.json
npm run env:world -- prepare --world .qa/environment/published.json \
  --out .qa/environment/prepared.json
npm run env:world -- assets --world .qa/environment/prepared.json \
  --id railworks-service-engine-spares
npm run env:world -- inspect --world .qa/environment/prepared.json \
  --bounds 6900,-3840,8450,-2600 --limit 30
npm run env:capture -- .qa/environment/before .qa/environment/published.json \
  --recipe=tools/environment/reclamation-yard.capture.json --stills-only
npm run env:yard-route -- --world .qa/environment/published.json --at 16
```

For cross-world comparison, use `tools/environment/world-style-anchors.capture.json` in the same capture command. It pins walking views in the camp, Stillwater, the smallholding, the evacuation stop and the mine alongside three matched yard views. The yard references include daylight, night and one fixed rain check. The stitched review board is a comparison, not the source artwork.

Run `prepare` before laying out new objects on a public export. The game still upgrades some older saved layouts when it starts. An unprepared yard snapshot can delete a new prop during that upgrade even when its shape validates. `prepare` produces a new file using the same migration path; it does not overwrite or publish the source.

The saved-placement inspector reports the transform, art bounds, layer and computed colliders. Catalogue pages give source image, crop, anchor, size, default role/solidity and footprint. Filter by the exact group name. An area can contain code-authored features with no saved-placement IDs; use the palette's source modules for factory vessels, arms, conveyors, track, sky effects and streaming. The editor collision overlay is for editable placements, not all scene colliders. The run check uses **all** gameplay collision, including yard structures.

The included [sample patch](../tools/environment/reclamation-yard.example-patch.json) places one grounded service spares rack in a *local copy* by the receiving area. It does not duplicate the registered track or machinery and is not automatically applied to the live world. It pins the exact verified prepared bytes and refuses newer inputs. On a new export, inspect the surroundings again and generate a new patch from the new digest. Use `edits` with an exact ID and expected prior fields for an existing prop; don't change its ID. The output must not exist.

```sh
npm run env:world -- patch --world .qa/environment/prepared.json \
  --patch tools/environment/reclamation-yard.example-patch.json \
  --out .qa/environment/candidate.json
npm run env:world -- inspect --world .qa/environment/candidate.json --id yard-qa-cooling-spares
npm run env:world -- export-layout --world .qa/environment/candidate.json \
  --out .qa/environment/editor-layout.json
npm run env:capture -- .qa/environment/after .qa/environment/candidate.json \
  --recipe=tools/environment/reclamation-yard.capture.json
npm run env:yard-route -- --world .qa/environment/candidate.json --at 16
npm run env:check
```

**Editor:** export the current draft before replacing it. Use World settings → Import to load `editor-layout.json` in the editor, then that editor's Play to try the draft. Import expects the raw layout, not the snapshot envelope. Registered artwork must already exist in the editor. This workflow does not upload or expose any draft art. Save Draft is not Publish World. Publishing a layout is a separate owner action which updates Cloudflare and attempts to sync the native bundle. Do not overwrite private drafts with a published base that omits their changes. New artwork intended to work offline must also be packaged and registered for the native bundle. On iPhone a fresh title-screen Play starts a new run; it selects the published layout or an eligible local fallback. Pause → Resume stays in the existing run.

**Capture:** the installed Skia adapter uses `Surface.Make`, `getCanvas`, `flush` and `makeImageSnapshot` to produce real renderer frames on a computer. The JSON recipe describes normal-world or surveyed yard coordinates, camera, zoom, feet, light and exact time. Patch is shown via the real actor renderer in a temporary review state, not inserted into the saved run. Exported PNGs use pinned lighting and clear weather by default, or fixed rain when specified. Motion frames sample the actual production clock; cuts between sequences are not continuous gameplay. `capture-report.json` records the commit, snapshot and recipe digests, revision/timestamp, cameras and drawn art keys. `--stills-only` is the quick review; full mode adds numbered motion sequences at their declared FPS. On iPhone the renderer still uses the existing game; this host capture is not a device recording or performance test.

**Stop conditions:** same camera pairs inspected; placement tests and route pass; conveyor pickup, rail loading and empty return visually checked; run and layout provenance recorded. Report anything still unverified rather than silently replacing an iPhone pass with web CI.
