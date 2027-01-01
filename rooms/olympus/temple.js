// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/temple.js <<<<<
// The Olympus garden's temple: a big white and gold marble hall standing in water, high above the clouds.
//   - 24 m square, 7 m up to a coffered marble ceiling with gold ribs and a round opening to the sky (an oculus) right
//     over the game table, its rim gold, with the sun shining down through it.
//   - The whole floor is one shallow pool you can wade into (deep teal, rich purple petals drifting on it, teal crystal
//     lights set into its bottom), except the raised marble platform in the middle (the table and thrones) and four
//     marble paths from it, one to every side's middle arch (you come in on the back one). A submerged step runs round
//     them all.
//   - All four sides are the same open arcades (Nate, Dec 4): five tall round arches each, no columns, and a marble
//     balustrade across every arch with a glowing crystal jewel at its middle. Beyond: the views (views.js), a
//     different place and time of day out of every side, over a sea of clouds.
//   - Windows (Nate, Dec 17-18): every arch that isn't a balcony has a low marble wall with a gold cap up to railing
//     height, and geometric stained glass (white, teal and smoky panes in black leading) in a slim gold frame above it,
//     glowing with the view behind (views.js).
//   - Balconies (Nate, Dec 17): every side's middle arch opens onto a half round marble balcony reaching out over the
//     clouds, its paths running straight to it; the same balustrade round its edge, a jewel at its far point.
//   - Four gold stands with glowing crystal orbs at the platform's corners. Every orb, the railing jewels and the
//     pool's lights take the room's color (the light panel: setOrbColor).
//   - Rim lights (Nate, Dec 12): glowing strips at the water line all the way round the room's base and round the
//     platform and the path, their light spreading into the pool near them with a slow shimmer.
//     They take the room's color too.
//   - The way home: a small portal on the back wall, one pier out to the right of the middle arch (as you look out);
//     the light panel and the dark switch above it one pier out to the left.
// Nate's Kindroid tiles (textures/, see ASSETS.md): marble a (the polished floor: platform, path, pool bottom, laid as
// 1.6 m tiles, each turned and flipped its own way, gold seams between), marble b (the arcades and balustrades),
// marble c (the ceiling). Their gold veins are real gold (the _mr pictures: green how rough, blue where the gold is).
// The orbs are drawn in code (one solid glowing crystal each, no picture: no seam, no crack).
//   buildTemple()  gives back {
//     group      everything (add it to the scene)
//     HALF, INNER, TOP  half the room's width (12), the walls' inner faces (11.2), the ceiling height (7)
//     ready      a promise: the floor pictures and the views are in
//     depthAt(x, z)   how far down your feet are standing there (0 on the platform, paths and balconies, in the pool 0.45)
//     walkClamp(x, z) the nearest spot you can stand: [x, z] (inside the hall, through the middle arches, the balconies)
//     waterY     the water's surface height
//     blockers   [{ x, z, r }] the stands to walk round
//     fx         the moving things (water, petals, ripples), hidden while reflections are taken
//     floorMats  the materials that take the room's reflections
//     snap()     take the room's reflections (call after the pictures land)
//     update(dt, t, walkers, me)   every frame: water, petals, the orbs' flicker, ripples round anyone wading
//                ({ id, x, z, run, air }), and the views (me: { x, z }, where you are: out on a balcony, its side
//                takes over the view)
//     land(x, z) someone landed a jump there: a big splash if it's water
//     PATH, PLAT the path's half width and the platform's half size
//     SKY        the sky's color (the background while the room is up)
//     setOrbColor(hex)  every orb, jewel and pool light to this color
//     HOME_PORTAL  where the way home hangs: { x, y, z (the pier's face), ry } (the right pier of the middle arch you
//                  come in by, as you look out through it)
//     LIGHT_PANEL  where the light panel hangs: { x, y, z, ry } (one pier out the other way)
//     DARK_PANEL   where the dark switch hangs: { x, y, z, ry } (just above the light panel)
//     setDark(k)   0 day, 1 dark: the sun and daylight go down, the sky overhead turns to night, the polish's shine
//                  drops (everything that glows stays on). Dark, the reflections are taken without the sky and views,
//                  so the marble only mirrors the dark hall and its glows.
//   }
// =====================================================================================================================
import * as THREE from 'three';
import { renderer, scene, PHONE } from '../../shared/core.js';
import { make } from '../../shared/materials.js';
import { makeViews } from './views.js';

// ---------- Sizes (meters) ----------
const HALF = 12;                 // half the room's width and depth
const TOP = 7;                   // the ceiling's underside
const POOL_Y = -0.45;            // the pool's bottom
const WATER_Y = -0.12;           // the water's surface
const STEP_Y = -0.22;            // the submerged step round the platform and path (under the water)
const STEP_W = 0.38;             // how far the step reaches out
const PLAT = 3.2;                // the platform's half size (6.4 m square)
const PATH = 1.6;                // the path's half width (3.2 m)
const WALL_T = 0.8;              // the walls' thickness
const INNER = HALF - WALL_T;     // the walls' inner faces (the hall inside is 22.4 m square)
const BAYS = 5;                  // arches per open side (an odd number: one straight ahead)
const BAY = INNER * 2 / BAYS;    // 4.16 m from column to column
const ARCH_SPRING = 3.9;         // where the arches start curving
const OPEN_W = BAY - 0.9;        // each arch's opening
const OCULUS = 2.8;              // the ceiling's round opening, its radius
const RAIL_H = 0.95;             // the balustrade's height
const MID = (BAYS - 1) / 2;      // the middle arch on every side (it opens onto a balcony)
const BALC = 2.7;                // the balconies' radius, out from the walls' outer faces
const ARMS = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // the four ways out from the middle: front, right, back, left
const TILE_SPAN = 6.4;           // one copy of the floor picture (4 by 4 tiles of 1.6 m)
const MARBLE_SPAN = 3.2;         // one copy of the marble picture on walls and columns
const TEAL = 0x12b5ad;           // rich deep teal (never turquoise)
const PURPLE = 0x5b1a9e;         // rich deep amethyst

// ---------- Pictures ----------
const loader = new THREE.TextureLoader();
function picture(file, color = true) {
  const t = loader.load(new URL(file, import.meta.url).href);
  t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;   // (mirrored where it repeats, so no seams)
  t.anisotropy = 8;
  return t;
}
function image(file) {
  return new Promise(res => {
    const i = new Image();
    i.onload = () => res(i); i.onerror = () => res(null);
    i.src = new URL(file, import.meta.url).href;
  });
}

// ---------- Marble with real gold veins ----------
function marble(name, extra = {}) {
  return new THREE.MeshPhysicalMaterial({
    map: picture(`textures/olympus_marble_${name}.jpg`),
    roughnessMap: picture(`textures/olympus_marble_${name}_mr.jpg`, false), roughness: 1,
    metalnessMap: picture(`textures/olympus_marble_${name}_mr.jpg`, false), metalness: 1,
    clearcoat: 0.7, clearcoatRoughness: 0.05,
    color: new THREE.Color(0.98, 0.99, 1.02), ...extra
  });
}
const wallMarble = marble('c');                 // the ceiling (the web of gold veins)
const colMarble = marble('b');                  // the arcades and balustrades (blue grey clouds, one bold vein)
const gold = make('Gold, polished');
const goldSoft = new THREE.MeshPhysicalMaterial({ color: 0xe0ad48, metalness: 1, roughness: 0.3 });   // (the ribs, a little softer)

