// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/chess/chesspieces.js <<<<<
// The chess pieces, from the user's Kindroid statues: carved stone figures with glowing crystal showing through windows
// cut into them. White: glossy ivory stone with fine gold cracks, amber crystal inside. Black: glossy black stone with
// gold flecks and thin gold cracks, amethyst crystal inside. Every piece stands on a stepped square plinth.
//   pawn     a slim spire: a fissure of crystal up its body, a collar, a crown cup with crystal slots, a pointed tip
//            with a crystal slit (the user's spire statue, made a little smaller)
//   bishop   a hooded figure in a long cape, faceless under a pointed crowned hood with a cross on top, both hands on
//            a sword held point down in front of an oval crystal window
//   knight   a horse head on a round cup, its mane a row of carved flames, a crystal showing through each side of its neck
//   rook     a big square tower (bigger than the figures): arched crystal windows in its tapering shaft, ringed bands,
//            a battlemented top with small windows, a cut crystal standing on it
//   queen    a robed figure in a spiked crown, sleeves falling to her sides, a crystal panel down the front of her gown
//   king     an armored figure: horned helm with a dark visor and a cross on top, broad pauldrons, a sword at each side
//            point down, a tall pointed crystal window down his front
//   makePiece(kind, side, cell)   kind: 'pawn' 'rook' 'knight' 'bishop' 'queen' 'king'; side: 'white' or 'black';
//     cell: one board square (meters), the piece is sized to it. Gives back { group, materials }: the group stands
//     on y = 0, centered, facing -z (its front; turn it to face the other side)
//   alive(group, materials)       keeps their light moving and sets their soft reflections (once per scene's root)
//   PIECES, build(id, state)      the Workshop's look at one piece, big; T steps white / black
// How the windows work: the stone's shell is cut away (in the shader) where a window is, and a glowing crystal core
// stands inside the piece, so you look through the cut into the crystal. The cut's edge catches the crystal's light.
// =====================================================================================================================
import * as THREE from 'three';
import { softEnv } from '../../shared/pieceenv.js';

export const KINDS = ['pawn', 'rook', 'knight', 'bishop', 'queen', 'king'];
const Y0 = 0.11;   // the plinth's top (in squares); everything stands on it
const shared = { uTime: { value: 0 } };

