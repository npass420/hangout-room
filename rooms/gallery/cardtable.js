// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/gallery/cardtable.js <<<<<
// The gallery's card table, from the user's Kindroid picture (the scalloped one): a round gothic table for four in
// deep oxblood lacquered wood, its grain worked out here in code (fine, straight and calm, no pictures), no gold metal.
// VERSION 4 (Dec 18: rebuilt to match the picture; a flat inlay, the stones flush, his crystal plate set in the middle)
//   the top        twelve sharp points round the edge with shallow curves cut between them, a carved rosette on every
//                  point; a raised molding round the field; inside it one flat glossy inlay under the lacquer (VERSION 3,
//                  Nate: "an extravagant flat one", no gold): a glowing ruby core, a lotus of faceted ruby petals in three
//                  layers, ruby rays round the core, little ruby diamonds between the petals, and a ring of round
//                  rubies at the edge, every stone set flush in dark carved oxblood wood.
//   the apron      a deep band under the top following its points, molded top and bottom, a carved rosette on every
//                  point and a smaller one in the middle of every curve.
//   the stand      a big fluted urn on a turned neck, a stepped round plinth, and four chunky carved scroll feet, each
//                  curling up at the toe and rolling into a volute where it meets the plinth.
//   makeCardTable()   gives back { group, materials, HEIGHT, SEATS, R }: the group stands on y = 0, centered;
//     HEIGHT: the top's height; SEATS: the four places (+z, +x, -z, -x), each a direction out from the middle;
//     R: the top's radius (at its points)
//   woodMat(mode), rubyMat(bright, hot), gemGeo(marquise, n, fullness), gemOutline(...)   (cardchair.js uses them)
//   build()           the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { softEnv } from '../../shared/pieceenv.js';

const H = 0.76;            // the top's height (meters)
const R = 0.74;            // the top's outer radius, at its points
const RIN = 0.685;         // the top's radius at the deepest part of each curve between the points
const SC = 12;             // points round the edge
const RF = 0.505;          // the ruby field's radius
const BAND = [0.512, 0.585];   // the carved band (inner, outer radius)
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

const CORE_R = 0.31;   // the crystal plate set into the middle (Nate's Kindroid honeycomb ruby plate, textures/cardtable_core*.jpg)

