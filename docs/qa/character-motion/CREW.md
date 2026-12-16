# Humans Remain · Painted crew playtest

[Eight directions](media/crew/turns.png) · [First run](media/crew/crew-at-the-oak.mp4) · [Gear in motion](media/crew/kit.mp4) · [Four camp actions](media/crew/fieldwork.mp4) · [Stillwater](media/crew/stillwater.mp4)

![Survivor, Engineer, Hunter and Medic in the order of the supplied painting](media/crew/lineup.png)

This enlarged view uses the actual southeast idle pose, empty hands and a light background for checking seams. Open [the oak recording](media/crew/crew-at-the-oak.mp4) for normal walking size in Survival.

## Play

Open [Field crew](http://localhost:3000/crew.html) with the development server running. Choose a character and press **Play** to open the title with that choice. Use a fresh browser profile to see a new run without disturbing a save. Existing runs keep their saved character.

**Show moves** runs a short demonstration. To take over, turn with the chevrons or arrow keys, select a pace, choose a held item and press its action button. Dodge works from rest or in motion. The practice clearing gives each character its own temporary inventory. Long casts use a wider camera for all four characters. Play uses its usual camera and inventory.

Run these commands from the checkout root with the project's dependencies and artwork installed. The read-only download gives Vite the same source that the published game uses.

```sh
mkdir -p .qa
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world -o .qa/published.json
HR_WORLD=.qa/published.json npm run dev -- --port 3000 --strictPort
```

The recorded snapshot had 2,938 placements and 15 art records. The prepared Survival layout had 3,295 placements. The local server's applied layout and art records matched the download, with editing disabled. The SHA-256 of the recorded download was `c1027a0887af73cb4af9f7c0a80e4dc9f7e5f157a63c80bd0f2a557b163c3c96`. A later publication can change it. Without `HR_WORLD` Vite uses the bundled native snapshot with 2,740 placements. Expo requests the published world and can fall back to its cache or the bundle.

## Checkpoints

The local branch is `codex/painted-crew`, from the archive checkpoint `16431e9`. The main baseline is `9ea617163af1d98a9e73bbe7379f1dc619e6c817`. The previous Hunter and Engineer candidate is `dae227b23ceb3bee08057de4991f3894c289a53b`. The earlier wardrobe experiment remains on a separate local branch at `da22642`.

| Commit | Change and check |
| --- | --- |
| `1a0ae6c` | Registered the three new painted turnarounds on Hunter’s frame. Each blink is a whole head. |
| `0def8e4` | Cut the shearling, bedroll, work shirt, spanner, mantle and medical bag. Fixed a painted hand left behind during the swing and a duplicate pouch. Checked the arm sockets and all 159 original strides. |
| `d1eceeb` | A light background exposed gaps under the front hood and the northeast hairline. Added a shadow under the original paint and a check at 15 points across each neck. The 126 cuts fit one 2,048 × 1,886 texture. |
| `74f062e` | The two private previews draw the current sprites. The formation starts with empty hands. Chromium checked four fittings and the 29-item routine. |
| `5767a78` | Four independent Survival runs matched for 864 ticks through the first four logs. The gear reel and stills use the same final gameplay atlas. |
| `3d93248` | Verified camp collection and repairs. Day and night Stillwater runs agree with the other two characters on fishing inputs, grips, steps and reward. |

The painted heads and coats replace the earlier appearance below. The historical landing stills show the previous outfits.

### Earlier movement work

| Commit | Change and check |
| --- | --- |
| `b780952` | Survivor has indigo hair, a nose plaster, a trail jacket and a bedroll. Medic has copper curls, freckles, a tied wrap and an ivory field coat. The 2,048 × 1,956 atlas fits 124 cuts. Complete painted heads carry the blink frames. Hunter and Engineer retain their approved silhouettes. |
| `6b2f57d` | Switching or stowing during a run or bite keeps the wrist on the incoming frame. The handoff check covers 1,488 selections. Last portions remain visible through the bite. |
| `f7f902e` | Metal edge glints, short motion strokes, bowstring recovery, torch light and material impacts follow the animated hand or the actual contact. Boot contacts leave dry grit or wet spray. |
| `12213fe` | Dodging, taking damage, struggling, going down and recovery retain the painted proportions. Survival ends at zero health. The legacy generator mode still has crawling and revival. |
| `c118972` | A kept fish stays visible into the bag. Float and bite cues remain visible after night lighting. [See all four roles](media/crew/four-roles.png). |
| `2c01ec6` | Drinks, foraging, pickups and the W-6 installation use the free palm. Remote players keep independent movement through a local catch, repair or defeat. |
| `a449b79` | [Stone and ore](media/crew/mining.jpg) land within reach beside the boots. [Logs](media/crew/log-landing.png) avoid crossing through the coat. The action marker clears the face. |
| `9579c4d` | The Vite-only practice clearing leads into the existing title. The original [Engineer preview](http://localhost:3000/engineer.html) keeps its alternate head and outfit palette. |

## What the footage proves

- [First run](media/crew/crew-at-the-oak.mp4) uses four fresh Survival sessions, ordinary starter gear and the game's Play renderer at walking zoom. Each panel is an unscaled crop. Each run turns through the eight facings, walks, sprints east and northeast, stops, cuts the oak and collects four logs. The [comparison](media/crew/comparison.json) covers all 864 simulation ticks, including those between the 432 video frames.
- [Camp](media/crew/fieldwork.mp4) uses the field kit in four independent sessions. Hunter gathers four logs, Survivor collects four stone, Medic gathers two potatoes and two carrots and Engineer completes the workshop. For short comparisons the mine, farm and workshop start at their work sites. The workshop uses supplied materials and camp progression. [Site records](media/crew/sites.json).
- [Stillwater](media/crew/stillwater.mp4) shows excerpts of day and night runs, with the React HUD hidden. The Chromium Play renderer follows the float, bite, reel and landing. The scripts set the light conditions. Matching routes with all four characters ended with nine worms and one perch portion. [Fishing records](media/crew/stillwater.json).
- [Gear](media/crew/kit.mp4) records the practice clearing at a closer scale. Its demo uses the gameplay actors and temporary items. The hammer and rod sample their working poses away from the actual stations. The [tool](media/crew/tools.png), [field gear](media/crew/field-gear.png) and [food](media/crew/food.png) sheets cover every quick item at walking scale. [Gear records](media/crew/kit.json).
- Browser screenshots show [character selection](media/crew/hunter-choice.jpg), [the open kit](media/crew/engineer-kit.jpg), [camp gameplay](media/crew/medic-play.jpg) and [the map marker](media/crew/survivor-map.jpg).

## Verification

The pose suite checked 50,024 poses. The [anchor comparison](media/crew/anchors.json) checked 21,392 renders and 4,480 axe grips. Maximum difference from Hunter was zero pixels at the feet and axe grip, and 0.82 pixels at the painted crown. Across adjacent turns the three new default heads changed by at most 0.55 pixels in width or height and 0.28 pixels at the crown.

The equipment suite covered four characters, 29 items and eight facings with 17,732 Skia frames, 10,308 measured grips and 1,248 bites. Maximum measured hand registration error was below 0.00001 pixels. Fixtures supply the full inventory. The tests use the real well and pier actions for repair and fishing and sample additional bearings separately. The touch runs used the normal title, starter chest, role selection, map, save and return from the testing sandbox for each role.

The web build and offline iOS export passed. The packaged art matched the source for 37 web files and 28 native files.

The solo regression passed the first raid with headquarters at 240 HP, the ordinary-gear Restoration Hall and W-6 route, the one-time parcel, the East rail relay and return, and Night 3 through the next morning. This is a separate automated route.

```sh
npm run qa:crew
npm run qa:solo -- --world .qa/published.json
npm run typecheck
npm --prefix native run typecheck
node scripts/check-field-attachments.mjs --native
node scripts/check-field-recovery.mjs --native
node scripts/check-native-game-launch.mjs
node scripts/check-native-artwork-residency.mjs
node scripts/check-rock-mining.mjs
node scripts/check-ironworks.mjs
node scripts/check-interaction-focus.mjs
node scripts/check-foraging.mjs
node scripts/check-fishing-v2-render.mjs --output=.qa/crew-fishing
npm run build
CI=1 EXPO_OFFLINE=1 npm --prefix native run export:ios -- --max-workers 2
```

For browser checks, install Playwright locally and set `CHROMIUM_PATH` to the installed Chromium binary if needed. The clearing test uses the running server above. Each touch test starts an isolated Vite server and uses a clean browser context.

```sh
export CHROMIUM_PATH=/usr/bin/chromium
node scripts/check-crew-browser.mjs
for role in hunter survivor engineer medic
do
  node scripts/check-character-browser.mjs --role "$role" --proof crew --world .qa/published.json
done
```

## Rebuild the art

The input sheets in `scripts/field-art/models/` are build sources. The game loads the packed WebP and the individual character portraits. The first five source poses supply the eight directions with the same mirroring as Hunter. All four keep the original stride, boot positions and equipment timing. The Engineer’s spanner belongs to the belt. The hammer appears when equipped. The private fitting room pairs the copper bun and cream work shirt with the existing dark-haired alternate and rust palette. The old proof URL tokens still select alternate art.

```sh
node scripts/build-field-upper.mjs
node scripts/build-field-badges.mjs
node scripts/check-field-motion.mjs
node scripts/check-field-portraits.mjs
node scripts/crew-proof/reference-sets.mjs
node scripts/crew-proof/check-reference-sets.mjs
```

## Recreate the evidence

Use fresh output folders, FFmpeg with drawtext, ffprobe and the same world download. Allow several GB for intermediate frames.

```sh
node scripts/crew-proof/compare.mjs record .qa/published.json .qa/crew-field
node scripts/crew-proof/sites.mjs record .qa/published.json .qa/crew-work
node scripts/capture-character-motion.mjs .qa/crew-kit --kit --fps=30
node scripts/check-engineer-anchors.mjs --report .qa/anchors.json
s=scripts/crew-proof/stillwater
node "$s/web.mjs" record .qa/published.json .qa/lake hunter day
node "$s/web.mjs" record .qa/published.json .qa/lake medic night
node "$s/web.mjs" probe .qa/published.json .qa/lake engineer day
node "$s/web.mjs" probe .qa/published.json .qa/lake survivor night
node "$s/compose.mjs" .qa/published.json .qa/lake
```

## Outstanding checks

1. On a physical iPhone, check cold launch, repeated map transitions, memory pressure and frame pacing while sprinting, rotating and changing equipment. Web and Expo dependency checks use host CanvasKit. An iOS export verifies bundling only.
2. Check the feel of rapid taps, held actions, haptics and interruption by locking the screen. Review the night float and scanner in low brightness and with reduced motion enabled.
3. Check two real devices together for visible peer movement during local repairs, defeat and fishing. Current coverage uses isolated peer rendering and the room contract.

No new wardrobe choices, world publication or live deployment are part of this candidate.
