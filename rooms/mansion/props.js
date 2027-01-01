// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/mansion/props.js <<<<<
// The Mansion's furniture, built in code from simple shapes and the shared materials (kit.js). Every builder takes the
// batch, a placement (a Matrix4: where it stands and which way it faces) and its options, adds its parts to the batch,
// and gives back its footprint { x0, x1, z0, z1, h } in its own space (for walking into it).
// Wall pieces stand with their back on the wall and face +z, into the room; floor pieces stand centered.
//   chandelier, sconce, candelabra, painting, bookcase, fireplace, sofa, armchair, coffeeTable, chair, diningSet,
//   cardTable, desk, piano, clock, pedestal, plant, planter, globe, pew, altar, column, roundTable
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, boxW, planeW, at, mul, flames, rnd, velvetMat, paintingMat } from './kit.js';

const V = new THREE.Vector3(), PI = Math.PI;
const box = (w, h, d) => boxW(w, h, d, 1);
const rbox = (w, h, d, r = 0.04) => new RoundedBoxGeometry(w, h, d, 2, r);
const cyl = (rt, rb, h, n = 18) => new THREE.CylinderGeometry(rt, rb, h, n);
const ball = (r, n = 16) => new THREE.SphereGeometry(r, n, Math.max(8, n * 0.7 | 0));
function atE(x, y, z, rx, ry, rz, s = 1) {
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
    typeof s === 'number' ? new THREE.Vector3(s, s, s) : s);
}
const put = (B, geo, mat, m, x, y, z, ry = 0) => B.add(geo, mat, mul(m, at(x, y, z, ry)), true);
const putE = (B, geo, mat, m, x, y, z, rx, ry, rz, s) => B.add(geo, mat, mul(m, atE(x, y, z, rx, ry, rz, s)), true);
const fl = (m, x, y, z, s = 1) => { V.set(x, y, z).applyMatrix4(m); flames.push([V.x, V.y, V.z, s]); };
const urnGeo = (() => {   // a classical urn, turned on a lathe
  const p = [[0, 0], [0.16, 0], [0.17, 0.04], [0.1, 0.08], [0.09, 0.14], [0.2, 0.26], [0.26, 0.42], [0.24, 0.56], [0.16, 0.66], [0.12, 0.7], [0.15, 0.74], [0.15, 0.78], [0, 0.78]];
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 28);
})();
const bodyGeo = (() => new THREE.LatheGeometry([[0, -0.2], [0.05, -0.2], [0.12, -0.12], [0.13, 0], [0.08, 0.1], [0.04, 0.2], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 20))();

// ---------- Light ----------
export function chandelier(B, m, { rod = 1 } = {}) {
  put(B, cyl(0.012, 0.012, rod, 6), MAT.brass, m, 0, rod / 2 + 0.2, 0);
  put(B, bodyGeo, MAT.brass, m, 0, 0, 0);
  for (const [r, y, n, cy] of [[0.55, -0.22, 8, -0.2], [0.32, 0.12, 5, 0.14]]) {
    putE(B, new THREE.TorusGeometry(r, 0.016, 8, 48), MAT.brass, m, 0, y, 0, PI / 2, 0, 0);
    for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2 + (n === 5 ? 0.3 : 0), x = Math.cos(a) * r, z = Math.sin(a) * r;
      putE(B, cyl(0.008, 0.008, r, 5), MAT.brass, m, x / 2, y + 0.02, z / 2, 0, -a, PI / 2);
      put(B, cyl(0.045, 0.03, 0.05, 10), MAT.brass, m, x, cy, z);
      put(B, cyl(0.02, 0.02, 0.14, 8), MAT.candle, m, x, cy + 0.095, z);
      fl(m, x, cy + 0.2, z);
      putE(B, new THREE.OctahedronGeometry(0.04), MAT.crystal, m, x * 1.02, y - 0.12, z * 1.02, 0, a, 0, new THREE.Vector3(0.7, 1.6, 0.7));
    }
  }
  for (let i = 0; i < 12; i++) {   // a ring of crystal drops under the body
    const a = i / 12 * PI * 2;
    putE(B, new THREE.OctahedronGeometry(0.03), MAT.crystal, m, Math.cos(a) * 0.18, -0.36, Math.sin(a) * 0.18, 0, a, 0, new THREE.Vector3(0.7, 1.8, 0.7));
  }
  put(B, ball(0.05), MAT.brass, m, 0, -0.24, 0);
  putE(B, new THREE.OctahedronGeometry(0.07), MAT.crystal, m, 0, -0.38, 0, 0, 0, 0, new THREE.Vector3(0.6, 1.8, 0.6));
}
export function sconce(B, m, arms = 2) {   // a brass wall sconce: a plate on the wall, an arm out, a post up to each candle cup
  put(B, rbox(0.1, 0.26, 0.03, 0.012), MAT.brass, m, 0, 0, 0.015);
  put(B, ball(0.028, 14), MAT.brass, m, 0, -0.02, 0.035);
  const xs = arms === 1 ? [0] : [-0.13, 0.13], zc = arms === 1 ? 0.17 : 0.12;
  putE(B, cyl(0.009, 0.009, zc - 0.03, 8), MAT.brass, m, 0, -0.02, (0.03 + zc) / 2, PI / 2, 0, 0);
  if (arms > 1) { putE(B, cyl(0.009, 0.009, 0.26, 8), MAT.brass, m, 0, -0.02, zc, 0, 0, PI / 2); put(B, ball(0.016, 10), MAT.brass, m, 0, -0.02, zc); }
  for (const x of xs) {
    if (arms > 1) put(B, ball(0.013, 10), MAT.brass, m, x, -0.02, zc);
    put(B, cyl(0.009, 0.009, 0.08, 8), MAT.brass, m, x, 0.02, zc);
    put(B, cyl(0.04, 0.026, 0.04, 12), MAT.brass, m, x, 0.06, zc);
    put(B, cyl(0.018, 0.018, 0.13, 8), MAT.candle, m, x, 0.145, zc);
    fl(m, x, 0.24, zc);
  }
}
export function candelabra(B, m, arms = 3) {   // standing on a table, its foot at y 0
  put(B, cyl(0.06, 0.09, 0.03, 16), MAT.brass, m, 0, 0.015, 0);
  put(B, cyl(0.014, 0.02, 0.32, 8), MAT.brass, m, 0, 0.18, 0);
  put(B, cyl(0.011, 0.011, 0.04, 8), MAT.brass, m, 0, 0.355, 0);   // (up to the middle cup, which sits higher)
  const xs = arms === 1 ? [0] : arms === 3 ? [-0.14, 0, 0.14] : [-0.22, -0.11, 0, 0.11, 0.22];
  if (arms > 1) put(B, box(Math.abs(xs[0]) * 2 + 0.03, 0.02, 0.02), MAT.brass, m, 0, 0.3, 0);
  for (const x of xs) {
    if (x !== 0) put(B, cyl(0.008, 0.008, 0.03, 6), MAT.brass, m, x, 0.315, 0);   // (a little post from the bar up to the cup)
    put(B, cyl(0.03, 0.02, 0.035, 10), MAT.brass, m, x, 0.3475 + (x === 0 ? 0.04 : 0), 0);
    put(B, cyl(0.016, 0.016, 0.15, 8), MAT.candle, m, x, 0.44 + (x === 0 ? 0.04 : 0), 0);
    fl(m, x, 0.54 + (x === 0 ? 0.04 : 0), 0);
  }
}

