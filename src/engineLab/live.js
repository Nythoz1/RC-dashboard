// The running engine, engine-agnostic: what the lab shows while it runs (core.js calls these).
//   state(geo, meta, rpm, load, theta)  boost, rail, exhaust temperature, turbo speed, oil and coolant,
//                                        fuel per stroke, torque and horsepower, and where each cylinder is
//   pressure(geo, load, rpm)            one cylinder's pressure through the 720° cycle (bar), for the chart
//   lift(c, peak)                        valve lift at crank angle c (the same curve the valves move on)
//   liveText(def, ctx)                   one line on what the selected part is doing right now
//   EngineSound                          a synthesized diesel: firing pulses at the real rpm, bark with load, turbo whistle
// Crank angle c for a cylinder: 0–180 power, 180–360 exhaust, 360–540 intake, 540–720 compression (0 = firing TDC).
// The figures are typical values for learning, not measured data; the overlay says so.

export const STROKES = ['Power', 'Exhaust', 'Intake', 'Compression'];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lift = (c, peak) => { let d = c - peak; d = ((d + 360) % 720 + 720) % 720 - 360; return Math.abs(d) < 120 ? 0.15 * Math.cos(Math.PI / 2 * d / 120) ** 2 : 0; };

// Torque curve: flat from the peak-torque speed down to ~1,000 rpm less, falling to peak hp at rated speed.
function torqueAt(meta, rpm) {
  const pk = meta.peak || { hp: 500, tq: 1850, tqRpm: 1000, hpRpm: 1800 };
  const tqRated = pk.hp * 5252 / pk.hpRpm;
  if (rpm <= 600) return pk.tq * 0.55;
  if (rpm < pk.tqRpm) return pk.tq * (0.55 + 0.45 * (rpm - 600) / Math.max(1, pk.tqRpm - 600));
  if (rpm <= pk.tqRpm + 200) return pk.tq;
  if (rpm <= pk.hpRpm) return pk.tq + (tqRated - pk.tq) * (rpm - pk.tqRpm - 200) / Math.max(1, pk.hpRpm - pk.tqRpm - 200);
  return tqRated * Math.max(0.2, 1 - (rpm - pk.hpRpm) / 400);
}

export function state(geo, meta, rpm, load, theta) {
  const k = clamp((rpm - 600) / 1500, 0, 1), on = rpm > 150, L = on ? load : 0;
  const boostPsi = on ? Math.max(0.5, L * (6 + 30 * Math.pow(k, 0.8)) + 1.5 * k) : 0;
  const railK = clamp(0.25 * k + 0.75 * L, 0, 1);
  const egtF = on ? 330 + 820 * L + 120 * k : 80;
  const turboRpm = on ? Math.round((14000 + 96000 * Math.pow(clamp(0.35 * k + 0.65 * L, 0, 1), 0.85)) / 500) * 500 : 0;
  const oilPsi = rpm > 40 ? Math.round(18 + 34 * Math.min(1, rpm / 1700)) : 0;
  const coolF = on ? Math.round(186 + 12 * L) : 70;
  const tq = on ? Math.round(torqueAt(meta, rpm) * (0.04 + 0.96 * L)) : 0;
  const hp = Math.round(tq * rpm / 5252);
  const fuelMg = on ? Math.round(18 + 230 * L * (0.7 + 0.3 * k)) : 0;
  const cyl = (geo.PH || []).map((ph, i) => {
    const c = ((theta - ph) % 720 + 720) % 720;
    return { n: i + 1, c, stroke: STROKES[Math.floor(c / 180)], inLift: lift(c, geo.IN_PEAK), exLift: lift(c, geo.EX_PEAK), injecting: on && (c > 712 || c < 18 + 22 * L), firing: on && c < 60 };
  });
  return { rpm, load: L, k, boostPsi, railK, railText: rpm > 100 && meta.hud && meta.hud.railVal ? meta.hud.railVal(railK) : '–', egtF, turboRpm, oilPsi, coolF, tq, hp, fuelMg, cyl, crank: ((theta % 720) + 720) % 720 };
}

