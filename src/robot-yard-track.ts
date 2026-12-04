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

// Both lines follow the survey beneath the machinery. The siding enters from
// the red buffer and shares the eastbound tangent at the toe of the turnout.
const switchToe: Pin = [1179, 785];
export const yardRailSurvey = [
  rail([378, 681], [
    [[367, 704], [341, 735], [348, 759]],
    [[354, 795], [410, 803], [507, 803]],
    [[672, 803], [896, 804], [1043, 792]],
    [[1098, 788], [1141, 785], switchToe],
    [[1264, 785], [1305, 792], [1348, 822]],
    [[1394, 854], [1444, 877], [1535, 903]],
  ]),
  rail([687, 593], [
    [[763, 606], [843, 648], [918, 696]],
    [[993, 744], [1043, 780], [1101, 783]],
    [[1129, 785], [1151, 785], switchToe],
  ]),
];
export const robotYardRails = yardRailSurvey.map(line => line.map(([u,v]) => yardPoint(u,v)));
