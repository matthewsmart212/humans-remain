# Humans Remain · Solo rail alpha

Play the opening, defend the camp, bring P-04 home and follow his last lead beyond the Reclamation Yard. This branch keeps the existing Expo, React Native and Skia game, editor and save formats. The new expedition uses the current outdoor layout, letters, map, evidence panel and loot chest.

[Playtest captures](PLAYTEST.md) · [Checkpoints and verification](CHECKS.md) · [Day freight clip](media/yard-freight-compact.mp4) · [First contact](media/raid.mp4)

![East Relay at walking zoom](media/site.jpg)

## Run locally

Use Node 24, npm, Git and Git LFS. From a new directory, fetch only the active project and its game assets. The excluded gate image is the retired LFS object also skipped by the web build workflow.

```bash
git lfs install
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --single-branch --branch codex/solo-rail-alpha --filter=blob:none --sparse https://github.com/matthewsmart212/humans-remain.git
cd humans-remain
GIT_LFS_SKIP_SMUDGE=1 git sparse-checkout set --cone --sparse-index .openai db deploy docs/qa/solo-rail-alpha docs/qa/field-kit-v1 drizzle migration-data native public scripts server src tools
git lfs pull --include='public/**,native/assets/**' --exclude='public/survival/expedition-menu-v1/camp-gate.webp'
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open **http://127.0.0.1:5173/** and choose **Continue**, then **Play**. The default development server reads the bundled world. To try the published layout instead, stop Vite and use the following from the repository root. The GET only downloads a copy. The local server supplies read-only world endpoints.

```bash
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world -o ../hr-published.json
HR_WORLD=../hr-published.json npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

Open **http://127.0.0.1:5174/**. The separate port keeps the browser saves independent. Continue uses the world in the save. Use a fresh browser profile to try the opening without replacing a run. Local editor changes can be exported. No published world change is needed.

On a Mac with Xcode, signing configured and an attached iPhone, run the following after the root install. This is an Expo development build.

```bash
cd native
npm ci
npm run ios -- --device
```

## First session

- Move with **WASD** or the arrows. On touch, drag anywhere on the left side. Use **Space** for the primary action, **R** for a separate repair, **Shift** to sprint, **Q** to dodge, **M** for the map and **Esc** to close or pause. Tap the equipped item to change tools.
- Go south to the chest, take the kit and read the letter. Gather wood and stone. Repair HQ at the table north of the chest, then restore the well and fire. Expand through HQ. Warehouse supplies count toward upgrades.
- Night 1 is quiet. Camp 3 opens workshop repairs. The first raid arrives on Night 2. Face a robot before holding Attack. The starter axe can get you through if the workshop is still broken.
- Pack provisions and use the well. The first two days last three minutes each. Starting at Day 3 dawn, each day lasts ten minutes. Nights still last 90 seconds. A distant traveller gets two minutes of warning. The map and interiors keep the camp clock running.

<details>
<summary>Patch, the W-6 and The Last Carriage · spoilers</summary>

1. Track the shelter from the letter. Inspect P-04 and borrow his scanner. Keep it on near the Yard’s southwest wall. Climb down through the hidden hatch, cross the shaft and climb the northeast ladder.
2. Follow the stairs to Restoration Hall. Deal with the Yardkeeper, switch back to the scanner, scan the back bench and take the W-6. Leave through the south doors and retrace the steps to the inner hatch. Use the west stairs in the shaft.
3. At the shelter, speak to P-04 and hold Repair for six seconds. Invite him home. Meet him at the chest, hear his name and take the parcel once.
4. Read the new note or open the journal. Mark East Relay. Stay outside the Yard and follow the eastern line to the lit house above the rails. Inspect the front step, read the final entry and mark the camp chest. The code is recorded automatically.
5. Walk back and take the Railway torch from the chest. Equip it from quick items and use Light or Off. Return trips cannot duplicate either reward.

</details>
