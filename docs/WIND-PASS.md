# Wind Pass and Lantern Fold

## The Eighteenth Cup

Leave camp to the northwest. Keep the river on your left, pass east of the abandoned woodland camp and look for red pennants at the birches. At the tipped school cart, read the roll call. The schoolbag holds supplies.

Follow the wheel ruts north. At the fork, bear left to the wind pump. Check the supply chest west of the red blades, release the brake and follow the exposed pipe uphill past the old map edge. Open the tank’s red valve. The pipe leads northwest to the teacher’s tent at Lantern Fold and then on to the spring.

Drink at the spring. The workbench on the last rise holds a rescue harness. Fitting it reduces sprint stamina cost by 20% for this expedition, including when carrying a load. Pull the rope at the school bell if you like. Take the quieter eastern path downhill through the orchard and old kitchen garden to rejoin the fork.

## Quest journal

The two school records open on READ. Moving the machinery and fitting the harness keep the player in control. The bell can be rung again after it comes to rest. Reduced motion keeps the camera steady.

Use the book icon, J or the atlas to revisit discoveries. A Light Left On, The Last Carriage and The Eighteenth Cup each have a single current objective. Select one to read its entries. Compass marks are optional. Replacing an existing pin takes an explicit action.

Open pages pause local survival time, including hunger, thirst and the outdoor raid clock during an indoor visit. Close the book to resume. Walking, ordinary map use and mechanical actions still use time. A pause does not suspend other survivors. Reading state, camera movements, reactions and bell strikes are transient.

## Publication and saves

Wind Pass version 2 is applied after East Relay on web and Expo. The northern ridge adds eight terrain tiles without rescaling the original world. Published world 124 and offline snapshot 115 remain separate inputs. Do not publish prepared QA exports over an editor draft or the base layout.

The upgrade moves untouched stock fixtures on the upper trail. The cart, pump, supply chest and established areas keep their coordinates. Custom edits and deletions survive. New solid scenery yields to occupants and saved landings. Progress, consumed loot, compass pins and harness benefits remain part of the expedition.

## Verification

- Run `node scripts/check-wind-walk.mjs`, `node scripts/check-wind-pacing.mjs`, `node scripts/check-quest-time.mjs` and `node scripts/check-wind-stream.mjs`. For a published world export, pass the filename to the walk and stream tests and use `--world <export>` for pacing and timing. The stream model separates hot local visits from a full trip beyond the texture retention interval.
- Run `node scripts/check-wind-pass.mjs` with and without `--world <export>` for interactions, upgrades, co-op poses, reverse order, rewards and persistence. Run `node scripts/check-wind-audio.mjs` for first-use sounds, muting and repeat behavior.
- Walk the trail on a narrow screen. Check both records, marks and page turning with touch and keyboard. Open the journal before dusk, then close it and check that time advances again. Test returning along both paths.
- Run `WIND_PASS_QA_ONLY=1 node scripts/check-native-authored-world.mjs` and use `tools/environment/wind-pass.capture.json` for day and night review. CanvasKit checks do not measure device frame times.
- Build with GITHUB_SHA set and run `node scripts/check-release-identity.mjs` in the same environment. Verify the live page and both world endpoints report the commit and Wind Pass version, check the base revision independently and walk a previous save across the northern boundary.
