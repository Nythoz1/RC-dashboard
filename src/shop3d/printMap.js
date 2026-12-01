// The shop map on paper: the 2D map's plan (areas.js) drawn black and white for a Letter page.
// Page 1 is the whole lot, page 2 the carport up close with each engine's stock #, then the list of
// every engine by place and spot, with a notes column to write on. Every spot has a short code
// (C5 = carport spot 5) that the map and the list share. No three.js and no React: the dashboard's
// printShopMap() opens the window and writes shopMapHtml() into it. Tested in tests/printmap.test.mjs.
import { LOT, BLDG, SHOP_AREAS, AREA_BY_ID, SLOTS, SLOT_SIZE, SLOT_CAP, STORE_IDS, areaTitle } from "./areas.js";

const esc = (t) => String(t == null ? "" : t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const n2 = (v) => Math.round(v * 100) / 100;

// A spot's code on paper: a letter for its place and the spot's number.
export const SPOT_PREFIX = { takeoutW: "S", takeoutE: "N", reman: "C", yard: "Y", bay1: "B", reman1: "R1-", reman2: "R2-" };
export const spotCode = (aid, k) => (SLOT_CAP[aid] === 1 && /-$/.test(SPOT_PREFIX[aid] || "") ? SPOT_PREFIX[aid].slice(0, -1) : (SPOT_PREFIX[aid] || "?") + (k + 1));

// Status on a black-and-white page: a fill pattern each, the same in the legend.
export const STATUS_FILL = {
  available: { fill: "#fff", label: "Available", heavy: true },
  core: { fill: "url(#p-dots)", label: "Core" },
  "in-reman": { fill: "url(#p-hatch)", label: "In reman" },
  "on-hold": { fill: "url(#p-cross)", label: "On hold" },
  sold: { fill: "#c8c8c8", label: "Sold · waiting for pickup" },
};
const PATTERNS = '<defs>' +
  '<pattern id="p-dots" patternUnits="userSpaceOnUse" width="1.1" height="1.1"><rect width="1.1" height="1.1" fill="#fff"/><circle cx="0.55" cy="0.55" r="0.2" fill="#333"/></pattern>' +
  '<pattern id="p-hatch" patternUnits="userSpaceOnUse" width="1" height="1" patternTransform="rotate(45)"><rect width="1" height="1" fill="#fff"/><line x1="0" y1="0" x2="0" y2="1" stroke="#333" stroke-width="0.22"/></pattern>' +
  '<pattern id="p-cross" patternUnits="userSpaceOnUse" width="1.1" height="1.1" patternTransform="rotate(45)"><rect width="1.1" height="1.1" fill="#fff"/><line x1="0" y1="0" x2="0" y2="1.1" stroke="#333" stroke-width="0.16"/><line x1="0" y1="0" x2="1.1" y2="0" stroke="#333" stroke-width="0.16"/></pattern>' +
  '</defs>';

// Each spot's box in feet, turned the way the pallet sits (same as the 2D map).
export function spotBox(aid, k) {
  const sl = SLOTS[aid][k]; const [w0, d0] = SLOT_SIZE[aid] || SLOT_SIZE.default;
  const turn = Math.abs(Math.sin(sl.ry || 0)) > 0.5; const W = turn ? d0 : w0, D = turn ? w0 : d0;
  return { x: sl.x - W / 2, y: sl.z - D / 2, W, D, cx: sl.x, cz: sl.z, turn };
}

// Who's in each spot: "area:k" → engine. `plan` is placeEngines' Map(id → {area, k}).
const occupants = (list, plan) => { const at = {}; list.forEach((e) => { const p = plan.get(e.id); if (p) at[p.area + ":" + p.k] = e; }); return at; };

// One map as an SVG string. view: "lot" (the whole lot) or "reman" (the carport, with stock #s).
export function mapSvg(list, plan, view = "lot") {
  const at = occupants(list, plan);
  const close = view !== "lot";
  const bx = close ? AREA_BY_ID[view] : { x0: 0, x1: LOT.w, z0: 0, z1: LOT.d };
  const pad = close ? 3 : 4, vx = bx.x0 - pad, vz = bx.z0 - (close ? pad : 7), vw = bx.x1 - bx.x0 + pad * 2, vh = bx.z1 - bx.z0 + (close ? pad * 2 : 7 + 7);
  const o = [];
  o.push('<svg xmlns="http://www.w3.org/2000/svg" class="map ' + (close ? "close" : "lot") + '" viewBox="' + n2(vx) + " " + n2(vz) + " " + n2(vw) + " " + n2(vh) + '" preserveAspectRatio="xMidYMin meet">' + PATTERNS);
  o.push('<rect x="0" y="0" width="' + LOT.w + '" height="' + LOT.d + '" fill="#fff" stroke="#111" stroke-width="0.45"/>');
  SHOP_AREAS.forEach((a) => {
    const front = a.kind === "Front", floor = a.kind === "Shop floor";
    o.push('<rect x="' + n2(a.x0) + '" y="' + n2(a.z0) + '" width="' + n2(a.w) + '" height="' + n2(a.d) + '" fill="' + (front ? "#efefef" : "none") + '" stroke="#666" stroke-width="' + (floor || front ? 0.14 : 0.2) + '"' + (a.kind === "Outside" ? ' stroke-dasharray="1.2 0.7"' : "") + "/>");
  });
  o.push('<rect x="' + BLDG.x0 + '" y="' + BLDG.z0 + '" width="' + (BLDG.x1 - BLDG.x0) + '" height="' + (BLDG.z1 - BLDG.z0) + '" fill="none" stroke="#111" stroke-width="0.6"/>');
  // the overhead door at the back of Bay 1 and the front door
  const B1 = AREA_BY_ID.bay1;
  o.push('<line x1="' + n2(B1.x0 + 2) + '" y1="' + BLDG.z0 + '" x2="' + n2(B1.x1 - 2) + '" y2="' + BLDG.z0 + '" stroke="#fff" stroke-width="0.8"/><line x1="' + n2(B1.x0 + 2) + '" y1="' + BLDG.z0 + '" x2="' + n2(B1.x1 - 2) + '" y2="' + BLDG.z0 + '" stroke="#111" stroke-width="0.2" stroke-dasharray="0.6 0.4"/>');
  if (!close) o.push('<text class="tiny" x="' + n2(B1.cx) + '" y="' + n2(BLDG.z0 - 0.8) + '" text-anchor="middle">overhead door</text>');
  Object.entries(SLOTS).forEach(([aid, slots]) => slots.forEach((_, k) => {
    const b = spotBox(aid, k); const e = at[aid + ":" + k]; const code = spotCode(aid, k);
    if (!e) {
      o.push('<rect x="' + n2(b.x) + '" y="' + n2(b.y) + '" width="' + n2(b.W) + '" height="' + n2(b.D) + '" fill="none" stroke="#777" stroke-width="0.12" stroke-dasharray="0.5 0.35" rx="0.25"/>');
      o.push('<text class="sp empty" x="' + n2(b.cx) + '" y="' + n2(b.cz + (close ? 0.3 : 0.45)) + '"' + (b.turn && !close ? ' transform="rotate(-90 ' + n2(b.cx) + " " + n2(b.cz) + ')"' : "") + ">" + esc(code) + "</text>");
      return;
    }
    const st = STATUS_FILL[e.status] || STATUS_FILL.available;
    o.push('<rect x="' + n2(b.x) + '" y="' + n2(b.y) + '" width="' + n2(b.W) + '" height="' + n2(b.D) + '" fill="' + st.fill + '" stroke="#111" stroke-width="' + (st.heavy ? 0.32 : 0.2) + '" rx="0.25"/>');
    if (close) {
      // the carport up close: code, stock # and the engine, three lines
      const nm = String(e.name || "").slice(0, 17);
      o.push('<text class="sp code" x="' + n2(b.cx) + '" y="' + n2(b.cz - 0.75) + '">' + esc(code) + "</text>");
      o.push('<text class="sp sku" x="' + n2(b.cx) + '" y="' + n2(b.cz + 0.25) + '">' + esc(e.sku || "no stock #") + "</text>");
      o.push('<text class="sp nm" x="' + n2(b.cx) + '" y="' + n2(b.cz + 1.1) + '">' + esc(nm) + "</text>");
    } else {
      o.push('<text class="sp full" x="' + n2(b.cx) + '" y="' + n2(b.cz + 0.45) + '"' + (b.turn ? ' transform="rotate(-90 ' + n2(b.cx) + " " + n2(b.cz) + ')"' : "") + ">" + esc(code) + "</text>");
    }
  }));
  // place names (the lot view; the close-up has its title in the header)
  if (!close) SHOP_AREAS.forEach((a) => {
    const tall = a.w < 12 && a.d > a.w && a.kind !== "Front";
    if (a.store && a.kind === "Outside" && a.id !== "yard" && !tall) {
      o.push('<text class="at" x="' + n2(a.x0) + '" y="' + n2(a.z0 - 2.2) + '">' + esc(a.name) + "</text>");
      if (a.sub) o.push('<text class="as" x="' + n2(a.x0) + '" y="' + n2(a.z0 - 0.6) + '">' + esc(a.sub) + "</text>");
      return;
    }
    if (tall) {
      // inside the place, along its outer edge (the letters hang toward the fence), clear of the spots
      o.push('<text class="at" transform="translate(' + n2(a.x0 > LOT.w / 2 ? a.x1 - 0.6 : a.x0 + 1.9) + " " + n2(a.z1 - 1) + ') rotate(-90)">' + esc(a.name + (a.sub ? " · " + a.sub : "")) + "</text>");
      return;
    }
    // Bay 1's spots run down its left side and each reman stand sits at the left of its station
    const lx = a.id === "bay1" ? a.x0 + 6 : a.id === "reman1" || a.id === "reman2" ? a.x0 + 5.7 : a.x0 + 0.8;
    o.push('<text class="at" x="' + n2(lx) + '" y="' + n2(a.z0 + 2.1) + '">' + esc(a.name) + "</text>");
  });
  // the carport's measurements
  const R = AREA_BY_ID.reman, dim = close ? 1.4 : 1.8;
  o.push('<g class="dim"><line x1="' + R.x0 + '" y1="' + n2(R.z1 + dim) + '" x2="' + R.x1 + '" y2="' + n2(R.z1 + dim) + '"/><line x1="' + R.x0 + '" y1="' + n2(R.z1 + dim - 0.6) + '" x2="' + R.x0 + '" y2="' + n2(R.z1 + dim + 0.6) + '"/><line x1="' + R.x1 + '" y1="' + n2(R.z1 + dim - 0.6) + '" x2="' + R.x1 + '" y2="' + n2(R.z1 + dim + 0.6) + '"/>' +
    '<text x="' + R.cx + '" y="' + n2(R.z1 + dim + (close ? 1.2 : 1.9)) + '" text-anchor="middle">20 ft</text>' +
    '<line x1="' + n2(R.x1 + dim) + '" y1="' + R.z0 + '" x2="' + n2(R.x1 + dim) + '" y2="' + R.z1 + '"/><line x1="' + n2(R.x1 + dim - 0.6) + '" y1="' + R.z0 + '" x2="' + n2(R.x1 + dim + 0.6) + '" y2="' + R.z0 + '"/><line x1="' + n2(R.x1 + dim - 0.6) + '" y1="' + R.z1 + '" x2="' + n2(R.x1 + dim + 0.6) + '" y2="' + R.z1 + '"/>' +
    '<text transform="translate(' + n2(R.x1 + dim + (close ? 0.9 : 1.3)) + " " + R.cz + ') rotate(90)" text-anchor="middle">36 ft</text></g>');
  // scale bar, north, street, back lane
  const sx = vx + 1.2, sy = vz + vh - 1.6, len = close ? 5 : 10;
  o.push('<g class="scale"><rect x="' + n2(sx) + '" y="' + n2(sy - 0.35) + '" width="' + len / 2 + '" height="0.7" fill="#111"/><rect x="' + n2(sx + len / 2) + '" y="' + n2(sy - 0.35) + '" width="' + len / 2 + '" height="0.7" fill="#fff" stroke="#111" stroke-width="0.12"/>' +
    '<text x="' + n2(sx + len + 0.8) + '" y="' + n2(sy + 0.5) + '">' + len + " ft</text></g>");
  if (!close) {
    o.push('<text class="street" x="' + n2(LOT.w / 2) + '" y="' + n2(LOT.d + 3.6) + '" text-anchor="middle">STREET · FRONT</text>');
    o.push('<text class="street" x="' + n2(LOT.w / 2) + '" y="' + n2(-3.6) + '" text-anchor="middle">BACK LANE · GATE</text>');
  }
  const nx = vx + vw - (close ? 5 : 8), ny = vz + (close ? 1.6 : 2.6);
  o.push('<g class="north"><line x1="' + n2(nx) + '" y1="' + n2(ny) + '" x2="' + n2(nx + (close ? 3 : 5)) + '" y2="' + n2(ny) + '" stroke="#111" stroke-width="0.25"/><path d="M' + n2(nx + (close ? 3.6 : 5.8)) + " " + n2(ny) + " l-1 -0.6 v1.2 z" + '" fill="#111"/><text x="' + n2(nx - 0.6) + '" y="' + n2(ny + 0.55) + '" text-anchor="end">N</text></g>');
  o.push("</svg>");
  return o.join("");
}

// The engines by place, in the order the dashboard lists places, each with its spot code, the
// ones past a place's spots last. Returns [{aid, title, cap, rows:[{code, e}], over:[e]}].
export function placeRows(list, plan) {
  return STORE_IDS.map((aid) => {
    const here = list.filter((e) => e.area === aid);
    const rows = here.filter((e) => plan.has(e.id)).map((e) => ({ k: plan.get(e.id).k, e })).sort((a, b) => a.k - b.k).map((r) => ({ code: spotCode(aid, r.k), e: r.e }));
    const over = here.filter((e) => !plan.has(e.id));
    return { aid, title: areaTitle(aid), cap: SLOT_CAP[aid] || 0, rows, over };
  });
}

const legend = () => '<div class="legend"><div class="lh">Key</div>' +
  // the patterns are defined once per page by its map; ids are document-wide, so the legend reuses them
  Object.values(STATUS_FILL).map((st) => '<div class="li"><svg viewBox="0 0 6 4"><rect x="0.3" y="0.3" width="5.4" height="3.4" rx="0.3" fill="' + st.fill + '" stroke="#111" stroke-width="' + (st.heavy ? 0.35 : 0.22) + '"/></svg>' + esc(st.label) + "</div>").join("") +
  '<div class="li"><svg viewBox="0 0 6 4"><rect x="0.3" y="0.3" width="5.4" height="3.4" rx="0.3" fill="none" stroke="#777" stroke-width="0.15" stroke-dasharray="0.6 0.4"/></svg>Empty spot</div>' +
  '<div class="codes"><b>Spot codes</b><br>S south fence · N north fence · C carport · Y truck yard · B Bay 1 · R1 / R2 reman stands</div></div>';

// The whole printout. brand: {name, line} already as plain text; date: shown in the header.
export function shopMapHtml({ list, plan, brand = {}, date = "", autoPrint = true }) {
  const places = placeRows(list, plan);
  const onMap = list.filter((e) => plan.has(e.id)).length;
  const head = (title, sub) => '<div class="head"><div><h1>' + esc(title) + '</h1><div class="sub">' + esc(sub) + '</div></div><div class="meta"><b>' + esc(brand.name || "") + "</b><br>" + esc(date) + (brand.line ? "<br>" + esc(brand.line) : "") + "</div></div>";
  const counts = '<table class="cnt"><tr><th>Place</th><th>Engines</th><th>Spots</th></tr>' + places.map((p) => "<tr><td>" + esc(p.title) + "</td><td>" + (p.rows.length + p.over.length) + "</td><td>" + p.cap + "</td></tr>").join("") +
    "<tr class=\"tot\"><td>On the lot</td><td>" + list.length + "</td><td>" + Object.values(SLOT_CAP).reduce((a, b) => a + b, 0) + "</td></tr></table>";
  const carport = places.find((p) => p.aid === "reman");
  const listRows = places.filter((p) => p.rows.length || p.over.length).map((p) =>
    '<tbody><tr class="ph"><td colspan="5">' + esc(p.title) + " <span>" + (p.rows.length + p.over.length) + " of " + p.cap + " spots</span></td></tr>" +
    p.rows.map((r) => "<tr><td class=\"c\">" + esc(r.code) + "</td><td class=\"k\">" + esc(r.e.sku || "—") + "</td><td>" + esc(r.e.name) + "</td><td>" + esc(r.e.statusLabel || "") + "</td><td class=\"nt\"></td></tr>").join("") +
    p.over.map((e) => "<tr><td class=\"c\">no spot</td><td class=\"k\">" + esc(e.sku || "—") + "</td><td>" + esc(e.name) + "</td><td>" + esc(e.statusLabel || "") + "</td><td class=\"nt\"></td></tr>").join("") + "</tbody>").join("");
  const css = "@page{size:letter portrait;margin:9mm;}*{box-sizing:border-box;}body{margin:0;font-family:Arial,Helvetica,sans-serif;color:#111;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}" +
    ".page{width:7.9in;height:10.3in;display:flex;flex-direction:column;page-break-after:always;break-after:page;overflow:hidden;}.page:last-child{page-break-after:auto;break-after:auto;}.page.list{height:auto;overflow:visible;}" +
    ".head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #111;padding-bottom:5px;margin-bottom:8px;}h1{margin:0;font-size:21px;letter-spacing:.5px;text-transform:uppercase;}.sub{font-size:11px;margin-top:2px;}.meta{text-align:right;font-size:10px;line-height:1.4;}" +
    ".body{flex:1;display:flex;gap:14px;min-height:0;}.mapbox{flex:1;min-width:0;display:flex;justify-content:center;}.map{height:100%;width:100%;}.side{width:2.05in;font-size:9.5px;display:flex;flex-direction:column;gap:10px;}" +
    ".map text{font-family:Arial,Helvetica,sans-serif;fill:#111;}.map .sp{text-anchor:middle;font-weight:700;font-size:1.25px;paint-order:stroke;stroke:#fff;stroke-width:0.32px;stroke-linejoin:round;}.map .sp.empty{fill:#777;font-weight:400;font-size:1.05px;stroke:none;}" +
    ".map .at{font-size:1.75px;font-weight:700;}.map .as{font-size:1.35px;}.map .tiny{font-size:1.05px;fill:#444;}.map .dim line{stroke:#111;stroke-width:0.15;}.map .dim text,.map .scale text,.map .north text{font-size:1.4px;font-weight:700;}.map .street{font-size:1.6px;letter-spacing:.4px;font-weight:700;fill:#444;}" +
    ".map.close .sp.code{font-size:0.95px;}.map.close .sp.sku{font-size:0.56px;}.map.close .sp.nm{font-size:0.55px;font-weight:400;}.map.close .sp.empty{font-size:0.8px;}.map.close .dim text,.map.close .scale text,.map.close .north text{font-size:0.9px;}" +
    ".legend .lh,.side h3{font-weight:700;text-transform:uppercase;letter-spacing:1px;font-size:9px;margin:0 0 4px;border-bottom:1px solid #111;padding-bottom:2px;}.li{display:flex;align-items:center;gap:6px;margin:3px 0;}.li svg{width:30px;height:20px;flex:none;}.codes{margin-top:6px;line-height:1.4;}" +
    ".cnt{width:100%;border-collapse:collapse;font-size:9px;}.cnt th,.cnt td{text-align:left;padding:2px 3px;border-bottom:1px solid #bbb;}.cnt th{font-size:8px;text-transform:uppercase;letter-spacing:.5px;border-bottom:1px solid #111;}.cnt td+td,.cnt th+th{text-align:right;}.cnt .tot td{font-weight:700;border-top:1px solid #111;border-bottom:0;}" +
    ".clist{font-size:9px;line-height:1.35;}.clist div{display:flex;gap:5px;border-bottom:1px solid #ddd;padding:1px 0;}.clist b{width:24px;flex:none;}.notes{flex:1;border:1px solid #111;min-height:1.2in;padding:4px;font-size:8.5px;text-transform:uppercase;letter-spacing:1px;font-weight:700;}" +
    ".el{width:100%;border-collapse:collapse;font-size:10px;}.el td,.el th{padding:3px 5px;border-bottom:1px solid #999;text-align:left;vertical-align:top;}.el th{font-size:8.5px;text-transform:uppercase;letter-spacing:1px;border-bottom:2px solid #111;}.el tbody{break-inside:avoid;}" +
    ".el .ph td{font-weight:700;font-size:11px;border-bottom:1.5px solid #111;padding-top:9px;}.el .ph span{font-weight:400;font-size:9px;color:#444;margin-left:6px;}.el .c{width:52px;font-weight:700;}.el .k{width:150px;font-variant-numeric:tabular-nums;white-space:nowrap;}.el .nt{width:170px;}" +
    ".foot{font-size:8.5px;color:#444;margin-top:6px;display:flex;justify-content:space-between;}@media screen{body{background:#888;padding:16px;}.page{background:#fff;margin:0 auto 16px;padding:0.35in;width:8.5in;height:11in;box-shadow:0 2px 10px rgba(0,0,0,.4);}.page.list{height:auto;min-height:11in;}}";
  const page1 = '<section class="page">' + head("Shop map", "The whole lot from above, to scale · " + onMap + " engine" + (onMap === 1 ? "" : "s") + " in their spots") +
    '<div class="body"><div class="mapbox">' + mapSvg(list, plan, "lot") + '</div><div class="side">' + legend() + "<div><h3>Engines by place</h3>" + counts + '</div><div class="notes">Notes</div></div></div>' +
    '<div class="foot"><span>Each engine\'s spot code is listed with its stock # on the last page.</span><span>Street at the bottom, the yard at the top, north to the right.</span></div></section>';
  const page2 = '<section class="page">' + head("Carport · reman inventory", "36 × 20 ft · three rows of seven 4 × 6 ft spots · " + (carport.rows.length + carport.over.length) + " of " + carport.cap + " spots used") +
    '<div class="body"><div class="mapbox">' + mapSvg(list, plan, "reman") + '</div><div class="side">' + legend() + '<div><h3>In the carport</h3><div class="clist">' +
    (carport.rows.length ? carport.rows.map((r) => "<div><b>" + esc(r.code) + "</b><span>" + esc(r.e.sku || r.e.name) + "</span></div>").join("") : "<div>Empty</div>") +
    (carport.over.length ? "<div><b>+" + carport.over.length + "</b><span>past the spots: listed on the last page</span></div>" : "") +
    '</div></div><div class="notes">Notes</div></div></div><div class="foot"><span>Front fence at the bottom, the shop to the left.</span><span>The forklift pulls the outer engines to reach a middle one.</span></div></section>';
  const page3 = '<section class="page list">' + head("Engines on the lot", list.length + " engine" + (list.length === 1 ? "" : "s") + " by place and spot · write moves in the notes") +
    (list.length ? '<table class="el"><thead><tr><th>Spot</th><th>Stock #</th><th>Engine</th><th>Status</th><th>Notes</th></tr></thead>' + listRows + "</table>" : "<p>No engines on the lot.</p>") +
    '<div class="foot"><span>Move an engine in the dashboard too (Shop 3D → 2D map) so the map stays right.</span><span>' + esc(brand.name || "") + "</span></div></section>";
  return '<!doctype html><html><head><meta charset="utf-8"><title>Shop map — ' + esc(date) + "</title><style>" + css + "</style></head><body>" + page1 + page2 + page3 +
    (autoPrint ? "<scr" + "ipt>window.onload=function(){setTimeout(function(){window.print();},250);};</scr" + "ipt>" : "") + "</body></html>";
}
