// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/ai.js <<<<<
// The computer player. It plays the same physics you do: it looks at every ball it may hit and every pocket, lines up
// the ones that look makeable (not too thin a cut, nothing in the way), then actually tries the best few on a copy of
// the table at a few strengths and spins, and picks the one that pots its ball, fouls nothing, and leaves the cue ball
// somewhere good for the next shot. If nothing goes, it plays a safe, legal hit. It isn't perfect: its aim and power
// wobble a little, like a good club player's.
//   planShot(pool, ask, done)   ask: { targets: [ball numbers it may hit first], onEight, inHand: null | 'kitchen' |
//                               'table', breaking }; done({ angle, power, side, height, elevation, place: {x, z} | null,
//                               called: pocket index | -1 }). Works a little at a time so the screen never stalls.
// =====================================================================================================================
import { R } from './physics.js';

const MAX_CUT = 72 * Math.PI / 180;
const AIM_WOBBLE = 0.008;   // (how much its aim strays, radians: a good club player, beatable)
const TRIES = [[0.32, 0, 0], [0.48, 0, 0.35], [0.48, 0, -0.35], [0.68, 0, 0]];   // (power, side, height)

export function planShot(pool, ask, done) {
  const T = pool.T;
  const cue = pool.balls[0];
  // the break: from the head spot, hard and straight at the apex
  if (ask.breaking) {
    const x = -T.L / 4, z = 0.08;
    const apex = pool.balls[1];
    setTimeout(() => done({ angle: Math.atan2(apex.z - z, apex.x - x) + wobble(0.002), power: 0.96, side: 0, height: 0.1, elevation: 0, place: { x, z }, called: -1 }), 900);
    return;
  }
  const targets = ask.targets.map(n => pool.balls[n]).filter(b => b.state === 'rest');
  const mouths = pool.pockets.map(p => { const d = Math.hypot(p.x, p.z) || 1; return { x: p.x - p.x / d * 0.035, z: p.z - p.z / d * 0.035 }; });

  // ---------- 1. every makeable pot on paper ----------
  const lines = [];
  const placeFor = [];   // (with ball in hand: where to put the cue ball for each line)
  for (const t of targets) pool.pockets.forEach((p, pi) => {
    const m = mouths[pi], dx = m.x - t.x, dz = m.z - t.z, d = Math.hypot(dx, dz);
    if (d < 1e-4) return;
    const ux = dx / d, uz = dz / d;
    const gx = t.x - ux * 2 * R, gz = t.z - uz * 2 * R;   // (the ghost ball: where the cue ball must be at contact)
    if (!clear(pool, t.x, t.z, m.x, m.z, [0, t.n])) return;
    let cx = cue.x, cz = cue.z;
    if (ask.inHand) {   // (ball in hand: set it straight behind the ghost ball, a short way back)
      const back = 0.28;
      cx = gx - ux * back; cz = gz - uz * back;
      if (ask.inHand === 'kitchen' && cx > -T.L / 4) return;
      if (!pool.freeSpot(cx, cz, 0)) return;
    }
    const ax = gx - cx, az = gz - cz, ad = Math.hypot(ax, az);
    if (ad < 1e-4) return;
    const cut = Math.acos(Math.max(-1, Math.min(1, (ax * ux + az * uz) / ad)));
    if (cut > MAX_CUT) return;
    if (!clear(pool, cx, cz, gx, gz, [0, t.n])) return;
    lines.push({ t: t.n, pocket: pi, angle: Math.atan2(az, ax), place: ask.inHand ? { x: cx, z: cz } : null, ease: cut * 1.6 + ad * 0.4 + d * 0.5 });
  });
  lines.sort((a, b) => a.ease - b.ease);
  const best = lines.slice(0, 5);

  // ---------- 2. try the best few for real, a few at a time ----------
  const tries = [];
  for (const l of best) for (const [power, side, height] of TRIES) tries.push({ ...l, power, side, height });
  let pick = null, i = 0;
  const work = () => {
    const until = performance.now() + 12;
    while (i < tries.length && performance.now() < until) {
      const c = tries[i++];
      const s = score(pool, ask, c);
      if (!pick || s > pick.s) pick = { ...c, s };
    }
    if (i < tries.length) { setTimeout(work, 0); return; }
    if (!pick || pick.s < 50) pick = safety(pool, ask) || pick;   // (nothing goes: a legal hit instead)
    const p = pick;
    setTimeout(() => done({
      angle: p.angle + wobble(AIM_WOBBLE), power: Math.max(0.12, Math.min(1, p.power * (1 + wobble(0.06)))),
      side: p.side || 0, height: p.height || 0, elevation: 0, place: p.place || null, called: p.pocket != null ? p.pocket : -1
    }), 400);
  };
  setTimeout(work, 300);
}

