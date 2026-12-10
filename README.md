# Humans Remain

The authored world editor and clean Play game, with a shared Expo/iPhone runtime.

## Cursor and iPhone

Open this whole folder in Cursor. Keep `src`, `public` and `native` together.
Use Node.js 22.13 or newer. In the terminal:

```sh
cd native
npm ci
npx expo start
```

Scan the QR code with an Expo Go version compatible with SDK 58. Native game
code lives in `native/App.tsx`; gameplay and rendering are shared with `src`.
Save Draft keeps an editor layout private. Publish World updates the layout
players load and attempts to sync the bundled iOS snapshot.

See [app runtime and validation](docs/APP-RUNTIME.md) for controls, architecture,
source preparation and device-testing limits. To create a fresh source ZIP:
`node scripts/package-native.mjs`.

## Web editor development

```sh
npm ci
npm run dev
```

The hosted web editor uses the configured Cloudflare D1 and R2 bindings for
world saves and uploaded artwork. Those remote services and their credentials
are not part of the source archive. The native app reads the published saved
world and includes its own offline snapshot; it does not require a local web
server. Web changes on `main` deploy through the Cloudflare workflow.

For new locations, start with the [environment production workflow](docs/ENVIRONMENT-WORKFLOW.md)
and [art standard and reusable materials](docs/ENVIRONMENT-ART-STANDARD.md).

Play from the title screen starts a fresh Survival run; Pause → Resume continues the active run. See [the first expedition](docs/FIRST-EXPEDITION.md) for headquarters blueprints, furnace restoration, night raids and validation. The [co-op pilot](docs/IOS-COOP.md) shares player presence, not the survival simulation.
