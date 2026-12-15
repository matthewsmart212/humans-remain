# Candidate record

[Run the game](README.md) · [Browser captures and motion](PLAYTEST.md)

Baseline `0f1562f515293228db146f8e980f85892d0af504` on main. Work stayed on `codex/solo-rail-alpha`. The production code tested here ends at `c24e1bf43badb7d1d9acdbfc33bc08ffae9c56d0`. Later commits contain checks and evidence. No live deployment or world write was performed.

## Which world loads

| Entry | Raw placements | Baseline after preparation | Candidate after preparation |
| --- | ---: | ---: | ---: |
| Public Play, applied revision 124 | 2,938 | 3,289 | 3,295 |
| Offline bundled revision 115 | 2,740 | 3,123 | 3,129 |

The public web client reads the applied layout from `/api/world-layout` and the records from `/api/asset-artwork?scope=world`. Those matched the public `/api/published-world` snapshot with 15 artwork records and a layout timestamp of `2026-11-21T12:30:17.545Z`. Native requests that published snapshot, then falls back to its cached published world and finally `native/assets/world-snapshot.json`. Continue restores the saved layout with migrations. A private editor draft stays independent.

Both inputs acquire railworks version 5 during preparation. The six new placements are the existing signal house painting and five ground plants. A one-time layout marker preserves subsequent editor moves or deletion. The site skips occupied foundations and player spawns. The source snapshots have not been edited.

| Input | SHA-256 of captured bytes |
| --- | --- |
| Published | `c1027a0887af73cb4af9f7c0a80e4dc9f7e5f157a63c80bd0f2a557b163c3c96` |
| Bundled | `dd810f2273efd25aeab47b8fe329662f466cb93aa41206df3ae0a167183dbbf1` |

A later GET may return a different publication. Check with `shasum -a 256 ../hr-published.json native/assets/world-snapshot.json`. Run against the checked-in bundled file for a stable offline comparison.

## Pass checkpoints

| Pass | Finding, change and replay |
| --- | --- |
| Baseline and boot | Played from the original title before editing. Checked fresh spawn, action, pause, editor and both world inputs. Local Play lacked the Worker read paths and legacy art redirects. Added read-only development routes in `4920ff3` and `b63c440`. |
| Opening | Restored empty-hand and knife actions, both chest approaches, reachable log drops and access to repaired HQ storage. Verified gathering, repair, upgrades, cooking and transfers across a reload. See `1d34974`, `0257dc4`. |
| Defence and travel | First raid stayed on Night 2. The original 180-second day expired on the six-minute rescue, and HQ fell while the player was away. From the dawn after that raid, allow 600 seconds of daylight. Keep old mid-day clocks through dawn. Tested countdowns outdoors, on the map and indoors. See `ae85dff`, `e38d3f8`. |
| Saves and recovery | Wired Continue, replacement confirmation, queued device checkpoints, stale-tab protection and sandbox separation. Preserved private editor drafts. Fixed four crops missing on the first load of pre-vegetation saves. See `df54143`, `09382dd`, `96170c1`, `6840efb`. |
| Patch | Kept the hatch usable under pressure, enabled scanning in the shaft, retired stale tracks, added directions back out of each room and verified the six-second repair, return and single parcel. See `8a090d1`, `1750675`, `69a36c0`. |
| East Relay | Reused the existing map, quest journal and evidence controls for The Last Carriage. Checked the walk both ways, torch claim, eight beam directions, equipment swaps, persistence, duplicate rejection and the next raid. See `d64ffa4`, `19afa3c`, `28b906c`, `92bbdf1`. |
| Visual replay | The restored Hall exit initially showed a door with no facade. Prefetched the exterior. Repaired the survey clock and repointed empty comparison views. Inspected the press, crane, gate, turn and unloading, leaving the approved geometry in place. See `b412be2`, `7252f16`, `0d7afcc`. |
| Replay under load | Web Play could stall near 96% preparing off-screen tiles. Start when visible terrain is ready, retain background streaming and let the title progress if media stalls. Show actual saved day and camp level. See `ee02472`, `13c9267`, `ede18cd`. |
| Last playthrough | Made close threats legible in unlit areas. Added touch movement and first-raid tips. Replaced stale prompts at contact and on escort. Replayed the initial raid with and without a workshop and recaptured Patch. See `6c7273c`, `e5e451d`, `612e425`, `828faf4`, `c24e1bf`. |

## Reproduce the linked run

From the root, after installing dependencies and downloading the optional published input as described in the [run guide](README.md), use new output directories.

```bash
npm run qa:solo
npm run qa:solo -- --world ../hr-published.json --snapshots ../hr-run
node scripts/check-solo-camp.mjs --starter --world ../hr-published.json
npm run typecheck
npm run build
npm --prefix native ci
npm --prefix native run typecheck
CI=1 EXPO_OFFLINE=1 npm --prefix native run export:ios -- --max-workers 2
```

