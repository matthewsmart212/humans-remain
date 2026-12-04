import {yardPoint} from './depot-space';

type Pin = [number, number];
type Curve = [Pin, Pin, Pin];

function rail(start: Pin, curves: Curve[]) {
  const points = [start];
  for (const [b, c, d] of curves) {
    const a = points[points.length - 1];
    const length = (p: Pin, q: Pin) => Math.hypot(q[0] - p[0], q[1] - p[1]);
    const steps = Math.ceil((length(a, b) + length(b, c) + length(c, d)) / 5);
    for (let step = 1; step <= steps; step++) {
      const t = step / steps, s = 1 - t;
      points.push([
        s*s*s*a[0] + 3*s*s*t*b[0] + 3*s*t*t*c[0] + t*t*t*d[0],
        s*s*s*a[1] + 3*s*s*t*b[1] + 3*s*t*t*c[1] + t*t*t*d[1],
      ]);
    }
  }
  return points;
}

// The shared tangent at the switch leads from the engine house either to the
// east entrance or to the hoist. The straight end is aligned to the flatbed.
const switchToe: Pin = [609, 852];
export const yardRailSurvey = [
  rail([481, 736], [
    [[464, 756], [433, 778], [435, 800]],
    [[436, 842], [501, 852], switchToe],
    [[742, 852], [879, 865], [1002, 847]],
    [[1119, 829], [1194, 799], [1266, 807]],
    [[1311, 812], [1336, 831], [1362, 870]],
  ]),
  rail(switchToe, [
    [[681, 852], [712, 846], [753, 817]],
    [[803, 781], [853, 727], [906, 715]],
    [[945, 706], [1006, 692], [1044, 684]],
  ]),
];
export const robotYardRails = yardRailSurvey.map(line => line.map(([u,v]) => yardPoint(u,v)));
