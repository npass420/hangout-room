// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/views.js <<<<<
// Olympus's views: what you see out of the arches, a different place and a different time of day on every side
// (Nate, Dec 17: "the center of time"). Each side keeps its own time; where two sides meet (behind the corner walls)
// they fade into each other, and the sky, the cloud sea and the mist take each side's colors the same way.
//   Front (straight ahead as you come in, -z): Day, the giant stone arch        views/view_day.jpg
//   Right (+x):                                Dusk, the cliff and waterfall    views/view_dusk.jpg
//   Back (where you come in, +z):              Night, the peak, teal moon, glowing falls  views/view_night.jpg
//   Left (-x):                                 Dawn, the sky waterfall          views/view_dawn.jpg
// How it's built (you can't go there, so the pictures can be flat and still look huge):
//   - the sky: a big dome, each side's colors from its picture's sky, fading up to the day sky overhead (the oculus)
//   - the pictures: on one big ring round the temple (70 m out), each filling its own side and a little past it
//     (stretched a bit wider than tall), its peak high in the arches; at the corners the two pictures fade into
//     each other.
//   - the cloud sea far below (drawn in code), tinted to each side, hiding the pictures' bottoms
//   - a band of slow drifting mist where the pictures meet the clouds
//   - overhead (through the oculus): the plain day sky with the sun; with the dark switch on, a night sky with stars
//   makeViews(group, sunDir)  gives back { update(t), ready (a promise: the pictures are in), setDark(k) (0 day, 1 dark),
//                             parts (the sky, pictures, clouds and mist: left out of the dark hall's reflections),
//                             setFocus(side, f, dt) (out on a balcony: that side takes over all the way round),
//                             windowMat (frosted glass showing the views behind it, blurred) }
//   On a balcony you're in that side's world: its picture stretches wider, the other three fade away, and the sky,
//   clouds and mist all take its colors all the way round (Nate, Dec 17: the corner blends looked rough from there).
// Every number here is baked (Nate judges it in Studio and says what to change).
// =====================================================================================================================
import * as THREE from 'three';
import { PHONE } from '../../shared/core.js';

const EYE = 1.6;          // eye height (the views' horizons are set from here)
const RING = 70;          // the pictures' ring, meters out
const WIDE = 110;         // how many degrees wide every picture shows (a little more than its side: the corners blend)
const DRAW = 1.73;        // (Nate, Dec 17: always stretched) every picture is drawn this much wider than it shows; out on a
                          // balcony the rest of it opens out to the sides. Dec 25: widened so a picture spans 190 degrees,
                          // which reaches the building's own corners (about 88 degrees off a balcony): looking along the
                          // front from out there you run into wall, never the edge of the picture.
const STRETCH = 1.25;     // pictures are stretched this much wider than tall (Kindroid's are square; the sides are wide)
const REST = 30;          // (Nate, Dec 25) at rest you see this many degrees either side of a picture's middle: a
                          // cropped central view. Walk at a side and its crop opens out to the whole picture.

// The four sides, in order: front, right, back, left. For each picture:
//   top  how high its top edge stands (degrees above eye level; its height follows from its shape)
//   edge the sky color at the picture's top, high the sky higher up, haze the far haze at the horizon,
//   cloud the cloud sea's tint, mist the mist band's color
// (Dec 25: edge and under are measured off each painting's own top and bottom rows, so the sky meets the picture
//  with no seam at all; bot is where the picture's bottom edge falls, its top less its height)
const SIDES = [   // (the wide pictures, Dec 17 evening: Kindroid's wide size, 3:2; the figures in dawn and day painted out)
  { file: 'views/view_day.jpg',   top: 10.0, bot: -47.8, edge: 0x65a8de, high: 0x2f6fc4, under: 0x5e6c6e, haze: 0xdbe9f7, cloud: 0xffffff, mist: 0xeef4fb },   // (the giant stone arch)
  { file: 'views/view_dusk.jpg',  top: 15.3, bot: -42.5, edge: 0xad7986, high: 0x6a3a6a, under: 0x1e2434, haze: 0xe0a08a, cloud: 0xffbdb3, mist: 0xe8a998 },
  { file: 'views/view_night.jpg', top: 20.0, bot: -37.8, edge: 0x185364, high: 0x0a2430, under: 0x142d39, haze: 0x2f6f86, cloud: 0x4f8fa6, mist: 0x2f7f94 },   // (the teal moon night)
  { file: 'views/view_dawn.jpg',  top: 16.0, bot: -41.8, edge: 0xc5a8b7, high: 0xa89cc4, under: 0x4b515c, haze: 0xe9c9d3, cloud: 0xffdbe6, mist: 0xf3d6df },   // (the sky waterfall: a floating island pouring into the clouds)
];