// One cylinder's pressure through the cycle. Compression and expansion are polytropic off the slider-crank
// volume; combustion adds a Wiebe burn starting just before TDC; the exhaust valve opening blows it down.
export function pressure(geo, load, rpm) {
  const CR = geo.cr || 17, Rr = (geo.L || 2.6) / (geo.R || 0.845), on = rpm > 150;
  const pIn = 1 + (on ? (load * (6 + 30 * clamp((rpm - 600) / 1500, 0, 1)) + 0.8) : 0.3) / 14.5;
  const pEx = pIn * 1.08 + 0.15;
  const V = (deg) => { const t = deg * Math.PI / 180; return 1 + (CR - 1) / 2 * (Rr + 1 - Math.cos(t) - Math.sqrt(Rr * Rr - Math.sin(t) ** 2)); };
  const Vbdc = V(180), n = 1.35;
  const motor = (deg) => pIn * Math.pow(Vbdc / V(deg), n);               // closed cycle around TDC, deg measured from TDC
  const peakTarget = on ? 70 + 115 * load : 0;                            // bar
  const pm0 = motor(0);
  const K = Math.max(0, peakTarget / pm0 - 1) * 2.1;
  const soi = -7 + 3 * load, dur = 30 + 22 * load;
  const wiebe = (deg) => { const x = (deg - soi) / dur; return x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-5 * Math.pow(x, 1.7)); };
  const out = new Float32Array(720);
  for (let c = 0; c < 720; c++) {
    let p;
    if (c >= 360 && c < 540) p = pIn;                                      // intake
    else if (c >= 180 && c < 360) p = pEx;                                 // exhaust stroke
    else {
      const deg = c >= 540 ? c - 720 : c;                                  // -180..180 around firing TDC
      const pm = motor(deg);
      p = pm * (1 + (on ? K * wiebe(deg) : 0));
      if (c >= 120 && c < 180) { const u = (c - 120) / 60; p = p + (pEx - p) * (u * u * (3 - 2 * u)); }   // blowdown
      if (c >= 540 && c < 560) p = Math.max(p, pIn);
    }
    out[c] = p;
  }
  return out;
}

