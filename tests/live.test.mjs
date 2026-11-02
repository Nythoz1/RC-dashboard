// The Engine Lab's running display (src/engineLab/live.js): the cylinder pressure trace, the running
// figures as load and speed change, what each part is doing right now. Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import * as Live from "../src/engineLab/live.js";
import { geo, meta, P as ISX_PARTS } from "../src/engineLab/engines/isx15.js";

test("cylinder pressure: highest just after firing TDC, harder under load, flat on intake and exhaust", () => {
  const idle = Live.pressure(geo, 0.1, 650), full = Live.pressure(geo, 1, 1800);
  const peakAt = (p) => p.indexOf(Math.max(...p));
  for (const p of [idle, full]) { const at = peakAt(p); assert.ok(at < 25 || at > 715, "peak at " + at); }
  assert.ok(Math.max(...full) > Math.max(...idle) * 1.8);
  assert.ok(Math.max(...full) > 150 && Math.max(...full) < 230, "full-load peak " + Math.max(...full));
  assert.ok(Math.max(...idle) > 40 && Math.max(...idle) < 110, "idle peak " + Math.max(...idle));
  assert.ok(Math.abs(full[400] - full[500]) < 1e-6 && Math.abs(full[220] - full[340]) < 1e-6);   // intake, exhaust strokes
  assert.ok(full[400] > idle[400]);                                                               // boost fills the cylinder
});

test("running figures follow speed and load", () => {
  const idle = Live.state(geo, meta, 650, 0.1, 0), full = Live.state(geo, meta, 1800, 1, 0), stopped = Live.state(geo, meta, 0, 1, 0);
  assert.ok(full.boostPsi > 25 && idle.boostPsi < 5);
  assert.ok(full.egtF > 1100 && idle.egtF < 500);
  assert.ok(full.turboRpm > idle.turboRpm * 4);
  assert.equal(full.hp, 600);                                     // rated: 600 hp at 1,800 rpm, full load
  assert.ok(Live.state(geo, meta, 1100, 1, 0).tq === 2050);      // peak torque plateau
  assert.deepEqual([stopped.hp, stopped.boostPsi, stopped.turboRpm], [0, 0, 0]);
  assert.equal(full.cyl.length, 6);
  assert.deepEqual(full.cyl.filter((c) => c.stroke === "Power").length, 2);   // an inline six always has two on power (120° apart)
});

test("what the selected part is doing right now", () => {
  const x = Live.state(geo, meta, 1500, 0.8, 30);
  const P = Object.fromEntries(ISX_PARTS.map((p) => [p.id, p]));
  assert.match(Live.liveText(P.turbine, x), /rpm, driven by exhaust at [\d,]+°F/);
  assert.match(Live.liveText(P.camshaft, x), /750 rpm, half crank speed/);
  assert.match(Live.liveText(P.harness, x), /load 80%/);                                         // falls back to its system
  assert.match(Live.liveText(P.turbine, Live.state(geo, meta, 0, 0, 0)), /Engine stopped/);
});