// colors as plain numbers (raw: as they look on screen; lin: for shaders that convert at the end)
const raw = hex => { const c = new THREE.Color(); c.setHex(hex, THREE.NoColorSpace); return new THREE.Vector3(c.r, c.g, c.b); };
const lin = hex => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

// The shared bit: how much each side counts in a direction (full over its own side, fading out toward the corners,
// so each corner is a soft blend of its two sides). uFocus: out on a balcony, that side takes over all the way round.
const SIDE_GLSL = `
  uniform vec4 uFocus;
  float wrapd(float a) { return mod(a + 180.0, 360.0) - 180.0; }
  vec4 sideW(float az) {
    vec4 w = vec4(
      1.0 - smoothstep(43.0, 47.0, abs(wrapd(az))),
      1.0 - smoothstep(43.0, 47.0, abs(wrapd(az - 90.0))),
      1.0 - smoothstep(43.0, 47.0, abs(wrapd(az - 180.0))),
      1.0 - smoothstep(43.0, 47.0, abs(wrapd(az + 90.0))));
    w /= max(dot(w, vec4(1.0)), 0.0001);
    float f = dot(uFocus, vec4(1.0));
    return w * (1.0 - f) + uFocus;
  }`;

// The sky's color in a direction: each side's colors from its picture's sky, the day (or night) sky overhead, the sun
const SKY_GLSL = `
  uniform vec3 uSun; uniform float uDark; uniform vec3 uEdge[4]; uniform vec3 uHigh[4]; uniform vec3 uHaze[4];
  uniform vec3 uUnder[4]; uniform vec4 uTopEl; uniform vec4 uBotEl;
  float h31(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  // one star per cell, dropped at a random spot inside it, so they scatter instead of landing in rings
  float starfield(vec3 d) {
    vec3 p = d * 55.0, i = floor(p), f = p - i;
    vec3 r = vec3(h31(i), h31(i + 11.3), h31(i + 23.7));
    return smoothstep(0.3, 0.0, length(f - r)) * step(0.955, h31(i + 57.1));
  }
  vec3 skyColor(vec3 dir) {
    float az = degrees(atan(dir.x, -dir.z)), el = degrees(asin(clamp(dir.y, -1.0, 1.0)));
    vec4 w = sideW(az);
    vec3 c = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float top = uTopEl[i];
      // below the picture it carries on in the picture's own ground colour, above it, up to the very top in its own sky
      vec3 s = el < top ? mix(uUnder[i], uEdge[i], smoothstep(uBotEl[i], top, el))
                        : mix(uEdge[i], uHigh[i], smoothstep(top, 90.0, el));
      c += s * w[i];
    }
    // straight up, which from inside the hall you only see through the oculus: the temple's own night and its stars
    float inside = 1.0 - dot(uFocus, vec4(1.0));
    vec3 night = mix(vec3(0.03, 0.05, 0.11), vec3(0.01, 0.02, 0.05), smoothstep(55.0, 90.0, el));
    night += vec3(0.85, 0.9, 1.0) * starfield(dir) * smoothstep(50.0, 70.0, el);
    c = mix(c, night, smoothstep(55.0, 72.0, el) * inside);
    return c;
  }`;

