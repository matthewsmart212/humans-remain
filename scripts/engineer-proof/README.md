# West oak capture

Run from the repository root with hydrated artwork, the web dependencies, FFmpeg with libx264 and drawtext, and about 2.5 GB of free space.

```sh
mkdir -p .qa
curl -fsSL https://humans-remain.matthew-smart212.workers.dev/api/published-world -o .qa/published.json
sha256sum .qa/published.json
bash scripts/engineer-proof/run.sh .qa/published.json .qa/oak
```

The route uses the published world with SHA-256 `c1027a0887af73cb4af9f7c0a80e4dc9f7e5f157a63c80bd0f2a557b163c3c96`. A later layout may need different inputs. Choose a fresh output directory per run.

The recorder starts three local Survival sessions and takes the tools from the camp chest. It uses the same follow camera and Skia character renderer as Play. The HUD is hidden. Terrain and rocks are cached in world space. The actors, foliage and tree interactions are drawn at each capture tick. The recorder takes a 704 × 646 crop from a 1,600 × 900 view at zoom 1 without scaling. It samples every second simulation tick, recording 416 frames per character.

Check the MP4 under `.qa/oak` and the second version under `.qa/oak/alt`. The script compares 832 simulation ticks for each pair, including hand locations, gear, stride and contacts. It also compares the recorded character sheets against the current checkout and checks that pixels outside the actors agree. Collection of four logs is verified just after recording.
