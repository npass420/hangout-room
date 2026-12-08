// =====================================================================
// fountain.js: the fountain in the middle of the gallery, built from Nate's Kindroid picture.
// Black marble with gold veins (textures/fountain_marble_black.jpg) on a two-step round base; a wide basin of glowing
// turquoise water; a vase-shaped column with gold rings carrying three bowls, each smaller than the last; a gold
// ball on top with a little jet. Water spills over each bowl's rim in thin clear strands into the one below, and
// splashes where it lands. The water's light comes from textures/fountain_water.jpg (the water sphere picture).
// makeFountain() gives back { group, fx, radius, update(time) }:
//   group  everything (put it in the scene at the middle of the room)
//   fx     the moving water bits (hidden while the room's reflections are taken, so they don't freeze in them)
//   radius how far out the basin reaches (for walking round it)
// =====================================================================
import * as THREE from 'three';
import { envMap, goldMat, PHONE } from '../../shared/core.js';

const loader = new THREE.TextureLoader();
const picture = (file, color) => {
  const t = loader.load(new URL(file, import.meta.url).href);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;   // (mirrored, so the picture's edges never show as seams)
  t.anisotropy = 8;
  return t;
};

// ---------- Sizes (meters) ----------
const BASIN_R = 1.48;                 // the base's outer edge
const WATER = { basin: 0.4, wide: 1.49, middle: 1.75, top: 2.28 };   // each pool's water level
const TILE = 1.0;                     // how big one copy of the marble picture is on the stone

// ---------- The marble ----------
// (its own black marble with gold veins, a Kindroid tile: the same family as the gallery's walls and floor)
const marbleMap = picture('textures/fountain_marble_black.jpg', true);
const marble = new THREE.MeshPhysicalMaterial({ map: marbleMap, color: 0xffffff, roughness: 0.16, metalness: 0,
  clearcoat: 1, clearcoatRoughness: 0.06, envMap, envMapIntensity: 1.3 });