// ---------- the wood: deep oxblood lacquer. The grain is fine, straight and calm, running along x (mode 0), along z
//            (mode 1) or up (mode 2) ----------
export function woodMat(mode) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared);
    sh.vertexShader = 'varying vec3 vWd;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vWd = position;');
    sh.fragmentShader = 'varying vec3 vWd; uniform float uTime;\n' + NOISE + '\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        vec3 p = vWd;
        ${mode === 0 ? 'float along = p.x; vec2 ac = p.yz;' : mode === 1 ? 'float along = p.z; vec2 ac = p.yx;' : 'float along = p.y; vec2 ac = p.xz;'}
        float wob = snoise(vec3(along * 0.6, ac * 2.0)) * 0.035;           // (the grain wanders a little, never in rings)
        float u = ac.x + ac.y * 0.37 + wob;
        float fine = 0.5 + 0.5 * sin(u * 900.0 + snoise(vec3(along * 4.0, ac * 40.0)) * 2.0);
        float lines = smoothstep(0.82, 1.0, fine) * (1.0 - smoothstep(0.4, 1.5, fwidth(u) * 900.0 / 6.2831853));   // (thin dark lines of grain, fading out where they'd shimmer)
        float figure = 0.5 + 0.5 * snoise(vec3(along * 1.6, u * 18.0, 0.3));   // (soft broad flame in the wood)
        float pores = snoise(vec3(along * 60.0, u * 600.0, 1.7));
        vec3 dark = vec3(0.07, 0.013, 0.011), mid = vec3(0.2, 0.034, 0.026), warm = vec3(0.31, 0.068, 0.042);   // (oxblood: red with brown in it)
        vec3 col = mix(mid, warm, smoothstep(0.45, 0.95, figure) * 0.7);
        col = mix(col, dark, lines * 0.45 + (1.0 - figure) * 0.18);
        col *= 0.93 + 0.07 * pores;
        diffuseColor.rgb = col;
      }`)
      ;
  };
  m.customProgramCacheKey = () => 'cardWood3' + mode;
  return m;
}

// ---------- the rubies: polished, red fire deep inside, fine sparkles drifting in them. hot: a pink-white heart (the
//            big middle one) ----------
export function rubyMat(bright = 1, hot = false) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x6a050b, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });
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
        float breath = 0.88 + 0.12 * sin(uTime * (0.8 + vJs * 0.6) + vJs * 40.0);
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
        vec3 c = vec3(0.0, 0.25, 0.0);
        float t = max(dot(c - vJo, rd), 0.0);
        float d = length(vJo + rd * t - c);
        float core = exp(-d * d / 0.3);
        float face = pow(abs(dot(normal, normalize(vViewPosition))), 2.0);
        float facet = pow(1.0 - face, 3.0);   // (the slanted facets catch deeper red, the table face glows)
        totalEmissiveRadiance += vec3(1.0, 0.03, 0.06) * (0.05 + face * 0.22 + facet * 0.25 + core * 0.75) * breath * ${bright.toFixed(2)};
        ${hot ? `totalEmissiveRadiance += vec3(1.0, 0.45, 0.62) * pow(core, 3.0) * 1.6 * breath;` : ''}
        totalEmissiveRadiance += vec3(1.0, 0.5, 0.55) * min(gl, 1.5) * 0.6 * ${bright.toFixed(2)};
      }`);
  };
  m.customProgramCacheKey = () => 'cardRuby2' + bright + hot;
  return m;
}

