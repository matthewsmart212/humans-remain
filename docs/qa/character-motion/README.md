> [Open the current painted crew, footage and verification notes](CREW.md).

> [Read the archived two-character playtest notes and view the early clips](ENGINEER.md). The four-hood test below records the earlier baseline.

# Humans Remain · Four survivors · archived hood study

![Hunter, Survivor, Engineer and Medic turn, sprint, equip, cut twice, draw and stow in sync](media/fidelity/lineup.webp)

[Watch the full 60 fps lineup](media/fidelity/lineup.mp4) · [Compare the previous designs](media/fidelity/crew-rest.png) · [See the four roles at the west oak](media/fidelity/crew-at-the-west-oak.mp4)

In this earlier study all four survivors wore the Hunter’s hood, shoulder wrap, layered cape and boots. The same hand-painted pixels define the face opening, fringe, eyes and silhouette at each angle. The role details sit inside that outline.

| Character | At walking zoom | Matched recording |
| --- | --- | --- |
| Hunter | Olive wool, cream binding and a stitched patch | [Axe across two angles](media/fidelity/hunter-woodenAxe-compare.mp4) |
| Survivor | Rust wool and a brass compass pin | [Double cut](media/fidelity/survivor-woodenAxe-compare.mp4) |
| Engineer | Slate blue, brass goggles, stitched strap and belt wrench | [Mine and recover](media/fidelity/engineer-metalPickaxe-compare.mp4) |
| Medic | Teal, copper hair, cream cross and a marked satchel | [Draw and release](media/fidelity/medic-bow-compare.mp4) |