const fmtN = (n) => Math.round(n).toLocaleString('en-US');
const cylsWhere = (ctx, f) => ctx.cyl.filter(f).map((c) => c.n);
const list = (a) => a.length ? a.join(', ') : 'none';
// What a part is doing at this moment. Engine definitions can add or replace lines through E.live (id → fn(ctx)).
const BY_ID = {
  crankshaft: (x) => `Turning ${fmtN(x.rpm)} rpm, ${x.tq ? fmtN(x.tq) + ' lb-ft' : 'no load'}. Cylinder ${x.cyl.reduce((a, b) => (b.c < a.c ? b : a)).n} fired last.`,
  pistons: (x) => `Power: ${list(cylsWhere(x, (c) => c.stroke === 'Power'))} · compression: ${list(cylsWhere(x, (c) => c.stroke === 'Compression'))} · intake: ${list(cylsWhere(x, (c) => c.stroke === 'Intake'))} · exhaust: ${list(cylsWhere(x, (c) => c.stroke === 'Exhaust'))}.`,
  rods: (x) => `Each rod sees its biggest push about 15° after its cylinder's TDC on the power stroke. ${list(cylsWhere(x, (c) => c.firing))} ${cylsWhere(x, (c) => c.firing).length === 1 ? 'is' : 'are'} pushing now.`,
  flywheel: (x) => `${fmtN(x.rpm)} rpm. Smoothing ${fmtN(x.rpm / 20)} power strokes a second into steady torque.`,
  damper: (x) => `${fmtN(x.rpm)} rpm. Soaking up crank twist from ${fmtN(x.rpm / 20)} firing pulses a second.`,
  camshaft: (x) => `${fmtN(x.rpm / 2)} rpm, half crank speed. Intake valves open: ${list(cylsWhere(x, (c) => c.inLift > 0.01))} · exhaust valves open: ${list(cylsWhere(x, (c) => c.exLift > 0.01))}.`,
  camGear: (x) => `${fmtN(x.rpm / 2)} rpm, half crank speed.`,
  valves: (x) => `Intake open: ${list(cylsWhere(x, (c) => c.inLift > 0.01))} · exhaust open: ${list(cylsWhere(x, (c) => c.exLift > 0.01))}. Each valve opens ${fmtN(x.rpm / 120)} times a second.`,
  springs: (x) => `Closing ${fmtN(x.rpm / 120 * 4 * 6)} valves a second across the engine.`,
  rockers: (x) => `Intake rockers lifting: ${list(cylsWhere(x, (c) => c.inLift > 0.01))} · exhaust: ${list(cylsWhere(x, (c) => c.exLift > 0.01))}.`,
  injectors: (x) => `Injecting now: ${list(cylsWhere(x, (c) => c.injecting))}. About ${x.fuelMg} mg of fuel a shot at ${x.railText}.`,
  fuelRail: (x) => `Holding ${x.railText} for all six injectors.`,
  fuelPump: (x) => `Keeping the rail at ${x.railText}, metering more fuel as load rises.`,
  turbine: (x) => `About ${fmtN(x.turboRpm)} rpm, driven by exhaust at ${fmtN(x.egtF)}°F.`,
  compressor: (x) => `About ${fmtN(x.turboRpm)} rpm, making ${x.boostPsi.toFixed(0)} psi of boost.`,
  chra: (x) => `Shaft at about ${fmtN(x.turboRpm)} rpm on a film of engine oil (${x.oilPsi} psi).`,
  vgt: (x) => x.load > 0.6 ? 'Vanes closing for boost under load.' : 'Vanes open: light load, little boost needed.',
  exhaustManifold: (x) => `Exhaust about ${fmtN(x.egtF)}°F${x.egtF > 900 ? ', glowing' : ''}.`,
  egrValve: (x) => x.load > 0.85 ? 'Mostly closed: full load wants all the fresh air it can get.' : `Open, sending cooled exhaust back to the intake (${Math.round(10 + 15 * (1 - x.load))}% EGR is typical here).`,
  egrCooler: (x) => `Cooling recirculated exhaust from about ${fmtN(x.egtF)}°F toward coolant temperature.`,
  intakeManifold: (x) => `${x.boostPsi.toFixed(0)} psi of boost feeding the cylinders on intake: ${list(cylsWhere(x, (c) => c.stroke === 'Intake'))}.`,
  waterPump: (x) => `About ${fmtN(x.rpm * 1.6)} rpm, coolant ${x.coolF}°F.`,
  thermostat: (x) => x.coolF >= 185 ? `Open: coolant at ${x.coolF}°F is going to the radiator.` : 'Closed: warming up.',
  oilPump: (x) => `${x.oilPsi} psi of oil pressure to the bearings.`,
  bearings: (x) => `Riding on an oil film at ${x.oilPsi} psi; no metal-to-metal contact while running.`,
  fan: (x) => `About ${fmtN(x.rpm * 1.15)} rpm when the fan drive is engaged.`,
  alternator: (x) => `About ${fmtN(x.rpm * 3.1)} rpm, charging.`,
  starter: (x) => x.rpm > 300 ? 'Disengaged: the engine is running on its own.' : 'Cranking the flywheel ring gear.',
  ecm: (x) => `Commanding ${x.railText}, ${x.fuelMg} mg per injection, ${x.boostPsi.toFixed(0)} psi boost target.`,
};
const BY_SYS = {
  rot: (x) => `Turning with the crank at ${fmtN(x.rpm)} rpm.`,
  valve: (x) => `Valves open: intake ${list(cylsWhere(x, (c) => c.inLift > 0.01))} · exhaust ${list(cylsWhere(x, (c) => c.exLift > 0.01))}.`,
  fuel: (x) => `Rail ${x.railText} · injecting: ${list(cylsWhere(x, (c) => c.injecting))}.`,
  air: (x) => `Boost ${x.boostPsi.toFixed(0)} psi · turbo about ${fmtN(x.turboRpm)} rpm.`,
  exh: (x) => `Exhaust about ${fmtN(x.egtF)}°F.`,
  egr: (x) => `Exhaust about ${fmtN(x.egtF)}°F going to the EGR circuit.`,
  cool: (x) => `Coolant ${x.coolF}°F.`,
  lube: (x) => `Oil pressure ${x.oilPsi} psi.`,
  elec: (x) => `Engine ${fmtN(x.rpm)} rpm, load ${Math.round(x.load * 100)}%.`,
  struct: (x) => `Carrying ${fmtN(x.tq)} lb-ft of torque reaction at ${fmtN(x.rpm)} rpm.`,
};
export function liveText(def, ctx, extra) {
  if (!ctx || ctx.rpm < 5) return 'Engine stopped. Start it to see what this part does while running.';
  const f = (extra && extra[def.id]) || BY_ID[def.id] || BY_SYS[def.s];
  return f ? f(ctx) : '';
}

