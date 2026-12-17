// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/gallery/cardtable.js <<<<<
// The gallery's card table, from the user's Kindroid picture (the scalloped one): a round gothic table for four in
// deep red lacquered wood (its grain worked out here in code, no pictures), no gold anywhere.
//   the top        a scalloped round edge, twelve shallow scallops with a carved rosette at every point; inside it a
//                  carved wooden band of fine rings, then the ruby mandala: one big glowing ruby in the middle, a ring
//                  of twelve long marquise rubies pointing out from it, and an outer ring of sixteen smaller ones, each
//                  ruby in its own raised wooden setting, their red light spilling softly onto the wood round them.
//   the apron      a scalloped band under the top, following its edge.
//   the stand      a fat fluted urn on a turned neck, on a round plinth, on four big carved scroll feet.
//   makeCardTable()   gives back { group, materials, HEIGHT, SEATS, R }: the group stands on y = 0, centered;
//     HEIGHT: the top's height; SEATS: the four places (+z, +x, -z, -x), each a direction out from the middle;
//     R: the top's radius
//   woodMat(mode), rubyMat()   (the chairs use them too: cardchair.js)
//   build()           the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { softEnv } from '../../shared/pieceenv.js';

const H = 0.76;            // the top's height (meters)
const R = 0.74;            // the top's outer radius (at its scallop points)
const RF = 0.5;            // the ruby field's radius
const SC = 12;             // scallops round the edge
export const shared = { uTime: { value: 0 } };

export const NOISE = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}`;

// the rubies of the mandala: [radius out from the middle, how many, length, width] (the middle one apart)
const RINGS = [[0.255, 12, 0.13, 0.05], [0.415, 16, 0.085, 0.036]];

// ---------- the wood: deep red lacquer; the grain runs along x (0), round the middle (1) or up (2);
//            glow: the rubies' red light on the wood round them ----------
export function woodMat(mode, glow = false) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.12, envMapIntensity: 0.9 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = 'varying vec3 vWd; varying vec3 vWl;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vWd = position; vWl = position;');
    sh.fragmentShader = 'varying vec3 vWd; varying vec3 vWl; uniform float uTime;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 p = vWd;
        ${mode === 0 ? 'float along = p.x; vec2 ac = p.yz;' : mode === 1 ? 'float along = p.x * 0.8 + p.z * 0.6; vec2 ac = vec2(length(p.xz), p.y);' : 'float along = p.y; vec2 ac = p.xz;'}
        float w = snoise(vec3(along * 0.8, ac * 3.0)) * 0.7 + snoise(vec3(along * 2.5, ac * 9.0)) * 0.25;
        float grain = 0.5 + 0.5 * sin((ac.x * 1.0 + ac.y * 0.55) * 140.0 + w * 11.0);
        float figure = 0.5 + 0.5 * snoise(vec3(along * 1.2, ac * 22.0));
        float pores = snoise(vec3(along * 3.0, ac * 420.0));
        vec3 dark = vec3(0.075, 0.008, 0.007), mid = vec3(0.27, 0.03, 0.022), warm = vec3(0.42, 0.06, 0.035);
        vec3 col = mix(dark, mid, 0.35 + 0.65 * pow(grain, 1.4) * (0.6 + 0.4 * figure));
        col = mix(col, warm, smoothstep(0.6, 0.95, figure) * grain * 0.55);
        col *= 0.85 + 0.15 * pores;
        diffuseColor.rgb = col;
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      ${glow ? `{   // (the nearest ruby's light: the middle one, then each ring's nearest)
        vec2 q = vWl.xz; float r = length(q), a = atan(q.y, q.x);
        float L = exp(-pow(max(r - 0.1, 0.0) / 0.07, 2.0)) * 1.2;
        ${RINGS.map(([rr, n, len, wid], i) => `{ float s = 6.2831853 / ${n.toFixed(1)}; float an = (floor(a / s + 0.5)) * s${i ? ' + s * 0.5' : ''};
          vec2 c = vec2(cos(an), sin(an)) * ${rr.toFixed(3)}; vec2 d = q - c; vec2 dir = vec2(cos(an), sin(an));
          float u = dot(d, dir), v = dot(d, vec2(-dir.y, dir.x));
          float e = length(vec2(u / ${(len * 0.5).toFixed(3)}, v / ${(wid * 0.5).toFixed(3)}));
          L += exp(-pow(max(e - 1.0, 0.0) * 1.3, 2.0)) * 0.55; }`).join('\n')}
        float breath = 0.85 + 0.15 * sin(uTime * 0.9);
        totalEmissiveRadiance += vec3(1.0, 0.05, 0.06) * L * 0.28 * breath * step(r, ${(RF + 0.01).toFixed(3)});
      }` : ''}`);
  };
  m.customProgramCacheKey = () => 'cardWood' + mode + glow;
  return m;
}