// ---------- the inlay: everything inside the band, painted once onto a canvas (the stones, their facets and the dark
//            wood seams between them), lying flat under a glassy lacquer coat. Three pictures: the colors, the glow
//            (only the stones shine) and the bumps (the seams sit a hair lower, under the flat clear coat) ----------
const INLAY_R = BAND[1];   // (the inlay's radius: the whole round field, band included)
function paintInlay(S) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const [cc, g] = mk(), [gc, gg] = mk(), [bc, bg] = mk();
  const C = S / 2, K = C / INLAY_R;                  // (meters to pixels)
  const pol = (r, a) => [C + Math.cos(a) * r * K, C + Math.sin(a) * r * K];
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // the dark carved wood under everything
  g.fillStyle = '#26060a'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 2600; i++) {   // (fine grain flecks so the seams aren't flat paint)
    g.fillStyle = `rgba(${70 + rnd() * 40},${8 + rnd() * 8},${8 + rnd() * 6},${0.08 + rnd() * 0.1})`;
    const x = rnd() * S, y = rnd() * S; g.fillRect(x, y, 2 + rnd() * 30, 1 + rnd() * 2);
  }
  gg.fillStyle = '#000'; gg.fillRect(0, 0, S, S);
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, S, S);
  // one stone: a closed path, filled as faceted ruby; its seam drawn round it in dark wood with a fine warm edge
  function stone(path, cx, cy, axis, len, hot = 0) {
    const tone = 0.85 + rnd() * 0.3;
    for (const [ctx, glow] of [[g, false], [gg, true]]) {
      ctx.save(); path(ctx); ctx.clip();
      const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, len);
      const core = glow ? `rgba(255,${40 + hot * 140},${70 + hot * 130},1)` : `rgb(${235 + hot * 20},${30 + hot * 140},${55 + hot * 120})`;
      gr.addColorStop(0, core);
      gr.addColorStop(0.4, glow ? `rgba(${Math.round(220 * tone)},14,34,1)` : `rgb(${Math.round(190 * tone)},10,30)`);
      gr.addColorStop(1, glow ? 'rgba(70,0,10,1)' : 'rgb(70,2,12)');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, S, S);
      // facets: a light half and a dark half split along the stone's axis, and fine cuts fanning from its base
      ctx.translate(cx, cy); ctx.rotate(axis);
      ctx.fillStyle = glow ? 'rgba(0,0,0,0.28)' : 'rgba(40,0,8,0.32)'; ctx.fillRect(-len * 2, 0, len * 4, len * 2);
      ctx.fillStyle = 'rgba(255,120,140,0.1)'; ctx.fillRect(-len * 2, -len * 2, len * 4, len * 2);
      ctx.strokeStyle = glow ? 'rgba(255,120,150,0.25)' : 'rgba(255,150,170,0.22)'; ctx.lineWidth = Math.max(1, S / 1400);
      for (let k = -3; k <= 3; k++) { ctx.beginPath(); ctx.moveTo(-len * 0.9, 0); ctx.lineTo(len * 1.2, k * len * 0.22); ctx.stroke(); }
      if (!glow) {   // a soft sheen near the tip, like light deep in the stone
        const sh = ctx.createRadialGradient(len * 0.35, -len * 0.12, 0, len * 0.35, -len * 0.12, len * 0.45);
        sh.addColorStop(0, 'rgba(255,190,205,0.35)'); sh.addColorStop(1, 'rgba(255,220,230,0)');
        ctx.fillStyle = sh; ctx.fillRect(-len * 2, -len * 2, len * 4, len * 4);
      }
      ctx.restore();
    }
    // the seam: dark wood round the stone, a fine warm red edge where the stone meets the wood
    g.save(); path(g); g.lineJoin = 'round';
    g.strokeStyle = '#140204'; g.lineWidth = S / 230; g.stroke();
    g.strokeStyle = 'rgba(190,40,40,0.55)'; g.lineWidth = S / 900; g.stroke(); g.restore();
    gg.save(); path(gg); gg.strokeStyle = '#000'; gg.lineWidth = S / 230; gg.stroke(); gg.restore();
    bg.save(); path(bg); bg.strokeStyle = '#3c3c3c'; bg.lineWidth = S / 230; bg.lineJoin = 'round'; bg.stroke(); bg.restore();
  }
  // a petal: pointed tip outward, a rounded base, from radius r0 to r1 at angle a, w wide (meters)
  const petal = (r0, r1, a, w) => ctx => {
    const L = (r1 - r0) * K, W = w * K / 2, [cx, cy] = pol((r0 + r1) / 2, a);
    ctx.beginPath(); ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    ctx.moveTo(-L / 2, 0);
    ctx.bezierCurveTo(-L / 2, -W * 1.15, L * 0.05, -W * 1.05, L / 2, 0);
    ctx.bezierCurveTo(L * 0.05, W * 1.05, -L / 2, W * 1.15, -L / 2, 0);
    ctx.restore(); ctx.closePath();
  };
  const diamond = (r, a, l, w) => ctx => {
    const [cx, cy] = pol(r, a), L = l * K / 2, W = w * K / 2;
    ctx.beginPath(); ctx.save(); ctx.translate(cx, cy); ctx.rotate(a);
    ctx.moveTo(-L, 0); ctx.lineTo(0, -W); ctx.lineTo(L, 0); ctx.lineTo(0, W); ctx.restore(); ctx.closePath();
  };
  const round = (r, a, rad) => ctx => { const [cx, cy] = pol(r, a); ctx.beginPath(); ctx.arc(cx, cy, rad * K, 0, Math.PI * 2); ctx.closePath(); };
  // the outer ring of round rubies, in the band
  const RR = (BAND[0] + BAND[1]) / 2, NR = 40;
  for (let i = 0; i < NR; i++) { const a = i / NR * Math.PI * 2, [cx, cy] = pol(RR, a); stone(round(RR, a, 0.021), cx, cy, a, 0.024 * K); }
  // a thin carved line each side of the band
  for (const r of [BAND[0] - 0.003, BAND[1] - 0.004]) { g.beginPath(); g.arc(C, C, r * K, 0, Math.PI * 2); g.strokeStyle = 'rgba(120,20,22,0.8)'; g.lineWidth = S / 700; g.stroke(); }
  // the lotus, outer layer first so each inner layer lies over the one behind it
  const LAYERS = [[0.315, 0.49, 20, 0.105, 0.5]];   // (one ring of petals round the crystal plate)
  for (const [r0, r1, n, w, off] of LAYERS) {
    for (let i = 0; i < n; i++) { const a = (i + off) / n * Math.PI * 2, [cx, cy] = pol(r0 + (r1 - r0) * 0.3, a); stone(petal(r0, r1, a, w), cx, cy, a, (r1 - r0) * K * 0.7); }
  }
  for (let i = 0; i < 20; i++) {   // little diamonds between the outer petals' tips
    const a = (i) / 20 * Math.PI * 2, [cx, cy] = pol(0.475, a); stone(diamond(0.475, a, 0.05, 0.026), cx, cy, a, 0.02 * K);
  }
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return { map: tex(cc, true), glow: tex(gc, true), bump: tex(bc, false) };
}
function plateMat() {   // (his plate: its colors, each stone's own glow from how bright it is, and the seams' depth)
  const L = new THREE.TextureLoader(), at = f => new URL('textures/' + f, import.meta.url).href;
  const map = L.load(at('cardtable_core.jpg')), glow = L.load(at('cardtable_core_glow.jpg')), bump = L.load(at('cardtable_core_bump.jpg'));
  map.colorSpace = glow.colorSpace = THREE.SRGBColorSpace; map.anisotropy = glow.anisotropy = 8;
  return new THREE.MeshPhysicalMaterial({ map, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 0.9, bumpMap: bump, bumpScale: 2.5,
    roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.1 });
}
function inlayMat() {
  const S = Math.min(2048, (typeof window !== 'undefined' && Math.min(window.innerWidth, window.innerHeight) < 600) ? 1024 : 2048);
  const t = paintInlay(S);
  return new THREE.MeshPhysicalMaterial({ map: t.map, emissiveMap: t.glow, emissive: 0xffffff, emissiveIntensity: 0.55,
    bumpMap: t.bump, bumpScale: 1.2, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.1 });
}

