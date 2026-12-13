// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/levels.js <<<<<
// Star Shooter's stages (Nate, Dec 12: boards about 4 minutes, picking up quicker; about 3 ships in stage 1 and more
// each stage, 10 in all; the boss only at the end of stage 3). Three stages played one into the next.
//   Each stage is a timeline: things happen at their time whether or not you shot everything before (anything you
//   miss just flies off, and its points with it). The timelines are written by the builder below from each stage's
//   pool of ships; how each group flies is made up fresh in shooter.js every time (random moves, never straight
//   through), so the same stage never flies the same way twice.
//   PATHS     paths in field meters (x -5 .. 5, z -7.5 top .. 7.5 bottom) for formations swooping into place, drawn
//             for the left side ('L'); 'R' is the same mirrored.
//   STAGES    [{ name, look, len, events }]
//     look    the backdrop's colors (nebula, stars), the enemy bullets' colors, the planets passing below ({ r,
//             colors a b rim, ring, x, y, at: when in the stage it comes up, span: how long it takes to pass }), rocks
//             (more meteors), storm (lightning), citadel (the Queen's spires rising ahead near the end)
//     events  [{ t, ... }] sorted by time:
//       banner: [big, small]                     a title across the screen
//       squad:  { type, n }                      a group of ships comes in from out of sight, does one or two
//                                                random moves (loop, circle, zigzag, hover, swoop, figure 8), fires,
//                                                and leaves out of sight
//       orb:    { x, hold }                      an orb floats in, sprays rings (some big gold ones you can shoot
//                                                down), leaves after hold seconds
//       formation: { groups, hold }              a Galaga moment: groups swoop into a formation that fires and
//                                                sends divers, then flies off after hold seconds
//       boss: 'queen'                            the Nebula Queen (stage 3 ends when she falls)
// =====================================================================================================================
export const PATHS = {
  arcL:   [[-6.6, -8.5], [-3.6, -4.2], [-0.8, -1.8], [2.2, -2.4], [4.0, -5.0], [6.8, -9.0]],
  sweepL: [[-6.9, -3.2], [-3.0, -0.6], [0.0, 0.4], [3.0, -0.4], [6.9, -2.8]],
  sL:     [[-3.0, -9.5], [-3.0, -5.0], [1.8, -2.6], [1.8, 0.6], [-1.8, 3.4], [-1.8, 9.8]],
  loopL:  [[-6.9, -5.2], [-2.6, -4.2], [-0.2, -1.6], [-1.4, 1.0], [-3.4, -0.4], [-2.2, -3.4], [1.8, -5.0], [6.9, -6.4]],
  dropL:  [[-2.6, -9.5], [-2.6, -3.2], [-1.0, 0.2], [1.4, 2.6], [2.8, 6.0], [3.2, 9.8]],
  zigL:   [[-4.2, -9.5], [-1.0, -5.5], [-3.6, -2.6], [-0.4, 0.6], [-3.0, 3.6], [0.4, 9.8]]
};
export function pathPoints(name) {   // (each end is stretched well out of sight, so enemies never pop in or out on screen)
  const mirror = name.endsWith('R'), base = PATHS[name.slice(0, -1) + 'L'];
  const p = base.map(([x, z]) => [mirror ? -x : x, z]);
  const out = (a, b) => { const dx = a[0] - b[0], dz = a[1] - b[1], d = Math.hypot(dx, dz) || 1; return [a[0] + dx / d * 7, a[1] + dz / d * 7]; };
  return [out(p[0], p[1]), ...p, out(p[p.length - 1], p[p.length - 2])];
}

// ---------- The builders ----------
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
const SIZES = { dart: [5, 8], hornet: [3, 6], moth: [3, 5], raptor: [4, 6],   // (Nate, Dec 12: more to shoot, so levels keep coming)
  lancer: [2, 4], scarab: [2, 3], mantis: [2, 3], spinner: [2, 4], carrier: [1, 1], sentinel: [1, 1] };
// pool: [[type, from (0 .. 1 of the stage), weight], ...]: which ships come, from when, how often
function stage({ seed, len, end, pool, extra }) {
  const R = rng(seed), ev = [];
  const at = (t, o) => ev.push({ t: Math.round(t * 10) / 10, ...o });
  const pickType = (k, not) => {
    const can = pool.filter(p => k >= p[1] && p[0] !== not), sum = can.reduce((a, p) => a + p[2], 0);
    let r = R() * sum; for (const p of can) { r -= p[2]; if (r <= 0) return p[0]; } return can[0][0];
  };
  const size = (type, k) => { const [a, b] = SIZES[type]; return Math.round(a + (b - a) * Math.min(1, k * 0.8 + R() * 0.5)); };
  let t = 3;
  while (t < end) {
    const k = t / len, type = pickType(k);
    at(t, { squad: { type, n: size(type, k) } });
    if (k > 0.3 && R() < 0.2 + k * 0.3) { const t2 = pickType(k, type); at(t + 1 + R(), { squad: { type: t2, n: size(t2, k) } }); }
    t += Math.max(1.8, 4.2 - k * 2.6) * (0.8 + R() * 0.4);   // (closer together as the stage goes on)
  }
  for (const o of extra) ev.push(o);
  return ev.sort((a, b) => a.t - b.t);
}