// A synthesized diesel. One engine cycle (two revolutions) of six firing pulses at 600 rpm is looped and its
// playback rate follows the real rpm, so the firing beat and its pitch rise together; load opens the filter
// and turns the bark up; a sine whistle follows turbo speed. Off until the viewer turns it on.
export class EngineSound {
  constructor() { this.ctx = null; this.on = false; }
  start() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
      const ctx = this.ctx = new AC(), sr = ctx.sampleRate, len = Math.round(sr * 0.2), buf = ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
      for (let p = 0; p < 6; p++) {
        const s0 = Math.round(p * len / 6), amp = 0.85 + Math.random() * 0.15;
        for (let i = 0; i < len / 6; i++) {
          const t = i / sr, e = Math.exp(-t * 95), e2 = Math.exp(-t * 32);
          d[(s0 + i) % len] += amp * (e * (Math.random() * 2 - 1) * 0.7 + e2 * Math.sin(2 * Math.PI * 70 * t) * 0.8 + e2 * Math.sin(2 * Math.PI * 140 * t) * 0.25);
        }
      }
      this.src = ctx.createBufferSource(); this.src.buffer = buf; this.src.loop = true;
      this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 600; this.lp.Q.value = 0.8;
      this.gain = ctx.createGain(); this.gain.gain.value = 0;
      this.src.connect(this.lp).connect(this.gain).connect(ctx.destination); this.src.start();
      this.wh = ctx.createOscillator(); this.wh.type = 'sine'; this.whG = ctx.createGain(); this.whG.gain.value = 0;
      this.wh.connect(this.whG).connect(ctx.destination); this.wh.start();
    }
    this.ctx.resume(); this.on = true; return true;
  }
  stop() { this.on = false; if (this.ctx) { const t = this.ctx.currentTime; this.gain.gain.setTargetAtTime(0, t, 0.05); this.whG.gain.setTargetAtTime(0, t, 0.05); } }
  update(rpm, load, turboRpm) {
    if (!this.ctx || !this.on) return;
    const t = this.ctx.currentTime, run = rpm > 30;
    this.src.playbackRate.setTargetAtTime(Math.max(0.05, rpm / 600), t, 0.08);
    this.lp.frequency.setTargetAtTime(380 + 1600 * load + rpm * 0.35, t, 0.1);
    this.gain.gain.setTargetAtTime(run ? 0.16 + 0.22 * load : 0, t, 0.1);
    this.wh.frequency.setTargetAtTime(1200 + turboRpm * 0.045, t, 0.2);
    this.whG.gain.setTargetAtTime(run ? 0.004 + 0.014 * Math.min(1, turboRpm / 110000) : 0, t, 0.2);
  }
}