// The four pictures in a direction (az, el in degrees): their color and how much of them is there. bias blurs them.
const PICT_GLSL = `
  uniform sampler2D uP0, uP1, uP2, uP3; uniform vec4 uOn, uSpan, uWide;
  // wide: how wide the picture is drawn (degrees); show: how much of it shows either side of its middle
  // Dec 25: a picture's sides are no longer faded by hand. Its share of a direction is the very same sideW the sky
  // uses, so the two can never disagree: no gap where neither picture is there, and no pair of them overlapping.
  vec4 side(sampler2D tex, float on, float center, float span, float wide, float show, float top, float az, float el, float bias) {
    float d = wrapd(az - center);
    float u = 0.5 + d / wide;
    float v = (top - el) / span;                       // (0 at the picture's top, 1 at its bottom)
    // Nate, Dec 25: at rest you see a cropped middle of it, never scaled down; walking up opens the crop out
    float a = on * smoothstep(0.0, 0.05, v) * step(v, 1.0)
              * (1.0 - smoothstep(show - 4.0, show, abs(d)));
    return vec4(texture(tex, vec2(clamp(u, 0.0, 1.0), 1.0 - clamp(v, 0.0, 1.0)), bias).rgb, a);
  }
  vec4 pictures(float az, float el, float bias) {
    // always drawn stretched; out on a balcony sideW hands that side the whole way round, so its picture opens out
    vec4 w = sideW(az);
    vec4 wide = uWide * ${DRAW.toFixed(2)};
    vec4 show = mix(vec4(${REST.toFixed(1)}), wide * 0.5, uFocus);   // (the resting crop, opening to the whole picture)
    vec4 s0 = side(uP0, uOn.x * w.x, 0.0, uSpan.x, wide.x, show.x, uTopEl.x, az, el, bias);
    vec4 s1 = side(uP1, uOn.y * w.y, 90.0, uSpan.y, wide.y, show.y, uTopEl.y, az, el, bias);
    vec4 s2 = side(uP2, uOn.z * w.z, 180.0, uSpan.z, wide.z, show.z, uTopEl.z, az, el, bias);
    vec4 s3 = side(uP3, uOn.w * w.w, -90.0, uSpan.w, wide.w, show.w, uTopEl.w, az, el, bias);
    vec4 wa = vec4(s0.a, s1.a, s2.a, s3.a);
    float A = dot(wa, vec4(1.0));
    vec3 c = (s0.rgb * wa.x + s1.rgb * wa.y + s2.rgb * wa.z + s3.rgb * wa.w) / max(A, 0.0001);
    return vec4(c, min(A, 1.0));
  }`;

// a picture, made smaller on phones (four big pictures are a lot for a phone)
function loadPicture(file) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      let src = img;
      if (PHONE) {
        const c = document.createElement('canvas');
        c.width = Math.round(img.width / 2); c.height = Math.round(img.height / 2);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        src = c;
      }
      const t = new THREE.Texture(src);
      t.colorSpace = THREE.NoColorSpace;              // (shown exactly as painted)
      t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
      t.anisotropy = 8;
      t.needsUpdate = true;
      res(t);
    };
    img.onerror = () => res(null);
    img.src = new URL(file, import.meta.url).href;
  });
}

