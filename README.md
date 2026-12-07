# Solids Kit Maker

Laser-cut, flat-pack kits for 3D solids: cube, box, triangular and rectangular
pyramids, prism → cylinder, pyramid → cone. Every edge is a finger joint; where
faces meet at angles other than 90°, the fingers are set back so the panels fit
for the chosen stock thickness.

**Use it:** open `index.html` (or the GitHub Pages site). Pick a shape, enter
sizes, thickness, kerf and finger width, check the 3D preview, download the SVG.
Red = cut, blue = engrave (labels go on the inside faces).

## Files

- `index.html` — the web tool
- `solids-engine.js` — geometry + SVG generation (browser and Node)
- `make-kits.js` — `node make-kits.js [thickness=3] [kerf=0.1]` writes the
  starter set to `out/`
- `check-fit.js` — `node check-fit.js` rebuilds each kit in 3D and checks that
  no two panels overlap
- `out/solids-all-3mm.svg` — all six shapes at default sizes on one sheet
  (linked from the page)
- `out/` — ready-to-cut samples for 3 mm Baltic birch (60 mm cube, 80 mm
  tetrahedron, 80×60×70 mm rectangular pyramid)

Made for the Water Bear Field School 3D-solids unit.
