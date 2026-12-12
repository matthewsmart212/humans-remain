import {yardPoint} from './depot-space';

type Pin = [number, number];
type Curve = [Pin, Pin, Pin];
export const yardRailPerspective=.60;
export const yardRailGauge=22;
export const yardShedRailHeads=[[246,769],[269,765]] as const;
export const yardBufferRailHeads=[[709.3,594.9],[719.3,589.7]] as const;

// Register both painted ends, not just the middle of a doorway. Their gauge
// and tangent gradually return to the external track's projected dimensions.
export function yardRailNormal(du:number,dv:number,station:number,branch:number) {
 const lengths=Math.hypot(du,dv/yardRailPerspective)||1;
 const from=branch===0?yardShedRailHeads:yardBufferRailHeads;
 const q=Math.max(0,Math.min(1,(station-5)/(branch===0?60:46)));
 const joint=1-q*q*(3-2*q);
 return {
  nx:(1-joint)*dv/yardRailPerspective/lengths+joint*(from[1][0]-from[0][0])/yardRailGauge,
  ny:(1-joint)*-du*yardRailPerspective/lengths+joint*(from[1][1]-from[0][1])/yardRailGauge,
 };
}
const railCentre=(heads:typeof yardShedRailHeads|typeof yardBufferRailHeads):Pin=>[
 (heads[0][0]+heads[1][0])*.5,(heads[0][1]+heads[1][1])*.5,
];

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
export const legacyRailSurvey = [
  // Rails meet the two painted railheads just inside the workshop sill.
  rail(railCentre(yardShedRailHeads), [
    [[394.8, 704.8], [408, 729], [420, 753]],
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
  rail(railCentre(yardBufferRailHeads), [
    // Short approach lines the ballast up with the real rails on the red stop.
    [[735,605],[797,616],[832,632]],
    // Preserve the surveyed siding beneath the loading gantry.
    [[856,643],[891,653],[922,699]],
    [[973, 771], [1043, 780], [1101, 783]],
    [[1129, 785], [1151, 785], switchToe],
  ]),
];
// The crane siding starts under the jib. The near rail sits under the wagon
// wheels at v=822. Keep a straight approach through the two cut wall ends,
// then swing out through the woodland to the eastern edge of the map.
export const yardRailSurvey = [rail([974,815],[
  [[1040,815],[1120,815],[1188,815]],
  [[1276,815],[1315,818],[1332,874]],
  [[1348,927],[1350,941],[1358,962]],
  [[1390,1046],[1490,1100],[1640,1100]],
  [[1740,1100],[1840,1100],[1953,1100]],
])];
export const robotYardRails = yardRailSurvey.map(line => line.map(([u,v]) => yardPoint(u,v)));
