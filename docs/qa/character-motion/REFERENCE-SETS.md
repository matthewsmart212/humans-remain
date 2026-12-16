# Character reference playtests

[Portraits](media/redesign/references.png) · [Walking scale](media/redesign/walking.png) · [12-second comparison](media/redesign/references.mp4)

These three isolated studies predate the supplied reference painting. The [painted crew](CREW.md) now follow that reference. The archived movies and old portraits remain here for comparison.

| Set | Earlier art | Identification |
| --- | --- | --- |
| [A](http://localhost:3000/.qa/looks/a/crew.html) | `ba264e8` | Scrap Runner jacket, brass goggles, teal headband and medical satchel |
| [B](http://localhost:3000/.qa/looks/b/crew.html) | `9ea6171` | Compass, goggles and medical crest on three hoods |
| [C](http://localhost:3000/.qa/looks/c/crew.html) | `da22642` | Marigold scarf, silver sweep with goggles, copper bun with a white wrap |
| Earlier preview | `af6df14` | Indigo hair and plaster, blue work shirt, white collar |
| [Now](http://localhost:3000/crew.html) | `d1eceeb` | Shearling and bedroll, copper bun and overalls, blond hair and red mantle |

## Run locally

With dependencies and game artwork installed, run these commands at the repository root. The download reads the published layout. Without HR_WORLD the local server uses the bundled world.

```sh
node scripts/crew-proof/reference-sets.mjs
node scripts/crew-proof/check-reference-sets.mjs
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world -o .qa/published.json
HR_WORLD=.qa/published.json npm run dev -- --port 3000 --strictPort
```

Open A, B or C above. The tabs change sets. **Show moves** uses a temporary inventory. Select a survivor and press **Play** to open the title. Each archived set uses its own profile and solo save key. The Now link returns to the regular preview and its regular storage. The script recreates the three Vite copies under `.qa/looks/`. Run it again after changing game code.

## What was checked

The portrait sheet uses the earlier portraits directly. The motion clip shows the three characters at 1× with the same input sequence across the rows. It uses the current Skia worker renderer and practice floor. A uses the original asymmetric sleeves. The reference atlases fit the old paintings to the current stride and grips. A uses fitted closed lids. B and C have their expressions baked into complete heads. The previews use the original starter artwork on the preparation screen.

The comparison check measures visible bounds and blink silhouettes. It checks Hunter’s original art, including every opaque scarf pixel under the chin, and compares the hand and grip masks and pivots independent of the new glove colours. The largest measured turn changes across the nine restored characters were 1.91 px in width, 2.46 px in height and 0.85 px at the crown.

Chromium checks exercised each set with 29 items, eight facings, six viewport sizes and video playback. Separate fresh touch sessions covered Survivor in A, Engineer in B and Medic in C, from the title through chest collection, gear, map, save and return from the testing sandbox. The world snapshot had 2,938 placements and 15 art records. The runs used browser touch emulation. Physical iPhone appearance, touch response and frame pacing remain unverified.