// The floor: the floor tile laid 4 by 4, each tile turned and flipped its own way, thin gold seams between, so its
// veins never line up into a pattern. Drawn once the pictures land (white stone until then).
const floorMat = new THREE.MeshPhysicalMaterial({ color: 0xf4f2ee, roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.04 });
const ready = Promise.all([image('textures/olympus_marble_a.jpg'), image('textures/olympus_marble_a_mr.jpg')]).then(([img, mr]) => {
  if (!img || !mr) { floorMat.roughness = 0.15; floorMat.metalness = 0; return; }
  const SZ = PHONE ? 1024 : 2048, N = 4, T = SZ / N;
  const cm = document.createElement('canvas'), cr = document.createElement('canvas');
  cm.width = cm.height = cr.width = cr.height = SZ;
  const gm = cm.getContext('2d'), gr = cr.getContext('2d');
  let seed = 11;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const turn = Math.floor(rand() * 4), flip = rand() < 0.5;
    for (const [g, src] of [[gm, img], [gr, mr]]) {
      g.save();
      g.translate(i * T + T / 2, j * T + T / 2);
      g.rotate(turn * Math.PI / 2);
      if (flip) g.scale(-1, 1);
      g.drawImage(src, -T / 2, -T / 2, T, T);
      g.restore();
    }
  }
  const lw = Math.max(3, SZ / 400);
  for (let i = 0; i <= N; i++) {   // the seams: a soft groove with a thin gold line in it (real gold in the mr picture)
    const p = Math.round(i * T);
    gm.fillStyle = 'rgba(60,45,20,0.35)';
    gm.fillRect(p - lw, 0, lw * 2, SZ); gm.fillRect(0, p - lw, SZ, lw * 2);
    gm.fillStyle = 'rgb(214,170,78)';
    gm.fillRect(p - lw / 2, 0, lw, SZ); gm.fillRect(0, p - lw / 2, SZ, lw);
    gr.fillStyle = 'rgb(0,70,255)';
    gr.fillRect(p - lw / 2, 0, lw, SZ); gr.fillRect(0, p - lw / 2, SZ, lw);
  }
  const tex = (c, color) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const mrTex = tex(cr, false);
  floorMat.map = tex(cm, true); floorMat.roughnessMap = mrTex; floorMat.metalnessMap = mrTex;
  floorMat.color.setRGB(0.98, 0.99, 1.02);
  floorMat.needsUpdate = true;
});

// ---------- Laying the pictures on by place ----------
// Every vertex gets its picture position from where it is in the room, flat on whichever way its face points, so the
// stone runs on from piece to piece at one size instead of being squashed onto each part.
function byPlace(geo, span) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u / span; uv[i * 2 + 1] = v / span;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
// A piece's shape moved into its place in the room (baked in, so byPlace sees where it really is)
function placed(geo, x, y, z, ry = 0) {
  if (ry) geo.rotateY(ry);
  geo.translate(x, y, z);
  return geo;
}
function mesh(geo, mat, group, cast = true) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = true;
  group.add(m);
  return m;
}
function boxAt(w, h, d, x, y, z, mat, group, span = MARBLE_SPAN, cast = true) {
  const g = placed(new THREE.BoxGeometry(w, h, d), x, y, z);
  return mesh(mat === gold || mat === goldSoft ? g : byPlace(g, span), mat, group, cast);
}