// ---------- On the walls ----------
export function painting(B, m, { w = 1.3, h = 0.95, y = 2.05, i = 0, light = true } = {}) {   // its middle at height y
  const f = 0.09;
  put(B, new THREE.PlaneGeometry(w, h), paintingMat(i), m, 0, y, 0.025);   // (the picture once, edge to edge)
  for (const [k, d, z] of [[1, 0.045, 0.0225], [0.45, 0.075, 0.0375]]) {   // (the outer molding, then a raised lip round the canvas)
    const fk = f * k;
    for (const [x, yy, ww, hh] of [[0, y + h / 2 + fk / 2, w + fk * 2, fk], [0, y - h / 2 - fk / 2, w + fk * 2, fk], [-w / 2 - fk / 2, y, fk, h], [w / 2 + fk / 2, y, fk, h]])
      put(B, box(ww, hh, d), MAT.gold, m, x, yy, z);
  }
  for (const [x, yy, ww, hh] of [[0, y + h / 2 + 0.006, w + 0.024, 0.012], [0, y - h / 2 - 0.006, w + 0.024, 0.012], [-w / 2 - 0.006, y, 0.012, h], [w / 2 + 0.006, y, 0.012, h]])
    put(B, box(ww, hh, 0.012), MAT.blackGloss, m, x, yy, 0.03);   // (a thin dark slip at the canvas edge)
  if (light) {   // a brass picture light over it
    put(B, box(0.05, 0.12, 0.03), MAT.brass, m, 0, y + h / 2 + f + 0.06, 0.015);
    putE(B, cyl(0.008, 0.008, 0.16, 6), MAT.brass, m, 0, y + h / 2 + f + 0.12, 0.1, PI / 2, 0, 0);
    putE(B, cyl(0.025, 0.025, w * 0.55, 12), MAT.brass, m, 0, y + h / 2 + f + 0.12, 0.18, 0, 0, PI / 2);
    put(B, box(w * 0.5, 0.008, 0.012), MAT.bulb, m, 0, y + h / 2 + f + 0.095, 0.18);
  }
}

