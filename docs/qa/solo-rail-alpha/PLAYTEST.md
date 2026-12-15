# A walk through the alpha

[Run the candidate](README.md) · [Checks, scripts and iPhone gaps](CHECKS.md)

Chromium captures below come from local Play. The first walk began at the title before editing. The later scenes use Continue with saves reached by walking the route through the shared simulation. A checkpoint replay tests the real browser UI and renderer. The long linked run is logged separately.

## From the title to the first raid

[Original title frame](media/baseline-title.jpg) · [Original spawn](media/baseline-spawn.jpg) · [Current menu](media/menu.jpg) · [Portrait](media/portrait.jpg) · [Day 4 Continue](media/continue.jpg) · [Replacement confirmation](media/confirm.jpg)

| First touch | The starter case |
| --- | --- |
| ![Movement hint and chest](media/touch-spawn.jpg) | ![Three tools and the note](media/touch-case.jpg) |

[Desktop spawn](media/first.jpg) · [Tools](media/first-tools.jpg) · [P-04’s folded letter](media/first-letter.jpg)

| First raid near the well, before | After the close-range lighting fix |
| --- | --- |
| ![Attacker nearly invisible](media/raid-before.jpg) | ![Attacker visible in local moonlight](media/raid.jpg) |

[Watch the first encounter](media/raid.mp4) · [Raid warning on the map](media/raid-map.jpg)

The two images show the same location and different attack frames. The clip starts from the first saved contact. Facing southeast, the survivor defeats the first robot without losing health. The full four-enemy defence is in the [linked replay](published-run.txt).

## The rescue

| Beside Stillwater | Outside the southwest wall |
| --- | --- |
| ![P-04 offers the scanner](media/ask-options.jpg) | ![Scanner on and Climb available](media/hatch.jpg) |

[Loan confirmed](media/ask-reply.jpg) · [Hatch on the map](media/hatch-map.jpg) · [After climbing](media/hatch-interact.jpg) · [Same transition with touch input](media/touch-hatch-action.jpg)

| Scan the back bench | Take the W-6 |
| --- | --- |
| ![W-6 matched](media/hall.jpg) | ![The empty bench and south door cue](media/hall-interact.jpg) |

| Hall exit, before | Same exit after warming the exterior |
| --- | --- |
| ![Door appears without its facade](media/exit-before.jpg) | ![Complete building on arrival](media/exit-after.jpg) |

[Touch workbench](media/touch-hall.jpg) · [Watch the exit](media/hall-exit.mp4) · [Continue in the Yard](media/exit-reloaded.jpg)

The exit check uses the bundled world on a separate early trip. It includes the dark transition under software rendering. Both browser clips preserve elapsed capture time. CPU rendering on this host is slow, especially during loading. These clips give no device frame-rate estimate.

| Hold to fit the W-6 | Invite him home |
| --- | --- |
| ![Partway through the repair beside P-04](media/fit-progress.jpg) | ![Following confirmed](media/escort-after.jpg) |

[Earlier escort capture](media/escort-before.jpg) · [Patch introduces himself](media/welcome-options.jpg) · [The letter has changed](media/postscript0.jpg)

## The Last Carriage

| Journal | Map lead from camp |
| --- | --- |
| ![The Last Carriage lead](media/clue-journal.jpg) | ![Lead to the east of the Yard](media/clue-location.jpg) |

| At the relay | The last entry |
| --- | --- |
| ![Signal house and Inspect action](media/site.jpg) | ![The empty wagon](media/site-inspect.jpg) |

[Map at the door](media/site-map.jpg) · [Touch map](media/touch-map.jpg) · [Touch log](media/touch-relay-action.jpg) · [Camp chest pinned](media/site-pinned.jpg)

| Back at the chest | Claimed once |
| --- | --- |
| ![Railway torch unlocked](media/camp-return-case.jpg) | ![Torch removed after claim](media/touch-reward.jpg) |

[Desktop receipt](media/camp-return-claim.jpg) · [The beam at night](media/dusk.jpg) · [Night map](media/dusk-map.jpg)

## World art and motion

These are fixed Play cameras rendered through the shared Skia code with CanvasKit, the published input and posed actors for scale. The footage advances the game's machinery and gate clocks. It is sampled for review. See the two browser clips above for player-driven movement.

- [Freight cycle in daylight](media/yard-freight-compact.mp4) follows the pour, press, transfer and train. Watch the release around 23.5 seconds, the three unloads around 35.5, 37.5 and 39.5 seconds, then the return through the arch.
- [Press at night](media/night-press.mp4) shows the transfer into the wagon.
- [Relay at night](media/night-relay.mp4) shows the receiver taking the load in three steps at 1, 3 and 5 seconds.

| Camp | Stillwater |
| --- | --- |
| ![Camp](media/01-camp.webp) | ![Lake](media/02-stillwater.webp) |
| [Smallholding](media/03-smallholding.webp) · [Evacuation van](media/04-evacuation.webp) | [Iron mine](media/05-iron-mine.webp) · [Yard gate](media/08-yard-gate.webp) |
| ![Foundry in daylight](media/06-yard-foundry.webp) | ![Foundry at night](media/09-yard-foundry-night.webp) |
| ![Freight in daylight](media/07-yard-freight.webp) | ![Freight in rain](media/10-yard-freight-rain.webp) |
| ![Front approach](media/front-step.webp) | ![Lamps on the painted relay](media/relay-night.webp) |

[Outbound rail clearance](media/east-line.webp) · [Behind the house](media/behind-house.webp)

The dark corners on the atlas trace the playable ground around the northeastern extension. They remain outside the map footprint. The relay engraving follows the building placement, and local labels appear at detail zoom.