// A turned piece of stone (or gold): the profile [radius, height] from the bottom outside, up, across the top and
// down the inside, spun round. The marble picture is laid on at the same size everywhere.
function turned(profile, mat, segs = 96) {
  const pts = profile.map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, segs);
  const maxR = Math.max(...profile.map(p => p[0]));
  const around = Math.max(2, 2 * Math.round(Math.PI * maxR / TILE));   // (an even number, for the mirrored seam)
  const along = [0];
  for (let j = 1; j < pts.length; j++) along.push(along[j - 1] + pts[j].distanceTo(pts[j - 1]));
  const uv = g.attributes.uv;
  for (let i = 0; i <= segs; i++) for (let j = 0; j < pts.length; j++) {
    const k = i * pts.length + j;
    uv.setXY(k, i / segs * around, along[j] / TILE);
  }
  uv.needsUpdate = true;
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------- Water: the still pools ----------
const waterMap = picture('textures/fountain_water.jpg', false);
const time = { value: 0 };
const POOL_VERT = `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const POOL_FRAG = `
uniform float uTime, uR, uLand, uGlow; uniform sampler2D uTex; varying vec2 vP;
void main(){
  vec2 p = vP / uR; float r = length(p);
  float t = uTime;
  vec3 a = texture2D(uTex, vP * 0.9 + vec2(t * 0.021, t * 0.013)).rgb;
  vec3 b = texture2D(uTex, vec2(-vP.y, vP.x) * 1.15 - vec2(t * 0.017, -t * 0.024)).rgb;
  float shine = pow(a.g * b.g, 1.3) * 2.2;                                     // two drifting layers: moving light
  float ring = sin((r - uLand) * 70.0 - t * 5.5) * exp(-abs(r - uLand) * 9.0); // ripples where the water lands
  vec3 deep = vec3(0.10, 0.52, 0.56), light = vec3(0.42, 0.90, 0.88);
  vec3 col = mix(deep, light, 0.45 + 0.35 * (1.0 - r) + 0.2 * a.b);
  col += vec3(0.65, 1.0, 1.0) * (shine * 0.55 + max(ring, 0.0) * 0.22);
  col *= uGlow;
  float alpha = 0.8 + 0.15 * shine;
  alpha *= 1.0 - smoothstep(0.96, 1.0, r);
  gl_FragColor = vec4(col, alpha);
}`;
function pool(radius, y, land) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 96), new THREE.ShaderMaterial({
    uniforms: { uTime: time, uTex: { value: waterMap }, uR: { value: radius }, uLand: { value: land }, uGlow: { value: 1 } },
    vertexShader: POOL_VERT, fragmentShader: POOL_FRAG, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.y = y;
  m.renderOrder = 1;
  return m;
}

// ---------- Water: the strands falling over each rim ----------
// A curtain shaped like falling water (straight out over the rim, then curving down faster and faster), drawn as
// bright strands sliding down it. Each one: [rim radius, rim height, landing height, how far out it throws]
const SHEET_FRAG = `
uniform float uTime, uCols, uLen, uSeed; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float x = vUv.x * uCols, y = vUv.y;
  float lay = n(vec2(x + uSeed, uTime * 0.2 + uSeed));                     // where the strands are (shifting slowly)
  float flow = n(vec2(x * 0.7, y * uLen * 7.0 - uTime * 6.0 + uSeed));     // bright bits sliding down them
  float a = smoothstep(0.66, 0.9, lay) * (0.3 + 0.7 * flow);               // (thin strands with gaps, nothing between)
  a *= smoothstep(0.0, 0.05, y) * (1.0 - 0.6 * smoothstep(0.6, 1.0, y));
  vec3 col = mix(vec3(0.45, 0.88, 0.92), vec3(0.95, 1.0, 1.0), flow);
  gl_FragColor = vec4(col, a * 0.6);
}`;
function sheet(r0, y0, y1, throwOut, seed) {
  const pts = [];
  for (let i = 0; i <= 14; i++) {
    const s = i / 14, drop = (y0 - y1) * s;
    pts.push(new THREE.Vector2(r0 + throwOut * Math.sqrt(s), y0 - drop));
  }
  const g = new THREE.LatheGeometry(pts, 128);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { uTime: time, uCols: { value: Math.round(r0 * 420) }, uLen: { value: y0 - y1 }, uSeed: { value: seed } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = vec2(uv.x, uv.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: SHEET_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending }));
  m.renderOrder = 2;
  return m;
}

// ---------- Water: the jet and the splashes (tiny glowing drops) ----------
// Each drop has its own start time, direction and size, and the shader moves it: the jet arcs up off the gold ball
// and falls into the top bowl; the splashes hop up where each curtain lands.
const DROP_VERT = `
uniform float uTime, uPx; attribute vec4 aSeed; attribute float aKind; varying float vA;
void main(){
  float ang = aSeed.y * 6.2832, rnd = aSeed.z; vec3 p; float life, size;
  if (aKind < 0.5) {                      // the jet
    life = fract(uTime * 0.85 + aSeed.x);
    float out_ = life * 0.24 * (0.55 + 0.45 * rnd);
    p = vec3(cos(ang) * out_, 2.49 + 0.72 * life - 0.93 * life * life, sin(ang) * out_);
    size = 0.011 + 0.006 * rnd;
  } else {                                // a splash where a curtain lands
    life = fract(uTime * (1.3 + 0.6 * rnd) + aSeed.x);
    vec3 land = aKind < 1.5 ? vec3(0.372, ${WATER.middle.toFixed(2)}, 0.05) : aKind < 2.5 ? vec3(0.64, ${WATER.wide.toFixed(2)}, 0.07) : vec3(1.13, ${WATER.basin.toFixed(2)}, 0.12);
    float r = land.x + (rnd - 0.3) * 0.08 * life;
    p = vec3(cos(ang) * r, land.y + land.z * (0.5 + rnd) * 4.0 * life * (1.0 - life), sin(ang) * r);
    size = 0.008 + 0.006 * rnd;
  }
  vA = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.75, 1.0, life));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = size * uPx / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const DROP_FRAG = `varying float vA;
void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d) * vA;
  gl_FragColor = vec4(vec3(0.75, 1.0, 1.0), a * 0.9); }`;
function drops() {
  const counts = PHONE ? [130, 60, 80, 140] : [260, 120, 160, 280];   // jet, then the splashes top, middle, basin
  const n = counts.reduce((a, b) => a + b, 0);
  const seed = new Float32Array(n * 4), kind = new Float32Array(n);
  let i = 0;
  counts.forEach((c, k) => { for (let j = 0; j < c; j++, i++) {
    seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4); kind[i] = k; } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.4, 0), 2);
  const px = { value: 500 };
  const pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: time, uPx: px },
    vertexShader: DROP_VERT, fragmentShader: DROP_FRAG, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending }));
  const size = new THREE.Vector2();
  pts.onBeforeRender = (r, s, cam) => { r.getDrawingBufferSize(size); px.value = size.y * 0.5 * cam.projectionMatrix.elements[5]; };
  pts.renderOrder = 3;
  return pts;
}

