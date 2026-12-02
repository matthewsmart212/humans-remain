import atlas from './railworks-yard-fixture-atlas.json';
import {yardUnit} from './depot-space';
import type {WorldAsset} from './world-assets';
import type {CollisionPoint} from './asset-collision';

export const YARD_FIXTURE_ART = '/survival/reclamation-depot-v13/yard-fixtures.webp';
export const yardFixtureAtlasSize = atlas.size;
export type YardFixture = keyof typeof atlas.frames;
export const fixtureAssetId = (kind: YardFixture) => 'railworks-service-' + kind;

// Survey texels. A lamp's luminous center is measured independently of its shoe.
export const lampLens = [8.125 / 17, 10.875 / 49] as const;
export const lampFoot = [8.125, 45.875] as const;
const anchors: Record<YardFixture, readonly [number, number]> = {
  'west-workshop-stores': [37, 48], 'jib-service-tank': [39, 44],
  'stair-stores': [38, 53], 'engine-spares': [23, 26],
  'service-lamp': lampFoot, 'service-bollard': [5, 17],
};
// Traced floor contacts in the eight-texel survey frame. The oil tank and
// its separate case pile, and the split stair stores, leave their gaps open.
const feet: Record<YardFixture, CollisionPoint[][]> = {
  'west-workshop-stores': [
    [[3,36],[12,33],[21,35],[20,39],[11,41],[3,39]],
    [[21,36],[32,33],[65,37],[68,39],[66,43],[57,46],[20,40]],
  ],
  'jib-service-tank': [
    [[4,35],[9,32],[28,31],[34,33],[34,37],[28,40],[14,41],[5,39]],
    [[36,34],[47,31],[64,32],[76,34],[76,37],[66,42],[51,41],[36,39]],
  ],
  'stair-stores': [
    [[3,41],[8,38],[13,40],[38,40],[40,44],[33,52],[10,51],[4,47]],
    [[43,39],[55,34],[72,33],[72,38],[65,46],[44,44]],
  ],
  'engine-spares': [
    [[4,19],[12,16],[39,16],[40,19],[31,24],[27,25],[4,21]],
  ],
  'service-lamp': [
    [[3,43],[5,41.7],[11,41.7],[13.7,43.5],[12.8,45.7],[8.5,46.5],[4.1,45.7]],
  ],
  'service-bollard': [
    [[1.8,15],[3.7,14.2],[7.3,14.5],[8.4,15.9],[7,17.1],[3.4,17.1],[1.8,16.2]],
  ],
};
const names: Record<YardFixture, string> = {
  'west-workshop-stores': 'Workshop packing cases', 'jib-service-tank': 'Jib oil tank and spares',
  'stair-stores': 'Service stair stores', 'engine-spares': 'Engine shed spares',
  'service-lamp': 'Railworks oil lamp', 'service-bollard': 'Railworks service bollard',
};

export const yardFixtureAssets: WorldAsset[] = (Object.keys(atlas.frames) as YardFixture[]).map(kind => {
  const crop = atlas.frames[kind];
  const [u, v] = anchors[kind];
  return {
    id: fixtureAssetId(kind), name: names[kind], group: 'Reclamation railworks', role: 'prop',
    image: YARD_FIXTURE_ART, crop, anchor: [u*8, v*8],
    width: crop[2]*yardUnit/8, height: crop[3]*yardUnit/8, solid: true, body: [],
    collision: {lineWidth: .012, paths: feet[kind].map(vertices => ({
      closed: true, points: vertices.map(([x,y]):CollisionPoint => [x*8/crop[2], y*8/crop[3]]),
    }))},
  };
});