// ---------- Against the walls ----------
const BOOK_COLORS = ['#5a1a1a', '#1e3a2a', '#24284a', '#6a4a1a', '#3a1a2a', '#c8b890', '#4a2a18', '#18161a', '#7a2a1a', '#2a4a4a'];
export function bookcase(B, m, { w = 1.2, wood }) {
  const H = 2.6, D = 0.4;
  put(B, box(w, H, 0.03), wood, m, 0, H / 2, 0.015);
  for (const x of [-w / 2 + 0.025, w / 2 - 0.025]) put(B, box(0.05, H, D), wood, m, x, H / 2, D / 2);
  put(B, box(w + 0.1, 0.1, D + 0.06), wood, m, 0, H + 0.05, D / 2 + 0.03);
  put(B, box(w + 0.06, 0.04, D + 0.08), wood, m, 0, H + 0.12, D / 2 + 0.04);
  put(B, box(w, 0.14, D + 0.02), wood, m, 0, 0.07, D / 2 + 0.01);
  for (let r = 0; r < 5; r++) {
    const y = 0.14 + r * 0.49;
    put(B, box(w - 0.1, 0.03, D - 0.02), wood, m, 0, y, D / 2);
    let x = -w / 2 + 0.07;
    while (x < w / 2 - 0.1) {
      const bw = 0.028 + rnd() * 0.04, bh = 0.26 + rnd() * 0.15;
      if (x + bw > w / 2 - 0.07) break;
      if (rnd() < 0.06) { x += 0.05 + rnd() * 0.1; continue; }   // (a gap here and there)
      const g = box(bw, bh, 0.25).toNonIndexed(), col = new THREE.Color(BOOK_COLORS[rnd() * BOOK_COLORS.length | 0]).multiplyScalar(0.7 + rnd() * 0.5);
      const c = new Float32Array(g.attributes.position.count * 3);
      for (let i = 0; i < c.length; i += 3) { c[i] = col.r; c[i + 1] = col.g; c[i + 2] = col.b; }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      put(B, g, MAT.books, m, x + bw / 2, y + 0.015 + bh / 2, D / 2 + 0.02);
      x += bw + 0.003;
    }
  }
  return { x0: -w / 2, x1: w / 2, z0: 0, z1: D, h: H };
}
export function fireplace(B, m, { wood }) {
  const W = 2.1;
  for (const x of [-0.86, 0.86]) { put(B, box(0.38, 1.22, 0.42), MAT.marble, m, x, 0.61, 0.21); put(B, box(0.42, 0.12, 0.46), MAT.marble, m, x, 0.06, 0.23); }
  put(B, box(W, 0.3, 0.42), MAT.marble, m, 0, 1.37, 0.21);
  put(B, box(W + 0.3, 0.07, 0.56), MAT.marble, m, 0, 1.555, 0.28);
  put(B, box(W + 0.36, 0.04, 0.6), wood, m, 0, 1.61, 0.3);
  put(B, box(1.34, 1.22, 0.04), MAT.soot, m, 0, 0.61, 0.02);
  for (const x of [-0.66, 0.66]) put(B, box(0.04, 1.22, 0.4), MAT.soot, m, x, 0.61, 0.2);
  put(B, box(1.34, 0.04, 0.4), MAT.soot, m, 0, 1.2, 0.2);
  put(B, box(W + 0.5, 0.05, 0.75), MAT.marble, m, 0, 0.025, 0.38);
  put(B, box(0.9, 0.05, 0.25), MAT.iron, m, 0, 0.12, 0.22);   // the grate
  for (const [x, z, a] of [[-0.1, 0.2, 0.2], [0.12, 0.26, -0.3], [0, 0.16, 0.05]]) putE(B, cyl(0.065, 0.07, 0.7, 10), MAT.log, m, x, 0.2, z, 0, a, PI / 2);
  put(B, box(0.7, 0.03, 0.2), MAT.ember, m, 0, 0.16, 0.22);
  for (const [x, y, s] of [[-0.18, 0.36, 3.2], [0.15, 0.34, 3.0], [0, 0.44, 3.6], [-0.05, 0.3, 2.6], [0.24, 0.3, 2.4]]) fl(m, x, y, 0.24, s);
  for (const x of [-0.85, 0.85]) candelabra(B, mul(m, at(x, 1.63, 0.3)), 1);
  put(B, rbox(0.3, 0.36, 0.16, 0.05), wood, m, 0, 1.81, 0.3);   // a mantel clock
  putE(B, cyl(0.095, 0.095, 0.02, 32), MAT.brass, m, 0, 1.84, 0.385, PI / 2, 0, 0);
  put(B, new THREE.CircleGeometry(0.085, 40), MAT.dial, m, 0, 1.84, 0.3955);
  return { x0: -W / 2 - 0.15, x1: W / 2 + 0.15, z0: 0, z1: 0.46, h: 1.6, fire: (() => { V.set(0, 0.5, 0.6).applyMatrix4(m); return V.clone(); })() };
}
export function piano(B, m, { velvet }) {   // an upright piano and its bench
  put(B, box(1.5, 1.25, 0.6), MAT.blackGloss, m, 0, 0.625, 0.3);
  put(B, box(1.54, 0.04, 0.64), MAT.blackGloss, m, 0, 1.27, 0.3);
  put(B, box(1.5, 0.08, 0.32), MAT.blackGloss, m, 0, 0.72, 0.74);
  put(B, box(1.38, 0.025, 0.16), MAT.keysWhite, m, 0, 0.775, 0.8);
  for (let i = 0; i < 36; i++) { const o = i % 7; if (o === 2 || o === 6) continue; put(B, box(0.012, 0.022, 0.095), MAT.blackGloss, m, -0.68 + i * 0.0385 + 0.02, 0.795, 0.77); }
  for (const x of [-0.7, 0.7]) put(B, box(0.07, 0.72, 0.07), MAT.blackGloss, m, x, 0.36, 0.86);
  put(B, box(1.3, 0.3, 0.02), MAT.gold, m, 0, 1.0, 0.605);   // (the gilt fret panel)
  for (const x of [-0.6, 0.6]) { put(B, cyl(0.03, 0.02, 0.03, 10), MAT.brass, m, x, 1.05, 0.64); put(B, cyl(0.015, 0.015, 0.12, 8), MAT.candle, m, x, 1.12, 0.64); fl(m, x, 1.21, 0.64); }
  put(B, rbox(0.9, 0.07, 0.38, 0.02), velvet, m, 0, 0.5, 1.25);
  for (const x of [-0.4, 0.4]) for (const z of [1.1, 1.4]) put(B, box(0.04, 0.47, 0.04), MAT.blackGloss, m, x, 0.235, z);
  return { x0: -0.78, x1: 0.78, z0: 0, z1: 1.45, h: 1.3 };
}
export function clock(B, m, { wood, phase = 0 }) {   // a grandfather clock; its hands show the real time and its pendulum swings
  // the base: bracket feet, a plinth with a raised panel
  for (const x of [-0.25, 0.25]) for (const z of [0.07, 0.36]) put(B, box(0.1, 0.07, 0.1), wood, m, x, 0.035, z);
  put(B, box(0.6, 0.42, 0.42), wood, m, 0, 0.28, 0.21);
  put(B, box(0.4, 0.24, 0.02), wood, m, 0, 0.28, 0.43);
  put(B, box(0.64, 0.05, 0.46), wood, m, 0, 0.515, 0.23);
  // the waist: a framed glass door, a dark hollow behind it with the weights and the pendulum
  const y0 = 0.54, y1 = 1.5, wy = (y0 + y1) / 2;
  put(B, box(0.46, y1 - y0, 0.24), wood, m, 0, wy, 0.14);
  put(B, box(0.26, 0.64, 0.004), MAT.soot, m, 0, 0.99, 0.262);
  for (const x of [-0.18, 0.18]) put(B, box(0.1, y1 - y0, 0.08), wood, m, x, wy, 0.3);
  put(B, box(0.26, 0.17, 0.08), wood, m, 0, y0 + 0.085, 0.3);
  put(B, box(0.26, 0.15, 0.08), wood, m, 0, y1 - 0.075, 0.3);
  for (const [x, y, w, h] of [[0, 0.67, 0.27, 0.012], [0, 1.31, 0.27, 0.012], [-0.134, 0.99, 0.012, 0.65], [0.134, 0.99, 0.012, 0.65]]) put(B, box(w, h, 0.012), MAT.brass, m, x, y, 0.342);
  put(B, box(0.26, 0.64, 0.004), MAT.glass, m, 0, 0.99, 0.336);
  for (const x of [-0.075, 0.075]) {
    put(B, cyl(0.004, 0.004, 0.2, 4), MAT.brass, m, x, 1.33, 0.28);
    put(B, cyl(0.026, 0.026, 0.2, 14), MAT.brass, m, x, 1.13, 0.28);
  }
  put(B, box(0.52, 0.04, 0.38), wood, m, 0, y1 + 0.02, 0.19);
  // the hood: brass columns either side of the dial, a cornice, an arch with the moon dial, three finials
  const hy = 1.79;
  put(B, box(0.56, 0.54, 0.4), wood, m, 0, hy, 0.2);
  for (const x of [-0.25, 0.25]) {
    put(B, cyl(0.02, 0.02, 0.46, 10), MAT.brass, m, x, hy, 0.415);
    put(B, box(0.06, 0.03, 0.06), MAT.brass, m, x, hy - 0.245, 0.415);
    put(B, box(0.06, 0.03, 0.06), MAT.brass, m, x, hy + 0.245, 0.415);
  }
  put(B, box(0.38, 0.38, 0.008), MAT.brass, m, 0, hy - 0.01, 0.404);
  put(B, planeW(0.38, 0.38, 0.38), MAT.dial, m, 0, hy - 0.01, 0.4085);   // (the whole dial picture, once, upright)
  putE(B, new THREE.TorusGeometry(0.19, 0.008, 8, 40), MAT.brass, m, 0, hy - 0.01, 0.41, 0, 0, 0);
  put(B, box(0.66, 0.06, 0.48), wood, m, 0, hy + 0.3, 0.22);
  putE(B, cyl(0.2, 0.2, 0.36, 32), wood, m, 0, hy + 0.33, 0.2, PI / 2, 0, 0);
  putE(B, cyl(0.15, 0.15, 0.02, 32), MAT.moon, m, 0, hy + 0.33, 0.385, PI / 2, 0, 0);
  putE(B, new THREE.TorusGeometry(0.15, 0.008, 8, 32), MAT.brass, m, 0, hy + 0.33, 0.396, 0, 0, 0);
  put(B, box(0.66, 0.05, 0.48), wood, m, 0, hy + 0.355, 0.22);   // (cuts the arch off flat under it: the half above shows)
  for (const [x, s] of [[-0.28, 0.7], [0, 1], [0.28, 0.7]]) {
    put(B, box(0.07 * s, 0.07 * s, 0.07 * s), wood, m, x, hy + (x ? 0.415 : 0.565), 0.22);
    put(B, ball(0.04 * s, 12), MAT.brass, m, x, hy + (x ? 0.48 : 0.64), 0.22);
  }
  // the parts that move: their own little group, ticking every frame
  const live = new THREE.Group();
  live.matrixAutoUpdate = false; live.matrix.copy(m);
  const pend = new THREE.Group(); pend.position.set(0, 1.28, 0.295);
  const rod = new THREE.Mesh(cyl(0.004, 0.004, 0.5, 5), MAT.brass); rod.position.y = -0.25;
  const bob = new THREE.Mesh(cyl(0.065, 0.065, 0.014, 24), MAT.brass); bob.rotation.x = PI / 2; bob.position.y = -0.52;
  pend.add(rod, bob);
  const hand = (w, l) => {
    const p = new THREE.Group(); p.position.set(0, hy - 0.01, 0.42);
    const h = new THREE.Mesh(box(w, l, 0.004), MAT.iron); h.position.y = l * 0.4;
    const tip = new THREE.Mesh(box(w * 2.2, w * 2.2, 0.004), MAT.iron); tip.rotation.z = PI / 4; tip.position.y = l * 0.82;
    p.add(h, tip);
    return p;
  };
  const hourH = hand(0.012, 0.1), minH = hand(0.008, 0.15);
  const pin = new THREE.Mesh(cyl(0.01, 0.01, 0.012, 10), MAT.brass); pin.rotation.x = PI / 2; pin.position.set(0, hy - 0.01, 0.425);
  live.add(pend, hourH, minH, pin);
  const tick = (t, now) => {
    pend.rotation.z = Math.sin(t * PI + phase) * 0.09;   // (a two second swing, like a real one)
    minH.rotation.z = -(now.m + now.s / 60) / 60 * PI * 2;
    hourH.rotation.z = -((now.h % 12) + now.m / 60) / 12 * PI * 2;
  };
  return { x0: -0.33, x1: 0.33, z0: 0, z1: 0.48, h: 2.45, live, tick };
}