// ---------- shapes ----------
// the edge: a sharp point every 30 degrees (at a = 0, 30, ...), a shallow curve scooped out between them
function edgeR(a, k = 1) {
  const s = Math.abs(Math.sin(a * SC / 2));                 // (0 at a point, 1 halfway between)
  return (RIN + (R - RIN) * Math.pow(1 - s, 1.7)) * k;
}
function edgeShape(k = 1, grow = 0) {
  const s = new THREE.Shape(), N = 720;
  for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = edgeR(a, k) + grow; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(r, 0); }
  return s;
}
function slab(shape, thick, bevel, segs = 3, curve = 24) {   // (an outline made thick, edges rounded, lying flat, from y = 0 up)
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(thick - bevel * 2, 0.0001), bevelEnabled: true, bevelThickness: bevel,
    bevelSize: bevel, bevelSegments: segs, curveSegments: curve });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
  return g;
}
const circle = (r, hole) => { const s = new THREE.Shape().absarc(0, 0, r, 0, Math.PI * 2, false); if (hole) s.holes.push(new THREE.Path().absarc(0, 0, hole, 0, Math.PI * 2, true)); return s; };
const lathe = (pts, n = 128) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
function ring(r, y, t, mat) { const g = new THREE.TorusGeometry(r, t, 12, 220); g.rotateX(Math.PI / 2); g.translate(0, y, 0); return new THREE.Mesh(g, mat); }

