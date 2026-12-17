// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/mansion/starroom.js (file 4 of 5, 714 lines) <<<<<
// The Star Room (the Mansion's first puzzle room: the side room left of the entry hall).
//   Walk in and it's all space: the room's own walls, floor and ceiling show deep space by the way you're looking,
//   so there are no corners, no edges, nothing poking through: you stand on stars. Its two doorways are glowing gold
//   door outlines. A forest of thin gold chains hangs from the dark, at face height and a little above, swaying as you
//   brush past:
//     orbs:     dark glass orbs, each with its own little constellation glowing inside (always turned to face you);
//     cutouts:  many polished gold cutouts, all from one family: stars, crescent moons, suns, ringed planets, comets.
//   The chain (5 steps): a big constellation hangs in the sky over the middle of the room, in a gold ring. One orb
//   holds that same constellation: find it and zap it (E, at the gold dot in the middle of your view; a tap on a
//   phone). It lights gold and stays lit, a stream of sparkles drifts to it from the last one you found, a socket
//   over the back door lights, and the next constellation draws into the sky. Zap a wrong one and its rim flickers
//   red and fades. Five in a row: gold lines draw between all five into one constellation, then the marble sweeps
//   back in from the last orb, out to the walls, and the back door unlocks.
//   Every chain is picked at random; the room's layout (where everything hangs, every orb's constellation) is the
//   same for everyone.
// buildStarRoom({ room, envMap, W2, socketSpot, doors, reveal, on }) gives back
//   { group, tick(dt, t, inRoom, me, cam), zap(ray, from), reset(), solved, galaxyUp, step, steps, target, where(i) }
//   doors: [{ x, z, locked }] the room's doorways; reveal: house.js's reveal circle (the room's marble shows inside it)
//   me: { x, y, z } your feet; cam: the camera's position; ray: a THREE.Ray from your eyes; from: where the zap starts
//   on: { start(), found(step, total), wrong(), miss(), solved() } (the room's sounds, banners and the door)
// =====================================================================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DOOR_W, DOOR_H } from './layout.js';

const STEPS = 5;
const ZAP_REACH = 7;                     // how far a zap reaches (meters, from your eyes)
const LOW = 1.75, HIGH = 2.9;            // the hanging things' middles: face height to a little above
const SPACING = 1.1;                     // the hanging things' grid, meters
const ORBS = 40;                         // how many orbs
const ORB_R = 0.26;                      // an orb's size (radius)
const PAT_R = 0.165;                     // its constellation's size inside it
const SKY_Y = 6.6, SKY_R = 2.1;          // the big constellation in the sky: how high, how big
const BOLT = 0.25;                       // how long a zap's bolt lasts, seconds
const REVEAL_AT = 3.0, REVEAL_T = 2.6;   // after the last one: when the marble starts sweeping back, how long it takes
const RED = new THREE.Color('#ff6a4a'), RIM = new THREE.Color('#7f9cff'), GOLD = new THREE.Color('#ffc864');

function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };

// ---------- Space: drawn by the way you're looking (like a sky at any distance), so walls never show ----------
const SKY_VERT = `
varying vec3 vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const SKY_FRAG = `
uniform vec2 uRevC;
uniform float uRevR;
uniform float uTime;
varying vec3 vW;
float h1(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 h3(vec3 p) { return vec3(h1(p), h1(p + 17.31), h1(p + 41.7)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
// one layer of stars: a 3D grid of cells around you, some holding a star somewhere in their middle
vec3 stars(vec3 d, float sc, float dens, float sz, float tw) {
  vec3 p = d * sc, c = floor(p), f = fract(p), h = h3(c);
  if (h.x > dens) return vec3(0.0);
  vec3 pos = 0.25 + 0.5 * h3(c + 3.7);
  float px = length(fwidth(p));                       // (how big a pixel is here, so a star is never smaller than one)
  float want = sz * (0.35 + 0.65 * h.y), rad = max(want, px * 0.8);
  float k = 1.0 - smoothstep(rad * 0.15, rad, length(f - pos));
  float b = (0.55 + 0.9 * h.z) * pow(want / rad, 1.6);   // (a star smaller than a pixel: dimmer, not bigger)
  b *= 1.0 - tw * 0.55 * (0.5 + 0.5 * sin(uTime * (1.3 + 3.0 * h.y) + h.z * 40.0));
  return mix(vec3(1.0, 0.93, 0.82), vec3(0.72, 0.82, 1.0), h.y) * b * k;
}
void main() {
  float rd = distance(vW.xz, uRevC);
  if (rd < uRevR) discard;                            // (the marble's back here)
  vec3 d = normalize(vW - cameraPosition);
  vec3 col = vec3(0.004, 0.006, 0.016);
  float n = fbm(d * 2.2 + vec3(3.1, 0.0, 1.7)), n2 = fbm(d * 4.6 + 11.0);
  float neb = smoothstep(0.42, 0.85, n);
  col += neb * mix(vec3(0.045, 0.016, 0.085), vec3(0.012, 0.03, 0.085), n2) * 0.8;
  col += smoothstep(0.6, 0.95, n2) * neb * vec3(0.13, 0.05, 0.17) * 0.3;
  col += stars(d, 60.0, 0.09, 0.19, 1.0) * 2.0;
  col += stars(d, 150.0, 0.16, 0.15, 0.4) * 1.1;
  col += stars(d, 340.0, 0.12, 0.12, 0.0) * 0.6;
  if (uRevR > 0.0) {                                  // (the sweep's edge: a band of gold light)
    float e = rd - uRevR;
    col += vec3(1.0, 0.70, 0.30) * exp(-e * 2.0) * 1.4;
    col = mix(col, vec3(1.0, 0.88, 0.62), exp(-e * 12.0));
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

// ---------- Small pictures ----------
function softDot() {   // a round glow, bright in the middle
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.15, 'rgba(255,245,225,0.9)'); grd.addColorStop(0.42, 'rgba(255,225,170,0.22)'); grd.addColorStop(1, 'rgba(255,210,140,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function softLine() {   // a line of light: bright down the middle, soft at the sides
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 0, 0, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.32, 'rgba(255,255,255,0.25)'); grd.addColorStop(0.5, 'rgba(255,255,255,1)');
  grd.addColorStop(0.68, 'rgba(255,255,255,0.25)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glowMat = (map, color, opacity = 1) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity, depthWrite: false,
  blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });

// ---------- Constellations: 5 to 7 stars, joined by lines, one of them bigger; sized to fit a circle of 1 ----------
function makePattern(r) {
  const n = 5 + Math.floor(r() * 3), pts = [[0, 0]], edges = [];
  let ang = r() * Math.PI * 2;
  for (let i = 1; i < n; i++) {
    for (let tries = 0; tries < 40; tries++) {
      const from = i > 2 && r() < 0.28 ? Math.floor(r() * (i - 1)) : i - 1;
      const a = ang + (r() - 0.5) * 2.4, len = 0.7 + r() * 0.6;
      const x = pts[from][0] + Math.cos(a) * len, y = pts[from][1] + Math.sin(a) * len;
      if (pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 0.5) && tries < 39) continue;
      pts.push([x, y]); edges.push([from, i]); ang = a;
      break;
    }
  }
  let cx = 0, cy = 0;
  for (const p of pts) { cx += p[0]; cy += p[1]; }
  cx /= pts.length; cy /= pts.length;
  const far = Math.max(...pts.map(p => Math.hypot(p[0] - cx, p[1] - cy)));
  const big = Math.floor(r() * n);
  return { pts: pts.map((p, i) => [(p[0] - cx) / far, (p[1] - cy) / far, i === big ? 1.45 : 0.6 + r() * 0.45]), edges };
}
// its stars and lines as flat pieces (facing +z), `scale` meters to the circle
function patternGeos(pat, scale, star, lineW) {
  const S = [], SU = [], L = [], LU = [];
  const quad = (list, uvs, a, b, c, d) => { list.push(...a, ...b, ...c, ...a, ...c, ...d); uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  for (const [x, y, s] of pat.pts) {
    const k = star * s / 2, X = x * scale, Y = y * scale;
    quad(S, SU, [X - k, Y - k, 0], [X + k, Y - k, 0], [X + k, Y + k, 0], [X - k, Y + k, 0]);
  }
  for (const [i, j] of pat.edges) {
    const [ax, ay, as] = pat.pts[i], [bx, by, bs] = pat.pts[j];
    const dx = (bx - ax) * scale, dy = (by - ay) * scale, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len;
    const ga = star * as * 0.32, gb = star * bs * 0.32, px = -uy * lineW / 2, py = ux * lineW / 2;
    const A = [ax * scale + ux * ga, ay * scale + uy * ga], B = [bx * scale - ux * gb, by * scale - uy * gb];
    L.push(A[0] - px, A[1] - py, 0, B[0] - px, B[1] - py, 0, B[0] + px, B[1] + py, 0, A[0] - px, A[1] - py, 0, B[0] + px, B[1] + py, 0, A[0] + px, A[1] + py, 0);
    LU.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const geo = (p, u) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g; };
  return { stars: geo(S, SU), lines: geo(L, LU) };
}
function ringGeo(rad, w, seg = 96) {   // a thin circle of light (its uv runs across it, for the line picture)
  const P = [], U = [];
  for (let i = 0; i < seg; i++) {
    const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, r0 = rad - w / 2, r1 = rad + w / 2;
    const p = (a, rr) => [Math.cos(a) * rr, Math.sin(a) * rr, 0];
    P.push(...p(a0, r0), ...p(a1, r0), ...p(a1, r1), ...p(a0, r0), ...p(a1, r1), ...p(a0, r1));
    U.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  return g;
}

// ---------- The gold cutouts: one family (stars, moons, suns, planets, comets), so they look alike at a glance ----------
const clean = g => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
function fitTo(g, size) {   // centered, its biggest side `size`
  g.computeBoundingBox();
  const b = g.boundingBox, s = new THREE.Vector3(), c = new THREE.Vector3(); b.getSize(s); b.getCenter(c);
  g.translate(-c.x, -c.y, -c.z);
  const k = size / Math.max(s.x, s.y);
  g.scale(k, k, k);
  g.computeBoundingSphere();
}
const EXTRUDE = { depth: 0.035, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 28 };
function starShape(n, inner, turn = Math.PI / 2, longShort = 0) {   // a star: n points (every other point shorter, if longShort)
  const s = new THREE.Shape();
  for (let i = 0; i <= n * 2; i++) {
    const a = i / (n * 2) * Math.PI * 2 + turn, rr = i % 2 ? inner : (longShort && (i / 2) % 2 ? longShort : 1);
    i ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return s;
}
function circle(x, y, rad, hole = false) { const p = hole ? new THREE.Path() : new THREE.Shape(); p.absarc(x, y, rad, 0, Math.PI * 2, hole); return p; }
function makeCutout(kind) {
  let shapes;
  if (kind === 0) shapes = [starShape(5, 0.42)];                                       // a five-point star
  else if (kind === 1) {                                                                 // a four-point sparkle
    const s = new THREE.Shape(), n = 4;
    s.moveTo(0, 1);
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI / 2 + i / n * Math.PI * 2, a1 = a0 + Math.PI * 2 / n, am = (a0 + a1) / 2;
      s.quadraticCurveTo(Math.cos(am) * 0.16, Math.sin(am) * 0.16, Math.cos(a1), Math.sin(a1));
    }
    shapes = [s];
  } else if (kind === 2) shapes = [starShape(8, 0.4, Math.PI / 2, 0.62)];                // an eight-point star, long and short rays
  else if (kind === 3) {                                                                 // a crescent moon
    const s = new THREE.Shape();
    s.absarc(0, 0, 1, Math.PI * 0.12, Math.PI * 1.88, false);
    s.absarc(0.42, 0, 0.82, Math.PI * 1.72, Math.PI * 0.28, true);
    shapes = [s];
  } else if (kind === 4) {                                                               // a sun: a ring of rays around a disc
    const s = starShape(12, 0.66, 0); s.holes.push(circle(0, 0, 0.46, true));
    shapes = [s, circle(0, 0, 0.36)];
  } else if (kind === 5) {                                                               // a ringed planet
    const ring = new THREE.Shape(); ring.absellipse(0, 0, 1, 0.3, 0, Math.PI * 2, false, -0.35);
    const inner = new THREE.Path(); inner.absellipse(0, 0, 0.78, 0.17, 0, Math.PI * 2, true, -0.35); ring.holes.push(inner);
    shapes = [ring, circle(0, 0, 0.5)];
  } else if (kind === 6) {                                                               // a comet: a head and a sweeping tail
    const s = new THREE.Shape();
    s.absarc(0.55, -0.25, 0.4, Math.PI * 0.62, Math.PI * 2.38, false);
    s.quadraticCurveTo(0.1, 0.35, -1, 0.7);
    s.quadraticCurveTo(-0.1, 0.05, 0.36, -0.62);
    shapes = [s];
  } else if (kind === 7) shapes = [starShape(6, 0.5, Math.PI / 2)];                       // a six-point star
  else if (kind === 8) { const s = starShape(5, 0.45); s.holes.push(circle(0, 0, 0.2, true)); shapes = [s]; }   // a star with a hole
  else { const s = new THREE.Shape(); s.absarc(0, 0, 1, Math.PI * 0.2, Math.PI * 1.8, false); s.absarc(0.55, 0, 0.72, Math.PI * 1.6, Math.PI * 0.4, true); shapes = [s]; }   // a thin crescent
  const g = mergeGeometries(shapes.map(s => clean(new THREE.ExtrudeGeometry(s, EXTRUDE))));
  fitTo(g, 1);
  return g;
}
const CUT_KINDS = 10;

export function buildStarRoom({ room, envMap, W2, socketSpot, doors = [], reveal, on = {} }) {
  const group = new THREE.Group();
  const r = seeded(4242);   // (the layout: the same for everyone, every visit)
  const x0 = room.x0 + W2, x1 = room.x1 - W2, z0 = room.z0 + W2, z1 = room.z1 - W2, h = room.h;
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const dot = softDot(), line = softLine();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9ae4a, metalness: 0.95, roughness: 0.25, envMap, envMapIntensity: 1.0 });
  const goldBright = new THREE.MeshStandardMaterial({ color: 0xf0c860, metalness: 1, roughness: 0.18, envMap, envMapIntensity: 1.6, emissive: 0x4a3410, emissiveIntensity: 0.35 });
  const UP = new THREE.Vector3(0, 1, 0);

  // ---------- Space: one piece for each wall, the floor and the ceiling, just in front of the room's own ----------
  const skyMat = new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.DoubleSide,
    uniforms: { uRevC: reveal.center, uRevR: reveal.radius, uTime: { value: 0 } } });
  skyMat.polygonOffset = true; skyMat.polygonOffsetFactor = -2; skyMat.polygonOffsetUnits = -4;
  {
    const IN = 0.02, W = x1 - x0, D = z1 - z0;
    const face = (w, hh, x, y, z, rx, ry) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), skyMat);
      m.position.set(x, y, z); m.rotation.set(rx, ry, 0);
      group.add(m);
      return m;
    };
    face(W, h, cx, h / 2, z0 + IN, 0, 0);                  // the back wall (over the back doorway too)
    face(W, h, cx, h / 2, z1 - IN, 0, Math.PI);            // the front wall
    face(D, h, x0 + IN, h / 2, cz, 0, Math.PI / 2);        // the left wall
    face(D, h, x1 - IN, h / 2, cz, 0, -Math.PI / 2);       // the right wall (over the doorway from the entry hall)
    face(W, D, cx, 0.015, cz, -Math.PI / 2, 0).userData.floor = true;   // the floor: stars underfoot (tap it to walk)
    face(W, D, cx, h - 0.015, cz, Math.PI / 2, 0);         // the ceiling
  }
  // where the marble's sweep reaches every corner from
  const sweepTo = (x, z) => Math.max(...[[x0, z0], [x0, z1], [x1, z0], [x1, z1]].map(([a, b]) => Math.hypot(a - x, b - z))) + 1.5;

  // ---------- The doorways: glowing gold door outlines while it's space ----------
  const outlineMats = [];
  for (const d of doors) {
    const dx = cx - d.x, dz = cz - d.z, alongX = Math.abs(dz) > Math.abs(dx);   // (a wall across z: the door faces z)
    const n = alongX ? new THREE.Vector3(0, 0, Math.sign(dz)) : new THREE.Vector3(Math.sign(dx), 0, 0);
    const ax = new THREE.Vector3().crossVectors(UP, n);
    const F = new THREE.Matrix4().makeBasis(ax, UP, n).setPosition(d.x + n.x * (W2 + 0.05), 0, d.z + n.z * (W2 + 0.05));
    const mat = glowMat(line, d.locked ? 0xd8a040 : 0xffd27a, d.locked ? 0.75 : 1);
    const parts = [], half = DOOR_W / 2 + 0.03, w = 0.14;
    const bar = (len, rotZ, x, y) => { const g = new THREE.PlaneGeometry(len, w); g.rotateZ(rotZ); g.translate(x, y, 0); parts.push(g); };
    bar(DOOR_H, Math.PI / 2, -half, DOOR_H / 2);
    bar(DOOR_H, Math.PI / 2, half, DOOR_H / 2);
    bar(DOOR_W + 0.06 + w * 0.5, 0, 0, DOOR_H + 0.02);
    bar(DOOR_W + 0.06, 0, 0, 0.03);
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.matrixAutoUpdate = false; m.matrix.copy(F);
    group.add(m);
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(DOOR_W + 0.9, DOOR_H + 0.9), new THREE.MeshBasicMaterial({ map: dot, color: 0xffc060, transparent: true, opacity: 0.09,
      depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.matrixAutoUpdate = false; glow.matrix.copy(F).multiply(new THREE.Matrix4().makeTranslation(0, DOOR_H / 2, -0.01));
    group.add(glow);
    outlineMats.push([mat, mat.opacity], [glow.material, 0.09]);
  }

  // ---------- Where things hang: a loose grid over the whole room, out toward the walls ----------
  const spots = [];
  {
    const M = 1.4;
    const nx = Math.floor((x1 - x0 - 2 * M) / SPACING), nz = Math.floor((z1 - z0 - 2 * M) / SPACING);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = x0 + M + i * (x1 - x0 - 2 * M) / nx + (r() - 0.5) * SPACING * 0.7;
      const z = z0 + M + j * (z1 - z0 - 2 * M) / nz + (r() - 0.5) * SPACING * 0.7;
      spots.push([x, z]);
    }
    for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  }
  const nearWall = (x, z) => Math.min(x - x0, x1 - x, z - z0, z1 - z);

  // ---------- The orbs ----------
  const orbs = [];
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a0d1a, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03,
    envMap, envMapIntensity: 1.5, transparent: true, opacity: 0.4, depthWrite: false });
  const orbGeo = new THREE.SphereGeometry(ORB_R, 40, 28), rimGeo = new THREE.SphereGeometry(ORB_R * 1.012, 40, 28);
  const rimBase = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: RIM.clone() }, uGlow: { value: 0.5 } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uGlow; varying vec3 vN; varying vec3 vV;
      void main() { float f = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 2.6); gl_FragColor = vec4(uColor * f * uGlow, 1.0);
      #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const faceMats = {
    idle: { stars: glowMat(dot, 0xe4ecff, 0.95), lines: glowMat(line, 0x9cb2ff, 0.6) },
    found: { stars: glowMat(dot, 0xffe6b0, 1), lines: glowMat(line, 0xffc864, 0.95) }
  };
  const capGeo = new THREE.CylinderGeometry(0.045, 0.07, 0.05, 16), collarGeo = new THREE.TorusGeometry(0.06, 0.012, 8, 20), linkGeo = new THREE.TorusGeometry(0.035, 0.009, 6, 14);
  for (let n = 0; n < ORBS && spots.length; n++) {
    const [x, z] = spots.pop();
    const pat = makePattern(r);
    const cy = LOW + r() * (HIGH - LOW), top = cy + ORB_R, chainLen = h - top - 0.07;
    const pivot = new THREE.Group(); pivot.position.set(x, h, z);
    const chainM = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, chainLen, 5), gold); chainM.position.y = -chainLen / 2;
    const link = new THREE.Mesh(linkGeo, gold); link.position.y = -chainLen - 0.03;
    const holder = new THREE.Group(); holder.position.y = -(h - cy);
    const cap = new THREE.Mesh(capGeo, gold); cap.position.y = ORB_R + 0.005;
    const collar = new THREE.Mesh(collarGeo, gold); collar.position.y = ORB_R - 0.01; collar.rotation.x = Math.PI / 2;
    const glassM = new THREE.Mesh(orbGeo, glass); glassM.userData.orb = n; glassM.renderOrder = 1;
    const rim = new THREE.Mesh(rimGeo, rimBase.clone()); rim.renderOrder = 2; rim.raycast = () => {};
    rim.material.uniforms.uColor.value = RIM.clone();
    const g = patternGeos(pat, PAT_R, 0.07, 0.009);
    const face = new THREE.Group();
    const fs = new THREE.Mesh(g.stars, faceMats.idle.stars), fl = new THREE.Mesh(g.lines, faceMats.idle.lines);
    fs.renderOrder = fl.renderOrder = 3; fs.raycast = fl.raycast = () => {};
    face.add(fl, fs);
    holder.add(cap, collar, glassM, rim, face);
    pivot.add(chainM, link, holder);
    group.add(pivot);
    orbs.push({ pivot, holder, face, fs, fl, rim, pat, state: 'idle', flick: 0, glow: 0.5, ph: r() * 6.3, world: new THREE.Vector3(),
      sx: 0, sz: 0, vx: 0, vz: 0, len: h - cy, x, z, cy });
  }
  const worldOf = o => o.holder.getWorldPosition(o.world);

  // ---------- The gold cutouts: drawn in batches, one per form, each its own place, size, turn and sway ----------
  const cutForms = Array.from({ length: CUT_KINDS }, (_, k) => makeCutout(k));
  const cuts = [], perForm = cutForms.map(() => []);
  while (spots.length) {
    const [x, z] = spots.pop();
    const f = Math.floor(r() * cutForms.length), size = 0.2 + r() * 0.2, cy = LOW - 0.1 + r() * (HIGH - LOW + 0.3);
    const c = { f, slot: perForm[f].length, x, z, cy, size, len: h - cy, spin: (0.15 + r() * 0.35) * (r() < 0.5 ? -1 : 1), turn: r() * 6.3,
      tilt: (r() - 0.5) * 0.3, ph: r() * 6.3, sx: 0, sz: 0, vx: 0, vz: 0, flick: 0 };
    perForm[f].push(c); cuts.push(c);
  }
  const cutMeshes = cutForms.map((g, f) => {
    const m = new THREE.InstancedMesh(g, goldBright, Math.max(1, perForm[f].length));
    m.count = perForm[f].length;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.userData.cutForm = f;
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  const cutChains = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 4), gold, Math.max(1, cuts.length));
  cutChains.count = cuts.length;
  cutChains.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  cutChains.frustumCulled = false;
  group.add(cutChains);

  // ---------- The sky's constellation: the one to find, big, in a gold ring, over the middle of the room ----------
  const skyShow = new THREE.Group();
  skyShow.position.set(cx, SKY_Y, cz);
  const skyStarMat = glowMat(dot, 0xeef2ff, 1), skyLineMat = glowMat(line, 0xa8bcff, 0.75), skyRingMat = glowMat(line, 0xffc864, 0.55);
  const skyRing = new THREE.Mesh(ringGeo(SKY_R * ORB_R / PAT_R, 0.1), skyRingMat);
  const skyHaze = new THREE.Mesh(new THREE.PlaneGeometry(SKY_R * 4.6, SKY_R * 4.6), new THREE.MeshBasicMaterial({ map: dot, color: 0x5a6cff, transparent: true, opacity: 0.12,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  skyHaze.position.z = -0.05;
  const skyStars = new THREE.Mesh(new THREE.BufferGeometry(), skyStarMat), skyLines = new THREE.Mesh(new THREE.BufferGeometry(), skyLineMat);
  skyShow.add(skyHaze, skyRing, skyLines, skyStars);
  skyShow.visible = false;
  group.add(skyShow);
  let skyK = 0, skyFlash = 0, skyShowing = -1, skyNext = -1, skySwapT = 0, skyEnd = null;
  function showInSky(i, pat) {   // put orb i's constellation (or a given one) in the sky, drawing in
    skyShowing = i;
    const g = patternGeos(pat || orbs[i].pat, SKY_R, 1.2, 0.11);
    skyStars.geometry.dispose(); skyLines.geometry.dispose();
    skyStars.geometry = g.stars; skyLines.geometry = g.lines;
    skyK = 0;
  }

  // ---------- Found ones: a soft halo each ----------
  const foundHalos = [];
  for (let i = 0; i < STEPS; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffe2a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    s.visible = false; s.scale.setScalar(1.15);
    group.add(s); foundHalos.push(s);
  }
  const light = new THREE.PointLight(0xffd8a0, 0, 10, 1.6);
  group.add(light);

  // ---------- The sparkle trails: a stream drifting from each one you found to the next ----------
  const TRAIL = 48, trailN = (STEPS - 1) * TRAIL;
  const trailPos = new Float32Array(trailN * 3), trailCol = new Float32Array(trailN * 3);
  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
  const trail = new THREE.Points(trailGeo, new THREE.PointsMaterial({ map: dot, size: 0.16, vertexColors: true, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false }));
  trail.frustumCulled = false; group.add(trail);
  const trailSeed = Array.from({ length: trailN }, () => [Math.random(), Math.random() * 6.3, 0.7 + Math.random() * 0.6]);
  const segGrow = new Array(STEPS - 1).fill(0);

  // ---------- The ending: gold lines drawing between all five, closing back to the first ----------
  const endPos = new Float32Array(STEPS * 18), endUv = new Float32Array(STEPS * 12);
  for (let i = 0; i < STEPS; i++) endUv.set([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], i * 12);
  const endGeo = new THREE.BufferGeometry();
  endGeo.setAttribute('position', new THREE.BufferAttribute(endPos, 3));
  endGeo.setAttribute('uv', new THREE.BufferAttribute(endUv, 2));
  const endMat = new THREE.MeshBasicMaterial({ map: line, color: 0xffd27a, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
  const ending = new THREE.Mesh(endGeo, endMat);
  ending.frustumCulled = false; ending.visible = false; group.add(ending);
  const endGrow = new Array(STEPS).fill(0);
  const T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), T3 = new THREE.Vector3(), T4 = new THREE.Vector3();
  function ribbon(arr, at, a, b, wa, wb, cam) {   // a flat strip from a to b, turned to face the camera
    T1.copy(b).sub(a); T2.copy(a).add(b).multiplyScalar(0.5); T3.copy(cam).sub(T2);
    T4.crossVectors(T1, T3).normalize();
    const p = (v, s, w) => [v.x + T4.x * s * w, v.y + T4.y * s * w, v.z + T4.z * s * w];
    arr.set([...p(a, -1, wa), ...p(a, 1, wa), ...p(b, 1, wb), ...p(a, -1, wa), ...p(b, 1, wb), ...p(b, -1, wb)], at);
  }

  // ---------- The zap: a quick thin bolt from you to what you aimed at, a flash and sparks where it lands ----------
  const boltPos = new Float32Array(18), boltGeo = new THREE.BufferGeometry();
  boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
  boltGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], 2));
  const boltMat = new THREE.ShaderMaterial({
    uniforms: { uLife: { value: 0 }, uColor: { value: new THREE.Color(0xffc864) } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uLife; uniform vec3 uColor; varying vec2 vUv;
      void main() {
        float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
        float core = pow(across, 7.0), glow = pow(across, 1.6);
        float head = exp(-pow((vUv.x - (1.0 - uLife) * 1.3) * 7.0, 2.0));       // (a bright pulse running down it)
        float a = smoothstep(0.0, 0.06, vUv.x) * uLife;
        vec3 c = vec3(1.0, 0.97, 0.9) * core * (1.6 + head * 2.0) + uColor * glow * (0.55 + head);
        gl_FragColor = vec4(c * a, 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const bolt = new THREE.Mesh(boltGeo, boltMat);
  bolt.frustumCulled = false; bolt.visible = false; group.add(bolt);
  const burst = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffe2a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  burst.visible = false; group.add(burst);
  const SPARKS = 34, sparkPos = new Float32Array(SPARKS * 3), sparkVel = Array.from({ length: SPARKS }, () => new THREE.Vector3());
  const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({ map: dot, size: 0.07, color: 0xffd98a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const sparks = new THREE.Points(sparkGeo, sparkMat); sparks.frustumCulled = false; group.add(sparks);
  let zapT = 0, zapGood = false;
  const zapFrom = new THREE.Vector3(), zapTo = new THREE.Vector3();

  // ---------- The five sockets over the back door: one burns for each one found ----------
  const sockets = [];
  {
    const sglass = new THREE.MeshPhysicalMaterial({ color: 0x1a1612, roughness: 0.1, clearcoat: 1, envMap, envMapIntensity: 0.8, emissive: new THREE.Color('#ffcf70'), emissiveIntensity: 0 });
    for (let i = 0; i < STEPS; i++) {
      const x = socketSpot.x + (i - (STEPS - 1) / 2) * 0.52;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 10, 32), gold);
      ring.position.set(x, socketSpot.y, socketSpot.z + 0.1);
      const m = sglass.clone();
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), m);
      bead.position.set(x, socketSpot.y, socketSpot.z + 0.12);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xffcf70, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      s.position.set(x, socketSpot.y, socketSpot.z + 0.22); s.scale.setScalar(0.9);
      group.add(ring, bead, s);
      sockets.push({ m, s, k: 0 });
    }
  }

  // ---------- The chain ----------
  let chain = [], step = 0, started = false, solved = false, flare = 0, solvedT = 0, revealK = 0, revealFrom = new THREE.Vector2(), revealMax = 30;
  let chainSeed = (Date.now() % 100000) + 1;
  function pickChain() {   // five orbs, mostly out by the walls, each well away from the last: you have to cross the room
    const rr = seeded(chainSeed++);
    const out = [];
    let guard = 0;
    while (out.length < STEPS && guard++ < 4000) {
      const i = Math.floor(rr() * orbs.length);
      if (out.includes(i)) continue;
      const o = orbs[i];
      if (guard < 3000 && nearWall(o.x, o.z) > 3.2) continue;
      if (out.length) {
        const q = orbs[out[out.length - 1]];
        if (Math.hypot(o.x - q.x, o.z - q.z) < 8 && guard < 3500) continue;
      }
      out.push(i);
    }
    return out;
  }
  function setFace(o, which) { o.fs.material = faceMats[which].stars; o.fl.material = faceMats[which].lines; }
  function reset() {
    chain = pickChain(); step = 0; started = false; solved = false; flare = 0; solvedT = 0; revealK = 0;
    for (const o of orbs) { o.state = 'idle'; o.flick = 0; setFace(o, 'idle'); }
    for (const s of foundHalos) s.visible = false;
    for (const s of sockets) s.k = 0;
    segGrow.fill(0); endGrow.fill(0); ending.visible = false; trail.visible = true;
    skyShow.visible = false; skyK = 0; skyFlash = 0; skyShowing = -1; skyNext = -1;
    light.intensity = 0;
    reveal.radius.value = -1;   // (all space: the room's marble hidden)
    for (const [m, full] of outlineMats) m.opacity = full;
  }
  function begin() { started = true; showInSky(chain[0]); skyShow.visible = true; if (on.start) on.start(); }

  // a zap: whatever's in the middle of your view, as far as the bolt reaches
  const caster = new THREE.Raycaster();
  const zapTargets = [...orbs.map(o => o.holder.children[2]), ...cutMeshes];
  function zap(ray, from) {
    caster.ray.copy(ray); caster.near = 0.1; caster.far = ZAP_REACH;
    const hit = caster.intersectObjects(zapTargets, false)[0];
    zapFrom.copy(from);
    if (hit) zapTo.copy(hit.point); else ray.at(ZAP_REACH, zapTo);
    zapT = 1; zapGood = false;
    for (let i = 0; i < SPARKS; i++) {
      sparkPos[i * 3] = zapTo.x; sparkPos[i * 3 + 1] = zapTo.y; sparkPos[i * 3 + 2] = zapTo.z;
      sparkVel[i].set(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).normalize().multiplyScalar(0.6 + Math.random() * 1.8);
    }
    sparkGeo.attributes.position.needsUpdate = true;
    if (!hit) { if (on.miss) on.miss(); return 'miss'; }
    if (hit.object.userData.cutForm != null) {   // a gold cutout: it rings and spins, nothing more
      const c = perForm[hit.object.userData.cutForm][hit.instanceId];
      if (c) { c.flick = 1; c.vx += (Math.random() - 0.5) * 0.08; c.vz += (Math.random() - 0.5) * 0.08; }
      if (on.wrong) on.wrong();
      return 'wrong';
    }
    const i = hit.object.userData.orb, o = orbs[i];
    if (!started || solved || o.state === 'found') return 'none';
    if (i !== chain[step]) { o.flick = 1; o.vx += (Math.random() - 0.5) * 0.06; o.vz += (Math.random() - 0.5) * 0.06; if (on.wrong) on.wrong(); return 'wrong'; }
    zapGood = true;
    o.state = 'found'; setFace(o, 'found');
    sockets[step].k = 0.001;
    step++;
    flare = 1; skyFlash = 1;
    if (step >= STEPS) {   // the last one: the five join into one constellation, then the marble comes back
      solved = true; solvedT = 0; skySwapT = 0;
      ending.visible = true;
      // the sky shows the five as one constellation: where they hang in the room, seen from above
      const hw = (x1 - x0) / 2, hd = (z1 - z0) / 2;
      const pts = chain.map(k => [(orbs[k].x - cx) / hw * 0.9, -(orbs[k].z - cz) / hd * 0.9, 1.25]);
      skyNext = -2; skyEnd = { pts, edges: chain.map((_, k) => [k, (k + 1) % STEPS]) };
      if (on.solved) on.solved();
    } else {
      skyNext = chain[step]; skySwapT = 0;
      if (on.found) on.found(step, STEPS);
    }
    return 'found';
  }
  reset();

  // ---------- Each frame ----------
  // a hanging thing swings like a long pendulum from the ceiling: a slow natural sway, tipped away from you when you
  // brush past, settling back. sx turns it about x (moves it along -z), sz about z (moves it along +x).
  function swing(o, dt, t, me) {
    if (me) {
      const dx = o.x - me.x, dz = o.z - me.z, d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 0.001 && Math.abs(o.cy - (me.y + 1.2)) < 1.1) {
        const k = (0.75 - d) * dt * 3 / o.len;
        o.vx -= dz / d * k; o.vz += dx / d * k;
      }
    }
    o.vx += -o.sx * 2.2 * dt; o.vz += -o.sz * 2.2 * dt;
    o.vx *= 1 - dt * 0.6; o.vz *= 1 - dt * 0.6;
    o.sx = Math.max(-0.12, Math.min(0.12, o.sx + o.vx * dt));
    o.sz = Math.max(-0.12, Math.min(0.12, o.sz + o.vz * dt));
    return [o.sx + Math.cos(t * 0.27 + o.ph * 1.3) * 0.006, o.sz + Math.sin(t * 0.31 + o.ph) * 0.007];
  }
  const M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), E = new THREE.Euler();
  const V = new THREE.Vector3(), V2 = new THREE.Vector3(), eye = new THREE.Vector3(), camAt = new THREE.Vector3();
  const facing = (x, z) => Math.atan2(camAt.x - x, camAt.z - z);   // (the turn that faces something toward you, upright)
  function tick(dt, t, inRoom, me, cam) {
    if (inRoom && !started && !solved) begin();
    flare = Math.max(0, flare - dt * 1.6);
    if (me) eye.set(me.x, me.y + 1.55, me.z);
    camAt.copy(cam || eye);
    skyMat.uniforms.uTime.value = t;
    // after the last one: the lines draw, then the marble sweeps back in from the last orb out to the walls
    let fade = 1;   // (the night's glowing bits: 1 while it's space, going with it)
    if (solved) {
      solvedT += dt;
      const last = orbs[chain[STEPS - 1]];
      if (solvedT >= REVEAL_AT) {
        if (revealK === 0) { revealFrom.set(last.x, last.z); reveal.center.value.copy(revealFrom); revealMax = sweepTo(last.x, last.z); }
        revealK = Math.min(1, revealK + dt / REVEAL_T);
        const e = revealK < 1 ? revealK * revealK * (3 - 2 * revealK) : 1;
        reveal.radius.value = revealK >= 1 ? 1e5 : e * revealMax;
      }
      fade = 1 - ease(revealK * 1.15);
    }
    for (const [m, full] of outlineMats) m.opacity = full * fade;
    // the orbs: swaying, their constellations always turned to you; found ones gold; a wrong one's rim flickers red
    for (const o of orbs) {
      const [ax, az] = swing(o, dt, t, inRoom ? me : null);
      o.pivot.rotation.set(ax, 0, az);
      worldOf(o);
      Q.setFromEuler(E.set(0, facing(o.world.x, o.world.z), 0));
      o.face.quaternion.copy(o.pivot.quaternion).invert().multiply(Q);
      const u = o.rim.material.uniforms;
      let want = 0.5 + 0.12 * Math.sin(t * 0.9 + o.ph);
      if (o.state === 'found') {
        want = 1.3 + (o === orbs[chain[step - 1]] ? flare * 2.2 : 0) + (solved ? 1.4 * Math.max(0, 1 - solvedT / 2) : 0);
        u.uColor.value.lerp(GOLD, Math.min(1, dt * 5));
      } else u.uColor.value.lerp(o.flick > 0.05 ? RED : RIM, Math.min(1, dt * 8));
      if (o.flick > 0) { o.flick = Math.max(0, o.flick - dt * 2.2); want = Math.max(want, 1.6 * o.flick * Math.abs(Math.sin(o.flick * 30))); }
      o.glow += (want - o.glow) * Math.min(1, dt * 6);
      u.uGlow.value = o.glow;
    }
    // the cutouts: turning, swaying, glinting
    cuts.forEach((c, k) => {
      const [ax, az] = swing(c, dt, t, inRoom ? me : null);
      c.turn += c.spin * dt * (1 + c.flick * 6);
      c.flick = Math.max(0, c.flick - dt * 1.5);
      Q.setFromEuler(E.set(ax, 0, az));
      const top = c.len - c.size / 2;
      V2.set(0, -top / 2, 0).applyQuaternion(Q).add(V.set(c.x, h, c.z));
      cutChains.setMatrixAt(k, M4.compose(V2, Q, V.set(1, top, 1)));
      V2.set(0, -c.len, 0).applyQuaternion(Q).add(V.set(c.x, h, c.z));
      Q2.copy(Q).multiply(new THREE.Quaternion().setFromEuler(E.set(c.tilt, c.turn, 0)));
      cutMeshes[c.f].setMatrixAt(c.slot, M5.compose(V2, Q2, V.set(c.size, c.size, c.size)));
    });
    for (const m of cutMeshes) m.instanceMatrix.needsUpdate = true;
    cutChains.instanceMatrix.needsUpdate = true;
    if (!tick.sized) { for (const m of cutMeshes) m.computeBoundingSphere(); tick.sized = true; }   // (once: for aiming at them)
    // the sky's constellation: drawing in; flashing gold when you find its orb, then the next one draws in
    if (skyShow.visible) {
      skyShow.rotation.y = facing(skyShow.position.x, skyShow.position.z);
      if (skyNext !== -1) { skySwapT += dt; if (skySwapT > 0.9) { showInSky(skyNext, skyNext === -2 ? skyEnd : null); skyNext = -1; } }
      skyFlash = Math.max(0, skyFlash - dt * 1.2);
      const out = (skyNext !== -1 ? Math.max(0, 1 - skySwapT / 0.9) : 1) * fade;
      skyK = Math.min(1, skyK + dt / 1.4);
      const k = ease(skyK) * out, gk = solved ? 1 : skyFlash;   // (the ending's constellation is all gold)
      skyShow.scale.setScalar(0.88 + 0.12 * ease(skyK));
      skyStarMat.opacity = k; skyLineMat.opacity = 0.8 * k; skyRingMat.opacity = 0.6 * Math.min(1, k + skyFlash);
      skyStarMat.color.set(0xeef2ff).lerp(GOLD, gk); skyLineMat.color.set(0xa8bcff).lerp(GOLD, gk);
      skyHaze.material.opacity = 0.12 * k;
      if (solved && fade <= 0.01) skyShow.visible = false;
    }
    // found ones: a soft halo, and a warm light on the newest
    for (let i = 0; i < STEPS; i++) {
      const s = foundHalos[i];
      if (i < step && fade > 0.01) { s.visible = true; s.position.copy(orbs[chain[i]].world); s.material.opacity = (0.35 + (i === step - 1 ? flare * 0.5 : 0)) * fade; }
      else s.visible = false;
    }
    if (step > 0) { light.position.copy(orbs[chain[step - 1]].world); light.intensity = (6 + flare * 22) * fade; } else light.intensity = 0;
    // the sparkle trails: each drifts from one found orb to the next on a soft arc, growing out from the older one
    for (let s = 0; s < STEPS - 1; s++) {
      const on2 = s + 1 < step;
      if (on2) segGrow[s] = Math.min(1, segGrow[s] + dt / 1.6);
      const A = on2 ? orbs[chain[s]].world : null, B = on2 ? orbs[chain[s + 1]].world : null;
      const len = on2 ? A.distanceTo(B) : 0;
      for (let k = 0; k < TRAIL; k++) {
        const n = s * TRAIL + k, [u0, ph, sp] = trailSeed[n];
        if (!on2) { trailCol[n * 3] = trailCol[n * 3 + 1] = trailCol[n * 3 + 2] = 0; continue; }
        const u = (u0 + t * 0.05 * sp * 8 / Math.max(4, len)) % 1;
        const vis = u <= segGrow[s] ? 1 : 0;
        const arc = Math.sin(u * Math.PI) * Math.min(1.2, len * 0.1);
        trailPos[n * 3] = A.x + (B.x - A.x) * u + Math.sin(t * 1.3 + ph) * 0.06;
        trailPos[n * 3 + 1] = A.y + (B.y - A.y) * u + arc + Math.cos(t * 1.1 + ph) * 0.06;
        trailPos[n * 3 + 2] = A.z + (B.z - A.z) * u + Math.sin(t * 0.9 + ph * 1.7) * 0.06;
        const b = vis * Math.pow(Math.sin(u * Math.PI), 0.6) * (0.55 + 0.45 * Math.sin(t * 5 + ph * 3)) * fade;
        trailCol[n * 3] = b * 2.2; trailCol[n * 3 + 1] = b * 1.7; trailCol[n * 3 + 2] = b * 0.9;
      }
    }
    trailGeo.attributes.position.needsUpdate = true; trailGeo.attributes.color.needsUpdate = true;
    trail.visible = fade > 0.01;
    // the ending's lines
    if (ending.visible) {
      for (let i = 0; i < STEPS; i++) {
        endGrow[i] = Math.min(1, endGrow[i] + dt / 0.9);
        const A = orbs[chain[i]].world, B = orbs[chain[(i + 1) % STEPS]].world;
        V.copy(B).sub(A).multiplyScalar(ease(endGrow[i])).add(A);
        ribbon(endPos, i * 18, A, V, 0.035, 0.035, camAt);
      }
      endGeo.attributes.position.needsUpdate = true;
      endMat.opacity = (0.7 + 0.3 * Math.max(0, 1 - solvedT / 1.2)) * fade;
      if (fade <= 0.01) ending.visible = false;
    }
    // the zap's bolt, flash and sparks
    if (zapT > 0) {
      zapT = Math.max(0, zapT - dt / BOLT);
      ribbon(boltPos, 0, zapFrom, zapTo, 0.008, 0.05, camAt);
      boltGeo.attributes.position.needsUpdate = true;
      boltMat.uniforms.uLife.value = zapT;
      bolt.visible = true;
      burst.visible = true; burst.position.copy(zapTo);
      burst.scale.setScalar((zapGood ? 1.6 : 0.6) * (1.2 - zapT * 0.6));
      burst.material.opacity = zapT * (zapGood ? 1 : 0.7);
      sparkMat.opacity = Math.min(1, zapT * 1.5);
      for (let i = 0; i < SPARKS; i++) {
        const v = sparkVel[i]; v.y -= 4 * dt;
        sparkPos[i * 3] += v.x * dt; sparkPos[i * 3 + 1] += v.y * dt; sparkPos[i * 3 + 2] += v.z * dt;
      }
      sparkGeo.attributes.position.needsUpdate = true;
      if (zapT <= 0) { bolt.visible = false; burst.visible = false; }
    }
    // the sockets burn in one by one
    for (const s of sockets) {
      if (s.k > 0) s.k = Math.min(1, s.k + dt * 2);
      s.m.emissiveIntensity = s.k * (1.6 + 0.3 * Math.sin(t * 3));
      s.s.material.opacity = s.k * 0.8;
    }
  }

  return { group, tick, zap, reset, steps: STEPS,
    get solved() { return solved; }, get step() { return step; }, get galaxyUp() { return reveal.radius.value < 1e4; },
    get target() { return started && !solved ? chain[step] : -1; },   // (the one to find, -1 when none: for the multiplayer version)
    where: i => orbs[i] ? orbs[i].world.clone() : null };
}
// >>>>> END OF FILE: Studio/rooms/mansion/starroom.js (file 4 of 5, 714 lines) <<<<<