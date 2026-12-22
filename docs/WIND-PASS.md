# Wind Pass and Lantern Fold

## The Eighteenth Cup

Leave camp to the northwest. Keep the river on your left, pass east of the abandoned woodland camp and look for red pennants at the birches. At the tipped school cart, read the roll call. The schoolbag holds supplies.

Follow the wheel ruts north. At the fork, bear left to the wind pump. Check the supply chest west of the red blades, release the brake and follow the exposed pipe uphill past the old map edge. Open the tank’s red valve. The pipe leads northwest to the teacher’s tent at Lantern Fold and then on to the spring.

Fill Kit’s cup with hot spring water, even if your thirst meter is full. The spring remains available to drink from. Walk around the bench to the bell above it. Ring once to free the clapper. Watch the far ledge for a light and listen for two answering notes. The rescue harness travels down the wire to the bench.

Fit the harness there. This restores stamina once, raises pack capacity from 24 to 32 kg, keeps full walking speed through 24 kg and reduces sprint stamina cost by 20%. The harness stays worn and appears in the backpack. Take the narrow eastern trail through the orchard and old kitchen garden to rejoin the fork. Reread the roll call on the way home for a final entry in Hunter’s hand.

## The climb

The climb uses the same world coordinates and movement speed as the rest of the map. Worn stone steps, exposed slate and banks of blown snow give the path its changing grade. The lowland ground shader stays separate. The new firs and spruces use the same chopping, log collection and regrowth rules as the camp woods. Their notches and stumps share the original tree texture sheets with the standing crowns.

The lower ruts turn east around the berry patch. Exposed pipe collars rise from scree at the outside of each bend. Snow gathers above the tank. A storm changes from rain at the pump to sleet on the switchbacks and snow at Lantern Fold while the survival clock keeps running. The view above the summit and beyond the shoulders is a painted valley. The playable boundary stays at the near ledge.

Below the cistern, water spills through a low rock shelf. The six stepping stones stay dry. Walking through the shallows makes ripples, and running kicks up spray. Snow sits on the uphill shoulders above the tank. Six mountain profiles follow the painted skyline when Hunter moves behind them. The blue cliff face stays fixed to the ledge while the far valley moves with the camera.

The mountain paintings sit behind the six kinds of nearby rock. The darker sides of the valley grow into snow-covered peaks, with a separate distant ridge behind the bell. Their positions are in world units. The nearest faces fade locally when the survivor leaves the trail. The atlas uses the same saddles to break up the ink along both rims.

On the last flight the camera lifts to frame the bell against the divide. The summit reuses the pass’s snowy cliffs, granite spurs and forested gorge. Each recedes at a different rate as the player moves. Even at rest, mist drifts between the peaks and gusts strip snow from both crests. Ravens cross the valley in daylight. Wind moves the trail flags while their posts and cairns stay fixed. Ringing the bell breaks the ice, and the answering lamp flashes twice before the rescue sling travels down the cable. Reduced motion keeps the scenery still and places the sling at the bench when the signal arrives.

Twelve stair placements share a sheet of moss, slate and snow cuts. The wide shoulders extend beyond the original interaction bounds. The renderer queries them early and falls back to the editable steps until the sheet arrives. Each flight uses a cached mesh to level the treads across the path and fade the broken stone into the hillside. Loose rock and snow overlap the lower edge. From the woods to the bell, the terrain colour field lights the uphill lip and leaves a gap in the shadow at each landing. The scene uses the original ground tiles and movement rules.

Firs and spruces share the canopy silhouettes of two camp pines. Projected shadows follow the pump sail and fade as fog or night closes in. The footprints of the cart, tent pegs, posts, pipes and stored gear remain visible by lantern light. These details are drawn with the fixtures, so editing their positions also moves the ground marks.

On the descent, look for two low lanterns, one beside the orchard and one inside the garden gate. The rescue posts, trees and pump fade locally when they would hide the survivor.

## Quest journal

