import {yardPoint} from './depot-space';
import {depotOverlaps} from './depot-ground';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {fixtureAssetId, lampFoot, lampLens, type YardFixture} from './railworks-yard-fixture-art';
import {normalizeRotation, placementArtPoint, type Placement, type WorldLayout} from './world-layout';
import type {FoliageViewport} from './foliage-renderer';

// Each shaft meets the surveyed shoe while its glass occupies the light in the
// original scene. This also accommodates the slight lean in a few tall lamps.
const lampSurvey = [
  [139,400,139,371], [115,463,115,431], [321,510,321,473], [465,471,465,437],
  [422,567,422,530], [126,641,125,603], [308,766,307,728], [1041,547,1041,510],
  [1057,371,1057,338], [1412,445,1412,409], [1150,752,1150,714], [574,165,573,136],
] as const;
const serviceCourt: [YardFixture, number, number][] = [
  ['west-workshop-stores',345,183], ['jib-service-tank',682,180],
  ['stair-stores',536,346], ['engine-spares',1369,406], ['service-bollard',563,165],
];
const lampId = fixtureAssetId('service-lamp');

function fixture(kind: YardFixture, u: number, v: number, scale = 1, rotation = 0): Placement {
  const assetId = fixtureAssetId(kind);
  return {
    id: assetId + '-' + u + '-' + v, assetId, ...yardPoint(u,v), scale, rotation: normalizeRotation(rotation),
    solid: true, role: 'prop', roof: 'auto',
  };
}

export function placeYardFixtures(layout: WorldLayout): WorldLayout {
  if (layout.railworksVersion !== 4 || layout.railworksFixturesVersion === 1) return layout;
  const original = serviceCourt.map(([kind,u,v]) => fixture(kind,u,v));
  const glassHeight = lampFoot[1] - lampLens[1]*49;
  for (const [x,y,lx,ly] of lampSurvey) {
    const dx = lx-x, dy = y-ly;
    original.push(fixture('service-lamp', x, y, Math.hypot(dx,dy)/glassHeight, Math.atan2(dx,dy)*180/Math.PI));
  }
  const existing = new Set(layout.items.map(p => p.id));
  const additions = original.filter(p => !existing.has(p.id));
  if (layout.items.length + additions.length > MAX_LAYOUT_ITEMS) return layout;
  // Existing IDs retain their transforms, solid toggle and collision overrides.
  // Once recorded, the migration also preserves deletions.
  return {...layout, railworksFixturesVersion: 1, items: [...layout.items, ...additions]};
}

type FixtureLight = {x:number;y:number;radius:number;strength:number};
const lampCache = new WeakMap<WorldLayout, FixtureLight[]>();

export function getYardFixtureLights(layout: WorldLayout | undefined, view: FoliageViewport): FixtureLight[] {
  if (!layout) return [];
  let lights = lampCache.get(layout);
  if (!lights) {
    lights = [];
    for (const item of layout.items) {
      if (item.assetId !== lampId) continue;
      lights.push({...placementArtPoint(item, ...lampLens), radius: 156*item.scale, strength: .72});
    }
    lampCache.set(layout, lights);
  }
  return lights.filter(p => depotOverlaps(view, {...p, width: 0, height: 0}, p.radius));
}
