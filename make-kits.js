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

// every shape at its default size, stacked on one sheet (same as the web tool's
// "All shapes on one sheet" button with default settings)
{
  const parts = [];
  let y = 0, W = 0;
  for (const k in S.SHAPES) {
    const r = S.build(S.SHAPES[k].build(S.SHAPES[k].params), { t, finger: 3 * t, kerf });
    const o = S.toSVG(r, { sheetW: 300 });
    const inner = o.svg.replace(/^[\s\S]*?<\/title>\n/, "").replace(/<\/svg>\s*$/, "");
    parts.push(`<g transform="translate(0 ${y.toFixed(3)})"><text x="4" y="4" font-size="4" fill="#0000ff" font-family="Helvetica, Arial, sans-serif">${S.SHAPES[k].label}</text><g transform="translate(0 4)">${inner}</g></g>`);
    y += o.H + 6; W = Math.max(W, o.W);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(3)}mm" height="${y.toFixed(3)}mm" viewBox="0 0 ${W.toFixed(3)} ${y.toFixed(3)}">\n${parts.join("\n")}\n</svg>\n`;
  const file = path.join(out, `solids-all-${t}mm.svg`);
  fs.writeFileSync(file, svg);
  console.log(`${file}  ${W.toFixed(0)}×${y.toFixed(0)} mm  shapes=${parts.length}`);
}
