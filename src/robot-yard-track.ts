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
  // The throat starts just underneath the shunter axle, following its wheelbase.
  rail([371.4, 679.6], [
    [[394, 705], [408, 729], [420, 753]],
    [[438, 789], [466, 803], [528, 803]],
    [[672, 803], [896, 804], [1043, 792]],
    [[1098, 788], [1141, 785], switchToe],
    // Take the train down the centre of the passage before turning onto the
    // exterior approach. The last sleepers run square to the eastern map edge.
    [[1247, 785], [1315, 765], [1348, 824]],
    [[1381, 883], [1408, 932], [1429, 989]],
    [[1450, 1046], [1454, 1118], [1485, 1145]],
    [[1500, 1158], [1505, 1158], [1512, 1158]],
    [[1520, 1158], [1527, 1158], [1535.83, 1158]],
  ]),
  rail([687, 593], [
    // The steeper middle tangent threads both sleeper ends between the crane shoes.
    [[763, 606], [871, 627], [922, 699]],
    [[973, 771], [1043, 780], [1101, 783]],
    [[1129, 785], [1151, 785], switchToe],
  ]),
];
export const robotYardRails = yardRailSurvey.map(line => line.map(([u,v]) => yardPoint(u,v)));