// ---------- On the floor ----------
const leafGeo = new THREE.SphereGeometry(1, 12, 6);
function leaves(B, m, x0, y0, z0, s, n) {   // a fan of long leaves arching up and out of a pot
  for (let i = 0; i < n; i++) {
    const a = i / n * PI * 2 * 2.618 + rnd() * 0.4, up = 0.35 + rnd() * 0.9, L = (0.26 + rnd() * 0.2) * s;
    const ca = Math.cos(a), sa = Math.sin(a), cu = Math.cos(up), su = Math.sin(up);
    // the stem, then the leaf on its end
    const sx = x0 + ca * cu * L * 0.6, sy = y0 + su * L * 0.6 + 0.05 * s, sz = z0 + sa * cu * L * 0.6;
    putE(B, cyl(0.006 * s, 0.009 * s, L * 1.2, 5), MAT.leafDark, m, (x0 + sx) / 2, (y0 + sy) / 2, (z0 + sz) / 2, 0, -a, up - PI / 2);
    putE(B, leafGeo, i % 3 ? MAT.leaf : MAT.leafDark, m, sx + ca * cu * L * 0.5, sy + su * L * 0.5 - 0.04 * s, sz + sa * cu * L * 0.5,
      0, -a, up * 0.7 - 0.2, new THREE.Vector3(L * 0.62, 0.008 * s, L * 0.17));
  }
}
export function sofa(B, m, { velvet, wood, w = 2.0 }) {
  const d = 0.9;
  put(B, rbox(w, 0.3, d, 0.05), velvet, m, 0, 0.27, 0);
  put(B, rbox(w - 0.42, 0.16, d - 0.24, 0.06), velvet, m, 0, 0.48, 0.07);
  put(B, rbox(w, 0.56, 0.24, 0.07), velvet, m, 0, 0.66, -d / 2 + 0.12);
  for (const x of [-w / 2 + 0.11, w / 2 - 0.11]) put(B, rbox(0.22, 0.5, d, 0.07), velvet, m, x, 0.42, 0);
  for (const x of [-w / 2 + 0.08, w / 2 - 0.08]) for (const z of [-d / 2 + 0.08, d / 2 - 0.08]) put(B, cyl(0.03, 0.022, 0.12, 8), wood, m, x, 0.06, z);
  put(B, box(w - 0.1, 0.03, 0.03), MAT.gold, m, 0, 0.13, d / 2 - 0.01);
  return { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2, h: 0.95 };
}
export const armchair = (B, m, o) => sofa(B, m, { ...o, w: 0.95 });
export function coffeeTable(B, m, { wood, w = 1.1, d = 0.55 }) {
  put(B, box(w, 0.05, d), wood, m, 0, 0.43, 0);
  put(B, box(w - 0.1, 0.06, d - 0.1), wood, m, 0, 0.38, 0);
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) put(B, cyl(0.025, 0.018, 0.38, 8), wood, m, x, 0.19, z);
  candelabra(B, mul(m, at(w * 0.25, 0.455, 0)), 1);
  put(B, box(0.22, 0.04, 0.3), MAT.paper, m, -w * 0.2, 0.47, 0, 0.3);
  return { x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2, h: 0.5 };
}
export function chair(B, m, { velvet, wood }) {   // faces +z
  put(B, rbox(0.48, 0.08, 0.46, 0.03), velvet, m, 0, 0.47, 0);
  for (const x of [-0.2, 0.2]) for (const z of [-0.19, 0.19]) put(B, box(0.04, 0.44, 0.04), wood, m, x, 0.22, z);
  put(B, box(0.46, 0.62, 0.04), wood, m, 0, 0.81, -0.21);
  put(B, rbox(0.36, 0.46, 0.04, 0.02), velvet, m, 0, 0.8, -0.185);
  return { x0: -0.25, x1: 0.25, z0: -0.25, z1: 0.25, h: 1.1 };
}
export function diningSet(B, m, { velvet, wood, long = true }) {   // the table runs along x
  const L = long ? 3.4 : 2.2, D = 1.1;
  put(B, box(L, 0.06, D), wood, m, 0, 0.76, 0);
  put(B, box(L - 0.2, 0.1, D - 0.15), wood, m, 0, 0.68, 0);
  put(B, box(L * 0.7, 0.004, 0.36), MAT.cloth, m, 0, 0.792, 0);
  for (const x of [-L / 2 + 0.12, L / 2 - 0.12]) for (const z of [-D / 2 + 0.12, D / 2 - 0.12]) put(B, cyl(0.045, 0.035, 0.68, 10), wood, m, x, 0.34, z);
  const n = long ? 4 : 3;
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.8;
    chair(B, mul(m, at(x, 0, D / 2 + 0.32, PI)), { velvet, wood });
    chair(B, mul(m, at(x, 0, -D / 2 - 0.32, 0)), { velvet, wood });
  }
  if (long) for (const s of [-1, 1]) chair(B, mul(m, at(s * (L / 2 + 0.32), 0, 0, -s * PI / 2)), { velvet, wood });
  for (const x of long ? [-0.9, 0.9] : [0]) candelabra(B, mul(m, at(x, 0.79, 0)), 5);
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {   // plates
    const x = (i - (n - 1) / 2) * 0.8;
    put(B, cyl(0.12, 0.1, 0.012, 20), MAT.white, m, x, 0.8, s * 0.36);
  }
  const ex = long ? L / 2 + 0.6 : L / 2;
  return { x0: -ex, x1: ex, z0: -D / 2 - 0.58, z1: D / 2 + 0.58, h: 1.1 };
}
export function cardTable(B, m, { velvet, wood, felt }) {
  put(B, cyl(0.75, 0.75, 0.05, 40), wood, m, 0, 0.76, 0);
  put(B, cyl(0.66, 0.66, 0.01, 40), felt, m, 0, 0.79, 0);
  put(B, cyl(0.08, 0.13, 0.7, 14), wood, m, 0, 0.38, 0);
  put(B, cyl(0.38, 0.42, 0.06, 20), wood, m, 0, 0.03, 0);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + PI / 4; chair(B, mul(m, at(Math.sin(a) * 1.0, 0, Math.cos(a) * 1.0, a + PI)), { velvet, wood }); }
  for (let i = 0; i < 7; i++) put(B, box(0.07, 0.003, 0.1), MAT.white, m, -0.2 + rnd() * 0.4, 0.797 + i * 0.002, -0.2 + rnd() * 0.4, rnd() * 3);
  candelabra(B, mul(m, at(0, 0.795, 0)), 1);
  return { x0: -1.3, x1: 1.3, z0: -1.3, z1: 1.3, h: 1.1 };
}
export function desk(B, m, { velvet, wood }) {   // you sit on its -z side, facing +z
  put(B, box(1.6, 0.05, 0.8), wood, m, 0, 0.765, 0);
  put(B, box(1.5, 0.004, 0.6), velvet, m, 0, 0.792, 0);
  for (const x of [-0.56, 0.56]) {
    put(B, box(0.46, 0.74, 0.74), wood, m, x, 0.37, 0);
    for (const y of [0.18, 0.42, 0.62]) put(B, box(0.08, 0.02, 0.02), MAT.brass, m, x, y, -0.38);
  }
  put(B, cyl(0.07, 0.09, 0.03, 14), MAT.brass, m, 0.55, 0.805, 0.2);   // the lamp
  put(B, cyl(0.012, 0.012, 0.36, 8), MAT.brass, m, 0.55, 0.98, 0.2);
  put(B, cyl(0.08, 0.16, 0.16, 18, 1, true), MAT.paper, m, 0.55, 1.18, 0.2);
  put(B, ball(0.035), MAT.bulb, m, 0.55, 1.13, 0.2);
  put(B, box(0.3, 0.005, 0.22), MAT.paper, m, -0.15, 0.797, -0.05, 0.15);
  put(B, cyl(0.03, 0.03, 0.05, 10), MAT.blackGloss, m, -0.5, 0.815, 0.2);
  chair(B, mul(m, at(0, 0, -0.75, 0)), { velvet, wood });
  return { x0: -0.82, x1: 0.82, z0: -1.02, z1: 0.42, h: 1.2 };
}
export function pedestal(B, m, { kind = 0 } = {}) {   // a marble pedestal with an urn (or a gold ball) on it
  put(B, box(0.58, 0.08, 0.58), MAT.marble, m, 0, 0.04, 0);
  put(B, box(0.46, 0.96, 0.46), MAT.marble, m, 0, 0.56, 0);
  put(B, box(0.56, 0.06, 0.56), MAT.marble, m, 0, 1.07, 0);
  put(B, box(0.5, 0.02, 0.5), MAT.gold, m, 0, 1.11, 0);
  if (kind % 2 === 0) B.add(urnGeo, kind % 4 === 0 ? MAT.white : MAT.gold, mul(m, at(0, 1.12, 0, 0, 0.85)));
  else { put(B, cyl(0.06, 0.12, 0.1, 16), MAT.gold, m, 0, 1.17, 0); put(B, ball(0.17, 24), kind % 3 ? MAT.blackGloss : MAT.marble, m, 0, 1.38, 0); }
  return { x0: -0.3, x1: 0.3, z0: -0.3, z1: 0.3, h: 1.8 };
}
export function plant(B, m, { big = false } = {}) {
  const s = big ? 1.3 : 1;
  put(B, cyl(0.25 * s, 0.19 * s, 0.42 * s, 18), MAT.terracotta, m, 0, 0.21 * s, 0);
  put(B, cyl(0.27 * s, 0.27 * s, 0.05 * s, 18), MAT.terracotta, m, 0, 0.42 * s, 0);
  put(B, cyl(0.23 * s, 0.23 * s, 0.02, 18), MAT.soil, m, 0, 0.43 * s, 0);
  leaves(B, m, 0, 0.44 * s, 0, s, 22);
  return { x0: -0.32 * s, x1: 0.32 * s, z0: -0.32 * s, z1: 0.32 * s, h: 1.6 * s };
}
export function planter(B, m, { wood }) {   // a big square planter with a little tree in it
  put(B, box(1.3, 0.55, 1.3), wood, m, 0, 0.275, 0);
  put(B, box(1.4, 0.06, 1.4), wood, m, 0, 0.58, 0);
  put(B, box(1.24, 0.02, 1.24), MAT.soil, m, 0, 0.615, 0);   // (just above the rim, so the two never fight)
  put(B, cyl(0.05, 0.08, 1.2, 10), MAT.log, m, 0, 1.2, 0);   // a clipped topiary tree: a trunk and two hedge balls (topping out
  put(B, ball(0.3, 24), MAT.foliage, m, 0, 1.18, 0);           //  near 2.2 m, well under the chandelier)
  put(B, ball(0.42, 28), MAT.foliage, m, 0, 1.78, 0);
  leaves(B, m, 0, 0.62, 0, 1.3, 24);
  return { x0: -0.7, x1: 0.7, z0: -0.7, z1: 0.7, h: 2.2 };
}
export function globe(B, m, { wood }) {
  put(B, cyl(0.22, 0.26, 0.05, 20), wood, m, 0, 0.025, 0);
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; putE(B, cyl(0.022, 0.03, 0.8, 8), wood, m, Math.cos(a) * 0.17, 0.42, Math.sin(a) * 0.17, 0, -a, 0.12); }
  putE(B, new THREE.TorusGeometry(0.4, 0.03, 8, 40), wood, m, 0, 0.86, 0, PI / 2, 0, 0);
  putE(B, new THREE.TorusGeometry(0.36, 0.012, 8, 40), MAT.brass, m, 0, 0.9, 0, 0, 0.4, 0.4);
  putE(B, ball(0.33, 32), MAT.globe, m, 0, 0.9, 0, 0.4, 0.4, 0.2);
  return { x0: -0.45, x1: 0.45, z0: -0.45, z1: 0.45, h: 1.3 };
}
export function pew(B, m, { wood, velvet, L = 1.7 }) {   // faces +z
  put(B, box(L, 0.06, 0.44), wood, m, 0, 0.45, 0);
  put(B, rbox(L - 0.1, 0.04, 0.38, 0.015), velvet, m, 0, 0.49, 0.02);
  putE(B, box(L, 0.55, 0.05), wood, m, 0, 0.78, -0.22, -0.1, 0, 0);
  for (const x of [-L / 2, L / 2]) put(B, box(0.06, 1.0, 0.52), wood, m, x, 0.5, -0.02);
  put(B, box(L, 0.05, 0.05), wood, m, 0, 1.03, -0.25);
  return { x0: -L / 2 - 0.03, x1: L / 2 + 0.03, z0: -0.3, z1: 0.26, h: 1.05 };
}
export function altar(B, m, { wood }) {   // against a wall
  put(B, box(1.8, 0.92, 0.7), wood, m, 0, 0.46, 0.38);
  put(B, box(1.86, 0.02, 0.76), MAT.cloth, m, 0, 0.93, 0.38);
  put(B, box(1.88, 0.4, 0.005), MAT.cloth, m, 0, 0.75, 0.765);
  put(B, box(0.42, 0.5, 0.006), MAT.gold, m, 0, 0.7, 0.77);
  for (const x of [-0.7, 0.7]) candelabra(B, mul(m, at(x, 0.94, 0.38)), 3);
  putE(B, cyl(0.45, 0.45, 0.04, 48), MAT.gold, m, 0, 2.3, 0.03, PI / 2, 0, 0);
  putE(B, cyl(0.38, 0.38, 0.05, 48), MAT.blackGloss, m, 0, 2.3, 0.04, PI / 2, 0, 0);
  putE(B, new THREE.TorusGeometry(0.3, 0.012, 8, 48), MAT.gold, m, 0, 2.3, 0.07, 0, 0, 0);
  return { x0: -0.95, x1: 0.95, z0: 0, z1: 0.75, h: 1.4 };
}
export function column(B, m, { h }) {   // a marble column, floor to ceiling
  put(B, box(0.9, 0.3, 0.9), MAT.marble, m, 0, 0.15, 0);
  put(B, box(0.78, 0.1, 0.78), MAT.gold, m, 0, 0.34, 0);
  put(B, cyl(0.3, 0.33, h - 0.95, 28), MAT.marble, m, 0, 0.39 + (h - 0.95) / 2, 0);
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; put(B, box(0.04, h - 1.0, 0.04), MAT.marble, m, Math.cos(a) * 0.31, 0.39 + (h - 0.95) / 2, Math.sin(a) * 0.31, -a); }
  putE(B, new THREE.TorusGeometry(0.33, 0.04, 10, 32), MAT.gold, m, 0, h - 0.56, 0, PI / 2, 0, 0);
  put(B, cyl(0.46, 0.33, 0.26, 28), MAT.marble, m, 0, h - 0.42, 0);
  put(B, box(0.94, 0.18, 0.94), MAT.marble, m, 0, h - 0.2, 0);
  put(B, box(1.0, 0.04, 1.0), MAT.gold, m, 0, h - 0.09, 0);
  return { x0: -0.45, x1: 0.45, z0: -0.45, z1: 0.45, h };
}
export function roundTable(B, m, { wood }) {   // the foyer's: a marble topped table with a big candelabra and flowers
  put(B, cyl(1.0, 1.0, 0.07, 48), MAT.marble, m, 0, 0.86, 0);
  put(B, cyl(1.02, 1.02, 0.03, 48), MAT.gold, m, 0, 0.81, 0);
  put(B, cyl(0.14, 0.24, 0.76, 20), wood, m, 0, 0.42, 0);
  put(B, cyl(0.55, 0.62, 0.08, 32), wood, m, 0, 0.04, 0);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; put(B, box(0.08, 0.5, 0.45), wood, m, Math.cos(a) * 0.25, 0.3, Math.sin(a) * 0.25, -a); }
  B.add(urnGeo, MAT.gold, mul(m, at(0, 0.895, 0, 0, 0.9)));
  put(B, ball(0.3, 24), MAT.foliage, m, 0, 1.78, 0);   // roses, red and white, in a bed of leaves
  for (let i = 0; i < 26; i++) {
    const a = i * 2.4, up = 0.25 + (i / 26) * 1.2, r = 0.3;
    const x = Math.cos(a) * Math.cos(up) * r, y = 1.78 + Math.sin(up) * r, z = Math.sin(a) * Math.cos(up) * r;
    put(B, ball(0.055 + rnd() * 0.02, 12), i % 3 === 0 ? MAT.roseWhite : MAT.rose, m, x, y, z);
  }
  leaves(B, m, 0, 1.6, 0, 1.0, 14);
  for (const a of [0.6, 0.6 + PI]) candelabra(B, mul(m, at(Math.cos(a) * 0.6, 0.895, Math.sin(a) * 0.6)), 5);
  return { x0: -1.05, x1: 1.05, z0: -1.05, z1: 1.05, h: 1.9 };
}
// >>>>> END OF FILE: Haven/rooms/mansion/props.js <<<<<