export function makeViews(group, sunDir) {
  const v4 = k => new THREE.Vector4(...SIDES.map(s => s[k]));
  const focus = new THREE.Vector4(0, 0, 0, 0);   // (shared by every part: how far you're out on each side's balcony)

  // ----- The sky: each side's colors, the day sky overhead through the oculus, the sun -----
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      uSun: { value: sunDir }, uDark: { value: 0 }, uFocus: { value: focus },
      uEdge: { value: SIDES.map(s => raw(s.edge)) }, uHigh: { value: SIDES.map(s => raw(s.high)) },
      uHaze: { value: SIDES.map(s => raw(s.haze)) },
      uUnder: { value: SIDES.map(s => raw(s.under)) },
      uTopEl: { value: v4('top') }, uBotEl: { value: v4('bot') }
    },
    vertexShader: `varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir;
      ${SIDE_GLSL}
      ${SKY_GLSL}
      void main() { gl_FragColor = vec4(skyColor(vDir), 1.0); }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(84, 48, 24), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.onBeforeRender = (r, sc, cam) => { sky.position.copy(cam.position).sub(group.position); sky.updateMatrixWorld(); };   // (always round you: never clipped)
  group.add(sky);

  // ----- The pictures: one ring round the temple, each picture over its own side -----
  const ringMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uP0: { value: null }, uP1: { value: null }, uP2: { value: null }, uP3: { value: null }, uFocus: { value: focus },
      uOn: { value: new THREE.Vector4(0, 0, 0, 0) },              // (which pictures have landed)
      uSpan: { value: new THREE.Vector4(1, 1, 1, 1) },            // (each picture's height in degrees, set when it lands)
      uWide: { value: new THREE.Vector4(WIDE, WIDE, WIDE, WIDE) },
      uTopEl: { value: v4('top') }
    },
    vertexShader: `varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `varying vec3 vP; uniform vec4 uTopEl;
      ${SIDE_GLSL}
      ${PICT_GLSL}
      void main() {
        vec3 d = vP - vec3(0.0, ${EYE.toFixed(2)}, 0.0);
        gl_FragColor = pictures(degrees(atan(d.x, -d.z)), degrees(atan(d.y, length(d.xz))), 0.0);
      }`
  });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(RING, RING, 130, 128, 1, true), ringMat);
  ring.position.y = 5;          // (from 60 m below to 70 m above: more than any picture needs)
  ring.renderOrder = -9.6;
  group.add(ring);

  // ----- The cloud sea far below: soft billows drawn in code, tinted to each side, fading into its haze -----
  const S = PHONE ? 512 : 1024, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d'), img = g.createImageData(S, S), dd = img.data;
  const R = 64, grid = Array.from({ length: R * R }, (_, i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); });
  const val = (x, y, P) => {   // (smooth noise that wraps round every P, so the picture tiles with no seams)
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => grid[((b % P + P) % P) * R + ((a % P + P) % P)];
    return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy;
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let n = 0, amp = 0.5;
    for (let o = 0; o < 5; o++) { const P = Math.min(R, 16 * (1 << o)); n += val(x / S * 16 * (1 << o), y / S * 16 * (1 << o), P) * amp; amp *= 0.5; }
    const puff = Math.min(1, Math.max(0, (n - 0.32) * 2.4));
    const shade = 0.78 + 0.22 * Math.min(1, Math.max(0, (n - 0.45) * 3));
    const i = (y * S + x) * 4;
    dd[i] = 205 * shade + 50 * puff; dd[i + 1] = 215 * shade + 40 * puff; dd[i + 2] = 232 * shade + 23 * puff; dd[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const cloudTex = new THREE.CanvasTexture(cv);
  cloudTex.colorSpace = THREE.SRGBColorSpace;
  cloudTex.wrapS = cloudTex.wrapT = THREE.RepeatWrapping;
  const cloudMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: {
      uTex: { value: cloudTex }, uT: { value: 0 }, uFocus: { value: focus },
      uTint: { value: SIDES.map(s => lin(s.cloud)) }, uHaze: { value: SIDES.map(s => lin(s.haze)) }
    },
    vertexShader: `varying vec2 vUv; varying vec2 vXY; void main() { vUv = uv; vXY = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vUv; varying vec2 vXY; uniform sampler2D uTex; uniform float uT; uniform vec3 uTint[4]; uniform vec3 uHaze[4];
      ${SIDE_GLSL}
      void main() {
        float az = degrees(atan(vXY.x, vXY.y)), r = length(vXY) / ${RING.toFixed(1)};
        vec4 w = sideW(az);
        vec3 tint = uTint[0] * w.x + uTint[1] * w.y + uTint[2] * w.z + uTint[3] * w.w;
        vec3 haze = uHaze[0] * w.x + uHaze[1] * w.y + uHaze[2] * w.z + uHaze[3] * w.w;
        vec3 c = texture2D(uTex, vUv * 3.0 + vec2(uT * 0.004, uT * 0.0015)).rgb * tint;
        gl_FragColor = vec4(mix(c, haze, smoothstep(0.4, 1.0, r) * 0.6), 1.0 - smoothstep(0.86, 0.99, r));
        #include <colorspace_fragment>
      }`
  });
  const clouds = new THREE.Mesh(new THREE.CircleGeometry(RING, 64), cloudMat);
  clouds.rotation.x = -Math.PI / 2; clouds.position.y = -78;   // (Dec 25: its rim below every picture's bottom edge, the
                                                               //  lowest being the day side at 35.8 degrees down, so it covers none of them)
  clouds.renderOrder = -9;
  // (Dec 25: back on, but far enough down that its rim is below every picture's bottom edge, so it covers none of them)
  group.add(clouds);

  // ----- The mist: a soft drifting band where the pictures meet the cloud sea -----
  const mistMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false,
    uniforms: { uT: { value: 0 }, uMist: { value: SIDES.map(s => raw(s.mist)) }, uFocus: { value: focus } },
    vertexShader: `varying vec3 vP; void main() { vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `varying vec3 vP; uniform float uT; uniform vec3 uMist[4];
      ${SIDE_GLSL}
      void main() {
        float az = degrees(atan(vP.x, -vP.z));
        vec4 w = sideW(az);
        vec3 c = uMist[0] * w.x + uMist[1] * w.y + uMist[2] * w.z + uMist[3] * w.w;
        float y = vP.y;
        float n = 0.62 + 0.38 * sin(az * 0.21 + uT * 0.05 + sin(az * 0.09 - uT * 0.03) * 2.0) * sin(az * 0.13 - uT * 0.04 + y * 0.18);
        float a = smoothstep(-101.0, -89.0, y) * (1.0 - smoothstep(-87.0, -76.0, y)) * n * 0.92;
        gl_FragColor = vec4(c, a);
      }`
  });
  const mist = new THREE.Mesh(new THREE.CylinderGeometry(63, 63, 34, 128, 1, true), mistMat);
  mist.position.y = -85;        // (Dec 25: from 80 m below to 46 m below, its top under every picture's bottom edge)
  mist.renderOrder = -8.9;
  group.add(mist);

  // ----- Stained glass (every arch that isn't a balcony, temple.js; Nate Dec 18: geometric, white and teal): a pattern
  // of triangles in thin black leading, each pane milky white frost, light or deep teal, or smoky black, every one
  // tinting the view glowing through behind it (softly blurred, a fine grain, a few glints). Glows day or night. -----
  const windowMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: false,
    uniforms: { ...skyMat.uniforms, ...ringMat.uniforms },   // (the same live values: the pictures, the dark, the balconies)
    vertexShader: `varying vec3 vP; varying vec2 vUv; void main() { vUv = uv; vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
    fragmentShader: `varying vec3 vP; varying vec2 vUv;
      ${SIDE_GLSL}
      ${SKY_GLSL}
      ${PICT_GLSL}
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        vec3 dir = normalize(vP - cameraPosition);
        float az = degrees(atan(dir.x, -dir.z)), el = degrees(atan(dir.y, length(dir.xz)));
        vec3 c = skyColor(dir);
        vec4 p = pictures(az, el, 5.0);                       // (blurred through the frost)
        c = mix(c, p.rgb, p.a);
        vec4 w = sideW(az);
        vec3 haze = uHaze[0] * w.x + uHaze[1] * w.y + uHaze[2] * w.z + uHaze[3] * w.w;
        c = mix(c, haze, smoothstep(-6.0, -16.0, el));        // (the cloud sea's haze below)
        // the stained glass: triangles (the window's own flat coordinates, so every window's pattern lands differently)
        vec2 g = vUv / 0.42;
        vec2 t = vec2(g.x - g.y * 0.57735, g.y * 1.1547);
        vec2 cell = floor(t), f = fract(t);
        float up = step(1.0, f.x + f.y);
        float edge = min(min(f.x, f.y), abs(1.0 - f.x - f.y) * 0.7071);
        float h = hash(cell * 2.0 + up + 0.37), shade = 0.9 + 0.2 * hash(cell + up * 3.1);
        vec3 pane;
        if (h < 0.38) pane = mix(c, vec3(1.0), 0.45 * (1.0 - 0.5 * uDark));                       // (milky white frost)
        else if (h < 0.62) pane = c * vec3(0.55, 1.0, 0.95) + vec3(0.02, 0.18, 0.17);            // (light teal)
        else if (h < 0.82) pane = c * vec3(0.2, 0.75, 0.72) + vec3(0.0, 0.08, 0.08);             // (deep teal)
        else pane = c * 0.28 + vec3(0.02, 0.04, 0.05);                                            // (smoky black)
        c = pane * shade;
        c = mix(vec3(0.015), c, smoothstep(0.022, 0.04, edge));                                    // (the black leading)
        // a fine grain in the glass, and a few glints
        vec2 q = vec2(vP.x + vP.z, vP.y) * 260.0;
        float grain = hash(floor(q)), glint = step(0.9975, hash(floor(q * 0.5) + 7.3));
        c *= 0.95 + 0.08 * grain;
        c += glint * 0.35 * (1.0 - 0.5 * uDark);
        gl_FragColor = vec4(c, 1.0);
      }`
  });

  // ----- The pictures land -----
  const ready = Promise.all(SIDES.map((s, i) => loadPicture(s.file).then(t => {
    if (!t) return;
    const im = t.image;
    ringMat.uniforms['uP' + i].value = t;
    ringMat.uniforms.uSpan.value.setComponent(i, WIDE / (STRETCH * im.width / im.height));
    ringMat.uniforms.uOn.value.setComponent(i, 1);
  })));
  const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  blank.needsUpdate = true;
  for (let i = 0; i < 4; i++) ringMat.uniforms['uP' + i].value = blank;   // (until the pictures are in)

  function update(t) {
    cloudMat.uniforms.uT.value = t;
    mistMat.uniforms.uT.value = t;
  }
  function setDark(k) { skyMat.uniforms.uDark.value = k; }
  // Out on a balcony: 0 to 1 for how far out you are on each side's (front, right, back, left), eased each frame
  const want = new THREE.Vector4();
  function setFocus(i, f, dt) {
    want.set(0, 0, 0, 0); if (i >= 0) want.setComponent(i, f);
    const k = Math.min(1, dt * 3);
    for (let j = 0; j < 4; j++) focus.setComponent(j, focus.getComponent(j) + (want.getComponent(j) - focus.getComponent(j)) * k);
  }
  return { update, ready, setDark, setFocus, windowMat, parts: [sky, ring, clouds, mist] };
}
// >>>>> END OF FILE: Haven/rooms/olympus/views.js <<<<<