// ---------- noise ----------
const NOISE = `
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

// ---------- the windows: where each piece's stone is cut away (in squares, the piece's own space, front at -z) ----------
// Each gives back more than 0 inside a window (about 1 at its middle), less than 0 outside.
const CUT_HELP = `
float ell(vec2 q, vec2 c, vec2 r) { return 1.0 - length((q - c) / r); }
float band(float v, float lo, float hi, float soft) { return min((v - lo) / soft, (hi - v) / soft); }`;
const CUTS = {
  pawn: `float cut(vec3 p) {
    float c = -1.0;
    if (abs(p.z) > 0.025) {   // a crystal fissure up the body, front and back, wavering
      float w = 0.032 + 0.016 * sin((p.y - 0.15) * 15.0 + 1.3) + 0.008 * sin(p.y * 37.0);
      c = max(c, min(1.0 - abs(p.x + 0.01 * sin(p.y * 22.0)) / w, band(p.y, 0.16, 0.4, 0.03)));
    }
    float a = atan(p.x, p.z) / 6.2831853 * 6.0, f = abs(fract(a) - 0.5);   // six slots round the crown cup
    c = max(c, min((0.13 - f) / 0.13, band(p.y, 0.5, 0.58, 0.015)));
    if (abs(p.z) > 0.004) { float w2 = max(0.019 * (1.0 - (p.y - 0.64) / 0.13), 0.001); c = max(c, min(1.0 - abs(p.x) / w2, band(p.y, 0.64, 0.76, 0.02))); }   // the tip's slit
    return c;
  }`,
  bishop: `float cut(vec3 p) { return abs(p.z) > 0.05 ? min(ell(p.xy, vec2(0.0, 0.33), vec2(0.062, 0.15)), 1.0) : -1.0; }`,
  knight: `float cut(vec3 p) { return abs(p.x) > 0.072 ? ell(vec2(p.z, p.y), vec2(0.045, 0.53), vec2(0.07, 0.15)) : -1.0; }`,
  rook: `float cut(vec3 p) {
    if (max(abs(p.x), abs(p.z)) < 0.1) return -1.0;
    float u = abs(abs(p.x) > abs(p.z) ? p.z : p.x), c = -1.0;
    float s = p.y < 0.5 ? 1.0 - abs(u - 0.08) / 0.03 : 1.0 - length(vec2(u - 0.08, p.y - 0.5)) / 0.03;   // two arched windows a side
    c = max(c, min(s, (p.y - 0.25) / 0.03));
    c = max(c, min(1.0 - abs(u - 0.08) / 0.032, band(p.y, 0.79, 0.87, 0.02)));   // two small windows a side up top
    return c;
  }`,
  queen: `float cut(vec3 p) {
    if (abs(p.z) < 0.04) return -1.0;
    float w = 0.04 + (0.6 - p.y) * 0.1;
    return min(1.0 - abs(p.x) / w, band(p.y, 0.17, 0.6 - abs(p.x) * 0.8, 0.03));
  }`,
  king: `float cut(vec3 p) {
    if (abs(p.z) < 0.05) return -1.0;
    return min(1.0 - abs(p.x) / 0.064, band(p.y, 0.19, 0.66 - abs(p.x) * 1.5, 0.03));
  }`,
  none: `float cut(vec3 p) { return -1.0; }`
};

// ---------- the stone: glossy ivory with gold cracks, or glossy black with gold flecks; cut where its windows are ----------
const GLOW = { white: [1.0, 0.48, 0.06], black: [0.6, 0.16, 1.0] };   // (the crystal's light: amber, amethyst)
function stoneMat(side, cell, seed, kind) {
  const white = side === 'white', g = GLOW[side];
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: white ? 0.22 : 0.14, clearcoat: 1, clearcoatRoughness: 0.12,
    envMapIntensity: white ? 0.7 : 1.0, side: kind === 'none' ? THREE.FrontSide : THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared, { uCell: { value: cell }, uSeed: { value: seed } });
    sh.vertexShader = 'uniform float uCell; varying vec3 vMP;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n vMP = position / uCell;');
    sh.fragmentShader = 'uniform vec3 uSeed; uniform float uTime; varying vec3 vMP;\n' + NOISE + CUT_HELP + '\n' + CUTS[kind] + '\n' + sh.fragmentShader
      .replace('void main() {', `void main() {
        float winC = cut(vMP);
        if (winC > 0.0) discard;
        float rimK = smoothstep(-0.22, 0.0, winC);   // (near a window's edge)`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float mGold = 0.0;
        {
          vec3 mp = vMP * vec3(1.6, 0.9, 1.6) + uSeed;
          vec3 q = mp + vec3(snoise(mp * 0.6), snoise(mp * 0.6 + 7.3), snoise(mp * 0.6 + 13.1)) * 0.7;
          float cloud = 0.5 + 0.5 * (snoise(q * 1.3) * 0.6 + snoise(q * 3.0) * 0.3 + snoise(q * 8.0) * 0.1);
          float g1 = abs(snoise(q * 0.9 + 3.1) + snoise(q * 5.0) * 0.07);
          ${white
            ? `mGold = (1.0 - smoothstep(0.006, 0.018, g1)) * smoothstep(0.25, 0.55, cloud);
               vec3 col = mix(vec3(0.9, 0.86, 0.76), vec3(0.8, 0.75, 0.64), smoothstep(0.4, 0.9, cloud) * 0.6);`
            : `mGold = (1.0 - smoothstep(0.005, 0.014, g1)) * smoothstep(0.45, 0.7, cloud);
               float fleck = step(0.985, fract(sin(dot(floor(vMP * 140.0), vec3(12.9898, 78.233, 37.719))) * 43758.5453));
               mGold = max(mGold, fleck * 0.9);
               vec3 col = mix(vec3(0.012, 0.012, 0.016), vec3(0.06, 0.06, 0.075), smoothstep(0.5, 0.95, cloud));`}
          diffuseColor.rgb = mix(col, vec3(0.88, 0.6, 0.22), mGold);
          diffuseColor.rgb *= 1.0 - rimK * 0.35;
          if (!gl_FrontFacing) diffuseColor.rgb *= 0.3;   // (the inside of the shell, seen through a window)
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.32, mGold);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, 1.0, mGold);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 glowC = vec3(${g.map(v => v.toFixed(3)).join(', ')});
          float breath = 0.85 + 0.15 * sin(uTime * 1.2 + uSeed.x);
          totalEmissiveRadiance += glowC * (rimK * rimK * 0.9 + (gl_FrontFacing ? 0.0 : 0.35)) * breath;   // (the crystal's light on the cut edge and inside)
          totalEmissiveRadiance += vec3(1.0, 0.7, 0.3) * mGold * 0.04;
        }`);
  };
  m.customProgramCacheKey = () => 'chessStone' + side + kind;
  return m;
}

// ---------- the crystal: chunks of amber or amethyst, glowing from within, glittering ----------
function crystalMat(side, cell) {
  const g = GLOW[side], white = side === 'white';
  const m = new THREE.MeshPhysicalMaterial({ color: white ? 0x3a1a02 : 0x1a0630, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.8 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, shared, { uCell: { value: cell } });
    sh.vertexShader = 'uniform float uCell; varying vec3 vCP; varying vec3 vCC;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vCP = position / uCell; vCC = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz / uCell;`);
    sh.fragmentShader = `uniform float uTime; varying vec3 vCP; varying vec3 vCC;
      float ch(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      vec2 vor(vec3 p) {   // (nearest chunk: its distance and its id's hash)
        vec3 i = floor(p), f = fract(p); float d = 9.0, id = 0.0;
        for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
          vec3 o = vec3(float(a), float(b), float(c)), r = o + vec3(ch(i + o), ch(i + o + 7.1), ch(i + o + 13.7)) - f;
          float dd = dot(r, r); if (dd < d) { d = dd; id = ch(i + o + 3.3); }
        }
        return vec2(sqrt(d), id);
      }\n` + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 rd = normalize(vCP - vCC);
        vec3 glowC = vec3(${g.map(v => v.toFixed(3)).join(', ')});
        float acc = 0.0, sp = 0.0;
        for (int i = 0; i < 4; i++) {   // (looking down into it: chunks at several depths)
          vec3 q = (vCP + rd * float(i) * 0.03) * 26.0;
          vec2 v = vor(q);
          float k = (0.35 + 0.65 * v.y) * (1.0 - float(i) * 0.18);
          acc += k * (0.7 + 0.3 * smoothstep(0.1, 0.5, v.x));
          float h = ch(floor(q * 3.0) + 9.0), tw = pow(0.5 + 0.5 * sin(uTime * (1.5 + h * 3.0) + h * 60.0), 6.0);
          sp += step(0.93, h) * tw * (1.0 - float(i) * 0.2);
        }
        float breath = 0.88 + 0.12 * sin(uTime * 1.2);
        totalEmissiveRadiance += glowC * acc * 1.15 * breath + mix(glowC, vec3(1.0), 0.5) * sp * 1.2;
      }`);
  };
  m.customProgramCacheKey = () => 'chessCrystal' + side;
  return m;
}

// ---------- shapes (in squares; scaled by the cell when made) ----------
const V = (r, y) => new THREE.Vector2(r, y);
const lathe = (prof, cell, segs = 64) => new THREE.LatheGeometry(prof.map(([r, y]) => V(Math.max(r, 0) * cell, y * cell)), segs);
function smoothShape(pts, cell) { const s = new THREE.Shape(); s.moveTo(pts[0][0] * cell, pts[0][1] * cell);
  s.splineThru(pts.slice(1).map(([x, y]) => V(x * cell, y * cell))); s.closePath(); return s; }
function extrudeAlongX(shape, depth, bevel, cell, segs = 3) {   // (a side outline (forward, up) made thick across x, forward to -z)
  const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(depth - bevel * 2, 0.0001) * cell, bevelEnabled: true, bevelThickness: bevel * cell,
    bevelSize: bevel * cell, bevelSegments: segs, curveSegments: 24 });
  g.translate(0, 0, -(depth / 2 - bevel) * cell); g.rotateY(Math.PI / 2);
  return g;
}
function rboxGeo(w, h, d, bevel, cell) {   // (a box with rounded edges: w, d across, h up, from y = 0)
  const s = new THREE.Shape(), x = w / 2 - bevel, z = d / 2 - bevel;
  s.moveTo(-x * cell, -z * cell); s.lineTo(x * cell, -z * cell); s.lineTo(x * cell, z * cell); s.lineTo(-x * cell, z * cell); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(h - bevel * 2, 0.0001) * cell, bevelEnabled: true, bevelThickness: bevel * cell, bevelSize: bevel * cell, bevelSegments: 2 });
  g.rotateX(-Math.PI / 2); g.translate(0, bevel * cell, 0);
  return g;
}
function taper(g, y0, y1, k0, k1, cell) {   // (narrow a shape toward its top: scale x and z from k0 at y0 to k1 at y1)
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const t = Math.min(1, Math.max(0, (p.getY(i) / cell - y0) / (y1 - y0))), k = k0 + (k1 - k0) * t; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.computeVertexNormals(); return g;
}
const at = (g, x, y, z, cell) => g.translate(x * cell, y * cell, z * cell);

// a sword, point down: blade, crossguard, grip, pommel (in squares, standing at x, z, its guard at guardY)
function sword(cell, x, z, guardY, length, mat) {
  const grp = new THREE.Group();
  const blade = new THREE.Mesh(at(rboxGeo(0.026, length, 0.009, 0.003, cell), x, guardY - length, z, cell), mat);
  const tip = new THREE.Mesh(at(new THREE.ConeGeometry(0.014 * cell, 0.04 * cell, 4).rotateX(Math.PI).rotateY(Math.PI / 4).scale(1, 1, 0.4), x, guardY - length - 0.02, z, cell), mat);
  const guard = new THREE.Mesh(at(rboxGeo(0.1, 0.014, 0.016, 0.005, cell), x, guardY, z, cell), mat);
  const grip = new THREE.Mesh(at(new THREE.CylinderGeometry(0.008 * cell, 0.009 * cell, 0.07 * cell, 10), x, guardY + 0.05, z, cell), mat);
  const pommel = new THREE.Mesh(at(new THREE.SphereGeometry(0.015 * cell, 14, 10), x, guardY + 0.095, z, cell), mat);
  grp.add(blade, tip, guard, grip, pommel);
  return grp;
}
function plinth(cell, w, mat) {   // a stepped square plinth up to Y0
  const g = new THREE.Group();
  g.add(new THREE.Mesh(rboxGeo(w, 0.06, w, 0.01, cell), mat));
  g.add(new THREE.Mesh(at(rboxGeo(w * 0.86, 0.05, w * 0.86, 0.01, cell), 0, 0.06, 0, cell), mat));
  return g;
}
const faceHole = (cell, x, y, z, rx, ry) => {   // (the dark opening of a hood or visor)
  const m = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x050307 }));
  m.scale.set(rx * cell, ry * cell, 1); m.position.set(x * cell, y * cell, z * cell); m.rotation.y = Math.PI;   // (facing -z)
  return m;
};
function cross(cell, y, size, mat) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(at(rboxGeo(0.03 * size, 0.16 * size, 0.03 * size, 0.006, cell), 0, y, 0, cell), mat));
  g.add(new THREE.Mesh(at(rboxGeo(0.11 * size, 0.03 * size, 0.03 * size, 0.006, cell), 0, y + 0.09 * size, 0, cell), mat));
  return g;
}
function gem(cell, y, r, mat) {   // a cut crystal point (the rook's top)
  const g = new THREE.OctahedronGeometry(r * cell, 0); g.scale(1, 1.5, 1); g.rotateY(Math.PI / 4);
  const pts = g.attributes.position; for (let i = 0; i < pts.count; i++) if (pts.getY(i) < 0) pts.setY(i, pts.getY(i) * 0.45);
  g.computeVertexNormals(); g.translate(0, (y + r * 0.6) * cell, 0);
  return new THREE.Mesh(g, mat);
}

// ---------- a piece ----------
export function makePiece(kind, side, cell) {
  const group = new THREE.Group(), materials = [];
  const rnd = () => Math.random() * 40, seed = new THREE.Vector3(rnd(), rnd(), rnd());
  const body = stoneMat(side, cell, seed, kind), trim = stoneMat(side, cell, seed, 'none'), glass = crystalMat(side, cell);
  materials.push(body, trim, glass);
  const add = (g, m) => { const o = new THREE.Mesh(g, m); group.add(o); return o; };

  if (kind === 'pawn') {   // the spire
    group.add(plinth(cell, 0.5, trim));
    const prof = [[0.2, Y0], [0.21, Y0 + 0.02], [0.19, Y0 + 0.04], [0.15, 0.2], [0.12, 0.33], [0.105, 0.41], [0.17, 0.43], [0.18, 0.445], [0.17, 0.46],
      [0.11, 0.47], [0.1, 0.49], [0.15, 0.56], [0.16, 0.58], [0.13, 0.6], [0.1, 0.63], [0.05, 0.71], [0.0, 0.8]];
    add(lathe(prof, cell), body);
    add(lathe(prof.filter(([, y]) => y > Y0 + 0.03).map(([r, y]) => [r * 0.8, y]), cell, 32), glass);
  } else if (kind === 'bishop') {   // the hooded swordsman
    group.add(plinth(cell, 0.6, trim));
    add(lathe([[0.25, Y0], [0.26, Y0 + 0.04], [0.23, Y0 + 0.06], [0.22, Y0 + 0.08]], cell), trim);   // (its round step)
    const robe = [[0.22, Y0 + 0.08], [0.21, 0.24], [0.19, 0.42], [0.16, 0.55], [0.19, 0.6], [0.205, 0.65], [0.16, 0.7], [0.1, 0.72]];
    add(lathe(robe, cell), body);
    add(lathe(robe.slice(0, 5).map(([r, y]) => [r * 0.8, y]), cell, 32), glass);
    add(lathe([[0.1, 0.72], [0.105, 0.78], [0.1, 0.84], [0.075, 0.9], [0.04, 0.95], [0.0, 0.97]], cell), trim);   // (the pointed hood)
    group.add(faceHole(cell, 0, 0.81, -0.108, 0.05, 0.065));
    add(at(new THREE.SphereGeometry(1, 24, 16).scale(0.034 * cell, 0.05 * cell, 0.025 * cell), 0, 0.8, -0.1, cell), trim);   // (the smooth faceless mask in the hood's shadow)
    for (let k = -1; k <= 1; k++) {   // (the crown points rising round the hood)
      const g = new THREE.ConeGeometry(0.02 * cell, (k ? 0.08 : 0.06) * cell, 6); g.translate(0, (k ? 0.04 : 0.03) * cell, 0); g.rotateZ(-k * 0.45);
      g.translate(k * 0.075 * cell, 0.86 * cell, -0.01 * cell); add(g, trim);
    }
    group.add(cross(cell, 0.95, 0.8, trim));
    group.add(sword(cell, 0, -0.205, 0.6, 0.44, trim));   // (point down through the window, before it)
    for (const dx of [-1, 1]) add(at(new THREE.SphereGeometry(0.03 * cell, 16, 12).scale(1.1, 0.9, 1), dx * 0.02, 0.64, -0.2, cell), trim);   // (both hands on the grip)
  } else if (kind === 'knight') {   // the horse
    group.add(plinth(cell, 0.56, trim));
    add(lathe([[0.2, Y0], [0.21, Y0 + 0.02], [0.17, 0.17], [0.13, 0.2], [0.19, 0.24], [0.2, 0.27], [0.15, 0.29], [0.0, 0.3]], cell), trim);   // (the round cup)
    const head = [[-0.15, 0.27], [-0.17, 0.42], [-0.16, 0.6], [-0.12, 0.78], [-0.07, 0.9], [-0.05, 1.0], [-0.02, 1.06], [0.02, 0.99], [0.07, 0.95],
      [0.14, 0.9], [0.21, 0.82], [0.26, 0.74], [0.28, 0.68], [0.26, 0.63], [0.19, 0.62], [0.12, 0.65], [0.06, 0.63], [0.04, 0.56],
      [0.07, 0.46], [0.12, 0.36], [0.13, 0.27]];
    add(extrudeAlongX(smoothShape(head, cell), 0.2, 0.035, cell, 4), body);
    add(extrudeAlongX(smoothShape(head.map(([x, y]) => [x * 0.88, y]), cell), 0.11, 0.01, cell, 1), glass);   // (the crystal inside)
    const mane = [[-0.06, 1.0]];   // (carved flames along the back of the neck)
    for (let i = 0; i < 7; i++) { const t = i / 6, y = 0.95 - t * 0.62, x = -0.1 - Math.sin(t * Math.PI) * 0.07; mane.push([x - 0.09, y + 0.02], [x - 0.02, y - 0.04]); }
    mane.push([-0.12, 0.3], [-0.1, 0.5], [-0.06, 0.75]);
    add(extrudeAlongX(smoothShape(mane, cell), 0.1, 0.02, cell, 2), trim);
    for (const dx of [-1, 1]) {   // (ears)
      const e = new THREE.ConeGeometry(0.02 * cell, 0.08 * cell, 6); e.rotateX(-0.2); e.translate(dx * 0.035 * cell, 1.05 * cell, 0.0); add(e, trim);
    }
  } else if (kind === 'rook') {   // the big tower
    group.add(plinth(cell, 0.66, trim));
    add(at(rboxGeo(0.52, 0.05, 0.52, 0.012, cell), 0, Y0, 0, cell), trim);   // (a third, wider step)
    const shaft = taper(at(new THREE.BoxGeometry(0.4 * cell, 0.56 * cell, 0.4 * cell, 1, 12, 1), 0, 0.44, 0, cell), 0.16, 0.72, 1, 0.78, cell);
    add(shaft, body);
    add(at(new THREE.BoxGeometry(0.22 * cell, 0.7 * cell, 0.22 * cell), 0, 0.53, 0, cell), glass);
    for (const y of [0.72, 0.745, 0.77]) add(at(rboxGeo(0.36, 0.018, 0.36, 0.006, cell), 0, y, 0, cell), trim);   // (ringed bands)
    add(at(rboxGeo(0.4, 0.03, 0.4, 0.01, cell), 0, 0.69, 0, cell), trim);
    const top = new THREE.BoxGeometry(0.36 * cell, 0.14 * cell, 0.36 * cell, 1, 4, 1); at(top, 0, 0.86, 0, cell); add(top, body);
    add(at(rboxGeo(0.4, 0.03, 0.4, 0.01, cell), 0, 0.93, 0, cell), trim);
    for (const [cx, cz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) add(at(rboxGeo(0.12, 0.08, 0.12, 0.01, cell), cx * 0.14, 0.96, cz * 0.14, cell), trim);   // (battlements)
    for (const [cx, cz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) add(at(rboxGeo(cx ? 0.05 : 0.1, 0.05, cz ? 0.05 : 0.1, 0.008, cell), cx * 0.175, 0.96, cz * 0.175, cell), trim);
    add(at(rboxGeo(0.3, 0.015, 0.3, 0.005, cell), 0, 0.955, 0, cell), trim);
    group.add(gem(cell, 0.97, 0.06, glass));
  } else if (kind === 'queen') {   // the robed queen
    group.add(plinth(cell, 0.6, trim));
    const gown = [[0.26, Y0], [0.27, Y0 + 0.025], [0.24, 0.17], [0.18, 0.38], [0.125, 0.56], [0.1, 0.62], [0.12, 0.68], [0.13, 0.72], [0.12, 0.76], [0.15, 0.785], [0.09, 0.8], [0.05, 0.82]];
    add(lathe(gown, cell), body);
    add(lathe(gown.slice(0, 6).map(([r, y]) => [r * 0.8, y]), cell, 32), glass);
    add(lathe([[0.05, 0.82], [0.045, 0.86], [0.065, 0.9], [0.06, 0.95], [0.03, 0.98], [0.0, 0.985]], cell), trim);   // (neck and head)
    add(at(new THREE.TorusGeometry(0.06 * cell, 0.012 * cell, 10, 32).rotateX(Math.PI / 2), 0, 0.95, 0, cell), trim);
    for (let k = 0; k < 9; k++) {   // (the spiked crown, the middle spike tallest)
      const a = k / 9 * Math.PI * 2, front = Math.cos(a), h = 0.06 + 0.06 * Math.max(0, -Math.cos(a)) ;
      const sp = new THREE.ConeGeometry(0.012 * cell, h * cell, 5); sp.translate(0, h * cell / 2, 0); sp.rotateX(-Math.cos(a) * 0.25); sp.rotateZ(-Math.sin(a) * 0.25);
      sp.translate(Math.sin(a) * 0.058 * cell, 0.955 * cell, Math.cos(a) * 0.058 * cell); add(sp, trim);
    }
    { const c = new THREE.ConeGeometry(0.016 * cell, 0.16 * cell, 6); c.translate(0, 1.04 * cell, -0.03 * cell); add(c, trim); }
    for (const dx of [-1, 1]) {   // (sleeves falling to her sides)
      const s = new THREE.CylinderGeometry(0.035 * cell, 0.06 * cell, 0.32 * cell, 16); s.rotateZ(dx * 0.18); s.translate(dx * 0.17 * cell, 0.6 * cell, 0); add(s, trim);
    }
  } else if (kind === 'king') {   // the armored king
    group.add(plinth(cell, 0.64, trim));
    const bodyP = [[0.28, Y0], [0.29, Y0 + 0.03], [0.25, 0.17], [0.21, 0.4], [0.18, 0.58], [0.2, 0.66], [0.19, 0.74], [0.11, 0.78], [0.08, 0.8]];
    add(lathe(bodyP, cell), body);
    add(lathe(bodyP.slice(0, 6).map(([r, y]) => [r * 0.8, y]), cell, 32), glass);
    add(lathe([[0.08, 0.8], [0.095, 0.85], [0.098, 0.92], [0.08, 0.98], [0.04, 1.01], [0.0, 1.02]], cell), trim);   // (the helm)
    group.add(faceHole(cell, 0, 0.89, -0.104, 0.052, 0.034));   // (its visor)
    { const ridge = new THREE.BoxGeometry(0.012 * cell, 0.1 * cell, 0.02 * cell); ridge.translate(0, 0.9 * cell, -0.106 * cell); add(ridge, trim); }
    for (const dx of [-1, 1]) {
      const h = new THREE.ConeGeometry(0.02 * cell, 0.12 * cell, 8); h.translate(0, 0.06 * cell, 0); h.rotateZ(-dx * 0.75); h.translate(dx * 0.08 * cell, 0.95 * cell, 0); add(h, trim);   // (horns)
      add(at(new THREE.SphereGeometry(1, 20, 14).scale(0.1 * cell, 0.07 * cell, 0.11 * cell), dx * 0.2, 0.73, 0, cell), trim);   // (pauldrons)
      group.add(sword(cell, dx * 0.25, -0.02, 0.56, 0.4, trim));   // (a sword at each side, point down)
      add(at(new THREE.SphereGeometry(0.03 * cell, 14, 10), dx * 0.25, 0.6, -0.02, cell), trim);   // (a fist on its grip)
    }
    group.add(cross(cell, 1.0, 1.0, trim));
  }
  return { group, materials };
}

// ---------- kept alive: the clock, and the soft reflections set once ----------
export function alive(group, materials) {
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false; group.add(ticker);
  const clock = new THREE.Clock();
  let envSet = false;
  ticker.onBeforeRender = renderer => {
    shared.uTime.value = clock.getElapsedTime();
    if (!envSet) { envSet = true; const e = softEnv(renderer); for (const m of materials) { m.envMap = e; m.needsUpdate = true; } }
  };
}

// ---------- The Workshop's look at one piece, big (T: white / black) ----------
const NAMES = { pawn: 'Pawn', rook: 'Rook', knight: 'Knight', bishop: 'Bishop', queen: 'Queen', king: 'King' };
export const PIECES = Object.fromEntries(KINDS.map(k => [k, { name: NAMES[k], states: ['white', 'black'] }]));
export function build(id = 'king', state = 0) {
  const { group, materials } = makePiece(id, PIECES[id].states[state], 0.6);
  group.rotation.y = Math.PI;   // (its front turned to face you)
  const root = new THREE.Group(); root.add(group);
  alive(root, materials);
  return root;
}
// >>>>> END OF FILE: Haven/games/chess/chesspieces.js <<<<<