// ---------- a cut gem: a petal or marquise outline (fullness: how round its sides are, 0.85 = slim marquise,
//            0.5 = a full petal), a flat girdle, crown facets up to a flat table; or round. Spans -1..1 across, 0..1 up ----------
function outlinePt(t, sgn, marquise, fullness) { return marquise ? sgn * Math.pow(Math.max(1 - t * t, 0), fullness) : sgn * Math.sqrt(Math.max(1 - t * t, 0)); }
export function gemGeo(marquise = true, n = 20, fullness = 0.85) {
  const out = i => { const a = i / n * Math.PI * 2, t = Math.cos(a); return [t, outlinePt(t, Math.sign(Math.sin(a)), marquise, fullness)]; };
  const pos = [], tri = (a, b, c) => pos.push(...a, ...b, ...c);
  const ringPts = (k, y, off = 0) => Array.from({ length: n }, (_, i) => { const [x, z] = out(i + off); return [x * k, y, z * k]; });
  const g0 = ringPts(1, 0), g1 = ringPts(1, 0.22), mid = ringPts(0.8, 0.62, 0.5), top = ringPts(0.5, 1), c = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    tri(g0[i], g0[j], g1[j]); tri(g0[i], g1[j], g1[i]);
    tri(g1[i], g1[j], mid[i]);
    tri(mid[i], g1[j], mid[j]); tri(mid[i], mid[j], top[j]); tri(mid[i], top[j], top[i]);
    tri(top[i], top[j], c);
  }
  for (let i = 0; i < pos.length; i += 9) {   // (each face turned outward)
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = pos.slice(i, i + 9);
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (nx * (ax + bx + cx) + ny * (ay + by + cy - 1) + nz * (az + bz + cz) < 0) for (let k = 0; k < 3; k++) { const t = pos[i + 3 + k]; pos[i + 3 + k] = pos[i + 6 + k]; pos[i + 6 + k] = t; }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
export function gemOutline(len, wid, grow = 0, marquise = true, fullness = 0.85) {   // (the gem's outline, flat, for its setting)
  const s = new THREE.Shape(), n = 64;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, t = Math.cos(a);
    const z = outlinePt(t, Math.sign(Math.sin(a)), marquise, fullness);
    const x = t * (len / 2 + grow), y = z * (wid / 2 + grow); if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  return s;
}

// a carved rosette: petals round a domed button, lying in the xz plane (turn it to stand on a face)
function rosette(r, mat, petals = 8) {
  const ro = new THREE.Group();
  const petal = new THREE.SphereGeometry(1, 14, 10);
  for (let k = 0; k < petals; k++) {
    const pa = k / petals * Math.PI * 2, m = new THREE.Mesh(petal, mat);
    m.scale.set(r * 0.55, r * 0.22, r * 0.3); m.position.set(Math.cos(pa) * r * 0.55, 0, Math.sin(pa) * r * 0.55); m.rotation.y = -pa; ro.add(m);
  }
  const mid = new THREE.Mesh(new THREE.SphereGeometry(r * 0.38, 16, 10), mat); mid.scale.y = 0.75; ro.add(mid);
  return ro;
}

export function makeCardTable() {
  const group = new THREE.Group(), materials = [];
  const woodX = woodMat(0), woodZ = woodMat(1), woodUp = woodMat(2);
  materials.push(woodX, woodZ, woodUp);
  const add = (g, m, y = 0) => { const o = new THREE.Mesh(g, m); o.position.y = y; group.add(o); return o; };
  const T = 0.055;   // the top's thickness

  // ---------- the top ----------
  const frame = edgeShape(); frame.holes.push(new THREE.Path().absarc(0, 0, BAND[1], 0, Math.PI * 2, true));
  add(slab(frame, T, 0.018, 5, 160), woodX, H - T);                                          // the pointed frame
  const inlay = inlayMat(); materials.push(inlay);
  { const g = new THREE.RingGeometry(CORE_R, INLAY_R + 0.002, 240, 1); g.rotateX(-Math.PI / 2);   // the flat inlay, flush with the frame's top
    const uv = g.attributes.uv, R2 = INLAY_R + 0.002, k = R2 / INLAY_R;   // (its picture runs out to INLAY_R)
    for (let i = 0; i < uv.count; i++) { uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * k); uv.setY(i, 1 - (0.5 + (uv.getY(i) - 0.5) * k)); }
    add(g, inlay, H - 0.0005); }
  // the crystal plate: a round recess cut into the wood, the plate seated in it flush, a thin dark seam round the cut
  const plate = plateMat(); materials.push(plate);
  { const g = new THREE.CircleGeometry(CORE_R, 240); g.rotateX(-Math.PI / 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
    add(g, plate, H - 0.0005); }
  { const seam = new THREE.MeshPhysicalMaterial({ color: 0x0c0203, roughness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 }); materials.push(seam);
    const g = new THREE.RingGeometry(CORE_R - 0.0015, CORE_R + 0.004, 240, 1); g.rotateX(-Math.PI / 2); add(g, seam, H - 0.0003); }
  add(slab(circle(INLAY_R + 0.002), T - 0.002, 0.001, 1, 160), woodX, H - T);              // (the wood under it)
  group.add(ring(INLAY_R + 0.006, H + 0.002, 0.008, woodX));                                // a low molding round the inlay
  for (let i = 0; i < SC; i++) {   // a carved rosette on every point of the top
    const a = i / SC * Math.PI * 2, r = R - 0.06, ro = rosette(0.022, woodX, 6);
    ro.position.set(Math.cos(a) * r, H + 0.003, Math.sin(a) * r); ro.rotation.y = -a; group.add(ro);
  }

  // ---------- the apron: a deep band under the top following its points, molded top and bottom ----------
  const AH = 0.1, AT = H - T - AH;
  const apron = edgeShape(0.94); apron.holes.push(new THREE.Path().absarc(0, 0, RIN * 0.86, 0, Math.PI * 2, true));
  add(slab(apron, AH, 0.008, 2, 160), woodZ, AT);
  for (const [k, y, t] of [[0.965, AT + AH - 0.016, 0.02], [0.955, AT - 0.004, 0.018]]) {   // the moldings
    const s = edgeShape(k); s.holes.push(new THREE.Path().absarc(0, 0, RIN * 0.86, 0, Math.PI * 2, true));
    add(slab(s, t, 0.007, 3, 160), woodX, y);
  }
  for (let i = 0; i < SC * 2; i++) {   // a rosette on every point of the apron, a smaller one in the middle of every curve
    const a = i / (SC * 2) * Math.PI * 2, onPoint = i % 2 === 0, r = edgeR(a, 0.94) + 0.004;
    const ro = rosette(onPoint ? 0.026 : 0.017, woodX, onPoint ? 8 : 6);
    ro.rotation.set(Math.PI / 2, 0, 0);                     // (standing up, facing out)
    const holder = new THREE.Group(); holder.rotation.y = -a + Math.PI / 2; holder.add(ro); ro.position.set(0, AT + AH / 2, r);
    group.add(holder);
  }

  // ---------- the stand: a big fluted urn on a turned neck, a stepped plinth, four chunky scroll feet ----------
  const urn = lathe([[0, 0.17], [0.2, 0.17], [0.215, 0.19], [0.17, 0.22], [0.13, 0.255], [0.17, 0.3], [0.235, 0.36], [0.255, 0.42], [0.235, 0.48],
    [0.17, 0.535], [0.105, 0.565], [0.085, 0.6], [0.085, AT - 0.07], [0.11, AT - 0.05], [0.16, AT - 0.025], [0.2, AT], [0, AT]], 160);
  { const p = urn.attributes.position;   // (deep flutes round the urn's belly)
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.29 || y > 0.53) continue;
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - 0.09 * Math.pow(Math.abs(Math.sin(a * 9)), 0.6) * Math.sin(Math.PI * (y - 0.29) / 0.24);
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    urn.computeVertexNormals(); }
  add(urn, woodUp);
  for (const [r, y, t] of [[0.215, 0.185, 0.01], [0.135, 0.255, 0.012], [0.09, 0.595, 0.012], [0.09, AT - 0.075, 0.012]]) group.add(ring(r, y, t, woodX));
  add(lathe([[0, 0.12], [0.3, 0.12], [0.315, 0.14], [0.29, 0.16], [0.24, 0.17], [0.225, 0.18], [0, 0.18]]), woodX);   // the stepped plinth

  // a scroll foot, side on (out along x): a thick swept leg rising into a volute at the plinth, curling up at the toe
  // a scroll foot, side on (out along x): low and chunky, sweeping down from under the plinth and curling up at the toe
  const scroll = new THREE.Shape();
  scroll.moveTo(0.1, 0.205);
  scroll.bezierCurveTo(0.22, 0.212, 0.3, 0.165, 0.36, 0.1);
  scroll.bezierCurveTo(0.4, 0.05, 0.44, 0.018, 0.5, 0.018);
  scroll.bezierCurveTo(0.565, 0.018, 0.59, 0.07, 0.565, 0.105);
  scroll.bezierCurveTo(0.545, 0.135, 0.5, 0.128, 0.497, 0.098);
  scroll.bezierCurveTo(0.495, 0.08, 0.512, 0.072, 0.526, 0.082);
  scroll.bezierCurveTo(0.49, 0.055, 0.45, 0.072, 0.415, 0.11);
  scroll.bezierCurveTo(0.36, 0.16, 0.27, 0.14, 0.19, 0.105);
  scroll.lineTo(0.1, 0.1);
  scroll.closePath();
  const FW = 0.12;
  const footGeo = new THREE.ExtrudeGeometry(scroll, { depth: FW, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.022, bevelSegments: 6, curveSegments: 48 });
  footGeo.translate(0, 0, -FW / 2);
  { const p = footGeo.attributes.position;   // (narrowing toward the toe)
    for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, p.getZ(i) * (1 - 0.35 * Math.max(0, (x - 0.2) / 0.38))); }
    footGeo.computeVertexNormals(); }
  for (let k = 0; k < 4; k++) {
    const holder = new THREE.Group(); holder.rotation.y = k * Math.PI / 2 + Math.PI / 4; group.add(holder);
    const f = new THREE.Mesh(footGeo, woodX); holder.add(f);
    for (const sz of [-1, 1]) {   // the toe's rolled ends, on both faces
      const t = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.011, 10, 32), woodX); t.position.set(0.531, 0.076, sz * (FW / 2 * 0.67 + 0.03)); holder.add(t);
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.018, 14, 10), woodX); b.position.set(0.531, 0.076, sz * (FW / 2 * 0.67 + 0.03)); b.scale.z = 0.6; holder.add(b);
    }
    const leaf = rosette(0.032, woodX, 7); leaf.rotation.set(0, 0, -0.75); leaf.position.set(0.36, 0.135, 0); holder.add(leaf);   // (a carved leaf on its back)
  }

  // ---------- kept alive: the rubies' breathing, and the soft reflections set once ----------
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false; group.add(ticker);
  const clock = new THREE.Clock();
  let envSet = false;
  ticker.onBeforeRender = renderer => {
    shared.uTime.value = clock.getElapsedTime();
    const br = 0.9 + 0.1 * Math.sin(shared.uTime.value * 0.9);   // (the stones breathe softly)
    inlay.emissiveIntensity = 0.55 * br; plate.emissiveIntensity = 0.9 * br;
    if (!envSet) { envSet = true; const e = softEnv(renderer); for (const m of materials) { m.envMap = e; m.needsUpdate = true; } }
  };
  group.traverse(o => { o.userData.cardTable = true; });
  const SEATS = [0, Math.PI / 2, Math.PI, -Math.PI / 2].map(a => new THREE.Vector3(Math.sin(a), 0, Math.cos(a)));
  return { group, materials, HEIGHT: H, SEATS, R };
}
export function build() { return makeCardTable().group; }
// >>>>> END OF FILE: Haven/rooms/gallery/cardtable.js <<<<<