export const STAGES = [
  {
    name: 'AMETHYST NEBULA', len: 240,
    look: { neb1: [0.42, 0.12, 0.7], neb2: [0.75, 0.15, 0.55], star: [0.85, 0.75, 1.0], bullet: [[1.0, 0.3, 0.85], [0.7, 0.4, 1.0], [1.0, 0.28, 0.45]],
      planets: [{ r: 18, a: [0.22, 0.07, 0.38], b: [0.62, 0.26, 0.78], rim: [0.8, 0.45, 1.0], ring: true, x: 30, y: -42, at: 0.05, span: 0.6 },
                { r: 5, a: [0.28, 0.26, 0.34], b: [0.5, 0.44, 0.62], rim: [0.6, 0.5, 1.0], x: -22, y: -30, at: 0.45, span: 0.45 }] },
    events: stage({
      seed: 11, len: 240, end: 228,
      pool: [['dart', 0, 3], ['hornet', 0, 2], ['moth', 0.08, 1.6]],
      extra: [
        { t: 0, banner: ['STAGE 1', 'AMETHYST NEBULA'] },
        { t: 62, orb: { x: -2.2, hold: 9 } }, { t: 112, orb: { x: 2.2, hold: 9 } },
        { t: 150, formation: { groups: [{ type: 'dart', n: 6, path: 'arcL' }, { type: 'dart', n: 6, path: 'arcR' }, { type: 'hornet', n: 4, path: 'loopL' }, { type: 'hornet', n: 4, path: 'loopR' }], hold: 14 } },
        { t: 196, orb: { x: -2.6, hold: 10 } }, { t: 204, orb: { x: 2.6, hold: 10 } }
      ]
    })
  },
  {
    name: 'EMERALD DRIFT', len: 240,
    look: { neb1: [0.08, 0.55, 0.38], neb2: [0.35, 0.15, 0.6], star: [0.8, 1.0, 0.9], bullet: [[1.0, 0.35, 0.8], [1.0, 0.3, 0.5], [0.65, 0.45, 1.0]], rocks: true,
      planets: [{ r: 22, a: [0.04, 0.22, 0.16], b: [0.2, 0.62, 0.46], rim: [0.4, 1.0, 0.75], x: -32, y: -46, at: 0.1, span: 0.6 },
                { r: 7, a: [0.2, 0.12, 0.3], b: [0.45, 0.3, 0.6], rim: [0.7, 0.5, 1.0], ring: true, x: 24, y: -30, at: 0.55, span: 0.4 }] },
    events: stage({
      seed: 23, len: 240, end: 228,
      pool: [['dart', 0, 2], ['hornet', 0, 1.4], ['moth', 0, 1], ['raptor', 0, 2], ['lancer', 0.1, 1.5], ['scarab', 0.3, 1], ['mantis', 0.5, 1.3]],
      extra: [
        { t: 0, banner: ['STAGE 2', 'EMERALD DRIFT'] },
        { t: 50, orb: { x: 0, hold: 10 } }, { t: 96, orb: { x: -2.4, hold: 10 } }, { t: 98, orb: { x: 2.4, hold: 10 } },
        { t: 135, formation: { groups: [{ type: 'raptor', n: 6, path: 'loopL' }, { type: 'raptor', n: 6, path: 'loopR' }, { type: 'lancer', n: 4, path: 'arcL' }, { type: 'lancer', n: 4, path: 'arcR' }], hold: 15 } },
        { t: 185, orb: { x: -3, hold: 10 } }, { t: 189, orb: { x: 0, hold: 10 } }, { t: 193, orb: { x: 3, hold: 10 } }
      ]
    })
  },
  {
    name: 'THE STORM', len: 240,
    look: { neb1: [0.2, 0.25, 0.75], neb2: [0.6, 0.2, 0.7], star: [0.75, 0.85, 1.0], bullet: [[1.0, 0.35, 0.8], [0.55, 0.65, 1.0], [1.0, 0.3, 0.5]], storm: true, citadel: true,
      planets: [{ r: 26, a: [0.08, 0.08, 0.2], b: [0.32, 0.28, 0.58], rim: [0.5, 0.6, 1.0], x: 36, y: -52, at: 0.0, span: 0.7 }] },
    events: stage({
      seed: 37, len: 240, end: 200,
      pool: [['dart', 0, 1.6], ['hornet', 0, 1.2], ['moth', 0, 0.8], ['raptor', 0, 1.5], ['lancer', 0, 1.2], ['scarab', 0, 1], ['mantis', 0, 1.1], ['spinner', 0, 1.4], ['carrier', 0.15, 0.9], ['sentinel', 0.35, 0.7]],
      extra: [
        { t: 0, banner: ['STAGE 3', 'THE STORM'] },
        { t: 44, orb: { x: -2, hold: 10 } }, { t: 47, orb: { x: 2, hold: 10 } },
        { t: 100, formation: { groups: [{ type: 'hornet', n: 7, path: 'loopL' }, { type: 'hornet', n: 7, path: 'loopR' }, { type: 'raptor', n: 6, path: 'zigL' }, { type: 'raptor', n: 6, path: 'zigR' }], hold: 15 } },
        { t: 150, orb: { x: -3, hold: 10 } }, { t: 154, orb: { x: 3, hold: 10 } },
        { t: 210, boss: 'queen' }
      ]
    })
  }
];
// >>>>> END OF FILE: Haven/games/shooter/levels.js <<<<<
