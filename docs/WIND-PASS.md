# Wind Pass and Lantern Fold

From home, follow the eastern side of the abandoned woodland camp and look for the pennants at the birch bend. Read the register at the tipped cart and follow the wheel ruts north. The western fork leads to the brake under the red blades. Open the tank to the east and trace the exposed pipe southeast to Lantern Fold. Check the tent, spring and harness bench. There is a shorter return west to the fork.

## Publication and compatibility

The shared authored-world upgrade adds Wind Pass version 1 after East Relay. The web client and Expo bundle include the placements, terrain, artwork and atlas extension. The published layout (revision 124 during development) and the older offline snapshot (115) remain separate inputs. Do not upload a prepared QA fixture over the owner's draft or the published layout. Older clients can still load their familiar world.

The upgrade preserves existing placement IDs and positions and runs once per eligible layout. When a previous run resumes, approach scenery yields to occupants and saved landings. A moved or deleted fixture stays edited. Pump, valve, harness and the two register readings belong to the expedition. The rotor and spring respond to that state without changing shared collision geometry. The harness applies a 0.8 multiplier to sprint stamina use, including carried load.

## Reproduction

- Run `node scripts/check-wind-walk.mjs` and `node scripts/check-wind-stream.mjs`. Both also accept a published world export as the first argument.
- Run `node scripts/check-wind-pass.mjs` for interaction, persistence and reward checks.
- Run `WIND_PASS_QA_ONLY=1 node scripts/check-native-authored-world.mjs` to check offline artwork and native drawing calls using CanvasKit. This does not measure hardware frame time.
- Use `tools/environment/wind-pass.capture.json` with the environment render harness for day and night review.
- Build with the intended GITHUB_SHA set and run `node scripts/check-release-identity.mjs` in the same environment. Verify the live page and both world endpoints report the commit and Wind Pass version. Check the base revision independently and walk a previous save across the northern boundary.
