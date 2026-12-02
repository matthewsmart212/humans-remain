# World art walkthrough

The Reclamation Yard was reviewed against the original yard survey and the nine in-game views of the stores, stairs, sidings, culvert and gate. The wider sweep follows the published outdoor world from its northern boundary to its southern boundary. The images in the downloads came from the game renderer. North is at the top of the map.

At walking distance the yard streams 24 high-resolution ground tiles. The renderer places buildings, cargo, fences, gates, lights, vegetation and the survivor in depth order over that ground. Several small surface details, including the stone outcrops, are painted into the terrain.

## What changed

| Location | What showed up while walking | Repair |
| --- | --- | --- |
| Upper stores | Mud, crates and fence wire occupied the same opaque patch. Walking behind the fence could hide the survivor in a square of painted ground. | Cleared the old footprint, rebuilt the enclosure with open wire, and placed the cargo, gate leaves and gate posts at their own depths. |
| Terrace walls and gates | Walls went translucent as the survivor moved. The low ends beside the grand stair and service court faded into grass. The survivor could also appear on a vertical stone face. | Restored both curved runs of stone piers and iron railing, and cleared the service court’s invisible barrier. Walls now draw once at their actual depth. A thin outline follows the part of the survivor hidden behind the wall or gate. |
| Upper crane and control house | The crane pivot sat on a flat disc. Ground was attached to the bottom of the control house. | Repainted the crane on a bolted foundation and rebuilt the house down to its sill and stair feet. Cargo and the service tank now block at their bases. The survivor can still pass around them. |
| Grand stair, workshops and exchange | Boxes appeared inside the masonry and shelving had cropped feet, wheels or skids. Removing a structure exposed fragments of the old structure in the ground. | Repainted the affected workshops and pressure banks, replaced the stair cargo and restored the paving below the props. |
| Salvage siding and inspection trench | An extra rail bed continued past the actual track. Blurred ground marks remained below the shelving and trench. | Repaired the ballast around the real rails and rebuilt the recessed trench, including its coping, floor, rails and buffer. |
| Culvert and lighting | The copper elbow ended in a blurred mark. Lamps included pieces of their old background, and several night lights missed their glass. | Rebuilt the outlet and cleared its old footprint. Twelve independent lamp placements carry their light centers when moved in Build. |
| Woodland and rock outcrops | Soft stone clusters cut off sharply against crisp paths. Some vegetation and buildings changed shape as the camera changed zoom or new art arrived. | Reworked the stone surfaces and regenerated the terrain and landmark resolutions from their walking artwork. Woodland uses the same painting through zoom and streaming. |
| Stillwater Lake | Horizontal bands appeared on the lake at lower detail and disappeared when zooming in. | Corrected how the art packager reads the lake mask and rebuilt the ten affected images. The fraction of significantly changed pixels across the tested zoom boundary fell from 20.47% to 0.20%. |
| Southern rail terminus | A pair of rails ended abruptly in open grass. | Fitted the surveyed track end with a buffer and its physical stop. |
| Smallholding, logging works and bunker | The watering can and kindling were invisible, hiding the chocks at the logging works as well. At wide zoom the bunker backdrop had a visible square edge. | Restored both props, separated the default can from the cottage pail, and matched the bunker surround to the painted perimeter. |

## Matched game views

The panels pair the previous release with the repaired scene at the same camera position. Open a panel to inspect the foreground and ground contacts. Across the nine matched locations, the average colour change at the walking-detail zoom transition fell from 8.60 to 1.06 on a 0–255 scale. As the local high-resolution textures loaded, the corresponding change fell from 10.15 to 0.82.

![Upper stores and crane before and after, from three fixed in-game cameras](upper-yard.webp)

[Upper stores and crane](upper-yard.webp) · [Grand stair and salvage counter](stair-and-siding.webp) · [Trench, culvert and main gate](pit-and-gate.webp)

[Terrace ends beside the grand stair and service court](terrace-railings.webp)

We also opened the deployed game in fresh browsers and walked through both locations. The landscape views show the control house and crane before and after release. In portrait, six points on the shelves and surrounding ground moved together by 393 pixels during a touch drag. [Live landscape comparison](control-house-live.webp) · [Live portrait touch walk](phone-walk.webp)

[Stillwater Lake across the zoom transition](stillwater.webp) · [Southern track stop](track-stop.webp)

## Coverage and captures

| Area | Inspection | Download |
| --- | --- | --- |
| Outdoor world | 338 adjoining 1100 × 520 walking-camera frames in a 13-column, 26-row grid. The overlapping views cover all 256 base terrain cells. Row and column numbers begin in the northwest. | [North half](world-north.zip) · [South half](world-south.zip) · [Map](world-map.webp) |
| Reclamation Yard | 70 overlapping 1280 × 590 landscape views, plus linked underground views and matched close views of the reported locations. | [Yard and shaft captures](reclamation-yard.zip) · [Illustrated yard walkthrough](../reclamation-depot/reclamation-yard-audit.pdf) |
| Movement and depth | A continuous route through all 70 yard sectors in 28,206 movement steps, the 1,046-step culvert-to-hatch passage, both sides of foreground objects, and paired views with individual structures removed. | [Movement and depth captures](yard-movement.zip) |
| Connected rooms | Emergency Bunker, Iron Mine and the Railworks service shaft, both sides of the headquarters and cottage cutaways, and close views of the restored small props. | [Interior captures](interiors.zip) |
| Asset and terrain library | All 288 registered placeable IDs, including the 247 Build-menu choices. The published layout has 3,044 placements and the bundled layout has 3,019. Both place the same 225 distinct asset IDs. The terrain index covers 616 streamed chunks and both resolutions for each, alongside the river and world ground art. | [Catalog sheets and indexed crops](asset-catalog.zip) |

Extract an archive and open `index.html` to browse its images at capture resolution. The outdoor frame records identify the camera bounds, survivor position, drawn assets and terrain keys. The yard index distinguishes player-follow captures from camera pans used to see inaccessible ground. The catalog records which assets are placed, along with alternatives available in Build. The outdoor sweep includes the open woodland and meadows between named sites. A separate movement check crossed 255 adjoining tile boundaries on foot, choosing dry ground for each crossing.

## Reproduce the walk

From a checkout with the game artwork hydrated, run `node scripts/check-depot-render.mjs --yard-audit /tmp/yard-audit` for the yard. Run `node scripts/check-exterior-render.mjs /tmp/exterior-audit --published` for the published outdoor layout. The default exterior input is the bundled snapshot. The camera grid, normal player movement and actual portal crossing use the same rendering and gameplay code as Play.

Run `python scripts/check-railworks-lods.py` to compare the registered artwork across map, intermediate and walking resolutions. It tests all 27 landmark crops and all 24 terrain cells in both foliage modes. The original survey remains the compositional reference for the full yard, gate and hall.