The two school records open on READ. Moving the machinery and fitting the harness keep the player in control. The bell can be rung again after it comes to rest. Reduced motion keeps the camera steady.

Use the book icon, J or the atlas to revisit discoveries. A Light Left On, The Last Carriage and The Eighteenth Cup each have a single current objective. Select one to read its entries. Compass marks are optional. Replacing an existing pin takes an explicit action.

Open pages pause local survival time, including hunger, thirst and the outdoor raid clock during an indoor visit. Close the book to resume. Walking, ordinary map use and mechanical actions still use time. A pause does not suspend other survivors. Reading state, camera movements, reactions and bell strikes are transient.

## Publication and saves

Wind Pass version 5 is applied after East Relay on web and Expo. The northern ridge adds eight terrain tiles without rescaling the original world. Published world 124 and offline snapshot 115 remain separate inputs. Do not publish prepared QA exports over an editor draft or the base layout.

The first migration moves untouched stock fixtures on the upper trail. The next adds 93 ridge placements and moves two stock pines away from the hairpin. Version 4 refines the trail without regenerating the ridge on existing version 3 maps. The cart, pump, supply chest and established areas keep their coordinates. Custom edits and deletions survive. New solid scenery yields to occupants and saved landings. Progress, consumed loot, compass pins and harness benefits remain part of the expedition.

Version 5 opens the notch above the pump, the tent approach, the crossing and the final saddle. The ascent and eastern return fit within the existing map. The stock layout repositions 118 objects, replaces 14 crag paintings and adds one nonblocking pool. Some moved crags also change artwork. Upgrades match the original placement and geometry before moving anything. A shifted tree, ore deposit or crag that would cover an occupant keeps its old position and ID. Both panels at the garden gate move together.

The mountain painting and stair update keeps version 5. It adds no saved placements, colliders or quest fields. The four new WebP files stream with nearby art on web and travel in the native bundle.

A previously fitted harness gains the new capacity on load. Prior owners can still ring for the answer. A run saved during delivery resumes with the harness already waiting. The wire, reply and bench work per expedition. Another survivor’s bell does not unlock your gear.

## Verification

- Run `node scripts/check-wind-walk.mjs`, `node scripts/check-wind-pacing.mjs`, `node scripts/check-quest-time.mjs` and `node scripts/check-wind-stream.mjs`. For a published world export, pass the filename to the walk and stream tests and use `--world <export>` for pacing and timing. The stream model separates hot local visits from a full trip beyond the texture retention interval.
- Run `node scripts/check-wind-pass.mjs` with and without `--world <export>` for interactions, upgrades, co-op poses, reverse order, rewards and persistence. Run `node scripts/check-wind-audio.mjs` for first-use sounds, muting and repeat behavior.
- Run `node scripts/check-wind-peaks.mjs` for crag sight lines, the six dry stones, puddle transforms, boot contacts, stair alignment, mountain cutaways, rotor shadows, summit parallax, fog motion, ravens, flag anchors and sling movement. Run `node scripts/check-wind-rim.mjs` for terrain coverage at exposed tile overlaps.
- Check timber, mineable rock faces, forage, regrowth, footprints, inventory and shader seams with the `check-wind-resources`, `check-wind-spindrift`, `check-rescue-harness`, `check-world-ground` and `check-shader-fields` scripts in `scripts/`.
- Walk the trail on a narrow screen. Check both records, marks and page turning with touch and keyboard. Open the journal before dusk, then close it and check that time advances again. Test returning along both paths.
- Run `WIND_PASS_QA_ONLY=1 node scripts/check-native-authored-world.mjs` and use `tools/environment/wind-pass.capture.json` for day and night review. CanvasKit checks do not measure device frame times.
- Build with GITHUB_SHA set and run `node scripts/check-release-identity.mjs` in the same environment. Verify the live page and both world endpoints report the commit and Wind Pass version, check the base revision independently and walk a previous save across the northern boundary.