The shared simulation runs 60 steps per game second with reproducible random seeds. It starts at the normal spawn with an empty pack. Route planning supplies movement, real actions and inventory operations. The asset-ready adapter skips render waits. No teleports, time jumps, equipment grants or disabled opponents. Four legs pass actual saves forward.

- [Public input](published-run.txt) and [bundled input](bundled-run.txt) both reached Day 4 at tick 73,895 with 100 HP, 240 HQ health, 84 food, 87 water, Patch home and the torch equipped. Each defeated four scheduled raiders on Night 2 and five on Night 3.
- On the published route the W-6 came off the bench 187 seconds into Day 3. Patch reached camp at 366 seconds. The second walk and claim took 141 seconds. There were about 91 seconds of daylight left after equipping the torch.
- [Slower opening](starter-run.txt) waits during exploration and repairs. Both inputs survived with Camp 1, no workshop and the starter axe. These runs measure feasibility with controlled inputs. They do not predict a first-time player’s completion rate.

## Browser verification

This optional script needs Playwright and a local Chromium executable. The following keeps test dependencies out of the game. Run it from the root with the checkpoints created above. For the bundled input, generate another snapshot directory without `--world` and omit that option from the browser command too.

```bash
npm install --prefix ../hr-browser-tools --no-save playwright@1.62.1
../hr-browser-tools/node_modules/.bin/playwright install chromium
NODE_PATH="$(cd ../hr-browser-tools/node_modules && pwd)" node scripts/check-solo-browser.mjs --world ../hr-published.json --snapshots ../hr-run --out ../hr-browser-captures
```

Set `CHROMIUM_PATH` to reuse an installed browser. The test starts a local Vite process. It opens a clean context per leg, enters through the title, dispatches touch events and checks actual save fields. The first leg has no imported save. Subsequent legs resume at the hatch, matched bench, relay and return chest. No external game state is changed.

Additional Chromium passes covered stalled intro playback, reduced motion, the saved-run caption, replacement confirmation, save/reload, corrupted save recovery, sandbox and editor separation, first-raid combat, scanner handoff, Hall exit and reload, W-6 fitting, escort and the homecoming postscript. Browser evidence is from Linux Chromium with software rendering. All five touch legs passed on both layouts, ten browser checks in total. The browser sessions use separate checkpoints. The shared simulation connects the complete trip.

## Engineering checks

- A separate checkout using the documented sparse index, cached LFS objects and a fresh npm install opened the bundled world at revision 115. The title, movement, starter case and letter passed again there.
- [69 scripted regressions](regression-results.txt) passed across the candidate passes, including the targeted reruns. The field kit needed its tracked artwork manifest. Older checks needed current storage approaches, installed art, starter inventories and the active rail clock. The old survival test exhausted several gigabytes constructing nested module URLs. It now bundles once and runs under a 512 MB Node heap limit.
- Web and native TypeScript, the production web build and the iOS Hermes export passed. The web build warns about CanvasKit's browser handling of Node modules and chunks over 500 kB. The iOS export produced an 8.5 MB Hermes bundle. Eleven offline world images initially checked out as pointers were recovered from identical project assets and checked against their LFS SHA-256 values.
- Environment preparation and camera checks passed. The separate Yard input route completed 5,535 frames at start time 16. Terrain checks cover streaming priorities and 720 culling cases. Map and Skia checks are host checks. [Motion metadata](media/motion.json) records camera settings, revisions, frame counts and clip hashes.
- The 47 historical WebP files that Git LFS may report as ordinary Git blobs are already images in the baseline. The retired menu gate is excluded by both the run guide and the project's deployment workflow.

```bash
npm run env:check
npm run env:yard-route -- --world ../hr-published.json --at 16
node scripts/check-east-relay.mjs ../hr-published.json
node scripts/check-terrain-streaming-v2.mjs --coverage-only
```

## Ranked release checks

1. **Physical iPhone, launch and saves.** Try a clean install and an upgrade over an existing save. Test online, offline with cache and fully offline with the bundled world. Background, force-quit and resume outdoors, in the shaft, in the Hall and after each reward. Verify that failed saves offer recovery and titles reflect the correct slot.
2. **Physical iPhone, controls and rendering.** Check safe areas, simultaneous movement and attacks, pinch and journal gestures, interacting under pressure, the six-second hold, animation transitions, narration and haptics. Watch for missing artwork on the first Hall exit and frame drops or memory warnings during the return at night with the torch lit. Repeat on the oldest supported device.
3. **First-time player pacing.** Try the longer post-raid day without a route guide. The rehearsed run has enough time for both trips. A player who searches longer can use a later day. Confirm that the return warning and first-raid preparation time are sufficient.
4. **Outside the solo scope.** No live co-op or private publish test. The unused historical shunter reference and old image comparison remain outside the live freight checks. The optional comparison needs historical revision `52bef01`, which is absent from this shallow checkout.
