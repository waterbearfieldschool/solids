/* solids-engine.js — flat-pack laser-cut kits for simple solids.
 *
 * A solid is a convex polyhedron (vertices + faces). Every face becomes a
 * panel; every shared edge becomes a finger joint. Panels are cut square
 * (a laser can't bevel), so where two faces meet at an angle other than 90°
 * the fingers and the gaps between them are set back from the true edge by
 * amounts that depend on the material thickness t and the dihedral angle φ
 * (the inside angle between the two faces):
 *
 *   gap (other panel owns this stretch): cut back so this panel clears the
 *        other panel's slab entirely
 *          φ ≤ 90°:  t·cot(φ/2)        φ > 90°:  t / sin φ
 *   finger (this panel owns it): reach as far toward the true edge as it can
 *        without poking out past the other face
 *          φ < 90°:  t·cot φ           φ ≥ 90°:  0
 *
 * At 90° this is the ordinary box joint (gaps t deep, fingers flush).
 * Near each corner both panels are cut back, leaving a small notch at every
 * vertex, so three or more panels meeting at a corner never collide.
 *
 * Coordinates are millimetres. Works in the browser (window.Solids) and in
 * node (module.exports).
 */
(function (root) {
  "use strict";

  // ---------- small vector helpers ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const unit = (a) => mul(a, 1 / len(a));
  const DEG = 180 / Math.PI;

  // ---------- shapes ----------
  function ngon(n, r, z, rot) {
    const v = [];
    for (let k = 0; k < n; k++) {
      const a = rot + (2 * Math.PI * k) / n;
      v.push([r * Math.cos(a), r * Math.sin(a), z]);
    }
    return v;
  }
  // rotation that puts one flat edge of an n-gon along the bottom
  const flatRot = (n) => -Math.PI / 2 - Math.PI / n;

  function box(w, d, h) {
    const verts = [
      [0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0],
      [0, 0, h], [w, 0, h], [w, d, h], [0, d, h],
    ];
    const faces = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    const names = ["bottom", "top", "side", "side", "side", "side"];
    return { verts, faces, names };
  }
  function pyramidOn(base, h) {
    const n = base.length;
    const cx = base.reduce((s, p) => s + p[0], 0) / n;
    const cy = base.reduce((s, p) => s + p[1], 0) / n;
    const verts = base.concat([[cx, cy, h]]);
    const faces = [base.map((_, i) => i)];
    const names = ["base"];
    for (let i = 0; i < n; i++) { faces.push([i, (i + 1) % n, n]); names.push("side"); }
    return { verts, faces, names };
  }
  function prismOn(base, h) {
    const n = base.length;
    const top = base.map((p) => [p[0], p[1], p[2] + h]);
    const verts = base.concat(top);
    const faces = [base.map((_, i) => i), top.map((_, i) => i + n)];
    const names = ["bottom", "top"];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      faces.push([i, j, j + n, i + n]); names.push("side");
    }
    return { verts, faces, names };
  }

  const SHAPES = {
    cube: {
      label: "Cube",
      params: { size: 60 },
      build: (p) => box(p.size, p.size, p.size),
    },
    box: {
      label: "Box (rectangular prism)",
      params: { width: 80, depth: 50, height: 40 },
      build: (p) => box(p.width, p.depth, p.height),
    },
    tripyramid: {
      label: "Triangular pyramid",
      params: { side: 80, height: 65.3 },  // 65.3 ≈ regular tetrahedron for side 80
      build: (p) => pyramidOn(ngon(3, p.side / Math.sqrt(3), 0, flatRot(3)), p.height),
    },
    rectpyramid: {
      label: "Rectangular pyramid",
      params: { width: 80, depth: 60, height: 70 },
      build: (p) => pyramidOn([[0, 0, 0], [p.width, 0, 0], [p.width, p.depth, 0], [0, p.depth, 0]], p.height),
    },
    prism: {
      label: "Prism → cylinder",
      params: { sides: 8, radius: 35, height: 70 },
      build: (p) => prismOn(ngon(Math.round(p.sides), p.radius, 0, flatRot(Math.round(p.sides))), p.height),
    },
    pyramid: {
      label: "Pyramid → cone",
      params: { sides: 8, radius: 40, height: 80 },
      build: (p) => pyramidOn(ngon(Math.round(p.sides), p.radius, 0, flatRot(Math.round(p.sides))), p.height),
    },
  };

  // ---------- geometry ----------
  function faceNormal(verts, f) {
    // Newell's method: robust for any planar polygon
    let n = [0, 0, 0];
    for (let i = 0; i < f.length; i++) {
      const a = verts[f[i]], b = verts[f[(i + 1) % f.length]];
      n = add(n, [(a[1] - b[1]) * (a[2] + b[2]), (a[2] - b[2]) * (a[0] + b[0]), (a[0] - b[0]) * (a[1] + b[1])]);
    }
    return unit(n);
  }
  function orient(solid) {
    // make every face counter-clockwise seen from outside (normal points out)
    const c = solid.verts.reduce((s, v) => add(s, v), [0, 0, 0]).map((x) => x / solid.verts.length);
    solid.faces = solid.faces.map((f) => {
      const fc = f.reduce((s, i) => add(s, solid.verts[i]), [0, 0, 0]).map((x) => x / f.length);
      return dot(faceNormal(solid.verts, f), sub(fc, c)) < 0 ? f.slice().reverse() : f;
    });
    solid.normals = solid.faces.map((f) => faceNormal(solid.verts, f));
    return solid;
  }

  const gapBack = (phi, t) => (phi <= Math.PI / 2 ? t / Math.tan(phi / 2) : t / Math.sin(phi));
  const fingerTip = (phi, t) => (phi < Math.PI / 2 ? t / Math.tan(phi) : 0);

  function lineIntersect(p, d, q, e) {
    // p + s d = q + u e  (2D)
    const den = d[0] * e[1] - d[1] * e[0];
    if (Math.abs(den) < 1e-12) return null;
    const s = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den;
    return [p[0] + s * d[0], p[1] + s * d[1]];
  }

  // outward miter offset of a CCW polygon by k (k > 0 grows it)
  function offsetPoly(pts, k) {
    if (!k) return pts;
    // drop repeated points first
    const P = pts.filter((p, i) => {
      const q = pts[(i + 1) % pts.length];
      return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9;
    });
    const n = P.length, out = [];
    for (let i = 0; i < n; i++) {
      const a = P[(i - 1 + n) % n], b = P[i], c = P[(i + 1) % n];
      const d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]];
      const l1 = Math.hypot(d1[0], d1[1]), l2 = Math.hypot(d2[0], d2[1]);
      const n1 = [d1[1] / l1, -d1[0] / l1], n2 = [d2[1] / l2, -d2[0] / l2]; // right normals = outward for CCW
      const p1 = [a[0] + n1[0] * k, a[1] + n1[1] * k];
      const p2 = [b[0] + n2[0] * k, b[1] + n2[1] * k];
      const x = lineIntersect(p1, d1, p2, d2);
      out.push(x || [b[0] + n1[0] * k, b[1] + n1[1] * k]);
    }
    return out;
  }

  /* Build the cut layout.
   * opts: { t: thickness, finger: target finger width, kerf, clear: corner clearance } */
  function build(solid, opts) {
    const t = opts.t, fw = opts.finger || 3 * t, kerf = opts.kerf || 0, clear = opts.clear == null ? 0.5 : opts.clear;
    orient(solid);
    const { verts, faces, normals } = solid;
    const warnings = [];

    // shared edges
    const edges = new Map();
    faces.forEach((f, fi) => {
      for (let i = 0; i < f.length; i++) {
        const a = f[i], b = f[(i + 1) % f.length];
        const key = a < b ? a + "-" + b : b + "-" + a;
        if (!edges.has(key)) edges.set(key, { lo: Math.min(a, b), hi: Math.max(a, b), faces: [] });
        edges.get(key).faces.push(fi);
      }
    });
    let letter = 0;
    for (const e of edges.values()) {
      if (e.faces.length !== 2) throw new Error("solid is not closed");
      const [fa, fb] = e.faces;
      e.phi = Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(normals[fa], normals[fb]))));
      e.back = gapBack(e.phi, t);
      e.tip = fingerTip(e.phi, t);
      e.L = len(sub(verts[e.hi], verts[e.lo]));
      e.marginLo = 0; e.marginHi = 0;
      e.owner0 = Math.min(fa, fb); e.owner1 = Math.max(fa, fb);
      e.label = String.fromCharCode(65 + (letter % 26)) + (letter >= 26 ? Math.floor(letter / 26) : "");
      letter++;
    }
    const edgeOf = (a, b) => edges.get(a < b ? a + "-" + b : b + "-" + a);

    // each face in its own 2D frame, seen from outside (CCW)
    const flat = faces.map((f, fi) => {
      const p0 = verts[f[0]], e1 = unit(sub(verts[f[1]], p0)), e2 = cross(normals[fi], e1);
      return f.map((vi) => { const d = sub(verts[vi], p0); return [dot(d, e1), dot(d, e2)]; });
    });

    // corner margins: both panels cut back near every vertex, far enough that
    // fingers on one edge can't reach into the panel on the next edge
    faces.forEach((f, fi) => {
      const P = flat[fi], n = f.length;
      for (let i = 0; i < n; i++) {
        const prev = (i - 1 + n) % n, next = (i + 1) % n;
        const ein = edgeOf(f[prev], f[i]), eout = edgeOf(f[i], f[next]);
        const u = [P[i][0] - P[prev][0], P[i][1] - P[prev][1]], w = [P[next][0] - P[i][0], P[next][1] - P[i][1]];
        const lu = Math.hypot(u[0], u[1]), lw = Math.hypot(w[0], w[1]);
        // interior angle at this corner
        const cosA = -(u[0] * w[0] + u[1] * w[1]) / (lu * lw), sinA = Math.sqrt(Math.max(1e-9, 1 - cosA * cosA));
        const need = (eOther, eSelf) =>
          Math.max((eOther.back + eSelf.back * cosA) / sinA, (eOther.back + eSelf.tip * cosA) / sinA) + clear;
        const mIn = need(eout, ein), mOut = need(ein, eout);
        // margin on the incoming edge at vertex f[i], and on the outgoing edge at f[i]
        if (f[i] === ein.lo) ein.marginLo = Math.max(ein.marginLo, mIn); else ein.marginHi = Math.max(ein.marginHi, mIn);
        if (f[i] === eout.lo) eout.marginLo = Math.max(eout.marginLo, mOut); else eout.marginHi = Math.max(eout.marginHi, mOut);
      }
    });

    // fingers along each edge, in 3D order lo → hi; owners alternate, ends owned by the lower face
    for (const e of edges.values()) {
      const U = e.L - e.marginLo - e.marginHi;
      e.segs = [];
      if (U < Math.max(2, t)) {
        warnings.push(`Edge ${e.label} is too short for tabs at this size and thickness — make the shape bigger.`);
        continue;
      }
      let k = Math.max(1, Math.round(U / fw));
      if (k % 2 === 0) k += (U / fw > k ? 1 : -1);
      if (k < 1) k = 1;
      for (let j = 0; j < k; j++) {
        e.segs.push({ s0: e.marginLo + (j * U) / k, s1: e.marginLo + ((j + 1) * U) / k, owner: j % 2 === 0 ? e.owner0 : e.owner1 });
      }
    }

    // panel outlines
    const panels = faces.map((f, fi) => {
      const P = flat[fi], n = f.length;
      const edgeInfo = [];
      for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n];
        const d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(d[0], d[1]);
        const u = [d[0] / L, d[1] / L], nIn = [-u[1], u[0]]; // left normal = inward for CCW
        edgeInfo.push({ a, b, u, nIn, L, e: edgeOf(f[i], f[(i + 1) % n]), forward: f[i] === edgeOf(f[i], f[(i + 1) % n]).lo });
      }
      const at = (E, s, off) => [E.a[0] + E.u[0] * s + E.nIn[0] * off, E.a[1] + E.u[1] * s + E.nIn[1] * off];
      const pts = [];
      for (let i = 0; i < n; i++) {
        const E = edgeInfo[i], Ep = edgeInfo[(i - 1 + n) % n];
        // corner: where this edge's cut-back line meets the previous edge's
        const c = lineIntersect(at(Ep, 0, Ep.e.back), Ep.u, at(E, 0, E.e.back), E.u);
        pts.push(c);
        const segs = E.e.segs.map((s) => (E.forward ? s : { s0: E.L - s.s1, s1: E.L - s.s0, owner: s.owner }))
          .sort((x, y) => x.s0 - y.s0);
        if (segs.length) pts.push(at(E, segs[0].s0, E.e.back));
        for (const s of segs) {
          const off = s.owner === fi ? E.e.tip : E.e.back;
          pts.push(at(E, s.s0, off), at(E, s.s1, off));
        }
        if (segs.length) pts.push(at(E, segs[segs.length - 1].s1, E.e.back));
      }
      // tidy: drop consecutive duplicates
      const outline = offsetPoly(pts, kerf / 2);
      return {
        index: fi, name: solid.names ? solid.names[fi] : "face",
        face: P, outline,
        edges: edgeInfo.map((E) => ({ label: E.e.label, mid: at(E, E.L / 2, Math.max(E.e.back, E.e.tip) + 2.2), angle: Math.atan2(E.u[1], E.u[0]), phi: E.e.phi })),
      };
    });

    const angles = [...new Set([...edges.values()].map((e) => (e.phi * DEG).toFixed(1)))];
    return { panels, edges: [...edges.values()], angles, warnings, solid };
  }

  // ---------- SVG layout ----------
  function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }
  function centroid(p) {
    let cx = 0, cy = 0, a = 0;
    for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length], c = p[i][0] * q[1] - q[0] * p[i][1]; a += c; cx += (p[i][0] + q[0]) * c; cy += (p[i][1] + q[1]) * c; }
    return [cx / (3 * a), cy / (3 * a)];
  }

  /* Lay panels out on a sheet (shelf packing) and return an SVG string.
   * The view is from INSIDE the solid (y is flipped), so engraved labels end
   * up on the inner faces, hidden once it's built. */
  function toSVG(res, opts) {
    const sheetW = opts.sheetW || 300, gap = opts.gap == null ? 4 : opts.gap, labels = opts.labels !== false;
    const title = opts.title || "solid";
    const items = res.panels.map((p) => {
      // flip y for screen; that mirrors, so the visible side is the inside face
      const o = p.outline.map(([x, y]) => [x, -y]);
      const xs = o.map((q) => q[0]), ys = o.map((q) => q[1]);
      const bb = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
      return { p, o, bb, w: bb.x1 - bb.x0, h: bb.y1 - bb.y0 };
    }).sort((a, b) => b.h - a.h);
    let x = gap, y = gap, rowH = 0, W = 0;
    for (const it of items) {
      if (x + it.w + gap > sheetW && x > gap) { x = gap; y += rowH + gap; rowH = 0; }
      it.dx = x - it.bb.x0; it.dy = y - it.bb.y0;
      x += it.w + gap; rowH = Math.max(rowH, it.h); W = Math.max(W, x);
    }
    const H = y + rowH + gap;
    const f = (v) => v.toFixed(3);
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}mm" height="${f(H)}mm" viewBox="0 0 ${f(W)} ${f(H)}">\n`;
    s += `<title>${title}</title>\n`;
    s += `<!-- red = cut, blue = engrave (labels go on the inside faces) -->\n`;
    for (const it of items) {
      const pts = it.o.map(([px, py]) => f(px + it.dx) + "," + f(py + it.dy)).join(" ");
      s += `<polygon points="${pts}" fill="none" stroke="#ff0000" stroke-width="0.1"/>\n`;
      if (labels) {
        const face = it.p.face.map(([px, py]) => [px, -py]);
        const c = centroid(face);
        const minDim = Math.min(it.w, it.h);
        const fs = Math.max(3, Math.min(8, minDim / 6));
        s += `<text x="${f(c[0] + it.dx)}" y="${f(c[1] + it.dy)}" font-family="Helvetica, Arial, sans-serif" font-size="${f(fs)}" text-anchor="middle" dominant-baseline="middle" fill="#0000ff">${it.p.index + 1}</text>\n`;
        for (const e of it.p.edges) {
          const mx = e.mid[0] + it.dx, my = -e.mid[1] + it.dy;
          let ang = -e.angle * DEG;              // screen angle of the edge
          if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
          s += `<text x="${f(mx)}" y="${f(my)}" font-family="Helvetica, Arial, sans-serif" font-size="3.2" text-anchor="middle" dominant-baseline="middle" fill="#0000ff" transform="rotate(${f(ang)} ${f(mx)} ${f(my)})">${e.label}</text>\n`;
        }
      }
    }
    s += `</svg>\n`;
    return { svg: s, W, H };
  }

  const api = { SHAPES, build, toSVG, orient };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Solids = api;
})(typeof window !== "undefined" ? window : this);