// ---------- The tileable ripple picture for the water (gentle waves, drawn in code) ----------
function waterNormals() {
  const S = PHONE ? 128 : 256, c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
  const waves = [[1, 2, 0.3], [3, -1, 1.7], [2, 5, 4.1], [-4, 3, 2.2], [6, 1, 5.3], [1, -7, 0.9], [8, 6, 3.3]];
  const h = (x, y) => { let s = 0; for (const [a, b, ph] of waves) s += Math.sin((a * x + b * y) / S * Math.PI * 2 + ph) / Math.hypot(a, b); return s; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h(x + 1, y) - h(x - 1, y), dy = h(x, y + 1) - h(x, y - 1);
    const nx = -dx * 2.2, ny = -dy * 2.2, l = Math.hypot(nx, ny, 1);
    const i = (y * S + x) * 4;
    d[i] = (nx / l * 0.5 + 0.5) * 255; d[i + 1] = (ny / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(9, 9);
  return t;
}

// ---------- The sun (high: it shines down through the oculus onto the table). The sky, the views out of the arches,
// the cloud sea and the mist are in views.js ----------
const SUN_DIR = new THREE.Vector3(0.16, 1, -0.24).normalize();   // (high: the sun shines down through the oculus onto the table)

// ---------- Glowing crystal orbs (the corner stands, the railing jewels) and the pool's lights ----------
// Each orb is one solid glowing crystal, lit from inside like a candle: deeper color at its edge, its full color
// through the middle, a paler heart, faint veins of light running through it (worked out from where they are inside
// the ball, so there's no seam or crack anywhere), a glassy rim and a glint. A soft halo of light round it. They
// flicker softly like candles, each its own way. Every orb, the pool's lights and their light follow the room's color
// (the light panel): setOrbColor(hex).
let orbColor = new THREE.Color(TEAL);
const ORB_VERT = `varying vec3 vN; varying vec3 vV; varying vec3 vP;
  void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;
// (Nate, Dec 17: brighter self glow, not more room light, and a richer look) The orb glows at its color's full
// brightness whatever the room's light is doing; slow veins of light swirl inside, tiny sparkles hang deep in it.
const ORB_FRAG = `uniform vec3 color; uniform float k; uniform float r; uniform float t; varying vec3 vN; varying vec3 vV; varying vec3 vP;
  float hash3(vec3 q) { return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float veins(vec3 p) {
    float s = sin(p.x * 2.1 + sin(p.y * 1.7 + p.z)) * sin(p.y * 2.3 + sin(p.z * 1.9 + p.x)) * sin(p.z * 1.8 + sin(p.x * 2.2 + p.y));
    return smoothstep(0.45, 0.95, abs(s));
  }
  void main() {
    vec3 n = normalize(vN), v = normalize(vV);
    float f = clamp(dot(n, v), 0.0, 1.0);
    // looking into the ball: the deeper you look (the middle), the further in the veins sit, so it reads as solid crystal
    vec3 p = vP / r * 2.6, q = p * 0.6 - n * f * 1.4;
    float vein = veins(p + vec3(t * 0.11, t * 0.07, -t * 0.05)) * 0.6 + veins(q * 1.7 - vec3(t * 0.06, -t * 0.09, t * 0.04)) * 0.5;
    vec3 c = mix(color * 0.35, color * 1.1, pow(f, 0.85));                  // (deep at the edge, full bright color through the middle)
    c += mix(color, vec3(1.0), 0.25) * vein * (0.35 + 0.45 * f);           // (veins of light inside)
    c = mix(c, mix(color, vec3(1.0), 0.55), pow(f, 4.0) * 0.6);             // (a bright heart: the same color toward white)
    vec3 cell = floor(q * 5.0);                                             // (tiny sparkles deep inside, twinkling)
    float sp = step(0.93, hash3(cell)) * smoothstep(0.35, 0.0, length(fract(q * 5.0) - 0.5)) * (0.5 + 0.5 * sin(t * 3.0 + hash3(cell + 3.1) * 40.0));
    c += mix(color, vec3(1.0), 0.6) * sp * 0.9;
    c *= k;                                                                  // (the candle flicker)
    c += mix(color, vec3(1.0), 0.2) * pow(1.0 - f, 2.5) * 0.55;            // (the glassy rim)
    vec3 h = normalize(normalize(vec3(-0.4, 0.7, 0.6)) + v);
    c += vec3(1.0) * pow(max(dot(n, h), 0.0), 120.0) * 0.9;                 // (the glint)
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;
// an orb's own glow: the room's color at full brightness (so on the dim teal of Off, the orbs still shine)
const glowOf = (col, out) => { out.copy(col); const m = Math.max(out.r, out.g, out.b); if (m > 0.0001) out.multiplyScalar(1 / m); return out; };
const orbGlow = glowOf(new THREE.Color(TEAL), new THREE.Color());
const haloTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, a] of [[0, 0.9], [0.18, 0.55], [0.4, 0.2], [0.7, 0.05], [1, 0]]) grd.addColorStop(at, `rgba(255,255,255,${a})`);
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const flames = [];      // every orb's flicker: { mat, halo, light, base, a, b, c, ph }
const colorLights = []; // every light that takes the room's color (the stands' and the pool's)
// the pool's lights set in its bottom: a glowing disc in the room's color
const padMat = new THREE.MeshBasicMaterial({ color: orbColor.clone().multiplyScalar(0.85), toneMapped: false });
function orb(r, light = null) {
  const g = new THREE.Group();
  const mat = new THREE.ShaderMaterial({ uniforms: { color: { value: orbGlow.clone() }, k: { value: 1 }, r: { value: r }, t: { value: 0 } },
    vertexShader: ORB_VERT, fragmentShader: ORB_FRAG, toneMapped: false });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 24), mat);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color: orbGlow.clone(), transparent: true, opacity: 0.7, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false }));
  halo.scale.setScalar(r * 6);
  halo.raycast = () => {};   // (clicks pass through the glow)
  g.add(ball, halo);
  if (light) { g.add(light); colorLights.push(light); }
  flames.push({ mat, halo: halo.material, sprite: halo, light, haloSize: r * 6, base: light ? light.intensity : 0,
    a: 5 + Math.random() * 4, b: 11 + Math.random() * 6, c: 19 + Math.random() * 9, ph: Math.random() * 100 });
  return g;
}
function flicker(t) {   // (soft, uneven, never all together: three wobbles at odd speeds, plus a rare little dip)
  for (const f of flames) {
    const u = t + f.ph;
    let k = 0.9 + 0.06 * Math.sin(u * f.a) + 0.04 * Math.sin(u * f.b + 1.3) + 0.025 * Math.sin(u * f.c + 2.1);
    k -= 0.08 * Math.max(0, Math.sin(u * 0.37) - 0.93) * 14;   // (now and then, a gentle dip, like a draft)
    const b = 1 + (f.boost || 0) * (0.9 + 0.25 * Math.sin(u * 3.1));   // (a game going on in it: it glows up, breathing)
    f.mat.uniforms.k.value = k * b;
    f.mat.uniforms.t.value = u;
    f.halo.opacity = Math.min(1, 0.7 * k * k * b);
    f.sprite.scale.setScalar(f.haloSize * (1 + (f.boost || 0) * 0.9));
    if (f.light) f.light.intensity = f.base * k * k * b;
  }
}
// The room's color: every orb, the pool's lights and their light at once
function setOrbColor(hex) {
  orbColor.set(hex);
  glowOf(orbColor, orbGlow);
  for (const f of flames) { f.mat.uniforms.color.value.copy(orbGlow); f.halo.color.copy(orbGlow); }
  for (const l of colorLights) l.color.copy(orbColor);
  padMat.color.copy(orbColor).multiplyScalar(0.85);
  rimTube.color.copy(orbColor).multiplyScalar(1.7);
  rimGlow.uniforms.uColor.value.copy(orbColor);
}
// The rim lights (Nate, Dec 12): glowing strips at the water line all the way round the room's base and round the
// platform and the path, washing their color into the pool near them; they take the room's color
const rimTube = new THREE.MeshBasicMaterial({ color: orbColor.clone().multiplyScalar(1.7), toneMapped: false });
const rimGlow = new THREE.ShaderMaterial({
  uniforms: { uColor: { value: orbColor.clone() }, uTime: { value: 0 }, uK: { value: 1 } },
  vertexShader: `varying vec2 vUv; varying vec3 vW; void main() { vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
  fragmentShader: `uniform vec3 uColor; uniform float uTime, uK; varying vec2 vUv; varying vec3 vW;
    void main() {
      float d = vUv.y;                                                   // (0 at the strip, 1 at the far edge of the glow)
      float a = exp(-d * 3.4) * (1.0 - smoothstep(0.75, 1.0, d));
      a *= 0.88 + 0.12 * sin(vW.x * 1.7 + vW.z * 1.3 - uTime * 1.6) * sin(vW.x * 0.6 - vW.z * 0.9 + uTime * 0.9);   // (a slow shimmer, like light through moving water)
      gl_FragColor = vec4(uColor * a * 2.2 * uK, a);
    }`,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide
});

// =====================================================================================================================
export function buildTemple() {
  const group = new THREE.Group(), fx = new THREE.Group();
  group.add(fx);
  const views = makeViews(group, SUN_DIR);   // (the sky, the four views, the clouds and the mist)
  const blockers = [];
  const floors = [];   // (what you can click to walk to)

  // ----- The platform and the four paths (one to every side's middle arch), with the submerged step round them -----
  const platTop = boxAt(PLAT * 2, -POOL_Y, PLAT * 2, 0, POOL_Y / 2, 0, floorMat, group, TILE_SPAN, false);
  floors.push(platTop);
  boxAt((PLAT + STEP_W) * 2, STEP_Y - POOL_Y, (PLAT + STEP_W) * 2, 0, (POOL_Y + STEP_Y) / 2, 0, floorMat, group, TILE_SPAN, false);
  const pathLen = INNER - PLAT, pathMid = PLAT + pathLen / 2;
  for (const [sx, sz] of ARMS) {
    const alongZ = sz !== 0;
    floors.push(boxAt(alongZ ? PATH * 2 : pathLen, -POOL_Y, alongZ ? pathLen : PATH * 2, sx * pathMid, POOL_Y / 2, sz * pathMid, floorMat, group, TILE_SPAN, false));
    boxAt(alongZ ? (PATH + STEP_W) * 2 : pathLen, STEP_Y - POOL_Y, alongZ ? pathLen : (PATH + STEP_W) * 2,
          sx * pathMid, (POOL_Y + STEP_Y) / 2, sz * pathMid, floorMat, group, TILE_SPAN, false);
  }
  // a gold edge round the platform's top and along every path, flush with the stone
  const E = 0.05, seg = PLAT - PATH;
  for (const [sx, sz] of ARMS) for (const s of [-1, 1]) {
    if (sz) {
      boxAt(seg + E, 0.03, E, s * (PATH + seg / 2), -0.012, sz * PLAT, gold, group, 1, false);   // (the platform, either side of the path)
      boxAt(E, 0.03, pathLen, s * PATH, -0.012, sz * pathMid, gold, group, 1, false);           // (the path's edges)
    } else {
      boxAt(E, 0.03, seg + E, sx * PLAT, -0.012, s * (PATH + seg / 2), gold, group, 1, false);
      boxAt(pathLen, 0.03, E, sx * pathMid, -0.012, s * PATH, gold, group, 1, false);
    }
  }

  // ----- The pool: its bottom (the same polished floor, seen through the water), and the water -----
  const bottom = new THREE.Mesh(byPlace(placed(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), 0, POOL_Y, 0), TILE_SPAN), floorMat);
  bottom.receiveShadow = true;
  group.add(bottom);
  const normals = waterNormals();
  // (rich deep teal: thick enough that the sky's reflection doesn't wash it pale)
  const waterMat = new THREE.MeshPhysicalMaterial({ color: 0x07625f, emissive: 0x045a56, emissiveIntensity: 0.8,
    transparent: true, opacity: 0.82, roughness: 0.05, metalness: 0, normalMap: normals, normalScale: new THREE.Vector2(0.2, 0.2),
    envMapIntensity: 0.55, depthWrite: false });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(HALF * 2, HALF * 2).rotateX(-Math.PI / 2), waterMat);
  water.position.y = WATER_Y;
  water.receiveShadow = true;
  fx.add(water);
  floors.push(water);
  // the glowing lights set into the pool's bottom, in rows under the arches' piers
  const lightSpots = [];
  for (let x = -9.6; x <= 9.61; x += 4.8) for (let z = -9.6; z <= 9.61; z += 4.8) {
    if (Math.abs(x) < PLAT + 1 && Math.abs(z) < PLAT + 1) continue;          // (not under the platform)
    if (Math.abs(x) < PATH + 1 || Math.abs(z) < PATH + 1) continue;        // (or the paths)
    lightSpots.push([x, z]);
  }
  const padGeo = new THREE.CylinderGeometry(0.3, 0.3, 0.04, 40);
  const rimGeo = new THREE.TorusGeometry(0.31, 0.025, 10, 48).rotateX(Math.PI / 2);
  for (const [x, z] of lightSpots) {
    const pad = new THREE.Mesh(padGeo, padMat); pad.position.set(x, POOL_Y + 0.02, z); group.add(pad);
    const rim = new THREE.Mesh(rimGeo, gold); rim.position.set(x, POOL_Y + 0.03, z); group.add(rim);
  }
  const poolLights = PHONE ? [[-9.6, -9.6], [9.6, -9.6]] : [[-9.6, -9.6], [9.6, -9.6], [-9.6, 4.8], [9.6, 4.8]];
  for (const [x, z] of poolLights) {
    const l = new THREE.PointLight(TEAL, 22, 9, 1.6);
    l.position.set(x, POOL_Y + 0.25, z);
    group.add(l); colorLights.push(l);
  }

  // ----- The rim lights: round the room's base where the water meets the walls, and round the platform and paths -----
  {
    const RIM_Y = WATER_Y + 0.015, GLOW_W = 2.0;
    const Pp = PLAT + 0.025, Pa = PATH + 0.025, W = INNER - 0.03;
    const inStoneAt = (x, z) => (Math.abs(x) < PLAT && Math.abs(z) < PLAT) || Math.abs(x) < PATH || Math.abs(z) < PATH;
    const tubeGeo = new THREE.BoxGeometry(1, 1, 1);
    function strip(x1, z1, x2, z2) {
      const dx = x2 - x1, dz = z2 - z1, len = Math.hypot(dx, dz), mx = (x1 + x2) / 2, mz = (z1 + z2) / 2, ang = Math.atan2(dx, dz);
      // which side is water (the glow spreads that way)
      let nx = dz / len, nz = -dx / len;
      const tx = mx + nx * 0.4, tz = mz + nz * 0.4;
      if (inStoneAt(tx, tz) || Math.abs(tx) > INNER || Math.abs(tz) > INNER) { nx = -nx; nz = -nz; }
      // the bright tube itself, on the stone's face at the water line
      const tube = new THREE.Mesh(tubeGeo, rimTube); tube.scale.set(0.06, 0.05, len + 0.05);
      tube.position.set(mx - nx * 0.005, RIM_Y, mz - nz * 0.005); tube.rotation.y = ang; tube.raycast = () => {}; group.add(tube);
      // its glow on the water, spreading out into the pool
      const g = new THREE.PlaneGeometry(len, GLOW_W); g.rotateX(-Math.PI / 2);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));   // (uv.y: 0 at the strip's edge)
      const glow = new THREE.Mesh(g, rimGlow);
      glow.rotation.y = ang + Math.PI / 2;
      glow.position.set(mx + nx * GLOW_W / 2, WATER_Y + 0.006, mz + nz * GLOW_W / 2);
      // (make the glow's strip edge face the tube: flip it if it came out backwards)
      const e = new THREE.Vector3(0, 0, -GLOW_W / 2).applyEuler(glow.rotation);
      if (e.x * nx + e.z * nz > 0) glow.rotation.y += Math.PI;
      glow.raycast = () => {}; fx.add(glow);
    }
    // round the room's base (every path meets its wall in the middle: the strips stop either side of it)
    for (const s of [-1, 1]) {
      strip(-W, s * W, -Pa, s * W); strip(Pa, s * W, W, s * W);
      strip(s * W, -W, s * W, -Pa); strip(s * W, Pa, s * W, W);
    }
    // round the platform and down both sides of every path
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      strip(sx * Pa, sz * W, sx * Pa, sz * Pp); strip(sx * Pa, sz * Pp, sx * Pp, sz * Pp);
      strip(sx * Pp, sz * Pp, sx * Pp, sz * Pa); strip(sx * Pp, sz * Pa, sx * W, sz * Pa);
    }
  }

  // ----- The four open arcades: a marble wall with five tall round arches on every side -----
  const archShape = () => {
    const s = new THREE.Shape();
    s.moveTo(-HALF, POOL_Y); s.lineTo(HALF, POOL_Y); s.lineTo(HALF, TOP); s.lineTo(-HALF, TOP); s.lineTo(-HALF, POOL_Y);
    for (let k = 0; k < BAYS; k++) {
      const cx = -INNER + BAY * (k + 0.5), r = OPEN_W / 2;
      const h = new THREE.Path();
      h.moveTo(cx - r, 0); h.lineTo(cx + r, 0); h.lineTo(cx + r, ARCH_SPRING);
      h.absarc(cx, ARCH_SPRING, r, 0, Math.PI, false);
      h.lineTo(cx - r, 0);
      s.holes.push(h);
    }
    return s;
  };
  // each side: [turn, where the outer face is]
  const SIDES = [[0, 'far'], [Math.PI / 2, 'left'], [-Math.PI / 2, 'right'], [Math.PI, 'back']];
  for (const [turn] of SIDES) {
    const geo = new THREE.ExtrudeGeometry(archShape(), { depth: WALL_T, bevelEnabled: false, curveSegments: 28 });
    geo.translate(0, 0, -HALF);      // (its outer face on the room's edge, its inner face 0.8 m in)
    geo.rotateY(turn);
    mesh(byPlace(geo, MARBLE_SPAN), colMarble, group);
  }
  const colH = ARCH_SPRING + OPEN_W / 2 + 0.2;    // (the top of the arches: the gold band runs just above it)

  // ----- A balustrade across every arch: a marble plinth, vase-turned balusters, a rail with a gold cap, and a teal
  // crystal jewel at its middle -----
  const balProfile = [[0.06, 0], [0.06, 0.05], [0.045, 0.08], [0.05, 0.16], [0.075, 0.3], [0.07, 0.42], [0.04, 0.55], [0.035, 0.6], [0.055, 0.63], [0.055, 0.68]];
  const balGeo = new THREE.LatheGeometry(balProfile.map(([r, y]) => new THREE.Vector2(r, y)), 20);
  const spots = [];
  const railAt = (turn) => {
    for (let k = 0; k < BAYS; k++) {
      if (k === MID || k === 0 || k === BAYS - 1) continue;   // (the middle arch opens onto its balcony; the far ones are windows)
      const cx = -INNER + BAY * (k + 0.5), z = -HALF + WALL_T / 2;
      const put = (gx, gz) => { const v = new THREE.Vector3(gx, 0, gz).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn); return v; };
      const mid = put(cx, z);
      const L = OPEN_W;
      const plinth = placed(new THREE.BoxGeometry(L, 0.14, 0.36), 0, 0.07, 0, turn); plinth.translate(mid.x, 0, mid.z);
      mesh(byPlace(plinth, MARBLE_SPAN), colMarble, group);
      const rail = placed(new THREE.BoxGeometry(L, 0.12, 0.34), 0, RAIL_H - 0.1, 0, turn); rail.translate(mid.x, 0, mid.z);
      mesh(byPlace(rail, MARBLE_SPAN), colMarble, group);
      const cap = placed(new THREE.BoxGeometry(L, 0.035, 0.36), 0, RAIL_H - 0.025, 0, turn); cap.translate(mid.x, 0, mid.z);
      mesh(cap, gold, group);
      const n = Math.floor(L / 0.27);
      for (let i = 0; i < n; i++) {
        if (Math.abs(i - (n - 1) / 2) < 0.6) continue;   // (the middle one makes room for the jewel's post)
        spots.push(put(cx - L / 2 + (i + 0.5) * (L / n), z));
      }
      // the jewel: a teal crystal orb in a gold cup on a marble post at the rail's middle
      const post = placed(new THREE.BoxGeometry(0.2, RAIL_H - 0.14, 0.24), mid.x, 0.14 + (RAIL_H - 0.14) / 2, mid.z);
      mesh(byPlace(post, MARBLE_SPAN), colMarble, group);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.08, 24), gold);
      cup.position.set(mid.x, RAIL_H + 0.04, mid.z); group.add(cup);
      const o = orb(0.085); o.position.set(mid.x, RAIL_H + 0.13, mid.z); group.add(o);   // (its halo lights the gold cap round it)
    }
  };
  // (no railings left in the arches: every arch is now a window or a balcony; railAt is kept for later)

  // ----- The windows: in every arch but the balcony one, a low marble wall with a gold cap up to railing height, and
  // stained glass above it in a slim gold frame with a gold bar where the arch starts to curve -----
  const SILL = RAIL_H, FR = 0.05;   // (the low wall's height; the frame's width)
  const archPath = (cx, r, y0, reverse) => {   // an arch's outline from y0 up (reverse: the other way round, for a hole)
    const p = reverse ? new THREE.Path() : new THREE.Shape();
    if (!reverse) { p.moveTo(cx - r, y0); p.lineTo(cx + r, y0); p.lineTo(cx + r, ARCH_SPRING); p.absarc(cx, ARCH_SPRING, r, 0, Math.PI, false); p.lineTo(cx - r, y0); }
    else { p.moveTo(cx - r, y0); p.lineTo(cx - r, ARCH_SPRING); p.absarc(cx, ARCH_SPRING, r, Math.PI, 0, true); p.lineTo(cx + r, y0); p.lineTo(cx - r, y0); }
    return p;
  };
  for (const [turn] of SIDES) for (let k = 0; k < BAYS; k++) {
    if (k === MID) continue;   // (the balcony)
    const cx = -INNER + BAY * (k + 0.5), r = OPEN_W / 2, zc = -HALF + WALL_T / 2;
    const put = g => { g.translate(0, 0, zc); g.rotateY(turn); return g; };
    // the low wall and its gold cap
    mesh(byPlace(put(placed(new THREE.BoxGeometry(OPEN_W, SILL, WALL_T), cx, SILL / 2, 0)), MARBLE_SPAN), colMarble, group);
    mesh(put(placed(new THREE.BoxGeometry(OPEN_W + 0.02, 0.035, WALL_T + 0.04), cx, SILL + 0.0175, 0)), gold, group, false);
    // the frosted glass
    const glass = new THREE.Mesh(put(new THREE.ShapeGeometry(archPath(cx, r, SILL, false), 40)), views.windowMat);
    glass.raycast = () => {};
    group.add(glass);
    // its slim gold frame, and a gold bar across where the arch starts to curve
    const fr = archPath(cx, r, SILL, false); fr.holes.push(archPath(cx, r - FR, SILL + FR, true));
    mesh(put(new THREE.ExtrudeGeometry(fr, { depth: 0.06, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -0.03)), gold, group, false);
    mesh(put(placed(new THREE.BoxGeometry(OPEN_W - FR, FR * 0.8, 0.05), cx, ARCH_SPRING, 0)), gold, group, false);
  }

  // ----- The balconies: out of every side's middle arch, a half round marble floor reaching out over the clouds, two
  // tiers under it with gold bands, and the same balustrade round its edge with a jewel at its far point -----
  const flat = (r1, r2, h, y0) => {   // a flat half disc (or half ring) against the outer wall, from height y0 up h
    const sh = new THREE.Shape();
    sh.moveTo(-r2, 0); sh.absarc(0, 0, r2, Math.PI, 2 * Math.PI, false);
    if (r1 > 0) { sh.lineTo(r1, 0); sh.absarc(0, 0, r1, 2 * Math.PI, Math.PI, true); }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: false, curveSegments: 56 });
    g.rotateX(Math.PI / 2); g.translate(0, y0 + h, -HALF);   // (reaching out from the wall's outer face)
    return g;
  };
  const RC = BALC - 0.2;   // (the balustrade's line)
  for (const [turn] of SIDES) {
    const put = g => { g.rotateY(turn); return g; };
    floors.push(mesh(byPlace(put(flat(0, BALC, 0.32, -0.32)), TILE_SPAN), [floorMat, colMarble], group));
    mesh(put(flat(BALC - 0.03, BALC + 0.03, 0.06, -0.2)), gold, group, false);
    mesh(byPlace(put(flat(0, BALC - 0.35, 0.35, -0.67)), MARBLE_SPAN), colMarble, group);
    mesh(put(flat(BALC - 0.38, BALC - 0.31, 0.05, -0.56)), gold, group, false);
    mesh(byPlace(put(flat(0, BALC - 0.9, 0.42, -1.09)), MARBLE_SPAN), colMarble, group);
    mesh(put(flat(BALC - 0.93, BALC - 0.86, 0.05, -0.96)), gold, group, false);
    // the balustrade round its edge: plinth, rail, gold cap, balusters
    mesh(byPlace(put(flat(RC - 0.18, RC + 0.18, 0.14, 0)), MARBLE_SPAN), colMarble, group);
    mesh(byPlace(put(flat(RC - 0.17, RC + 0.17, 0.12, RAIL_H - 0.16)), MARBLE_SPAN), colMarble, group);
    mesh(put(flat(RC - 0.18, RC + 0.18, 0.035, RAIL_H - 0.0425)), gold, group, false);
    const n = Math.floor(Math.PI * RC / 0.27);
    for (let i = 0; i < n; i++) {
      if (Math.abs(i - (n - 1) / 2) < 0.6) continue;   // (room for the jewel's post at the far point)
      const a = Math.PI + (i + 0.5) / n * Math.PI;
      spots.push(new THREE.Vector3(RC * Math.cos(a), 0, RC * Math.sin(a) - HALF).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    }
    // the jewel at the far point: a crystal orb in a gold cup on a marble post
    const far = new THREE.Vector3(0, 0, -HALF - RC).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    mesh(byPlace(placed(new THREE.BoxGeometry(0.24, RAIL_H - 0.14, 0.2), far.x, 0.14 + (RAIL_H - 0.14) / 2, far.z, turn), MARBLE_SPAN), colMarble, group);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.05, 0.08, 24), gold);
    cup.position.set(far.x, RAIL_H + 0.04, far.z); group.add(cup);
    const o = orb(0.085); o.position.set(far.x, RAIL_H + 0.13, far.z); group.add(o);
  }
  const bal = new THREE.InstancedMesh(balGeo, colMarble, spots.length);
  { const m = new THREE.Matrix4(); spots.forEach((p, i) => { m.makeTranslation(p.x, 0.14, p.z); bal.setMatrixAt(i, m); }); }
  bal.castShadow = true; bal.receiveShadow = true;
  group.add(bal);
  // (balusters get cylinder-ish picture positions from their own shape: fine at this size)

  // ----- The ceiling: marble with a round opening to the sky over the table, gold ribs in a grid, gold bands -----
  // (the ribs line up with the arches' piers)
  const ceil = new THREE.Shape();
  ceil.moveTo(-HALF - WALL_T, -HALF - WALL_T); ceil.lineTo(HALF + WALL_T, -HALF - WALL_T); ceil.lineTo(HALF + WALL_T, HALF + WALL_T); ceil.lineTo(-HALF - WALL_T, HALF + WALL_T);
  const hole = new THREE.Path(); hole.absarc(0, 0, OCULUS, 0, Math.PI * 2, true); ceil.holes.push(hole);
  const ceilGeo = new THREE.ExtrudeGeometry(ceil, { depth: 0.45, bevelEnabled: false, curveSegments: 64 });
  ceilGeo.rotateX(Math.PI / 2); ceilGeo.translate(0, TOP + 0.45, 0);   // (its underside at the ceiling height)
  mesh(byPlace(ceilGeo, MARBLE_SPAN * 1.5), wallMarble, group);
  const oculusRim = new THREE.Mesh(new THREE.TorusGeometry(OCULUS, 0.1, 16, 96).rotateX(Math.PI / 2), gold);
  oculusRim.position.y = TOP - 0.02; group.add(oculusRim);
  const oculusRim2 = new THREE.Mesh(new THREE.TorusGeometry(OCULUS + 0.35, 0.05, 12, 96).rotateX(Math.PI / 2), gold);
  oculusRim2.position.y = TOP - 0.01; group.add(oculusRim2);
  for (let k = 1; k < BAYS; k++) {   // the ribs; the inner ones stop at the opening
    const a = -INNER + BAY * k;
    if (Math.abs(a) > OCULUS) {
      boxAt(0.2, 0.24, INNER * 2, a, TOP - 0.12, 0, goldSoft, group, 1, false);
      boxAt(INNER * 2, 0.24, 0.2, 0, TOP - 0.12, a, goldSoft, group, 1, false);
    } else {
      const from = Math.sqrt(Math.max(0, (OCULUS + 0.3) ** 2 - a * a)), len = INNER - from;
      for (const sd of [-1, 1]) {
        boxAt(0.2, 0.24, len, a, TOP - 0.12, sd * (from + len / 2), goldSoft, group, 1, false);
        boxAt(len, 0.24, 0.2, sd * (from + len / 2), TOP - 0.12, a, goldSoft, group, 1, false);
      }
    }
  }
  // a gold band right round the hall just above the arches
  const bandY = colH + 0.12;
  for (const [w, d, x, z] of [[INNER * 2, 0.06, 0, -INNER + 0.03], [0.06, INNER * 2, -INNER + 0.03, 0], [0.06, INNER * 2, INNER - 0.03, 0], [INNER * 2, 0.06, 0, INNER - 0.03]]) {
    boxAt(w, 0.14, d, x, bandY, z, gold, group, 1, false);
  }

  // ----- Four gold stands at the platform's corners, each holding a glowing crystal orb (30% smaller, Nate Dec 4) -----
  const STAND = 0.7;   // (the stands' size: 70% of the first ones)
  const standProfile = [[0.26, 0], [0.26, 0.06], [0.2, 0.1], [0.08, 0.2], [0.05, 0.5], [0.07, 0.9], [0.045, 1.2], [0.05, 1.32], [0.16, 1.42], [0.18, 1.46]];
  // (Nate, Dec 17: white marble stands) the column in the arcades' marble, a gold cup under the orb, a gold ring at the foot
  const standGeo = new THREE.LatheGeometry(standProfile.slice(0, 8).map(([r, y]) => new THREE.Vector2(r * STAND, y * STAND)), 40);
  { const uv = standGeo.attributes.uv;   // (the marble at its real size: once round is about 1 m, the picture spans 3.2 m)
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.0 / MARBLE_SPAN, uv.getY(i) * 1.46 * STAND / MARBLE_SPAN); }
  const cupGeo = new THREE.LatheGeometry(standProfile.slice(7).map(([r, y]) => new THREE.Vector2(r * STAND, y * STAND)), 40);
  const footRing = new THREE.TorusGeometry(0.262 * STAND, 0.012, 10, 48).rotateX(Math.PI / 2);
  const ORB_UP = 1.62 * STAND, ORB_R = 0.2 * STAND;
  const SC = PLAT - 0.45;
  const standOrbs = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const st = new THREE.Mesh(standGeo, colMarble); st.position.set(sx * SC, 0, sz * SC); st.castShadow = true; st.receiveShadow = true; group.add(st);
    const cup = new THREE.Mesh(cupGeo, gold); cup.position.copy(st.position); cup.castShadow = true; group.add(cup);
    const ring = new THREE.Mesh(footRing, gold); ring.position.set(sx * SC, 0.03 * STAND, sz * SC); group.add(ring);
    const o = orb(ORB_R, PHONE ? null : new THREE.PointLight(TEAL, 4.5, 3.6, 2));   // (its light on the gold stand and the floor round it)
    standOrbs.push({ x: sx * SC, y: ORB_UP, z: sz * SC, flame: flames[flames.length - 1] });
    o.position.set(sx * SC, ORB_UP, sz * SC); group.add(o);
    blockers.push({ x: sx * SC, z: sz * SC, r: 0.4 });
  }

  // ----- The back wall, where you come in: the way home (a small portal, built in olympus.js) one pier out to the
  // right of the middle arch (as you look out through it), the light panel and the dark switch one pier out to the left
  const PIER_X = BAY * 1.5;   // (the middle of the second pier out from the middle arch)
  const HOME_PORTAL = { x: -PIER_X, y: 1.5, z: INNER, ry: Math.PI };
  const LIGHT_PANEL = { x: PIER_X, y: 1.3, z: INNER - 0.002, ry: Math.PI };
  const DARK_PANEL = { x: PIER_X, y: 1.58, z: INNER - 0.002, ry: Math.PI };

  // ----- Light: soft daylight everywhere, and the sun, high, shining down through the oculus -----
  // (these two belong to the scene itself, so the board still has light while the room steps away in a game)
  const hemi = new THREE.HemisphereLight(0xe4f0ff, 0xcab89a, 1.15);
  const sun = new THREE.DirectionalLight(0xfff0d8, 3.2);
  sun.position.copy(SUN_DIR).multiplyScalar(40);
  sun.castShadow = true;
  sun.shadow.mapSize.set(PHONE ? 1024 : 2048, PHONE ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 10, far: 80 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);

  // The dark switch: the sun and the daylight go down, the sky overhead turns to night. The orbs, jewels, pool lights
  // and rim lights all glow on their own, so they carry the room.
  // Dark is for mood (Nate: "dark enough so the neons color the room"): what little light is left takes the room's
  // color, the colored pool and stand lights turn up, and four soft colored lights high in the hall wash the walls and
  // ceiling in it.
  const shiny = [floorMat, colMarble, wallMarble, gold, goldSoft].map(m => ({ m, base: m.envMapIntensity }));
  const colorBase = colorLights.map(l => l.intensity);
  const moodLights = [];
  for (const [x, z] of PHONE ? [[-6, -6], [6, 6]] : [[-6, -6], [6, -6], [-6, 6], [6, 6]]) {
    const l = new THREE.PointLight(orbColor, 0, 16, 1.4);
    l.position.set(x, TOP - 1.2, z); group.add(l); moodLights.push(l);
  }
  let darkNow = 0;
  const DARK_BG = new THREE.Color(0x02030a), DAY_SKYLIGHT = new THREE.Color(0xe4f0ff), tint = new THREE.Color();
  function setDark(k) {
    darkNow = k;
    tint.copy(orbColor).lerp(new THREE.Color(0xffffff), 0.15);
    hemi.intensity = 1.15 + (0.04 - 1.15) * k;
    hemi.color.copy(DAY_SKYLIGHT).lerp(tint, k);
    sun.intensity = 3.2 * (1 - k);
    sun.visible = k < 0.999;
    for (const s of shiny) s.m.envMapIntensity = s.base * (1 - 0.75 * k);   // (the polish's shine goes down with the light)
    colorLights.forEach((l, i) => { if (colorBase[i] != null) l.intensity = colorBase[i] * (1 + 0.7 * k); });
    for (const l of moodLights) { l.color.copy(orbColor); l.intensity = 4 * k; }
    views.setDark(k);
  }
  const setRoomColor = hex => { setOrbColor(hex); setDark(darkNow); };   // (dark, the room's light follows the color too)
  scene.background = new THREE.Color(0xdbe9f7);

  // ----- Petals: rich purple, drifting slowly on the water, bobbing a little (none for now: NP is 0) -----
  const petalShape = new THREE.Shape();
  petalShape.moveTo(0, -0.04);
  petalShape.bezierCurveTo(0.034, -0.03, 0.04, 0.02, 0, 0.045);
  petalShape.bezierCurveTo(-0.04, 0.02, -0.034, -0.03, 0, -0.04);
  const petalGeo = new THREE.ShapeGeometry(petalShape, 8);
  petalGeo.rotateX(-Math.PI / 2);
  petalGeo.scale(1.9, 1, 1.9);   // (about 16 cm long: big enough to read from standing height)
  { const p = petalGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, (x * x * 3 + z * z * 1.2)); } petalGeo.computeVertexNormals(); }
  const petalMat = new THREE.MeshPhysicalMaterial({ color: PURPLE, roughness: 0.42, sheen: 0.8, sheenColor: new THREE.Color(0xb46cff), sheenRoughness: 0.4,
    emissive: 0x24063f, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  const NP = 0;   // (petals off for now, Nate Dec 17; they were PHONE ? 140 : 320)
  const petals = new THREE.InstancedMesh(petalGeo, petalMat, NP);
  petals.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const pState = [];
  let ps = 5;
  const prand = () => { ps = (ps * 16807) % 2147483647; return ps / 2147483647; };
  const inStone = (x, z, m = 0) => (Math.abs(x) < PLAT + STEP_W + m && Math.abs(z) < PLAT + STEP_W + m) || Math.abs(x) < PATH + STEP_W + m || Math.abs(z) < PATH + STEP_W + m;
  const LIM = INNER - 0.15;
  for (let i = 0; i < NP; i++) {
    let x, z;
    do { x = (prand() * 2 - 1) * LIM; z = (prand() * 2 - 1) * LIM; } while (inStone(x, z, 0.1));
    const a = prand() * Math.PI * 2, sp = 0.02 + prand() * 0.04;
    pState.push({ x, z, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, kx: 0, kz: 0, rot: prand() * 6.28, spin: (prand() - 0.5) * 0.3, ph: prand() * 6.28, s: 0.75 + prand() * 0.6 });
  }
  fx.add(petals);

  // ----- Ripples and splashes round anyone wading -----
  const rippleMat = new THREE.MeshBasicMaterial({ color: 0xd8fffb, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const ripples = [];
  for (let i = 0; i < 28; i++) {
    const r = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), rippleMat.clone());
    r.visible = false; r.position.y = WATER_Y + 0.004;
    fx.add(r); ripples.push({ m: r, t: 1 });
  }
  let rippleAt = 0;
  function ripple(x, z, size = 1) {
    const r = ripples[rippleAt]; rippleAt = (rippleAt + 1) % ripples.length;
    r.m.position.x = x; r.m.position.z = z; r.t = 0; r.size = size; r.m.visible = true;
  }
  const ND = PHONE ? 160 : 320, dropPos = new Float32Array(ND * 3), dropVel = new Float32Array(ND * 3), dropLife = new Float32Array(ND);
  const dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  const drops = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: 0xe6fffc, size: 0.035, transparent: true, opacity: 0.85, depthWrite: false }));
  drops.frustumCulled = false;
  drops.raycast = () => {};   // (clicks pass through the drops)
  fx.add(drops);
  for (let i = 0; i < ND; i++) dropPos[i * 3 + 1] = -50;
  let dropAt = 0;
  function splash(x, z, n, power = 1) {
    for (let k = 0; k < n; k++) {
      const i = dropAt; dropAt = (dropAt + 1) % ND;
      const a = Math.random() * Math.PI * 2, s = (0.3 + Math.random() * 0.6) * power;
      dropPos[i * 3] = x + Math.cos(a) * 0.12 * power; dropPos[i * 3 + 1] = WATER_Y + 0.02; dropPos[i * 3 + 2] = z + Math.sin(a) * 0.12 * power;
      dropVel[i * 3] = Math.cos(a) * s; dropVel[i * 3 + 1] = (1.2 + Math.random() * 1.1) * (0.6 + power * 0.4); dropVel[i * 3 + 2] = Math.sin(a) * s;
      dropLife[i] = 1;
    }
  }
  // Landing a jump in the water: a big splash, two rings, and the petals round it pushed away
  function land(x, z) {
    if (depthAt(x, z) <= 0) return;
    ripple(x, z, 2.6); ripple(x, z, 1.5); splash(x, z, PHONE ? 30 : 55, 2);
    for (const p of pState) {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      if (d < 2.2 && d > 0.01) { const k = (2.2 - d) * 0.55; p.kx += dx / d * k; p.kz += dz / d * k; }
    }
  }
  const lastSpot = {};

  // ----- Where you're standing -----
  function depthAt(x, z) {
    if (Math.abs(x) <= PLAT && Math.abs(z) <= PLAT) return 0;
    if (Math.abs(x) <= PATH || Math.abs(z) <= PATH) return 0;
    if (Math.max(Math.abs(x), Math.abs(z)) >= INNER) return 0;   // (in a middle arch, or out on a balcony)
    return -POOL_Y;
  }
  // ----- Where you can walk: the hall, through the middle arches, and out on the balconies -----
  const WALK_IN = INNER - 0.45, WALK_GAP = OPEN_W / 2 - 0.3, WALK_OUT = BALC - 0.55, WALL_MID = (INNER + HALF) / 2, ON_BALC = HALF + 0.25;
  function walkClamp(x, z) {
    const alongZ = Math.abs(z) >= Math.abs(x);
    const sgn = Math.sign(alongZ ? z : x) || 1;
    let out = Math.abs(alongZ ? z : x), side = alongZ ? x : z;
    side = Math.max(-WALK_IN, Math.min(WALK_IN, side));
    if (out > WALK_IN) {
      if (Math.abs(side) <= WALK_GAP && out < ON_BALC) { /* in the arch */ }
      else if (out >= WALL_MID) {   // (out on the balcony: inside its half circle, off the wall)
        out = Math.max(out, ON_BALC);
        const dy = out - HALF, r = Math.hypot(side, dy);
        if (r > WALK_OUT) { side *= WALK_OUT / r; out = Math.max(ON_BALC, HALF + dy * WALK_OUT / r); }
      } else if (out > WALK_IN + 0.15) side = Math.sign(side) * WALK_GAP;   // (inside the arch: kept between its sides)
      else out = WALK_IN;                                                     // (against the wall)
    }
    return alongZ ? [side, sgn * out] : [sgn * out, side];
  }

  // ----- The room's reflections: a snapshot from above the path, of the hall and the sky -----
  const pmrem = new THREE.PMREMGenerator(renderer);
  const cubeRT = new THREE.WebGLCubeRenderTarget(PHONE ? 128 : 256, { type: THREE.HalfFloatType });
  const cubeCam = new THREE.CubeCamera(0.1, 150, cubeRT);
  cubeCam.position.set(0, 3.4, 7.5);
  scene.add(cubeCam);
  let env = null;
  function snap(hide = []) {
    const all = [fx, ...hide, ...(darkNow > 0.5 ? views.parts : [])], was = all.map(o => o.visible);   // (dark: no sky or views in the polish)
    all.forEach(o => { o.visible = false; });
    const envWas = scene.environment; scene.environment = null;
    const bgWas = scene.background;
    if (darkNow > 0.5) scene.background = DARK_BG;   // (and night black behind it all)
    cubeCam.update(renderer, scene);
    scene.background = bgWas;
    scene.environment = envWas;
    all.forEach((o, i) => { o.visible = was[i]; });
    const next = pmrem.fromCubemap(cubeRT.texture);
    if (env) env.dispose();
    env = next;
    scene.environment = env.texture;
  }

  // ----- Every frame -----
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  function update(dt, t, walkers = [], me = null) {
    // Walking at a side? Its view takes over, filling as you approach. (Nate, Dec 25: it has to be whole before you
    // can see that it isn't, so it finishes at the doorway, not out past it.) The side is whichever wall you are
    // nearest, never two at once: near a corner two arms both read as "out", and taking the last one popped.
    const RAMP = 4.5;              // how far back from the doorway it starts filling, in meters
    let side = -1, f = 0;
    if (me) {
      let best = -Infinity;
      ARMS.forEach(([sx, sz], i) => {
        const out = me.x * sx + me.z * sz;
        if (out > best) { best = out; side = i; }
      });
      f = Math.min(1, Math.max(0, (best - (INNER - RAMP)) / RAMP));   // (0 further in than that, 1 at the doorway)
      if (f <= 0) side = -1;
    }
    views.setFocus(side, f * f * (3 - 2 * f), dt);
    normals.offset.set(t * 0.012, t * 0.007);
    rimGlow.uniforms.uTime.value = t;
    flicker(t);
    views.update(t);
    // petals
    for (let i = 0; i < NP; i++) {
      const p = pState[i];
      p.x += (p.vx + p.kx) * dt; p.z += (p.vz + p.kz) * dt; p.rot += p.spin * dt;
      const fade = Math.exp(-dt * 1.4); p.kx *= fade; p.kz *= fade;   // (a push from a splash slows back down to the drift)
      if (Math.abs(p.x) > LIM) { p.vx = -p.vx; p.x = Math.sign(p.x) * LIM; }
      if (Math.abs(p.z) > LIM) { p.vz = -p.vz; p.z = Math.sign(p.z) * LIM; }
      if (inStone(p.x, p.z)) { p.x -= p.vx * dt * 2; p.z -= p.vz * dt * 2; p.vx = -p.vx; p.vz = -p.vz; }
      for (const w of walkers) {   // (people wading push the petals gently aside)
        const dx = p.x - w.x, dz = p.z - w.z, d = Math.hypot(dx, dz);
        if (d < 0.45 && d > 0.001 && depthAt(w.x, w.z) > 0) { p.x += dx / d * (0.45 - d) * 0.5; p.z += dz / d * (0.45 - d) * 0.5; }
      }
      const bob = Math.sin(t * 1.3 + p.ph) * 0.004;
      e.set(Math.sin(t * 1.1 + p.ph) * 0.12, p.rot, Math.cos(t * 0.9 + p.ph) * 0.12);
      q.setFromEuler(e);
      v.set(p.x, WATER_Y + 0.006 + bob, p.z);
      sc.setScalar(p.s);
      m4.compose(v, q, sc);
      petals.setMatrixAt(i, m4);
    }
    petals.instanceMatrix.needsUpdate = true;
    // ripples where people wade: small for walking, spray and a wake for running (in the air: nothing till they land)
    for (const w of walkers) {
      const d = depthAt(w.x, w.z), last = lastSpot[w.id];
      if (d <= 0) { lastSpot[w.id] = null; continue; }
      if (w.air) continue;
      if (!last) { lastSpot[w.id] = { x: w.x, z: w.z }; ripple(w.x, w.z, 1.3); splash(w.x, w.z, 18); continue; }   // (stepping in: a splash)
      const stride = w.run ? 0.55 : 0.32;
      if (Math.hypot(w.x - last.x, w.z - last.z) > stride) {
        last.x = w.x; last.z = w.z;
        if (w.run) { ripple(w.x, w.z, 1.25); splash(w.x, w.z, PHONE ? 8 : 14, 1.4); }
        else { ripple(w.x, w.z, 0.9); splash(w.x, w.z, 5); }
      }
    }
    for (const r of ripples) {
      if (!r.m.visible) continue;
      r.t += dt / 1.6;
      if (r.t >= 1) { r.m.visible = false; continue; }
      const s = (0.12 + r.t * 0.85) * r.size;
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = (1 - r.t) * 0.5;
    }
    for (let i = 0; i < ND; i++) {
      if (dropLife[i] <= 0) continue;
      dropVel[i * 3 + 1] -= 9.8 * dt;
      dropPos[i * 3] += dropVel[i * 3] * dt; dropPos[i * 3 + 1] += dropVel[i * 3 + 1] * dt; dropPos[i * 3 + 2] += dropVel[i * 3 + 2] * dt;
      if (dropPos[i * 3 + 1] < WATER_Y) { dropLife[i] = 0; dropPos[i * 3 + 1] = -50; }
    }
    dropGeo.attributes.position.needsUpdate = true;
  }

  for (const f of [...floors, petals]) f.userData.floor = true;   // (a click on the water or a petal walks you there)
  // the four stand orbs, for game sessions (sessions.js): where they are, and making one glow up while a game's in it
  const stands = standOrbs.map(o => ({ x: o.x, y: o.y, z: o.z }));
  const glowStand = (i, on) => { if (standOrbs[i]) standOrbs[i].flame.boost = on ? 1 : 0; };
  // a random spot floating over the pool (away from the platform, the path and the walls), for more games than stands
  function poolSpot() {
    for (let n = 0; n < 40; n++) {
      const x = (Math.random() * 2 - 1) * (INNER - 1.5), z = (Math.random() * 2 - 1) * (INNER - 1.5);
      if (Math.max(Math.abs(x), Math.abs(z)) < PLAT + 1.2) continue;
      if (Math.abs(x) < PATH + 1 || Math.abs(z) < PATH + 1) continue;
      return { x, y: 1.1 + Math.random() * 0.6, z };
    }
    return { x: -INNER + 3, y: 1.3, z: -INNER + 3 };
  }
  return { group, fx, HALF, INNER, TOP, ready: Promise.all([ready, views.ready]), depthAt, walkClamp, setDark, DARK_PANEL, waterY: WATER_Y, blockers, snap, update, land, PATH, PLAT, SKY: 0xdbe9f7,
           setOrbColor: setRoomColor, HOME_PORTAL, LIGHT_PANEL, stands, glowStand, poolSpot };
}
// >>>>> END OF FILE: Haven/rooms/olympus/temple.js <<<<<
