// The shop map on paper (src/shop3d/printMap.js): every engine on the lot shows on the map by its
// spot code and in the list with its stock #, the ones past a place's spots too. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { placeEngines, SLOT_CAP } from "../src/shop3d/areas.js";
import { shopMapHtml, mapSvg, placeRows, spotCode } from "../src/shop3d/printMap.js";

const eng = (id, area, status = "available", spot = null) => ({ id, sku: "RC-CUX152021-" + String(id).padStart(3, "0"), name: "Cummins X15 <" + id + ">", area, spot, status, statusLabel: status });

test("spot codes", () => {
  assert.equal(spotCode("reman", 4), "C5");
  assert.equal(spotCode("takeoutW", 0), "S1");
  assert.equal(spotCode("reman1", 0), "R1");
});

test("every engine is on the map and in the list, overflow included, names escaped", () => {
  const list = [eng(1, "reman", "core", 4), eng(2, "reman", "in-reman"), eng(3, "reman1", "in-reman"), eng(4, "takeoutE", "sold")];
  for (let i = 0; i < SLOT_CAP.reman + 1; i++) list.push(eng(100 + i, "reman"));
  const plan = placeEngines(list);
  const html = shopMapHtml({ list, plan, brand: { name: "Rollin Coal" }, date: "December 1, 2026", autoPrint: false });
  for (const e of list) assert.ok(html.includes(e.sku), e.sku);
  assert.ok(!html.includes("<1>") && html.includes("&lt;1&gt;"));
  assert.match(mapSvg(list, plan, "lot"), />C5</);
  const carport = placeRows(list, plan).find((p) => p.aid === "reman");
  assert.equal(carport.rows.length, SLOT_CAP.reman);
  assert.equal(carport.over.length, list.filter((e) => e.area === "reman").length - SLOT_CAP.reman);
  assert.equal(carport.rows[4].code, "C5");          // the engine kept in spot 5 keeps it
  assert.match(html, /no spot/);
});

test("an empty lot still prints", () => {
  const html = shopMapHtml({ list: [], plan: new Map(), date: "x", autoPrint: false });
  assert.match(html, /No engines on the lot/);
});
