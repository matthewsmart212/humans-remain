# Hunter and Engineer playtest · archive

[Current painted crew and live fitting room](CREW.md) · The recordings and command examples below refer to the first two-character checkpoint.

[Watch the comparison](media/engineer/comparison.mp4) · [Watch the high bun and rust shirt](media/engineer/alternate.mp4) · [Check the axe grip](media/engineer/grip.png)

![All eight walking directions, east and northeast sprint, and the first chop in Survival](media/engineer/eight-directions.png)

## Play the comparison

Use the local `codex/engineer-proof` worktree. The preview page runs in Vite. Choose **Play Engineer** or **Play Hunter**, then **Play** at the title. A new run uses your selected character. Continue keeps the role already in that save. The browser remembers your chosen role on this preview origin. Engineer’s head and shirt choices apply to the preview URL and stay outside the save.

With dependencies installed and the game art present, run this from the worktree root.

```sh
mkdir -p .qa
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world -o .qa/published.json
HR_WORLD=.qa/published.json npm run dev -- --port 3000 --strictPort
```

Open [the comparison](http://localhost:3000/engineer.html). The private run used the published world with 2,938 placements and 15 art records. The local game serves that snapshot read-only. Without `HR_WORLD` it uses the bundled offline snapshot.

Walk down to the chest beside the fire, take the starter gear and read the folded note. Select the wood axe. Turn through east and northeast, sprint, let go and chop a nearby tree. Check the cuff and fingers as the head turns. Both characters should plant the same foot and maintain their height. The eight-direction sheet above uses crops without magnification.

## Checkpoints

- Started from `9ea6171`. The wider wardrobe prototype is paused separately on local `codex/wardrobe` at `da22642`. Its ten-slot build was still in QA.
- Fitted two fully painted heads from the original Engineer art. The goggles, hair, skin and eyes turn and blink as one complete painting. Hunter’s existing expressions are baked into full heads too. The apron, wrench, shirt, folded cuffs and leather gloves use Hunter’s timing and joints. The second shirt uses a rust palette. Medic and Survivor retain their original art.
- Corrected diagonal crown height, hair colour across the east turn, loose shirt pixels on the bun and edge pixels during Hunter’s upward glance. The upper sheet measures 2,048 × 2,016. The original stride sheet and equipment remain unchanged.
- Captured two HUD-free comparisons using the game’s Skia renderer, identical Survival inputs and normal camera zoom. Each pane is a 704 × 646 crop of a 1,600 × 900 view. The recordings run at 30 fps and the simulation runs at 60 Hz. Both sessions take gear from the starter chest. All eight strikes register and collection of four logs is checked immediately after the last frame. [Capture method](../../../scripts/engineer-proof/README.md) · [Clip hashes and matching inputs](media/engineer/comparison.json)
- Checked 15,280 rendered poses across Hunter and the four combinations of the Engineer’s two heads and two shirt colours. The maximum crown difference was 0.547 px at normal zoom. The east and northeast crown heights match Hunter to within 0.001 px. Relative grip and foot-anchor drift measured 0 px. [Measurements](media/engineer/anchors.json)
- Confirmed Hunter and both versions of Engineer through title, starter chest, axe use, tool swaps, map, save and sandbox return. Captured the Engineer’s [selector](media/engineer/browser-default-01-choose.jpg), [default axe](media/engineer/browser-default-06-Wood-axe.jpg), [alternate axe](media/engineer/alt-live-06-Wood-axe.jpg) and [alternate map](media/engineer/alt-live-10-map.jpg) in fresh Chromium touch sessions. The web build, both typechecks, native launch checks and an offline Expo iOS export passed. Checked the exported bytes for 28 native assets and 37 web assets, including the preview portraits.

## Recheck

```sh
npm run qa:characters
node scripts/check-engineer-anchors.mjs --report .qa/anchors.json
node scripts/check-field-attachments.mjs --native
CHROMIUM_PATH=/usr/bin/chromium node scripts/check-character-browser.mjs --role engineer --proof base --world .qa/published.json
CHROMIUM_PATH=/usr/bin/chromium node scripts/check-character-browser.mjs --role engineer --proof alternate --world .qa/published.json
CHROMIUM_PATH=/usr/bin/chromium node scripts/check-character-browser.mjs --role hunter --proof base --world .qa/published.json
npm run typecheck
npm --prefix native run typecheck
node scripts/check-native-game-launch.mjs
npm run build
CI=1 EXPO_OFFLINE=1 npm --prefix native run export:ios -- --max-workers 2
```

The alternate controls live on the browser comparison page only. The Expo app uses the default Engineer and the shared atlas. A physical iPhone still needs a review of touch steering, frame pacing, visor and face edges, east-to-northeast turns and the axe grip under sustained play. This pass stays local with no push, deployment or world publication.