// ---------- the rubies: polished, red fire deep inside, fine sparkles drifting in them ----------
export function rubyMat(bright = 1) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x5a0408, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = 'varying vec3 vJo; varying vec3 vJc; varying float vJs;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        mat4 jm = modelMatrix * instanceMatrix;
      #else
        mat4 jm = modelMatrix;
      #endif
      vJo = position; vJc = (inverse(jm) * vec4(cameraPosition, 1.0)).xyz; vJs = fract(sin(dot(jm[3].xz, vec2(12.9898, 78.233))) * 43758.5453);`);
    sh.fragmentShader = `uniform float uTime; varying vec3 vJo; varying vec3 vJc; varying float vJs;
      float jh(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 rd = normalize(vJo - vJc);
        float breath = 0.85 + 0.15 * sin(uTime * (0.8 + vJs * 0.6) + vJs * 40.0);
        float gl = 0.0;
        for (int i = 0; i < 6; i++) {
          vec3 p = vJo + rd * (0.05 + float(i) * 0.1);
          float inside = step(length(p), 0.97);
          vec3 q = p / 0.12 + vJs * 31.0, id = floor(q), f = fract(q) - 0.5;
          float h = jh(id + 17.0);
          vec3 o = (vec3(jh(id + 1.3), jh(id + 2.7), jh(id + 5.1)) - 0.5) * 0.6;
          float s = step(0.78, h) * smoothstep(0.22, 0.02, length(f - o));
          float tw = 0.4 + 0.6 * pow(0.5 + 0.5 * sin(uTime * (1.2 + h * 2.0) + h * 70.0), 2.0);
          gl += s * tw * inside * (1.0 - float(i) * 0.12);
        }
        vec3 c = vec3(0.0, 0.3, 0.0);
        float t = max(dot(c - vJo, rd), 0.0);
        float d = length(vJo + rd * t - c);
        float core = exp(-d * d / 0.25);
        float face = pow(abs(dot(normal, normalize(vViewPosition))), 2.0);
        totalEmissiveRadiance += vec3(1.0, 0.05, 0.08) * (0.06 + face * 0.2 + core * 0.55) * breath * ${bright.toFixed(2)};
        totalEmissiveRadiance += vec3(1.0, 0.5, 0.55) * min(gl, 1.5) * 0.6 * ${bright.toFixed(2)};
      }`);
  };
  m.customProgramCacheKey = () => 'cardRuby' + bright;
  return m;
}

// ---------- shapes ----------
function scallopR(a) { return R * (0.955 + 0.045 * Math.pow(Math.abs(Math.sin(a * SC / 2)), 0.5)); }   // (round lobes, a notch at a = 0, 30°, ...)
function scallopShape(k = 1) {
  const s = new THREE.Shape(), N = 360;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = scallopR(a) * k; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); }
  return s;
}
function slab(shape, thick, bevel, segs = 3, curve = 24) {   // (an outline made thick, edges rounded, lying flat, from y = 0 up)
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thick - bevel * 2, 0.0001), bevelEnabled: true, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: segs, curveSegments: curve });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  return g;
}
const lathe = (pts, n = 96) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
function ring(r, y, t, mat) { const g = new THREE.TorusGeometry(r, t, 10, 160); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return new THREE.Mesh(g, mat); }

// ---------- a cut gem: a pointed marquise (or round) outline, a flat girdle, angled crown facets up to a flat table;
//            spans -1..1 across, 0..1 up (scaled to size where it's used) ----------
export function gemGeo(marquise = true, n = 20) {
  const out = i => { const a = i / n * Math.PI * 2;
    if (!marquise) return [Math.cos(a), Math.sin(a)];
    const t = Math.cos(a); return [t, Math.sign(Math.sin(a)) * Math.pow(1 - t * t, 0.85)]; };
  const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c);
  const ring = (k, y, off = 0) => Array.from({ length: n }, (_, i) => { const [x, z] = out(i + off); return [x * k, y, z * k]; });
  const g0 = ring(1, 0), g1 = ring(1, 0.22), mid = ring(0.8, 0.62, 0.5), top = ring(0.5, 1), c = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri(g0[i], g0[j], g1[j]); tri(g0[i], g1[j], g1[i]);                // the girdle
    tri(g1[i], g1[j], mid[i]);                                         // the lower crown facets
    tri(mid[i], g1[j], mid[j]); tri(mid[i], mid[j], top[j]); tri(mid[i], top[j], top[i]);   // the upper crown facets
    tri(top[i], top[j], c);                                            // the table
  }
  for (let i = 0; i < pos.length; i += 9) {   // (each face turned outward)
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (nx * (ax + bx + cx) + ny * (ay + by + cy - 1) + nz * (az + bz + cz) < 0) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
export function gemOutline(len, wid, grow = 0, marquise = true) {   // (the gem's outline, flat, for its setting)
  const s = new THREE.Shape(), n = 64;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, t = Math.cos(a);
    const z = marquise ? Math.sign(Math.sin(a)) * Math.pow(Math.max(1 - t * t, 0), 0.85) : Math.sin(a);
    const x = t * (len / 2 + grow), y = z * (wid / 2 + grow); if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  return s;
}

export function makeCardTable() {
  const group = new THREE.Group(), materials = [];
  const woodTop = woodMat(1, true), woodRound = woodMat(1), woodUp = woodMat(2), woodAlong = woodMat(0), ruby = rubyMat(1), bigRuby = rubyMat(0.8);
  materials.push(woodTop, woodRound, woodUp, woodAlong, ruby, bigRuby);
  const add = (g, m, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; group.add(o); return o; };
  const T = 0.05;   // the top's thickness

  // ---------- the top ----------
  const frame = scallopShape(); frame.holes.push(new THREE.Path().absarc(0, 0, RF + 0.07, 0, Math.PI * 2, true));
  add(slab(frame, T, 0.016, 4, 96), woodRound, H - T);                        // the scalloped frame
  add(slab(new THREE.Shape().absarc(0, 0, RF + 0.075, 0, Math.PI * 2, false), T - 0.012, 0.004, 2, 96), woodTop, H - T);   // the field (sunk a little)
  const FY = H - 0.012;                                                       // (the field's top)
  for (const [r, t] of [[RF + 0.06, 0.008], [RF + 0.035, 0.006], [RF + 0.012, 0.008]]) group.add(ring(r, FY + 0.001, t, woodRound));   // the carved band of fine rings
  for (let i = 0; i < SC; i++) {   // a carved rosette at every scallop point
    const a = (i + 0.5) / SC * Math.PI * 2, r = scallopR(a) - 0.05, ro = new THREE.Group();
    ro.position.set(Math.cos(a) * r, H + 0.002, Math.sin(a) * r); group.add(ro);
    for (let k = 0; k < 6; k++) { const pa = k / 6 * Math.PI * 2, petal = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), woodAlong);
      petal.scale.set(0.012, 0.004, 0.006); petal.position.set(Math.cos(pa) * 0.011, 0, Math.sin(pa) * 0.011); petal.rotation.y = -pa; ro.add(petal); }
    const mid = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 8), woodRound); mid.scale.y = 0.7; ro.add(mid);
  }
  // the mandala: the big middle ruby, then the two rings of marquise rubies, each in a raised wooden setting
  add(gemGeo(false, 24).scale(0.098, 0.05, 0.098), bigRuby, FY);
  group.add(ring(0.103, FY + 0.003, 0.009, woodRound));
  const setting = (len, wid) => { const s = gemOutline(len, wid, 0.009); s.holes.push(gemOutline(len, wid, -0.002)); return slab(s, 0.008, 0.003, 2, 48); };
  RINGS.forEach(([rr, n, len, wid], ri) => {
    const gem = new THREE.InstancedMesh(gemGeo(true, 20), ruby, n);
    const set = new THREE.InstancedMesh(setting(len, wid), woodRound, n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < n; i++) {
      const a = (i + (ri ? 0.5 : 0)) / n * Math.PI * 2;
      q.setFromAxisAngle(up, -a);
      m.compose(new THREE.Vector3(Math.cos(a) * rr, FY, Math.sin(a) * rr), q, new THREE.Vector3(len / 2, 0.026, wid / 2)); gem.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(Math.cos(a) * rr, FY - 0.001, Math.sin(a) * rr), q, new THREE.Vector3(1, 1, 1)); set.setMatrixAt(i, m);
    }
    group.add(gem, set);
  });

  // ---------- the apron: a scalloped band under the top ----------
  const apron = scallopShape(0.93); apron.holes.push(new THREE.Path().absarc(0, 0, R * 0.86, 0, Math.PI * 2, true));
  add(slab(apron, 0.1, 0.008, 2, 96), woodRound, H - T - 0.1);
  add(slab((() => { const s = scallopShape(0.95); s.holes.push(new THREE.Path().absarc(0, 0, R * 0.86, 0, Math.PI * 2, true)); return s; })(), 0.016, 0.006, 2, 96), woodRound, H - T - 0.112);

  // ---------- the stand: a fluted urn on a turned neck, a round plinth, four scroll feet ----------
  const TOPN = H - T - 0.1;
  const urn = lathe([[0, 0.16], [0.2, 0.16], [0.21, 0.18], [0.16, 0.21], [0.12, 0.25], [0.15, 0.3], [0.21, 0.36], [0.23, 0.42], [0.21, 0.48],
    [0.15, 0.53], [0.09, 0.56], [0.075, 0.6], [0.085, TOPN - 0.04], [0.12, TOPN - 0.015], [0.14, TOPN], [0, TOPN]], 128);
  { const p = urn.attributes.position;   // (flutes round the urn's belly)
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.29 || y > 0.52) continue;
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.06 * Math.pow(Math.abs(Math.sin(a * 8)), 0.5) * Math.sin(Math.PI * (y - 0.29) / 0.23);
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    urn.computeVertexNormals(); }
  add(urn, woodUp);
  for (const [r, y] of [[0.205, 0.175], [0.13, 0.27], [0.09, 0.57]]) group.add(ring(r, y, 0.008, woodRound));
  add(lathe([[0, 0.1], [0.3, 0.1], [0.31, 0.12], [0.28, 0.15], [0.21, 0.165], [0, 0.165]], 96), woodRound);   // the round plinth
  const scroll = new THREE.Shape();   // a big carved scroll foot, side on (out along x)
  scroll.moveTo(0.06, 0.34); scroll.bezierCurveTo(0.2, 0.32, 0.3, 0.2, 0.37, 0.09);
  scroll.bezierCurveTo(0.41, 0.03, 0.47, -0.005, 0.505, 0.035); scroll.bezierCurveTo(0.53, 0.075, 0.49, 0.105, 0.462, 0.078);
  scroll.bezierCurveTo(0.445, 0.06, 0.455, 0.04, 0.47, 0.048); scroll.bezierCurveTo(0.43, 0.045, 0.38, 0.09, 0.33, 0.12);
  scroll.bezierCurveTo(0.25, 0.165, 0.15, 0.2, 0.06, 0.2); scroll.closePath();
  const footGeo = new THREE.ExtrudeGeometry(scroll, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.016, bevelSegments: 5, curveSegments: 40 });
  footGeo.translate(0, 0, -0.04);
  for (let k = 0; k < 4; k++) {
    const holder = new THREE.Group(); holder.rotation.y = k * Math.PI / 2 + Math.PI / 4; group.add(holder);
    const f = new THREE.Mesh(footGeo, woodAlong); f.position.y = 0.006; holder.add(f);
    const curl = new THREE.Mesh(new THREE.SphereGeometry(0.03, 20, 14), woodRound); curl.position.set(0.485, 0.058, 0); curl.scale.set(0.75, 0.75, 1.5); holder.add(curl);
  }

  // ---------- kept alive: the rubies' breathing, and the soft reflections set once ----------
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false; group.add(ticker);
  const clock = new THREE.Clock();
  let envSet = false;
  ticker.onBeforeRender = renderer => {
    shared.uTime.value = clock.getElapsedTime();
    if (!envSet) { envSet = true; const e = softEnv(renderer); for (const m of materials) { m.envMap = e; m.needsUpdate = true; } }
  };
  group.traverse(o => { o.userData.cardTable = true; });
  const SEATS = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(a => new THREE.Vector3(Math.sin(a), 0, Math.cos(a)));
  return { group, materials, HEIGHT: H, SEATS, R };
}

export function build() { return makeCardTable().group; }
// >>>>> END OF FILE: Haven/rooms/gallery/cardtable.js <<<<<
