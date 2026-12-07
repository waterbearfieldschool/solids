// make-kits.js — write ready-to-cut SVGs for the starter set.
//   node make-kits.js [thickness=3] [kerf=0.1]
const fs = require("fs");
const path = require("path");
const S = require("./solids-engine.js");

const t = +(process.argv[2] || 3), kerf = +(process.argv[3] || 0.1);
const kits = [
  { key: "cube", params: { size: 60 } },
  { key: "tripyramid", params: { side: 80, height: 65.3 } },
  { key: "rectpyramid", params: { width: 80, depth: 60, height: 70 } },
];
const out = path.join(__dirname, "out");
fs.mkdirSync(out, { recursive: true });
for (const k of kits) {
  const shape = S.SHAPES[k.key];
  const res = S.build(shape.build(k.params), { t, finger: 3 * t, kerf });
  const { svg, W, H } = S.toSVG(res, { sheetW: 300, title: `${shape.label} — ${t} mm` });
  const file = path.join(out, `${k.key}-${t}mm.svg`);
  fs.writeFileSync(file, svg);
  console.log(`${file}  ${W.toFixed(0)}×${H.toFixed(0)} mm  panels=${res.panels.length}  angles=${res.angles.join("°, ")}°` +
    (res.warnings.length ? "  WARN: " + res.warnings.join(" | ") : ""));
}
