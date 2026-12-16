# Humans Remain · Wildlife and machines

[Camp at walking zoom](media/camp.mp4) · [22-second encounter reel](media/encounters.mp4) · [The night pass](media/night.webp) · [Armour overlap comparison](media/armour.webp)

The private branch is `codex/living-frontier`. It starts at the painted crew checkpoint `6bd13663e65b212af2d2d6ba804e50b1a34662f2`. Its shared base with main is `9ea617163af1d98a9e73bbe7379f1dc619e6c817`. The world, editor placements and four survivor designs stay intact.

## Play

In this workspace the preview runs on port 3000. If it has stopped, restart it with the following commands.

```sh
cd /workspace/work/engineer
HR_WORLD=.qa/published.json npm run dev -- --port 3000 --strictPort
```

Open [the game](http://localhost:3000/) for Survival or [the field guide](http://localhost:3000/creatures.html) to inspect motion. The guide is a Vite review page outside the shipping game. Pick a card, choose an action and turn with the compass or arrow keys. Pause, drag the time slider or press the period key to advance one tick. Speed cycles through 1×, ½× and ¼×. Night toggles the lighting. The guide uses a disposable world and never opens a profile or run save.

The game smoke test used the read-only local copy of the published world at `.qa/published.json`, SHA-256 `c1027a0887af73cb4af9f7c0a80e4dc9f7e5f157a63c80bd0f2a557b163c3c96`. It has 2,938 authored placements, 15 imported records and 3,295 placements after preparation. That ignored local input stays outside Git. The native checks use the app's separate bundled snapshot and offline assets.

## What to look for

| Pass | Checkpoint | Review |
| --- | --- | --- |
| Lake and meadow | `f288c49` | [Perch, carp, pike, salvage drone and butterflies](media/waterlife.mp4). Fin motion follows the water clock through a [scripted pike landing](media/stillwater.mp4). Fireflies drift in camp at night. |
| Scrap Walker | `fd648d7` | The planted foot stays under the shell on diagonal walks. Look for the visor scan, weighted gauntlets, contact glint and two-stage collapse. |
| Wolf and boar | `b68d6d1` | The stride sheet adds 90 poses built from the original painted sprites. The wolf opens its jaws through contact. The boar gathers before a charge and throws dirt on landing. |
| Hound, Brute and Yardkeeper | `7364dda` | [Compare the three heavy attacks](media/heavy.mp4). Watch the Hound leave the ground, the moving grapple grip and the Hall press meet its contact point. |
| Chicken, rabbit, doe and stag | `0163e22` | [Compare feeding, running and falls](media/prey.mp4). Distance drives the feet. Only the stag retaliates. |
| Skitter and Bomber | `01f3d06` | Leg contacts, the beam origin and the fuse light follow the moving chassis. The blast throws pieces cut from the shell. |
| Patch and the Yard crew | `b92015f` | [Workshop comparison](media/workshop.mp4). Look for the beacon, paired sentries, inspection light, 32-frame tool stroke and bench chips. The training bot plants a boot before turning. Friendly duties remain noncombat actions. |
| Streaming and light | `809cc49`, `258dce5` | The Hall now requests its own guardian art. Nearby predator motion streams independently. Ground spill from strikes, beams and explosions yields to fuse warnings. |
| Crowded combat | `8ef432b` | [Left and right](media/armour.webp) show the same instant with the local outline disabled and enabled. The second image preserves Hunter's edge where the casing covers it. Health bars lift clear of the head. |

The camp recording uses scripted movement and sandbox spawns with the game simulation, authored terrain, live Skia actors and ordinary 1× camera. It crops out the HUD, caches static ground and rocks, and records every second simulation tick at 30 fps. The closer encounter reel combines staged gait loops with actual AI attacks in the guide clearing. The side-by-side films isolate animation tracks. None measures device frame rate.

## Evidence

The Chromium touch run (`962 × 470`, 1.2 device scale) started with an empty profile and used the in-game sandbox after reaching camp. All six wildlife choices loaded, then the robot pack attacked. Returning to Survival restored the game. There were no page errors or failing HTTP responses.

[Title](media/02-title.webp) · [Camp](media/03-spawn.webp) · [Chicken](media/04-chicken.webp) · [Rabbit](media/05-rabbit.webp) · [Doe](media/06-deer.webp) · [Stag](media/07-stag.webp) · [Boar](media/08-wild-boar.webp) · [Wolf](media/09-wolf.webp) · [Mixed pack](media/10-all-robots.webp) · [Attack](media/11-attack.webp) · [Impact](media/12-combat.webp) · [Back in Survival](media/14-back.webp)

The separate solo simulation used ordinary gear through the first scheduled raid, Patch's W‑6 route, the one-time parcel, the East rail relay, its torch reward and Night 3. It ended with HQ at 240 health, four kills in the first raid and five in the next.

The native rendering check drives the production module resolver and picture recorder through a CanvasKit harness. Wolf, boar and Yardkeeper each changed between two poses in both orientations with zero network requests. [Portrait](media/offline-portrait.webp) · [Landscape](media/offline-landscape.webp) · [Measured pixel changes](media/offline.json)

## Repeat the checks

Use a hydrated Git LFS checkout with root and native dependencies installed. The browser check also uses Playwright and Chromium. The last two commands need ffmpeg with libx264 and drawtext.

```sh
npm run qa:creatures
npm run qa:solo -- --world .qa/published.json
CHROMIUM_PATH=/usr/bin/chromium node scripts/check-creature-browser.mjs --world .qa/published.json --out .qa/creature-browser
npm run typecheck
npm --prefix native run typecheck
npm run build
CI=1 EXPO_OFFLINE=1 EXPO_NO_TELEMETRY=1 npm --prefix native run export:ios -- --max-workers 2
node scripts/creature-proof/reel.mjs .qa/encounters.mp4
node scripts/creature-proof/camp.mjs .qa/published.json .qa/camp.mp4
```

## Verification and remaining work

- The touch replay is in `a995064`. The guide and capture scripts are in `b2f4c51`, with recordings in `68405c7`.
- The creature suite passed 652 action and facing combinations, 112 AI encounters, 781 Skia frames and 256 Walker foot poses. It also compared masked and unmasked frames for three large robots standing both behind and in front of Hunter.
- The gait tests covered 23,976 prey poses, 8,212 heavy poses and 640 crawler samples. The largest measured jump in the centre of a prey sprite at a gait transition was 1.17 world pixels. Lake checks sampled 14,400 points across four simulated hours.
- Both TypeScript checks, the web build and the offline iOS export passed. The export contains byte-identical copies of the predator stride sheet, Yardkeeper sheet, two Walker pages and the survivor upper-body sheet. Vite still flags large chunks and the browser shims for CanvasKit's Node imports.
- Sixteen additional checks passed, including the individual tests for all five hostile robot classes, the 12-enemy cap, current Walker balance, animal steering and retaliation, and the masked garden outline on both rendering paths.

### Seven checks with matching failures on the starting commit

I ran these again against `6bd1366` to distinguish old fixtures and baseline differences from new regressions.

- `check-native-authored-world` expects 2,740 placements and counts 3,129.
- `check-yard-fabrication-art` and `check-yard-motion-coverage` expect old shed, jig and service-arm fixtures.
- `check-yard-works-haul` and `check-yard-works-freight-loader` test paths across blocked floor in the older factory layout. The current depot renderer uses the resident and room schedules. Their checks passed.
- `check-combat-v2` still expects an undamaged player 30 ticks after wind-up starts, a 10-point hit, and the old eight-pose sheet. The active Walker has a 0.294-second wind-up and a 22-point hit. `check-scrap-walker` passed the current eight-direction timing and 32-frame art checks.
- `check-camp-occlusion` compares ground clipping with an older terrain drawing fixture. At the west edge the maximum channel difference is 75 and the mean is 1.147 on both commits. That test draws only terrain.

No map, save or combat timing was changed to satisfy an old fixture.

### Next checks, in order

1. Run a cold launch on a physical iPhone. Check frame pacing and memory through a full 12-robot pack, repeated spawns, the Hall entry and exit, and resuming a save.
2. Check east and northeast feet, the Brute grip and escape, Bomber warnings at night, overlapping silhouettes and reduced motion on the phone.
3. Reconcile the older checks with the native snapshot, current Yard and Walker. Inspect the western terrain comparison before release.

The preview and recordings are private. Main, published world data and the live deployment were left alone.