The left side of each recording is [the previous pass](https://github.com/matthewsmart212/humans-remain/commit/f9ff1385b95eef39e6f83c56a9142fda817ed2be). The right side uses [the new paintings](https://github.com/matthewsmart212/humans-remain/commit/d7d32fa02070b971ddef6912e75eb3cca68b2be9). Both use the production Skia renderer on a clear floor, the same inputs and the same game ticks, with a Play-sized view and a 2.25× detail. The continuous lineup above uses a closer camera and changes gear through the quick bar. Download the MP4 if GitHub shows a file listing.

[Walking comparison](media/fidelity/crew-turn.png) · [Action comparison](media/fidelity/crew-action.png) · [Six poses per survivor](media/fidelity/roster.jpg) · [Frame counts and hashes](media/fidelity/verification.json)

## At the west oak

![All four survivors switching to a pick beside the stump](media/fidelity/west-oak.jpg)

[Ten seconds in Survival](media/fidelity/crew-at-the-west-oak.mp4) · [Day and night at the same tree](media/fidelity/day-night.jpg) · [Pick in moonlight](media/fidelity/pick-day-night.jpg) · [Simulation events and frame comparison](media/fidelity/harvest.json)

Each run began with an empty pack on the published layout, claimed the starter tools and read Patch’s note. All four took the same route, selected the axe, cut the tree, picked up four logs and switched to the pick. The clip ends after the first mining strike. The simulation continued through collection of four stones. The recordings use scripted inputs and offscreen CanvasKit at 30 fps with the HUD hidden. The night still uses the editor’s night preview on a copy of that state.

## In Play and the editor

![Field characters, status badges and map markers in matching outfits](media/fidelity/reference.jpg)

The top row shows Chromium renders at equal scale. The lower rows come from Play. [Original camera views](media/fidelity/ui.jpg) · [Narrow selector](media/fidelity/selector-390.jpg) · [Switch while paused](media/fidelity/switch-medic.jpg) · [Resume a Medic save](media/fidelity/resumed-medic.jpg) · [Medic map](media/fidelity/medic-map.jpg)

A fresh Engineer run used touch controls in Chromium. [Choose](media/fidelity/01-choose.jpg) → [Spawn](media/fidelity/03-spawn.jpg) → [Quick bar](media/fidelity/05-choose-tool.jpg) → [Cut](media/fidelity/06-Wood-axe.jpg) → [Pick](media/fidelity/07-Wood-pick.jpg) → [Hammer](media/fidelity/08-Hammer.jpg) → [Stow](media/fidelity/09-Fists.jpg) → [Map](media/fidelity/10-map.jpg)

The [testing sandbox](media/fidelity/sandbox-hunter.jpg) inherits the active role. Continue restores the saved role even when the title preference differs. [Scale previews](media/fidelity/scale.jpg) use the selected survivor next to small objects and inside buildings. The title illustration stays fixed. Stats, saves and world data keep their existing formats.

## What to try

1. Open **Customise**, choose a character, save and play. The title illustration stays fixed. The selected portrait and the character in the world should agree. Role stats remain previews.
2. Take the starter kit from the chest south of spawn. Select **Wood axe**, walk clear of the chest and hold **Cut** facing a tree. The second cut starts from the first follow-through. Try a late second tap and a change of direction during recovery.
3. Switch to **Wood pick** by a rock, then to **Hammer** at the broken HQ. Watch the hand, tool head and contact cue. Choose **Fists** to stow. A tap on a quick item leaves Space available for the next action.
4. Aim the scanner near the Yard and move the torch while turning. Cast across Stillwater and reel in a catch. The light, line and tackle track the same hand the player sees.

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
node scripts/build-field-gear.mjs --check
node scripts/check-editor-loading.mjs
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
node scripts/capture-character-motion.mjs .qa/lineup --lineup --fps=60
node scripts/capture-character-motion.mjs .qa/roster --roles=all --items=all --scales=play --boards-only
node scripts/capture-character-motion.mjs .qa/cuts --roles=hunter --items=woodenAxe --directions=right,up-left --fps=60
```

The optional browser checks use Playwright and Chromium. Set `CHROMIUM_PATH` to use an existing binary. Each test creates isolated profiles and its own Vite server.

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/check-character-browser.mjs --role engineer --out ../engineer-run --world ../hr-published.json
node scripts/check-browser-field-art.mjs
npm run qa:solo -- --world ../hr-published.json --snapshots ../hr-checkpoints
node scripts/check-solo-browser.mjs --snapshots ../hr-checkpoints --world ../hr-published.json --out ../hr-browser
```

## Checkpoints and device limits

| Pass | Verified |
| --- | --- |
| Sprite build | Five painted directions and three mirrors. All 128 upper-body pieces match the Hunter’s transparency, dimensions and pivots. A clean rebuild reproduced the sheet, its manifest and 12 menu, map and HUD assets byte for byte. |
| Movement | 159 distinct boot silhouettes and 50,024 sampled poses. The cape follows the shoulder wrap and clears the heels. Eyelids and the five upward looks move inside the resting hood. |
| Equipment | All 29 quick items per role, including equip, use where applicable, interruption, stow and resume. The 14 field textures total 1,520,960 decoded RGBA bytes, down from 65,109,920 for the original set. This compares the entire gear set, not peak device memory. |
| Visual checks | 116 Play boards, 3,616 poses and 904 matched groups of four. All roles were visually distinct in every group. The four comparison clips total 1,440 frames. The continuous lineup contains another 720 frames. All 300 frames of each west oak run were compared with the Hunter at the same ticks. |
| Input and saves | Chromium touch profile from Customise through the camp chest, axe action, item swaps, map and sandbox return. A separate run restored a Medic save with a Hunter title preference. [Switch to Engineer inside the sandbox and return to Medic](media/fidelity/sandbox-return.jpg). |
| Loading | A failed gear request recovers without restarting. A stalled fetch, partial image and cancelled request free the loader. On a 1,368-placement editor fixture the retry produced the same final pixels as loading everything upfront. |
| Survival | The published layout passed the ordinary-gear simulation through camp repairs, the first raid, W‑6 escort, East Relay, the one-time reward and Night 3. [Solo route notes](../solo-rail-alpha/README.md#first-session). |
| Web and Expo | Both typechecks, production web build, Expo iOS export and native preparation checks passed. All 28 character and gear files in the iOS export match the source bytes. Both CanvasKit dependency sets passed 576 grip and beam checks and 128 fishing poses each. |

The archived October 2026 catalogue test still expects the earlier custom-asset list without the moss wall. The same assertion fails on the starting commit and this build. The wall, library policy and archived fixture are unchanged. The scanner retains the brass grain of the shared Patch artwork.

**Physical iPhone pending.** On a Mac with Xcode, signing and a connected iPhone, run `npm --prefix native run ios -- --device` after both installs. First check concurrent thumb movement and action holds, narrow safe areas and the timeline through a pause or incoming interruption. Then watch for dropped frames, memory pressure, texture edges and beam alignment during a night raid, scanner trip and cast. Background and resume each role and confirm that a save restores the selected gear without replaying the equip gesture.

[Earlier character studies and Stillwater footage](FIRST-PASS.md)