// what a shot would do: played out on a copy of the table
function score(pool, ask, c) {
  const sim = pool.copy();
  if (c.place) sim.place(0, c.place.x, c.place.z);
  sim.strike({ angle: c.angle, power: 0.35 + (8.5 - 0.35) * Math.pow(c.power, 1.35), side: c.side, height: c.height });
  let first = -1, potted = [], scratch = false, rail = false;
  for (let k = 0; k < 900 && sim.moving(); k++) {
    sim.step(1 / 150);
    for (const e of sim.events) {
      if (e.type === 'hit' && first < 0 && (e.a === 0 || e.b === 0)) first = e.a === 0 ? e.b : e.a;
      if (e.type === 'cushion' && first >= 0) rail = true;
      if (e.type === 'pocket' || e.type === 'off') { if (e.a === 0) scratch = true; else potted.push({ n: e.a, pocket: e.pocket }); }
    }
    sim.events.length = 0;
  }
  if (scratch || first < 0 || !ask.targets.includes(first)) return -200;
  const p8 = potted.find(p => p.n === 8);
  if (p8 && (!ask.onEight || p8.pocket !== c.pocket)) return -1000;
  let s = 0;
  if (!potted.length && !rail) return -150;   // (no cushion after the hit: a foul)
  const mine = potted.filter(p => ask.targets.includes(p.n));
  if (mine.some(p => p.n === c.t && p.pocket === c.pocket)) s += 100;
  else if (mine.length) s += 70;
  else s += 5;
  // where the cue ball ends up: near (but not too near) the balls still to go
  const cue = sim.balls[0];
  const next = ask.onEight && p8 ? [] : pool.balls.filter(b => b.n && sim.balls[b.n].state === 'rest' && (ask.targets.includes(b.n) || (ask.onEightNext && b.n === 8)));
  for (const b of next) {
    const d = Math.hypot(sim.balls[b.n].x - cue.x, sim.balls[b.n].z - cue.z);
    s += Math.max(0, 6 - Math.abs(d - 0.45) * 8);
  }
  return s;
}

// a safe legal hit when nothing pots: the nearest ball it may hit, softly, with a cushion after
function safety(pool, ask) {
  const cue = pool.balls[0];
  let best = null;
  for (const n of ask.targets) {
    const t = pool.balls[n];
    if (t.state !== 'rest' || !clear(pool, cue.x, cue.z, t.x, t.z, [0, n])) continue;
    const d = Math.hypot(t.x - cue.x, t.z - cue.z);
    if (!best || d < best.d) best = { d, angle: Math.atan2(t.z - cue.z, t.x - cue.x), power: 0.42, side: 0, height: 0, place: null, pocket: null };
  }
  if (!best && ask.targets.length) {   // (everything blocked: just go at the first one and hope)
    const t = pool.balls[ask.targets.find(n => pool.balls[n].state === 'rest') || ask.targets[0]];
    best = { angle: Math.atan2(t.z - cue.z, t.x - cue.x), power: 0.5, side: 0, height: 0, place: null, pocket: null };
  }
  if (best && ask.inHand) {   // (ball in hand with nothing on: set it a little behind the nearest one)
    const t = pool.balls[ask.targets.find(n => pool.balls[n].state === 'rest')];
    if (t) {
      for (const a of [Math.PI, Math.PI * 0.75, Math.PI * 1.25, Math.PI / 2, -Math.PI / 2, 0]) {
        const x = t.x + Math.cos(a) * 0.3, z = t.z + Math.sin(a) * 0.3;
        if ((ask.inHand !== 'kitchen' || x < -pool.T.L / 4) && pool.freeSpot(x, z, 0)) { best.place = { x, z }; best.angle = Math.atan2(t.z - z, t.x - x); break; }
      }
    }
  }
  return best;
}

// is the straight path from (x1, z1) to (x2, z2) clear of other balls (a ball's width either side)?
function clear(pool, x1, z1, x2, z2, skip) {
  const dx = x2 - x1, dz = z2 - z1, l2 = dx * dx + dz * dz;
  for (const b of pool.balls) {
    if (skip.includes(b.n) || b.state !== 'rest') continue;
    const t = l2 ? Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.z - z1) * dz) / l2)) : 0;
    if (Math.hypot(b.x - (x1 + dx * t), b.z - (z1 + dz * t)) < 2 * R + 0.002) return false;
  }
  return true;
}
function wobble(s) { return (Math.random() + Math.random() + Math.random() - 1.5) * s * 1.4; }
// >>>>> END OF FILE: Haven/rooms/olympus/ai.js <<<<<
