# Humans Remain · Field motion

The Hunter leads the movement set. Survivor, Engineer and Medic follow the same footfalls, reach and recovery in all eight directions. Each keeps a distinct face, outfit, hands, menu portrait, status badge and map marker. The Medic now has a copper bun, a teal cap and a field satchel.

[Watch a fresh Hunter gather wood and stone](media/hunter-harvest.mp4) · [Compare four casts at Stillwater](media/stillwater.mp4) · [Play the solo expedition](../solo-rail-alpha/README.md#first-session)

![Four playable characters at rest, sprinting, cutting twice, drawing a bow and thrusting](media/roster.jpg)

## What to try

1. Open **Customise**, choose a character, save and play. The title illustration stays fixed. The selected portrait and the character in the world should agree. Role stats remain previews.
2. Take the starter kit from the chest south of spawn. Select **Wood axe**, walk clear of the chest and hold **Cut** facing a tree. The second cut starts from the first follow-through. Try a late second tap and a change of direction during recovery.
3. Switch to **Wood pick** by a rock, then to **Hammer** at the broken HQ. Watch the hand, tool head and contact cue. Choose **Fists** to stow. A tap on a quick item leaves Space available for the next action.
4. Aim the scanner near the Yard and move the torch while turning. Cast across Stillwater and reel in a catch. The light, line and tackle track the same hand the player sees.

## Before and after

![Hunter axe motion comparison on the same simulation ticks at walking and detail scales](media/axe-comparison.webp)

The left side uses the [solo alpha](https://github.com/matthewsmart212/humans-remain/commit/76a5dbe302710c59df1e21b081cb8669a0dd87e9). The right side shows the new character. Each six-second MP4 shows equipment, walk, sprint, planted action, action from movement and stow at 60 simulation ticks per second. Download the original if GitHub only shows a file listing.

| Character | Comparisons |
| --- | --- |
| Hunter | [Wood axe](media/hunter-woodenAxe.mp4) · [Pick](media/hunter-metalPickaxe.mp4) · [Knife](media/hunter-scrapKnife.mp4) · [Bow](media/hunter-bow.mp4) · [Spear](media/hunter-woodenSpear.mp4) |
| Survivor | [Sword](media/survivor-woodenSword.mp4) |
| Engineer | [Pick](media/engineer-metalPickaxe.mp4) |
| Medic | [Bow](media/medic-bow.mp4) |

The comparisons use the actual Skia character renderer with controlled inputs on a clear floor. Seven use `82fc910`. The spear clip was recaptured at `2374019` after lifting the shaft clear of the boots. All 2,880 comparison frames decoded at the intended timestamps. These clips show animation timing independently of device performance.

## Fresh Survival and touch controls

**Chromium** · [Choose](media/01-choose.jpg) → [Spawn](media/03-spawn.jpg) → [Open selector](media/05-choose-tool.jpg) → [Cut](media/06-Wood-axe.jpg) → [Mine](media/07-Wood-pick.jpg) → [Repair](media/08-Hammer.jpg) → [Stow](media/09-Fists.jpg) → [Map](media/10-map.jpg)

The Hunter run starts in a clean touch profile and takes the normal starter kit. The browser test taps Cut and checks the remaining selections, map and persisted gear. A separate role switch and resume test covered the [narrow selector](media/selector-390.jpg), [Engineer](media/engineer-play.jpg), [Medic status](media/medic-status.jpg) and [Medic map](media/medic-map.jpg). A failed sheet request on entry could be retried without creating an early save.

<details>
<summary>Later browser checks · expedition spoilers</summary>

A second Chromium pass opened the starter chest and then resumed four separate saves from the ordinary-gear simulation. These frames show the selected character in the [shaft](media/hatch-complete.jpg), at the [W‑6](media/hall.jpg), outside the [rail relay](media/relay.jpg) and back at the [camp chest](media/home.jpg). The test checked the stored progress after each action, including collection of the Railway torch.

</details>

**Skia world recordings** · [Timber and stone](media/hunter-harvest.mp4) begins on the approach to the tree. The simulation started with an empty pack, took the starter cache on tick 141 and read Patch’s note. Eight axe contacts yielded four logs by tick 1045. Switching to the pick yielded four stones by tick 1432. The 30 fps clip follows the Hunter at walking zoom, with the HUD hidden. Stationary scenery was cached and shaking ground was redrawn on impact.

[Stillwater](media/stillwater.mp4) starts each role on the pier with the same fishing conditions. Each claimed tackle, walked to the edge, cast, hooked and landed a 2.8 kg pike using one bait. The four views run together at 20 fps. Both recordings use the game simulation and offscreen CanvasKit with scripted input.

![All four characters aim from the same end of the jetty](media/stillwater.jpg)

## Run on main

Use Node 24, npm and Git LFS. From a new directory, fetch the active project. The excluded camp gate is the retired LFS object also omitted by the repository’s web build.

```bash
git lfs install
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --single-branch --branch main --filter=blob:none --sparse https://github.com/matthewsmart212/humans-remain.git
cd humans-remain
GIT_LFS_SKIP_SMUDGE=1 git sparse-checkout set --cone --sparse-index .openai db deploy docs/qa/character-motion docs/qa/solo-rail-alpha docs/qa/field-kit-v1 drizzle migration-data native public scripts server src tools
git lfs pull --include='public/**,native/assets/**' --exclude='public/survival/expedition-menu-v1/camp-gate.webp'
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open <http://127.0.0.1:5173/>. Development uses the bundled world by default. Continue restores the layout in the save. To play the published layout in a separate browser origin, stop Vite and run the following from the checkout.

```bash
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world -o ../hr-published.json
HR_WORLD=../hr-published.json npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

The read-only published response used for this pass contained 2,938 placements and 15 artwork records. SHA-256 was `c1027a0887af73cb4af9f7c0a80e4dc9f7e5f157a63c80bd0f2a557b163c3c96`. No editor publication is required.

## Recheck the build

```bash
npm run qa:characters
node scripts/build-field-stride.mjs --check
node scripts/check-hunter-walk-frames.mjs
npm run qa:solo
npm run typecheck
npm run build
npm --prefix native ci
npm --prefix native run typecheck
node scripts/check-field-attachments.mjs --native
npm --prefix native run export:ios -- --max-workers 2
```

For fresh contact sheets, use a new output directory. Omit `--boards-only` to add clips with FFmpeg. Add `--compare=../before` for a second checkout with dependencies and assets.

```bash
node scripts/capture-character-motion.mjs .qa/roster --roles=all --items=all --scales=play --boards-only
node scripts/capture-character-motion.mjs .qa/cuts --roles=hunter --items=woodenAxe --directions=right,up-left --fps=60
```

The optional browser checks use Playwright and Chromium. Set `CHROMIUM_PATH` to use an existing binary. Each test creates isolated profiles and its own Vite server.

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/check-character-browser.mjs --role hunter --out ../hunter-run --world ../hr-published.json
node scripts/check-browser-field-art.mjs
npm run qa:solo -- --world ../hr-published.json --snapshots ../hr-checkpoints
node scripts/check-solo-browser.mjs --snapshots ../hr-checkpoints --world ../hr-published.json --out ../hr-browser
```

## Checkpoints and device limits

| Pass | Result |
| --- | --- |
| Hunter artwork | Five planted views, 88 walk and 66 sprint silhouettes. A fresh rebuild reproduced both sheets, the 85 registered upper-body cuts and all 12 portrait assets byte for byte. |
| Motion and actions | 50,024 pose samples, 29 quick items per role, blocked movement, tap, hold, late return, interruption, repair, traversal and saved selection. The four roles were compared at identical local positions on every sampled tick. |
| Visual review | 116 role and item boards, 3,616 poses. Recaptured eight spear boards after the carry fix. The rear clearance check covered 4,320 poses. |
| Attachments | Each of the web and Expo dependency trees passed 576 light and grip checks and 128 two-handed fishing poses using CanvasKit. |
| Survival | Both bundled and published layouts passed from ordinary starter gear through camp repairs, first raid, W‑6 return, East Relay, one-time reward and Night 3. |
| Compatibility | The editor and game use the same field sheets. Saves keep their existing format. Visual co-op peers share the gait. The peer protocol still carries movement only. |

**Physical iPhone pending.** On a Mac with Xcode, signing and a connected iPhone, run `npm --prefix native run ios -- --device` after both installs. First check concurrent thumb movement and action holds, narrow safe areas and the timeline through a pause or incoming interruption. Then watch for dropped frames, memory pressure, texture edges and beam alignment during a night raid, scanner trip and cast. Background and resume each role and confirm that a save restores the selected gear without replaying the equip gesture.
