// check-fit.js — put the cut panels back into 3D as t-thick slabs and look for
// any two slabs occupying the same space (Monte Carlo). Kerf 0, so this checks
// the geometry itself.   node check-fit.js
const S = require("./solids-engine.js");
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => mul(a, 1 / Math.hypot(...a));
function inPoly(p, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const t = 3;
const cases = [
  ["cube", { size: 60 }], ["tripyramid", { side: 80, height: 65.3 }],
  ["rectpyramid", { width: 80, depth: 60, height: 70 }],
  ["prism", { sides: 8, radius: 35, height: 70 }], ["pyramid", { sides: 8, radius: 40, height: 80 }],
];
for (const [key, params] of cases) {
  const solid = S.SHAPES[key].build(params);
  const res = S.build(solid, { t, finger: 3 * t, kerf: 0 });
  const { verts, faces, normals } = res.solid;
  const frames = faces.map((f, fi) => {
    const p0 = verts[f[0]], e1 = unit(sub(verts[f[1]], p0)), e2 = cross(normals[fi], e1);
    return { p0, e1, e2, n: normals[fi] };
  });
  const toLocal = (fr, X) => { const d = sub(X, fr.p0); return [dot(d, fr.e1), dot(d, fr.e2), -dot(d, fr.n)]; };
  const inSlab = (fi, X) => {
    const l = toLocal(frames[fi], X);
    return l[2] > 1e-6 && l[2] < t - 1e-6 && inPoly([l[0], l[1]], res.panels[fi].outline);
  };
  let samples = 0, hits = 0;
  const N = 40000;
  res.panels.forEach((p, fi) => {
    const xs = p.outline.map((q) => q[0]), ys = p.outline.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (let k = 0; k < N; k++) {
      const u = x0 + Math.random() * (x1 - x0), v = y0 + Math.random() * (y1 - y0), w = 1e-3 + Math.random() * (t - 2e-3);
      if (!inPoly([u, v], p.outline)) continue;
      samples++;
      const fr = frames[fi];
      const X = add(add(add(fr.p0, mul(fr.e1, u)), mul(fr.e2, v)), mul(fr.n, -w));
      for (let gj = 0; gj < faces.length; gj++) if (gj !== fi && inSlab(gj, X)) { hits++; break; }
    }
  });
  // how much of each panel's slab pokes outside the true solid (outer surface)
  console.log(`${key.padEnd(12)} overlap fraction = ${(hits / samples).toExponential(2)}  (${hits}/${samples})  angles ${res.angles.join(", ")}`);
}