export function makeFountain() {
  const group = new THREE.Group(), fx = new THREE.Group();
  const add = (m) => { group.add(m); return m; };
  // The base and basin: two rounded steps, the wall, the rim with its lip, down inside to the basin floor
  add(turned([[1.48, 0], [1.48, 0.07], [1.46, 0.09], [1.42, 0.1], [1.42, 0.2], [1.4, 0.22], [1.37, 0.23], [1.37, 0.41],
    [1.36, 0.46], [1.32, 0.49], [1.27, 0.49], [1.23, 0.47], [1.215, 0.43], [1.215, 0.15], [1.19, 0.12], [0, 0.12]], marble, 128));
  // The plinth in the middle of the basin, just above the water
  add(turned([[0.42, 0.12], [0.42, 0.41], [0.41, 0.43], [0.38, 0.44], [0, 0.44]], marble));
  // The column: a gold ring, the marble vase, another gold ring, then up to the wide bowl
  add(turned([[0.2, 0.44], [0.24, 0.45], [0.25, 0.48], [0.24, 0.51], [0.2, 0.52]], goldMat, 64));
  add(turned([[0.19, 0.52], [0.205, 0.57], [0.24, 0.68], [0.24, 0.78], [0.2, 0.88], [0.14, 0.97], [0.115, 1.03], [0.115, 1.06]], marble));
  add(turned([[0.115, 1.06], [0.155, 1.07], [0.162, 1.1], [0.155, 1.13], [0.115, 1.14]], goldMat, 64));
  add(turned([[0.115, 1.14], [0.12, 1.22], [0.15, 1.27], [0.2, 1.3], [0.2, 1.33]], marble));
  // The wide, shallow bowl with its rolled lip
  add(turned([[0.2, 1.33], [0.45, 1.37], [0.75, 1.42], [0.93, 1.455], [0.985, 1.48], [0.995, 1.51], [0.985, 1.53],
    [0.955, 1.535], [0.935, 1.515], [0.92, 1.48], [0.7, 1.46], [0.3, 1.45], [0, 1.45]], marble, 128));
  // The middle bowl, deeper, on its own foot
  add(turned([[0.18, 1.45], [0.15, 1.49], [0.14, 1.54], [0.17, 1.58], [0.3, 1.62], [0.45, 1.68], [0.54, 1.74],
    [0.575, 1.78], [0.57, 1.8], [0.545, 1.805], [0.52, 1.78], [0.47, 1.74], [0.3, 1.68], [0, 1.66]], marble));
  // The little vase in the middle bowl, its gold rings, and the top bowl
  add(turned([[0.1, 1.66], [0.12, 1.72], [0.13, 1.79], [0.11, 1.88], [0.075, 1.95], [0.062, 2.0]], marble));
  add(turned([[0.062, 2.0], [0.085, 2.01], [0.09, 2.035], [0.085, 2.05], [0.09, 2.065], [0.085, 2.08], [0.062, 2.09]], goldMat, 48));
  add(turned([[0.062, 2.09], [0.056, 2.13], [0.08, 2.17], [0.2, 2.205], [0.285, 2.255], [0.31, 2.285], [0.305, 2.305],
    [0.285, 2.31], [0.27, 2.29], [0.2, 2.26], [0, 2.25]], marble));
  // The gold stem and ball on top
  add(turned([[0.045, 2.25], [0.045, 2.27], [0.022, 2.29], [0.02, 2.33], [0.035, 2.345], [0.035, 2.36], [0.02, 2.37]], goldMat, 48));
  const ball = add(new THREE.Mesh(new THREE.SphereGeometry(0.068, 40, 24), goldMat));
  ball.position.y = 2.43;

  // The pools, each with its ripples where the water above lands
  add(pool(1.22, WATER.basin, 1.13 / 1.22));
  add(pool(0.925, WATER.wide, 0.64 / 0.925));
  add(pool(0.52, WATER.middle, 0.372 / 0.52));
  add(pool(0.28, WATER.top, 0.15 / 0.28));
  // The curtains: top bowl into the middle one, middle into the wide one, wide into the basin
  fx.add(sheet(0.31, 2.3, WATER.middle, 0.06, 1.7));
  fx.add(sheet(0.575, 1.795, WATER.wide, 0.065, 5.3));
  fx.add(sheet(0.995, 1.515, WATER.basin, 0.135, 9.1));
  fx.add(drops());
  group.add(fx);

  return {
    group, fx, radius: BASIN_R,
    update(t) { time.value = t; }
  };
}
// END OF fountain.js
