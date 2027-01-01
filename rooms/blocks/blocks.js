// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/blocks/blocks.js <<<<<
// Building in the Game Room: soft stacking blocks, like the Cave's igloo bricks but in colors. Chunky 40 cm blocks with
// soft rounded edges, each a touch uneven so a wall looks handmade, smooth and soft matte with a gentle sheen.
// Shared live: everyone in the Game Room sees the same blocks (game/blocks in the database).
//   The build button (bottom left, above the chat button): edit mode. Your snowman disappears and you float:
//     W A S D move, Space up, C down, Shift faster, right-drag to look. Click the button again to land back on your feet.
//   Click a cushion (or a block on it) to pick that square: it gets a gold outline and its 3 by 3 spots show.
//   Numpad 1 to 9 builds on the nine spots of that square, laid out like the numpad: 7 8 9 the far row (away from
//     you, whichever way you face), 1 2 3 the near row. Placing never takes a block away: only the hammer does.
//   The tray along the bottom (pops up in edit mode): the colors (16), the shade and the height, all clickable.
//     Numpad * and / : the next and the last color.   Numpad + and - : brighter and darker (Dark, Normal, Bright,
//     Glow, Glowing; it starts on Normal).   Page Up and Page Down: the height up and down (Auto, then 1 to 22).
//     Auto: each press stacks one more on top, up to 22 high.
//     1 to 22: the block goes at that height (floating if nothing's under it); if that spot's taken, on the next free
//       spot above it, so pressing again keeps stacking up from there.
//   Glow and Glowing blocks are lit from inside like jelly, see-through toward their edges, with a soft halo round
//     them (Glowing's bigger and brighter).
//   The hammer: right-click a block (a right-drag still turns the view) and a toy mallet whips down on it: the block
//     squishes flat and pops into soft chunks that bounce on the cushions, with a ring of light. Everyone sees blocks pop.
//   Building, the block under the pointer gets a glowing target outline; painting, the cursor is a big gold brush
//     dipped in the paint color.   Blocks are solid when you walk: you step up one block high, and jump onto anything higher.
//   The paint (P, or the gold brush over the build button): click a block and it takes the color and shade picked in the tray,
//     with a little splash of paint drops. Hold the left button and sweep: every block the pointer crosses gets painted.
//   X-ray (X, or 👁 over the paint, under the 🧹 at the top): the blueprint: every block shrinks to a small glowing orb in its color, and a
//     see-through laser lattice lights up along every floor square, all three ways, so you can see the framework and
//     what's inside a build. Click an orb to pick up its color and shade. X again and they grow back.
//   Arrow keys (with a square picked): the picked square hops one floor square that way (up is always away from you),
//     and you float along with it. Nothing picked: they fly you, like W and S.
//   Moving sections (M, or ✋ on the tray's corner): click floor squares to pick them (each takes every block on it, all
//     the way up), Enter lifts them and they float, the arrows carry them a square at a time, Q and E turn them,
//     Page Up and Down raise and lower them; Enter sets it down (only where nothing's in the way: the outline goes red
//     if something is), Esc puts it back where it was. Everyone sees it move when it's set down.
//   R, or 🧹 at the top of the buttons: clear the whole room, after an "are you sure?" (every block goes, for everyone; only saved builds are kept).
//   Saved builds (💾 on the tray's left corner): name the room's build and save it; the list shows everyone's saves,
//     each with Load (asks first; replaces the room's build) and a bin to delete it. A save never changes once made:
//     whatever happens in the room, it loads back just as it was. Nothing is kept automatically.
//   T: the test wall, on the picked square and the one beside it: every color in a column, Dark at the bottom up to
//     Glowing on top.
//   Cube (B, or the gold cube just over the build button): the cube is the cursor (the pointer hides, except a little glowing blue dot while picking a side). It sits on the
//     spot in front of the block or floor you point at, any distance, or floats out over empty air. Click: it locks.
//     Click one of its sides: it spreads across that side's plane, following the pointer any way. Click: it fills in the
//     tray's color and shade (pads with Place: Pad). Page Up / Down: thicker while spreading. Right-click or Esc: let go.
//     The arrow keys turn the view in cube mode.
//   The bucket (G, or the button that pops out beside the brush while painting): the cube's box, but on the blocks
//     themselves, and the pointer is the little glowing blue dot: the side of the block under it flashes blue; press
//     it and drag to spread across that side, then click and every block in the box takes the paint.
//   Bounce pads (Place: Pad in the tray): you hold one, a see-through pad in your colors following the pointer; click
//     to set it down anywhere on the floor or on top of blocks or other pads (red: no room there). A fat round cushion
//     with a snug ring, about 70 cm across; Center and Ring pick its two colors. Standing on one you hop gently; hold
//     Space or land on it from a jump and you fly about 2.85 m (six blocks) up. Kept apart from the blocks, in
//     game/pads (id -> x, z, y, r, c), and in saves as @x;z;y;ring;center. The right-click hammer, the wrecker and the
//     bucket work on them too. (The old grid pads, stored among the blocks, are cleared away.)
//   Stored as one number per block: the first eight colors are color + 8 x shade code (0 to 39, as before), the next
//     eight 40 + (color - 8) + 8 x shade code (40 to 79). Shade codes: 0 Normal, 1 Dark, 2 Bright, 3 Glow, 4 Glowing.
//   makeBuilder({ scene, camera, canvas, TILE, HX, HZ, RH, onEdit })
//     .editing, .cursor, .onKey(e) (true if it used the key), .pick(hits) (a click in edit mode),
//     .smashAt(hits) (a right-click in edit mode), .blockedAt / .groundAt / .roofAt (blocks are solid, for walking),
//     .fly(dt, keys, yaw, pitch), .update(dt) (every frame: the hammer, the chunks, the x-ray), .toggle(),
//     .start(): listen for the shared blocks (once you're in the room)
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { ref, set, get, remove, update, onValue, push } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js';
import { db, S } from '../../shared/core.js';
import { sfx } from '../../shared/sounds.js';

const COLORS = [   // the swatches: name, color (the soft ones first, then the strong ones)
  ['Cream', 0xf3ead2], ['Sky', 0x8cc8f0], ['Lavender', 0xb7a3e6], ['Pink', 0xf3a6c4],
  ['Mint', 0x9adbbd], ['Butter', 0xf6d97a], ['Coral', 0xf08a72], ['Charcoal', 0x3d3f47],
  ['Red', 0xe23b3f], ['Orange', 0xf5862a], ['Yellow', 0xffd02e], ['Green', 0x46b856],
  ['Teal', 0x22b5ad], ['Blue', 0x3a78e6], ['Purple', 0x8a4bd6], ['White', 0xffffff]
];
// the shades, darkest to brightest: name, its code in the database, how it changes the color (times, then toward
// white), and how much it glows
const SHADES = [['Dark', 1, 0.55, 0, 0], ['Normal', 0, 1, 0, 0], ['Bright', 2, 1.1, 0.3, 0], ['Glow', 3, 1, 0.1, 1], ['Glowing', 4, 1, 0.22, 2]];
const NORMAL = 1;
const MAX = 22, MAX_BLOCKS = 57024, MAX_GLOW = 57024, MAX_CHUNKS = 400;   // (enough to fill the whole room: 48 x 54 spots, 22 high (right up to the ceiling), glowing or not)
const valueOf = (c, s) => (c < 8 ? c : 40 + c - 8) + 8 * SHADES[s][1];
function decode(v) {   // -> [color, shade]   (a bounce pad's center is colored the same way)
  v = Math.max(0, Math.floor(v) || 0);
  if (v >= 10000) v %= 100; else if (v >= 80) v -= 80;
  const hi = v >= 40, w = hi ? v - 40 : v, code = Math.floor(w / 8);
  const s = SHADES.findIndex(x => x[1] === code);
  return [(w % 8) + (hi ? 8 : 0), s < 0 ? NORMAL : s];
}
const WHITE = new THREE.Color(1, 1, 1);
function tint(out, v, jitter = 1) {   // a block's color in its shade
  const [c, s] = decode(v), [, , k, w] = SHADES[s];
  out.setHex(COLORS[c][1]).lerp(WHITE, w).multiplyScalar(k * jitter);
  return out;
}
const glowOf = v => SHADES[decode(v)[1]][4];
// Bounce pads: one per cushion square, kept on the square's middle spot, stored as 10000 + ring x 100 + center (each a
// color-and-shade number 0 to 79), so the ring and the center each have their own color and shade.
// (80 to 159: the first small pads, one color: read as that color for both.)
const isPad = v => v >= 80;
const padNumber = (ring, center) => 10000 + ring * 100 + center;
const ringOf = v => v >= 10000 ? Math.floor((v - 10000) / 100) : v - 80;   // (decode() gives the center)
const decodeNum = v => v >= 10000 ? v % 100 : v >= 80 ? v - 80 : v;   // (a pad's center number)
const MAX_PADS = 3000;
// Cube mode's pointer: a little glowing blue dot
const DOT_CURSOR = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'><defs><radialGradient id='g'><stop offset='0' stop-color='#bff4ff' stop-opacity='1'/><stop offset='0.35' stop-color='#4fd2ff' stop-opacity='0.9'/><stop offset='1' stop-color='#1a6cff' stop-opacity='0'/></radialGradient></defs><circle cx='10' cy='10' r='9.5' fill='url(#g)'/><circle cx='10' cy='10' r='2.4' fill='#eafcff'/></svg>")}") 10 10, crosshair`;
// The paint cursor: a big gold brush with a thick dark edge (so it shows on anything), its bristles dipped in the paint
// color, and the tip at the bottom left is where it paints.
function brushCursor(fill) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 24 24'>` +
    `<g stroke='#120c06' stroke-width='2.6' stroke-linejoin='round'>` +
    `<path d='M21.3 1.8c.7.6.7 1.6.1 2.3L13.2 12.8l-2-2 8.6-8.6c.4-.4.9-.6 1.5-.4z' fill='#ffd36a'/>` +
    `<path d='M10.4 11.5l2.1 2.1-1.4 1.4-2.1-2.1z' fill='#c99a2e'/>` +
    `<path d='M8.2 13.6c1.5 0 2.7 1.2 2.7 2.7 0 3-2.8 5.6-7.5 5.9-.9 0-1.4-1-.7-1.6 1.2-1 1.4-2.3 1.6-3.6.3-2 1.8-3.4 3.9-3.4z' fill='${fill}'/></g>` +
    `<g fill='none' stroke-linejoin='round'>` +
    `<path d='M21.3 1.8c.7.6.7 1.6.1 2.3L13.2 12.8l-2-2 8.6-8.6c.4-.4.9-.6 1.5-.4z' stroke='#fff3c8' stroke-width='0.8'/>` +
    `<path d='M8.2 13.6c1.5 0 2.7 1.2 2.7 2.7 0 3-2.8 5.6-7.5 5.9-.9 0-1.4-1-.7-1.6 1.2-1 1.4-2.3 1.6-3.6.3-2 1.8-3.4 3.9-3.4z' stroke='#ffd36a' stroke-width='0.9'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 3 37, crosshair`;
}
// The cube button's picture: a gold see-through cube
const CUBE_ICON = `<svg viewBox='0 0 24 24' width='22' height='22' style='display:block;margin:auto;filter:drop-shadow(0 0 3px rgba(255,200,90,0.7))'>` +
  `<path d='M12 2.5l8.5 4.7v9.6L12 21.5l-8.5-4.7V7.2z' fill='rgba(255,211,106,0.22)' stroke='#ffd36a' stroke-width='1.6' stroke-linejoin='round'/>` +
  `<path d='M3.5 7.2L12 12l8.5-4.8M12 12v9.5' fill='none' stroke='#ffe9a8' stroke-width='1.4' stroke-linejoin='round'/></svg>`;
// The bucket button's picture: a gold paint bucket
const BUCKET_ICON = `<svg viewBox='0 0 24 24' width='22' height='22' style='display:block;margin:auto;filter:drop-shadow(0 0 3px rgba(255,200,90,0.7))'>` +
  `<path d='M5 8h12l-1.4 11.2c-.1.9-.9 1.6-1.8 1.6H8.2c-.9 0-1.7-.7-1.8-1.6z' fill='rgba(255,211,106,0.85)' stroke='#ffe9a8' stroke-width='1.2' stroke-linejoin='round'/>` +
  `<ellipse cx='11' cy='8' rx='6' ry='1.8' fill='#c99a2e' stroke='#ffe9a8' stroke-width='1.1'/>` +
  `<path d='M6.5 8C6.5 4 15.5 4 15.5 8' fill='none' stroke='#ffd36a' stroke-width='1.4'/>` +
  `<path d='M17 9.2c1.8.6 2.6 2.6 2.4 4.6-.1 1 .9 1.4 1.4.4.7-1.6.2-4.4-2.2-5.6' fill='#ffd36a'/></svg>`;
// The paint button's picture: a gold brush (the emoji one draws nearly black)
const BRUSH_ICON = `<svg viewBox='0 0 24 24' width='22' height='22' style='display:block;margin:auto;filter:drop-shadow(0 0 3px rgba(255,200,90,0.7))'>` +
  `<defs><linearGradient id='bg' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#fff1c4'/><stop offset='0.5' stop-color='#ffd36a'/><stop offset='1' stop-color='#c99a2e'/></linearGradient></defs>` +
  `<path d='M20.5 2.2c.6.5.6 1.4.1 2L13 12.6l-1.8-1.8 8.4-7.8c.3-.4.6-.6.9-.8z' fill='url(#bg)'/>` +
  `<path d='M10.4 11.6l2 2-1.1 1.2-2.1-2.1z' fill='#c99a2e'/>` +
  `<path d='M8.6 13.4c1.3 0 2.4 1.1 2.4 2.4 0 2.6-2.4 5-6.6 5.2-.8 0-1.2-.9-.6-1.4 1.1-.9 1.2-2 1.4-3.2.3-1.7 1.6-3 3.4-3z' fill='url(#bg)'/></svg>`;

// ---------- The glow shades' look: jelly lit from inside, and the halo round them ----------
const JELLY_VS = `
  attribute float aGlow; varying vec3 vCol, vN, vV; varying vec2 vUv; varying float vGlow;
  void main() {
    vCol = instanceColor; vGlow = aGlow; vUv = uv;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const JELLY_FS = `
  varying vec3 vCol, vN, vV; varying vec2 vUv; varying float vGlow;
  void main() {
    float facing = abs(dot(normalize(vN), normalize(vV)));     // 1 looking straight in, 0 at the edges
    vec2 c = abs(vUv - 0.5) * 2.0;
    float center = 1.0 - max(c.x, c.y);                          // the middle of each face
    float core = pow(facing, 2.0) * (0.55 + 0.45 * center);      // the light inside shows most through the middle
    vec3 col = vCol * (0.75 + 0.55 * vGlow) * (0.7 + 0.8 * core);
    col = mix(col, vec3(1.0), core * core * (0.18 + 0.14 * vGlow));   // (a little white-hot right in the core)
    col += vCol * pow(1.0 - facing, 3.0) * 0.5;                  // (and a bright rim, like light caught in the jelly)
    float a = mix(0.62, 0.95, core);                              // see-through toward the edges
    gl_FragColor = vec4(col, a);
  }`;
const HALO_VS = `
  varying vec3 vCol, vN, vV;
  void main() {
    vCol = instanceColor;
    vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
    vV = normalize(cameraPosition - wp.xyz);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }`;
const HALO_FS = `
  uniform float strength; varying vec3 vCol, vN, vV;
  void main() {
    float f = abs(dot(normalize(vN), normalize(vV)));
    gl_FragColor = vec4(vCol * pow(f, 2.2) * strength, 1.0);
  }`;

export function makeBuilder({ scene, camera, canvas, TILE, HX, HZ, RH, onEdit }) {
  const B = TILE / 3, BASE = 0;   // (a block's size, and where the bottom row sits: right on the flat floor)
  const IX0 = Math.ceil(-HX / TILE), IX1 = Math.floor(HX / TILE) - 1, IZ0 = Math.ceil(-HZ / TILE), IZ1 = Math.floor(HZ / TILE) - 1;   // (whole cushions only)
  let editing = false, color = 0, shade = NORMAL, height = 0, sel = null, paintOn = false, xray = false, xk = 0;
  let bucketOn = false;   // (with paint on: the bucket, which paints a whole box at once the cube's way)
  let smashOn = false;   // (the wrecker: the bucket's box, but every block in it gets smashed)
  const boxOn = () => cubeOn || smashOn || (paintOn && bucketOn), boxPaint = () => paintOn && bucketOn;   // (the cube, the bucket or the wrecker: the box system)
  const onBlocks = () => boxPaint() || smashOn;   // (the bucket and the wrecker work on the blocks themselves)
  let padMode = false, cubeOn = false, padPart = 0, ringColor = 13, ringShade = 3;   // (padPart 0: the center, 1: the ring; the ring starts Blue Glow)
  const padValue = () => padNumber(valueOf(ringColor, ringShade), valueOf(color, shade));   // (the numpad places bounce pads instead of blocks)
  let moveOn = false, carry = null;   // (moving sections: on, and what's being carried)   // (height 0: Auto)
  let blocks = {};   // "ix_iz_u_v_level" -> the stored number (color + shade)
  let pads = {};     // the bounce pads, placed freely: id -> { x, z, y (where it sits), r (ring), c (center): color-and-shade numbers }
  const isPadKey = k => typeof k === 'string' && k.startsWith('p_');   // (a pad's key among the blocks': p_ + its id)
  const padOfKey = k => pads[k.slice(2)];
  const valOf = k => { if (isPadKey(k)) { const d = padOfKey(k); return d ? padNumber(d.r, d.c) : undefined; } return blocks[k]; };
  let order = [], orderGlow = [], orderNodes = [];   // (which block each drawn copy is, so the hammer knows which one it hit)

  // ---------- The blocks: one instanced mesh for the soft ones, one for the glowing ones, and the halos ----------
  const geo = new RoundedBoxGeometry(B * 0.97, B * 0.97, B * 0.97, 4, B * 0.2);
  // (each block lights itself a little in its own color, so the room's purple and pink glow can't tint a white block
  // purple: its true color always shows, the room's light only shading it)
  const selfLit = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.45;');
  };
  const softMat = () => {
    const m = new THREE.MeshPhysicalMaterial({ roughness: 0.62, metalness: 0, sheen: 0.5, sheenRoughness: 0.5, sheenColor: 0xfff4e6, clearcoat: 0.08, clearcoatRoughness: 0.6 });
    m.onBeforeCompile = selfLit;
    return m;
  };
  const haloGeo = new THREE.SphereGeometry(B * 0.5, 20, 14);
  const haloMat = (strength) => new THREE.ShaderMaterial({ vertexShader: HALO_VS, fragmentShader: HALO_FS, uniforms: { strength: { value: strength } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const jellyMat = new THREE.ShaderMaterial({ vertexShader: JELLY_VS, fragmentShader: JELLY_FS, transparent: true, toneMapped: false });
  const softShared = softMat(), haloShared = haloMat(0.55);
  const PAD_H = B * 0.42;   // (a pad's height: a puffy cushion you step straight onto)
  // (a pad nearly fills its cushion square, with a little gap round it: the center a low round cushion, the ring a fat
  // soft rim round its edge)
  // (a pad sits on a grid point, where four block spots meet, covering those four: about 70 cm across. The center is a
  // fat round cushion puffing up in the middle; the ring a snug rim round its foot)
  const PAD_R = B * 0.86;
  const padTopGeo = new THREE.LatheGeometry([
    new THREE.Vector2(0, 0), new THREE.Vector2(PAD_R * 0.96, 0), new THREE.Vector2(PAD_R, PAD_H * 0.18), new THREE.Vector2(PAD_R * 0.98, PAD_H * 0.45),
    new THREE.Vector2(PAD_R * 0.9, PAD_H * 0.72), new THREE.Vector2(PAD_R * 0.72, PAD_H * 0.9), new THREE.Vector2(PAD_R * 0.4, PAD_H * 0.99), new THREE.Vector2(0, PAD_H)], 48);
  const padRingGeo = new THREE.TorusGeometry(PAD_R * 1.02, B * 0.09, 16, 64).rotateX(Math.PI / 2).translate(0, PAD_H * 0.16, 0);
  function makePart(parent, geom) {   // (one part of the pads in the block materials: soft, and jelly for the glow shades)
    const soft = new THREE.InstancedMesh(geom, softShared, MAX_PADS);
    const gGeo = geom.clone(), attr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PADS), 1);
    gGeo.setAttribute('aGlow', attr);
    const glow = new THREE.InstancedMesh(gGeo, jellyMat, MAX_PADS);
    for (const m of [soft, glow]) { m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, new THREE.Color()); }
    soft.castShadow = soft.receiveShadow = true;
    parent.add(soft, glow);
    return { soft, glow, attr, order: [], orderGlow: [] };
  }
  function makeSet(parent, max, maxGlow) {   // (one set of meshes: the soft blocks, the glowing ones and their halos)
    const mesh = new THREE.InstancedMesh(geo, softShared, max);
    mesh.count = 0; mesh.castShadow = mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.setColorAt(0, new THREE.Color());
    const glowGeo = geo.clone();
    const glowAttr = new THREE.InstancedBufferAttribute(new Float32Array(maxGlow), 1);
    glowGeo.setAttribute('aGlow', glowAttr);
    const glowMesh = new THREE.InstancedMesh(glowGeo, jellyMat, maxGlow);
    glowMesh.count = 0;
    glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    glowMesh.setColorAt(0, new THREE.Color());
    const halo = new THREE.InstancedMesh(haloGeo, haloShared, maxGlow);
    halo.count = 0; halo.raycast = () => {};
    halo.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    halo.setColorAt(0, new THREE.Color());
    parent.add(mesh, glowMesh, halo);
    // the bounce pads: a ring and a center, each in its own color and shade
    const ring = makePart(parent, padRingGeo), top = makePart(parent, padTopGeo);
    return { mesh, glowMesh, glowAttr, halo, ring, top, max, maxGlow, order: [], orderGlow: [], padAt: new Map() };
  }
  const main = makeSet(scene, MAX_BLOCKS, MAX_GLOW);
  const { mesh, glowMesh, halo } = main;
  mesh.userData.blocks = glowMesh.userData.blocks = true;
  for (const P of [main.ring, main.top]) P.soft.userData.blocks = P.glow.userData.blocks = true;

  const keyAt = (ix, iz, u, v, l) => `${ix}_${iz}_${u}_${v}_${l}`;
  const spot = (ix, iz, u, v, l) => new THREE.Vector3(ix * TILE + (u + 0.5) * B, BASE + (l + 0.5) * B, iz * TILE + (v + 0.5) * B);
  const spotOfKey = k => { const [ix, iz, u, v, l] = k.split('_').map(Number); return spot(ix, iz, u, v, l); };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) % 10000) / 10000; };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), sc = new THREE.Vector3(), col = new THREE.Color();
  // (a pad is kept on the spot just past its grid point both ways, and sits centered on that point, on the floor of its layer)
  const padBase = k => {
    if (isPadKey(k)) { const d = padOfKey(k) || { x: 0, y: 0, z: 0 }; return new THREE.Vector3(d.x, d.y, d.z); }   // (a free pad: right where it was put)
    const [ix, iz, u, v, l] = k.split('_').map(Number); return new THREE.Vector3((ix * 3 + u) * B, BASE + l * B, (iz * 3 + v) * B);
  };
  const posOf = k => { if (isPadKey(k)) { const p = padBase(k); p.y += PAD_H / 2; return p; } return spotOfKey(k); };   // (the middle of a block or pad)
  function padPut(P, v, at) {   // (a pad part into its soft or glowing mesh; at: where it went, for the bounce)
    const glow = glowOf(v);
    tint(col, v);
    if (glow) { const i = P.orderGlow.length; P.glow.setMatrixAt(i, m4); P.glow.setColorAt(i, col); P.attr.setX(i, glow); P.orderGlow.push(at.k); at.push(P.glow, i); }
    else { const i = P.order.length; P.soft.setMatrixAt(i, m4); P.soft.setColorAt(i, col); P.order.push(at.k); at.push(P.soft, i); }
  }
  function padMatrix(p, squash) { return m4.compose(p, q.identity(), sc.set(1 + squash * 0.25, 1 - squash * 0.55, 1 + squash * 0.25)); }
  function fill(S, entries, shrink = 1) {   // (draw these blocks into this set)
    let n = 0, g = 0, pads = 0;
    S.order = []; S.orderGlow = []; S.padAt.clear();
    for (const P of [S.ring, S.top]) { P.order = []; P.orderGlow = []; }
    for (const [k, v] of entries) {
      if (isPad(v)) {   // (the bounce pads: their own meshes, the ring and the center)
        if (pads++ >= MAX_PADS) continue;
        padMatrix(padBase(k), 0);
        const at = []; at.k = k;
        padPut(S.ring, ringOf(v), at); padPut(S.top, v, at);
        S.padAt.set(k, at);
        continue;
      }
      const glow = glowOf(v);
      if (glow ? g >= S.maxGlow : n >= S.max) continue;
      const p = spotOfKey(k);
      const a = hash(k), b = hash(k + 'b'), d = hash(k + 'c');
      e3.set((b - 0.5) * 0.03, (a - 0.5) * 0.07, (d - 0.5) * 0.03);   // (a touch uneven: each sits a little its own way)
      q.setFromEuler(e3);
      sc.set(0.97 + a * 0.05, 0.96 + b * 0.05, 0.97 + d * 0.05).multiplyScalar(shrink);
      p.x += (b - 0.5) * 0.012; p.z += (a - 0.5) * 0.012;
      m4.compose(p, q, sc);
      tint(col, v, 0.94 + d * 0.08);
      if (glow) {
        S.glowMesh.setMatrixAt(g, m4); S.glowMesh.setColorAt(g, col); S.glowAttr.setX(g, glow);
        sc.setScalar((glow === 2 ? 2.1 : 1.55) * shrink);
        S.halo.setMatrixAt(g, m4.compose(p, q.identity(), sc)); S.halo.setColorAt(g, col.multiplyScalar(glow === 2 ? 1 : 0.6));
        S.orderGlow.push(k); g++;
      } else {
        S.mesh.setMatrixAt(n, m4); S.mesh.setColorAt(n, col);
        S.order.push(k); n++;
      }
    }
    S.mesh.count = n; S.glowMesh.count = g; S.halo.count = g;
    for (const P of [S.ring, S.top]) { P.soft.count = P.order.length; P.glow.count = P.orderGlow.length; P.attr.needsUpdate = true; }
    for (const m of [S.mesh, S.glowMesh, S.halo, S.ring.soft, S.ring.glow, S.top.soft, S.top.glow]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
    S.glowAttr.needsUpdate = true;
  }
  function rebuild() {
    const shown = carry ? Object.entries(blocks).filter(([k]) => !carry.from.has(k)) : Object.entries(blocks);   // (what you're carrying isn't where it was)
    for (const [id, d] of Object.entries(pads)) shown.push(['p_' + id, padNumber(d.r, d.c)]);   // (the free pads too)
    fill(main, shown, 1 - xk * 0.72);   // (x-ray: the blocks shrink toward their nodes)
    order = main.order; orderGlow = main.orderGlow;
    if (xray || xk > 0) buildNodes();
  }

  // ---------- X-ray, the blueprint: a see-through laser lattice through every spot, glowing orbs where the blocks are ----------
  const nodeGeo = new THREE.SphereGeometry(B * 0.13, 16, 12);
  const nodes = new THREE.InstancedMesh(nodeGeo, new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true }), MAX_BLOCKS);
  nodes.count = 0; nodes.raycast = () => {};
  nodes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nodes.setColorAt(0, new THREE.Color());
  scene.add(nodes);
  const nodeHalo = new THREE.InstancedMesh(new THREE.SphereGeometry(B * 0.13, 16, 12), haloMat(0.9), MAX_BLOCKS);
  nodeHalo.count = 0;   // (its soft glow is what a click on an orb hits: bigger than the orb, easy to click)
  nodeHalo.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nodeHalo.setColorAt(0, new THREE.Color());
  scene.add(nodeHalo);
  // the laser lattice: hairlines along every floor square's edges, all three ways, a cage round each square's spots;
  // faint and see-through, brightest close to you and fading off into the distance so it never turns to a fog
  const LASER_VS = 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  const LASER_FS = `uniform float strength; varying vec3 vW;
    void main() { float d = distance(vW, cameraPosition);
      float a = strength * (0.25 + 0.75 * smoothstep(9.0, 1.5, d));
      gl_FragColor = vec4(vec3(0.42, 0.9, 1.0) * a, 1.0); }`;
  const linkMat = new THREE.ShaderMaterial({ vertexShader: LASER_VS, fragmentShader: LASER_FS, uniforms: { strength: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const links = new THREE.LineSegments(new THREE.BufferGeometry(), linkMat);
  {
    // (one line per floor square: along the cushions' edges, every three blocks up, and up from every corner)
    const xs = [], zs = [], ys = [];
    for (let ix = IX0; ix <= IX1 + 1; ix++) xs.push(ix * TILE);
    for (let iz = IZ0; iz <= IZ1 + 1; iz++) zs.push(iz * TILE);
    for (let l = 0; l <= MAX; l += 3) ys.push(BASE + l * B);
    const x0 = xs[0], x1 = xs[xs.length - 1], z0 = zs[0], z1 = zs[zs.length - 1], y0 = ys[0], y1 = ys[ys.length - 1];
    const pts = [];
    for (const y of ys) { for (const z of zs) pts.push(x0, y, z, x1, y, z); for (const x of xs) pts.push(x, y, z0, x, y, z1); }
    for (const x of xs) for (const z of zs) pts.push(x, y0, z, x, y1, z);
    links.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  }
  links.raycast = () => {}; links.frustumCulled = false;
  scene.add(links);
  nodes.visible = nodeHalo.visible = links.visible = false;
  function buildNodes() {
    let n = 0;
    orderNodes = [];
    q.identity();
    for (const [k, v] of Object.entries(blocks)) {
      if (n >= MAX_BLOCKS) break;
      const p = spotOfKey(k);
      nodes.setMatrixAt(n, m4.compose(p, q, sc.setScalar(1)));
      tint(col, v);
      col.lerp(WHITE, 0.15).multiplyScalar(1.3);
      nodes.setColorAt(n, col);
      nodeHalo.setMatrixAt(n, m4.compose(p, q, sc.setScalar(3.2)));
      nodeHalo.setColorAt(n, col.multiplyScalar(0.5));
      orderNodes.push(k);
      n++;
    }
    nodes.count = nodeHalo.count = n;
    for (const m of [nodes, nodeHalo]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); }
  }
  function xrayFrame(dt) {
    const want = xray ? 1 : 0;
    if (xk === want) return;
    const was = xk;
    xk = want > xk ? Math.min(1, xk + dt / 0.35) : Math.max(0, xk - dt / 0.35);
    const e = xk * xk * (3 - 2 * xk);
    mesh.visible = glowMesh.visible = halo.visible = xk < 0.98;
    nodes.visible = nodeHalo.visible = links.visible = xk > 0.5;
    const t = Math.max(0, (e - 0.5) * 2);   // (the nodes and lines come up as the blocks finish shrinking)
    nodes.material.opacity = t;
    nodeHalo.material.uniforms.strength.value = 0.9 * t;
    linkMat.uniforms.strength.value = 0.5 * t;
    mesh.castShadow = xk < 0.5;
    if (was === 0 && xk > 0) buildNodes();
    rebuild();
  }

  // ---------- The picked square: a gold outline, its nine spots marked, and (with a height picked) that layer ----------
  const gold = new THREE.MeshBasicMaterial({ color: 0xffd36a, toneMapped: false });
  const faint = new THREE.MeshBasicMaterial({ color: 0xfff0c0, transparent: true, opacity: 0.45, depthWrite: false, toneMapped: false });
  const marks = new THREE.Group();
  for (const [w, d, x, z] of [[TILE, 0.04, TILE / 2, 0], [TILE, 0.04, TILE / 2, TILE], [0.04, TILE, 0, TILE / 2], [0.04, TILE, TILE, TILE / 2]]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), gold); bar.position.set(x, 0.2, z); marks.add(bar);
  }
  for (const k of [1, 2]) {   // (the lines between the nine spots)
    const a = new THREE.Mesh(new THREE.BoxGeometry(TILE, 0.015, 0.015), faint); a.position.set(TILE / 2, 0.2, k * B); marks.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, TILE), faint); b.position.set(k * B, 0.2, TILE / 2); marks.add(b);
  }
  const layer = new THREE.Mesh(new THREE.BoxGeometry(TILE, B, TILE), new THREE.MeshBasicMaterial({ color: 0xffe6a0, transparent: true, opacity: 0.12, depthWrite: false, toneMapped: false }));
  const layerEdge = new THREE.LineSegments(new THREE.EdgesGeometry(layer.geometry), new THREE.LineBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.8, toneMapped: false }));
  layer.add(layerEdge);
  marks.add(layer);
  marks.visible = false;
  marks.traverse(o => { o.raycast = () => {}; });   // (the marks never get in the way of a click)
  scene.add(marks);
  function showMarks() {
    marks.visible = editing && !!sel;
    if (!sel) return;
    marks.position.set(sel.ix * TILE, 0, sel.iz * TILE);
    layer.visible = height > 0;
    layer.position.set(TILE / 2, BASE + (height - 0.5) * B, TILE / 2);
  }

  // ---------- The pop: a block squishes flat, then bursts into soft chunks that bounce on the cushions and fade ----------
  const chunkGeo = new RoundedBoxGeometry(B * 0.34, B * 0.34, B * 0.34, 2, B * 0.08);
  const chunks = new THREE.InstancedMesh(chunkGeo, softMat(), MAX_CHUNKS);
  chunks.count = 0; chunks.frustumCulled = false; chunks.castShadow = true;
  chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  chunks.raycast = () => {};
  chunks.setColorAt(0, col.set(1, 1, 1));   // (makes its color list)
  scene.add(chunks);
  const parts = [];
  const squishes = [];   // the squishing blocks: each its own little mesh for the moment before it pops
  const squishMat = new Map();   // (one material per stored number, made when first needed)
  function matFor(v) {
    if (!squishMat.has(v)) {
      const m = softMat(); tint(m.color, v);
      if (glowOf(v)) { m.emissive.copy(m.color).multiplyScalar(glowOf(v) * 0.8); m.transparent = true; m.opacity = 0.85; }
      squishMat.set(v, m);
    }
    return squishMat.get(v);
  }
  function burst(p, v, n = 14, size = 1, up = 1) {
    tint(col, v);
    if (glowOf(v)) col.multiplyScalar(1 + glowOf(v) * 0.6);   // (glowing chunks stay bright)
    for (let i = 0; i < n && parts.length < MAX_CHUNKS; i++) {
      const a = Math.random() * Math.PI * 2, out = 0.8 + Math.random() * 1.6;
      parts.push({ p: p.clone().add(new THREE.Vector3((Math.random() - 0.5) * B * 0.6, (Math.random() - 0.3) * B * 0.5, (Math.random() - 0.5) * B * 0.6)),
        v: new THREE.Vector3(Math.cos(a) * out * up, (1.6 + Math.random() * 2.2) * up, Math.sin(a) * out * up),
        r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), spin: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, 0),
        s: (0.7 + Math.random() * 0.6) * size, life: 0, end: 1.1 + Math.random() * 0.5, c: col.clone().multiplyScalar(0.9 + Math.random() * 0.2) });
    }
  }
  function pop(k, v, quiet) {   // (a block going: a quick squish, then the burst and a ring of light)
    if (isPad(v)) { const p = padBase(k); p.y += PAD_H; burst(p, v, 16, 1, 1.2); burst(p, ringOf(v), 12, 1, 1.2); }   // (a pad just bursts, in its two colors)
    else {
      const m = new THREE.Mesh(geo, matFor(v));
      m.position.copy(spotOfKey(k));
      scene.add(m);
      squishes.push({ m, t: 0, v, y0: m.position.y });
    }
    if (!quiet) { try { sfx.blockPop(); } catch (e) {} }
  }
  // The ring: a flat glow in the block's color that whips out from where it sat and fades (a few at once, reused)
  const ringGeo = new THREE.RingGeometry(0.62, 1, 40);
  const rings = [];
  for (let i = 0; i < 12; i++) {
    const r = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide }));
    r.rotation.x = -Math.PI / 2; r.visible = false; r.raycast = () => {}; r.userData.t = 1;
    scene.add(r); rings.push(r);
  }
  let ringNext = 0;
  function ring(p, v) {
    const r = rings[ringNext++ % rings.length];
    tint(r.material.color, v).multiplyScalar(1.3);
    r.position.set(p.x, p.y - B * 0.3, p.z);
    r.userData.t = 0; r.visible = true;
  }
  function ringFrame(dt) {
    for (const r of rings) {
      if (!r.visible) continue;
      const t = (r.userData.t += dt / 0.32);
      if (t >= 1) { r.visible = false; continue; }
      r.scale.setScalar(B * (0.4 + 1.6 * (1 - (1 - t) * (1 - t))));
      r.material.opacity = 0.75 * (1 - t);
    }
  }

  // ---------- The hammer: a toy mallet that swings down onto the block you click ----------
  const hammer = new THREE.Group(), arm = new THREE.Group();
  const L = 0.55;   // (the handle's length, the grip to the head)
  {
    const wood = new THREE.MeshStandardMaterial({ color: 0xb07a48, roughness: 0.55 });
    const head = softMat(); head.color.setHex(0xf08a72);
    const band = softMat(); band.color.setHex(0xf3ead2);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, L, 12), wood);
    handle.rotation.x = Math.PI / 2; handle.position.z = -L / 2;
    const top = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.15, 0.3, 3, 0.05), head);
    top.rotation.y = Math.PI / 2; top.position.z = -L;
    for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.079, 0.079, 0.03, 20), band); r.rotation.z = Math.PI / 2; r.position.set(s * 0.09, 0, -L); arm.add(r); }
    arm.add(handle, top);
  }
  hammer.add(arm);
  hammer.visible = false;
  hammer.traverse(o => { o.raycast = () => {}; });
  scene.add(hammer);
  let swing = null;   // { t, k, done }: the swing in progress, and the block it's coming down on
  const HEAD = 0.075;
  function hit(k) {   // (the moment the hammer lands: the block's gone, for everyone)
    const v = valOf(k);
    if (v == null) return;
    const p = posOf(k);
    pop(k, v);
    if (isPadKey(k)) { delete pads[k.slice(2)]; remove(ref(db, 'game/pads/' + k.slice(2))).catch(() => {}); }
    else { delete blocks[k]; remove(ref(db, 'game/blocks/' + k)).catch(() => {}); }
    rebuild();
    ring(p, v);
  }
  function smash(k) {
    if (swing && !swing.done) hit(swing.k);   // (a new swing before the last one landed: that one lands now)
    const p = posOf(k), dir = new THREE.Vector3(camera.position.x - p.x, 0, camera.position.z - p.z);
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1);
    dir.normalize();
    hammer.position.set(p.x + dir.x * L, p.y + B / 2 + HEAD, p.z + dir.z * L);
    hammer.rotation.set(0, Math.atan2(dir.x, dir.z), 0);
    hammer.scale.setScalar(1);
    hammer.visible = true;
    swing = { t: 0, k, done: false };
  }
  function swingFrame(dt) {
    if (!swing) return;
    swing.t += dt;
    const t = swing.t;
    let a;
    if (t < 0.04) a = 1.1 + (t / 0.04) * 0.5;                              // (a quick wind up)
    else if (t < 0.09) { const e = (t - 0.04) / 0.05; a = 1.6 * (1 - e * e); }   // (and WHAM, down faster and faster)
    else a = Math.max(0, 0.22 * Math.sin((t - 0.09) * 34) * Math.exp(-(t - 0.09) * 14));   // (a springy bounce off it)
    if (t >= 0.09 && !swing.done) { swing.done = true; hit(swing.k); }
    arm.rotation.x = a;
    if (t > 0.2) hammer.scale.setScalar(Math.max(0.001, 1 - (t - 0.2) / 0.1));
    if (t > 0.3) { hammer.visible = false; swing = null; }
  }

  // ---------- Painting: the block clicked takes the tray's color and shade ----------
  function paint(k) {
    const old = valOf(k);
    if (old == null) return;
    const v = isPad(old) ? (padMode ? padValue() : padNumber(ringOf(old), valueOf(color, shade))) : valueOf(color, shade);   // (a pad stays a pad: its center takes the paint, or both parts with Place: Pad on)
    if (old === v) return;
    setVal(k, v); rebuild();
    const p = posOf(k); p.y += B * 0.45;
    burst(p, v, 9, 0.35, 0.55);   // (a little splash of paint drops)
    try { sfx.blockPaint(); } catch (e) {}   // (a soft swish; sounds.js keeps a long sweep from piling up)
  }
  let stroke = null;   // (the blocks painted in this sweep, each only once)
  const padMeshes = [[main.ring.soft, 'order'], [main.ring.glow, 'orderGlow'], [main.top.soft, 'order'], [main.top.glow, 'orderGlow']];
  const isBlockObj = o => o === mesh || o === glowMesh || padMeshes.some(([m]) => m === o);
  function keyOfObj(h) {   // (which block or pad a hit landed on)
    if (h.instanceId == null) return null;
    const o = h.object;
    if (o === mesh) return order[h.instanceId];
    if (o === glowMesh) return orderGlow[h.instanceId];
    const P = o === main.ring.soft || o === main.ring.glow ? main.ring : main.top;
    for (const [m, list] of padMeshes) if (m === o) return P[list][h.instanceId];
    return null;
  }
  function keyOfHit(hits) {
    const h = hits.find(x => isBlockObj(x.object) || x.object.userData.floor);
    return h ? keyOfObj(h) : null;
  }

  // ---------- Solid blocks, for walking: the grid's 40 cm cells, each a column of levels ----------
  // A cell is gx = ix * 3 + u, gz = iz * 3 + v (so gx = floor(x / B) anywhere in the room).
  const cellKey = (gx, gz, l) => { const ix = Math.floor(gx / 3), iz = Math.floor(gz / 3); return keyAt(ix, iz, gx - ix * 3, gz - iz * 3, l); };
  const bottomOf = l => BASE + l * B, topOf = l => BASE + (l + 1) * B;
  const topIs = (l, v) => isPad(v) ? bottomOf(l) + PAD_H : topOf(l);   // (a pad's top is low)
  function cellsUnder(x, z, r) {   // (the cells a round foot of radius r touches)
    const out = [];
    for (let gx = Math.floor((x - r) / B); gx <= Math.floor((x + r) / B); gx++)
      for (let gz = Math.floor((z - r) / B); gz <= Math.floor((z + r) / B); gz++) out.push([gx, gz]);
    return out;
  }
  // Is anything solid in the way of a body standing at (x, z) between heights lo and hi?
  // What fills a cell: its own block, or the bounce pad on its square at that level ([key, number], or null)
  function cellAt(gx, gz, l) {   // (a pad covers its own spot and the three before it: gx-1..gx, gz-1..gz)
    const k = cellKey(gx, gz, l);
    if (blocks[k] != null && !isPad(blocks[k])) return [k, blocks[k]];
    for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const pk = cellKey(gx + dx, gz + dz, l), pv = blocks[pk];
      if (pv != null && isPad(pv)) return [pk, pv];
    }
    return null;
  }
  const padCovers = (gx, gz, l) => { const c = cellAt(gx, gz, l); return !!c && isPad(c[1]); };   // (a pad over that spot)
  const padFree = (gx, gz, l) => [[0, 0], [-1, 0], [0, -1], [-1, -1]].every(([dx, dz]) => !cellAt(gx + dx, gz + dz, l));   // (room for a pad on grid point gx, gz)
  const padsNear = (x, z, r) => Object.entries(pads).filter(([, d]) => Math.hypot(d.x - x, d.z - z) < PAD_R + r);   // (free pads under a body)
  function blockedAt(x, z, r, lo, hi) {
    for (const [, d] of padsNear(x, z, r)) if (d.y + PAD_H > lo && d.y < hi) return true;
    for (const [gx, gz] of cellsUnder(x, z, r))
      for (let l = Math.max(0, Math.floor((lo - BASE) / B)); l < MAX && bottomOf(l) < hi; l++)
        { const c = cellAt(gx, gz, l); if (c && topIs(l, c[1]) > lo) return true; }
    return false;
  }
  // The highest block top under the body at or below height h (0: the cushions)
  function groundAt(x, z, r, h) {
    let g = 0;
    for (const [, d] of padsNear(x, z, r)) if (d.y + PAD_H <= h + 1e-4) g = Math.max(g, d.y + PAD_H);
    for (const [gx, gz] of cellsUnder(x, z, r))
      for (let l = 0; l < MAX && bottomOf(l) <= h + 1e-4; l++) {
        const c = cellAt(gx, gz, l);
        if (c && topIs(l, c[1]) <= h + 1e-4) g = Math.max(g, topIs(l, c[1]));
      }
    return g;
  }
  // The bounce pad you're standing on (its top right at your feet), or null
  function padUnder(x, z, r, y) {
    for (const [id, d] of padsNear(x, z, -r * 0.2)) if (Math.abs(d.y + PAD_H - y) < 0.03) return 'p_' + id;   // (a free pad: you have to be mostly on it)
    for (const [gx, gz] of cellsUnder(x, z, r * 0.8)) {   // (a little in from your edge: the pad has to really be under you)
      const l = Math.round((y - PAD_H - BASE) / B);
      if (l < 0 || l >= MAX) continue;
      const c = cellAt(gx, gz, l);
      if (c && isPad(c[1]) && Math.abs(topIs(l, c[1]) - y) < 0.03) return c[0];
    }
    return null;
  }
  // A pad's bounce: it squishes and springs back (others see their pads move too)
  const padSquish = new Map();   // key -> time
  function bounce(k) { if (main.padAt.has(k)) padSquish.set(k, 0); }
  function padFrame(dt) {
    for (const [k, t0] of padSquish) {
      const t = t0 + dt, at = main.padAt.get(k);
      if (!at) { padSquish.delete(k); continue; }
      const s = t < 0.06 ? t / 0.06 : Math.max(0, Math.cos((t - 0.06) * 22) * Math.exp(-(t - 0.06) * 9));   // (down fast, then a springy wobble)
      const done = t > 0.6;
      padMatrix(padBase(k), done ? 0 : s);
      at[0].setMatrixAt(at[1], m4); at[2].setMatrixAt(at[3], m4);
      at[0].instanceMatrix.needsUpdate = true; at[2].instanceMatrix.needsUpdate = true;
      if (done) padSquish.delete(k); else padSquish.set(k, t);
    }
  }
  // The lowest block bottom over the body above height h (Infinity: nothing, just the ceiling)
  function roofAt(x, z, r, h) {
    let c = Infinity;
    for (const [, d] of padsNear(x, z, r)) if (d.y >= h - 1e-4) c = Math.min(c, d.y);
    for (const [gx, gz] of cellsUnder(x, z, r))
      for (let l = MAX - 1; l >= 0 && bottomOf(l) >= h - 1e-4; l--)
        if (cellAt(gx, gz, l)) c = Math.min(c, bottomOf(l));
    return c;
  }

  // ---------- Cube mode: press on a surface and drag; a gold see-through box stretches across it, let go and it fills ----------
  // The surface you press decides the box's plane and it stays locked to it: a top face or the floor lays it flat on
  // that layer (the floor uses the tray's Height, Auto meaning the bottom), a side face stands it up against that side.
  // It fills one block thick, in the tray's color and shade (or pads, with Place: Pad), only where spots are empty.
  const CUBE_MAX = 6000;   // (the most one drag can place)
  // The box: real edge bars, a dark outline round a bright core, drawn through everything, so it stands out on any color
  // (white blocks included), with a faint glowing fill
  const cubeEdges = new THREE.Group();
  const barGeo = new THREE.BoxGeometry(1, 1, 1);
  const barDark = new THREE.MeshBasicMaterial({ color: 0x06030a, transparent: true, opacity: 0.85, depthTest: false, depthWrite: false });
  const barLite = new THREE.MeshBasicMaterial({ color: 0xffd36a, depthTest: false, depthWrite: false, toneMapped: false });
  const bars = [];
  for (let i = 0; i < 12; i++) {
    const d = new THREE.Mesh(barGeo, barDark), b = new THREE.Mesh(barGeo, barLite);
    d.renderOrder = 6; b.renderOrder = 7;
    cubeEdges.add(d, b); bars.push([d, b]);
  }
  const cubeFill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.12, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  cubeFill.renderOrder = 5;
  cubeEdges.add(cubeFill); cubeEdges.visible = false;
  cubeEdges.traverse(o => { o.raycast = () => {}; });
  scene.add(cubeEdges);
  function setFrame(size) {   // (the 12 edges of a box this size, round the group's middle)
    const t = Math.max(0.012, Math.min(0.03, Math.max(size.x, size.y, size.z) * 0.006));   // (a little thicker on big boxes so it still reads far off)
    let n = 0;
    for (const ax of [0, 1, 2]) {
      const len = size.getComponent(ax);
      const [o1, o2] = [[1, 2], [0, 2], [0, 1]][ax];
      for (const s1 of [-0.5, 0.5]) for (const s2 of [-0.5, 0.5]) {
        const [d, b] = bars[n++];
        const p = new THREE.Vector3(); p.setComponent(o1, s1 * size.getComponent(o1)); p.setComponent(o2, s2 * size.getComponent(o2));
        const sc2 = new THREE.Vector3(t * 2.6, t * 2.6, t * 2.6); sc2.setComponent(ax, len + t * 2.6);
        d.position.copy(p); d.scale.copy(sc2);
        b.position.copy(p); b.scale.set(t, t, t).setComponent(ax, len + t);
      }
    }
    cubeFill.scale.copy(size);
  }
  const GX0 = IX0 * 3, GX1 = IX1 * 3 + 2, GZ0 = IZ0 * 3, GZ1 = IZ1 * 3 + 2;
  const clampI = (v, a, b) => Math.max(a, Math.min(b, v));
  // The cube is the cursor (the mouse pointer hides): it sits on the spot in front of the block or floor you point at, any
  // distance away, or floats out at the same distance over empty air. Click: it locks there. Click one of its sides: that
  // side's plane is where it spreads, and it follows the pointer across it any way (left, right, up, down). Click again:
  // it fills. Page Up / Down make it thicker while spreading; right-click or Esc lets it go.
  let cube = null;   // { stage: 'aim' | 'locked' | 'spread', axis, a: [gx, l, gz] the locked spot, b: the far corner, plane, depth }
  let aimDist = 6;   // (how far out the cube floats when you point at nothing)
  const AX = { x: 0, y: 1, z: 2 };   // (a corner's slot for each axis: [gx, l, gz])
  const cellCenter = (gx, l, gz) => new THREE.Vector3((gx + 0.5) * B, BASE + (l + 0.5) * B, (gz + 0.5) * B);
  const clampCell = c => [clampI(c[0], GX0, GX1), clampI(c[1], 0, MAX - 1), clampI(c[2], GZ0, GZ1)];
  const cellOfPoint = p => clampCell([Math.floor(p.x / B), Math.floor((p.y - BASE) / B), Math.floor(p.z / B)]);
  function cubeBounds() {   // [lo, hi] corners, thickness included
    const lo = cube.a.map((v, i) => Math.min(v, cube.b[i])), hi = cube.a.map((v, i) => Math.max(v, cube.b[i]));
    if (cube.depth) { const i = AX[cube.axis]; if (cube.depth > 0) hi[i] += cube.depth; else lo[i] += cube.depth; }
    return [lo, hi];
  }
  // the side you're pointing at, when it's locked: a bright glowing pane on that face
  const facePane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0x4fd2ff, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
  facePane.renderOrder = 6; facePane.visible = false; facePane.raycast = () => {};
  scene.add(facePane);
  // ---------- Holding a pad: with Place: Pad on in build mode, a see-through pad in your colors follows the pointer,
  // sitting on the floor or on top of a block or another pad, anywhere; a click sets it down (red: no room there) ----------
  const ghostRingMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false });
  const ghostTopMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false });
  const ghost = new THREE.Group();
  ghost.add(new THREE.Mesh(padRingGeo, ghostRingMat), new THREE.Mesh(padTopGeo, ghostTopMat));
  ghost.traverse(o => { o.raycast = () => {}; o.renderOrder = 4; });
  ghost.visible = false;
  scene.add(ghost);
  let ghostAt = null;   // { x, z, y, ok }
  const holding = () => editing && padMode && !paintOn && !smashOn && !cubeOn && !xray && !carry && !moveOn;
  function padAim(hits) {
    const h = hits && hits.find(x => isBlockObj(x.object) || x.object.userData.floor);
    ghostAt = null;
    if (h) {
      let y = null;
      if (h.object.userData.floor) y = 0;
      else {
        const k = keyOfObj(h);
        if (k && h.face && h.face.normal.y > 0.7) {   // (on top of a block or a pad)
          if (isPadKey(k)) { const d = padOfKey(k); if (d) y = d.y + PAD_H; }
          else { const [, , , , l] = k.split('_').map(Number); y = topIs(l, blocks[k]); }
        }
      }
      if (y != null) {
        const x = clampI(h.point.x, -HX + PAD_R + 0.05, HX - PAD_R - 0.05), z = clampI(h.point.z, -HZ + PAD_R + 0.05, HZ - PAD_R - 0.05);
        const crowded = Object.values(pads).some(d => Math.abs(d.y - y) < PAD_H && Math.hypot(d.x - x, d.z - z) < PAD_R * 2 * 0.98)
          || blockedAt(x, z, PAD_R * 0.9, y + 0.01, y + PAD_H) || y + PAD_H > BASE + MAX * B;
        ghostAt = { x, z, y, ok: !crowded };
      }
    }
    ghost.visible = !!ghostAt;
    if (!ghostAt) return;
    ghost.position.set(ghostAt.x, ghostAt.y, ghostAt.z);
    if (ghostAt.ok) { tint(ghostRingMat.color, valueOf(ringColor, ringShade)).multiplyScalar(1.3); tint(ghostTopMat.color, valueOf(color, shade)).multiplyScalar(1.3); }
    else { ghostRingMat.color.setHex(0xff3030); ghostTopMat.color.setHex(0xff5050); }
  }
  function padPlace() {
    if (!ghostAt || !ghostAt.ok) return;
    const d = { x: +ghostAt.x.toFixed(3), z: +ghostAt.z.toFixed(3), y: +ghostAt.y.toFixed(3), r: valueOf(ringColor, ringShade), c: valueOf(color, shade) };
    const r = push(ref(db, 'game/pads'));
    pads[r.key] = d; rebuild();
    set(r, d).catch(() => {});
    try { sfx.blockPlace(); } catch (e) {}
    ghostAt.ok = false; ghost.visible = false;   // (the next one shows when the pointer moves on)
  }

  function showCube() {
    cubeEdges.visible = !!cube;
    if (!cube) { facePane.visible = false; return; }
    const [lo, hi] = cubeBounds();
    const p0 = cellCenter(...lo), p1 = cellCenter(...hi);
    cubeEdges.position.copy(p0).add(p1).multiplyScalar(0.5);
    setFrame(new THREE.Vector3(p1.x - p0.x + B * 1.02, p1.y - p0.y + B * 1.02, p1.z - p0.z + B * 1.02));
    tint(barLite.color, valueOf(color, shade)).multiplyScalar(1.4).lerp(new THREE.Color(0xffd36a), 0.3);
    cubeFill.material.color.copy(barLite.color);
    cubeFill.material.opacity = cube.stage === 'aim' ? 0.3 : 0.22;   // (a solid-looking glowing cube to aim with)
    if (cube.stage !== 'locked') facePane.visible = false;
  }
  function cubeCellOf(hits) {   // (the empty spot in front of the surface under the pointer: [gx, l, gz] and how far, or null)
    const h = hits.find(x => isBlockObj(x.object) || x.object.userData.floor);
    if (!h) return null;
    let gx, gz, l;
    if (h.object.userData.floor) {
      gx = Math.floor(h.point.x / B); gz = Math.floor(h.point.z / B); l = height > 0 ? height - 1 : 0;
    } else {
      const k = keyOfObj(h);
      if (!k || !h.face) return null;
      if (onBlocks()) return { c: cellOfKey(k), dist: h.distance };   // (the bucket: the box sits on the block itself, not in front of it)
      if (isPadKey(k) || isPad(blocks[k])) return null;   // (a pad isn't a surface to build out from)
      const [ix, iz, u, v, lv] = k.split('_').map(Number);
      const n = h.face.normal, mx = Math.abs(n.x), my = Math.abs(n.y), mz = Math.abs(n.z);
      gx = ix * 3 + u; gz = iz * 3 + v; l = lv;
      if (my >= mx && my >= mz) l += Math.sign(n.y);
      else if (mx >= mz) gx += Math.sign(n.x);
      else gz += Math.sign(n.z);
    }
    if (gx < GX0 || gx > GX1 || gz < GZ0 || gz > GZ1 || l < 0 || l >= MAX) return null;
    return { c: [gx, l, gz], dist: h.distance };
  }
  const hitP = new THREE.Vector3(), box3 = new THREE.Box3();
  function lockedFace(ray) {   // (which side of the locked cube the pointer is on: { axis, sign }, or null)
    const p0 = cellCenter(...cube.a);
    box3.setFromCenterAndSize(p0, new THREE.Vector3(B, B, B));
    if (!ray.intersectBox(box3, hitP)) return null;
    const d = hitP.clone().sub(p0), ad = [Math.abs(d.x), Math.abs(d.y), Math.abs(d.z)];
    const i = ad[0] >= ad[1] && ad[0] >= ad[2] ? 0 : ad[1] >= ad[2] ? 1 : 2;
    return { axis: ['x', 'y', 'z'][i], sign: Math.sign([d.x, d.y, d.z][i]) || 1 };
  }
  function cubeAim(hits, ray) {   // (every frame the pointer or you move, in cube mode)
    if (false) {   // (pads are held and set down freely now, not placed with the cube)   // (Pad mode: the box shows the pad's spot on the grid point under the pointer)
      const g = hits && padPoint(hits);
      if (!g) { if (cube) { cube = null; showCube(); } return; }
      const [gx, l, gz] = g;
      cube = { stage: 'pad', axis: 'y', a: [gx - 1, l, gz - 1], b: [gx, l, gz], depth: 0, at: g };
      showCube();
      return;
    }
    if (!cube || cube.stage === 'aim' || cube.stage === 'pad') {   // (the cube cursor)
      if (onBlocks()) {   // (the bucket: no cube; the side of the block under the pointer flashes blue, press it and drag)
        const f = hits && bucketFace(hits);
        facePane.visible = !!f;
        if (f) placeFace(f.c, f.axis, f.sign);
        return;
      }
      const f = hits && cubeCellOf(hits);
      let c;
      if (f) { c = f.c; aimDist = Math.min(30, Math.max(1, f.dist)); }
      else if (ray) c = cellOfPoint(ray.at(aimDist, hitP));
      else return;
      cube = { stage: 'aim', axis: 'y', a: c, b: c, depth: 0 };
      showCube();
      return;
    }
    if (cube.stage === 'locked') {   // (locked: light up the side under the pointer)
      const f = ray && lockedFace(ray);
      facePane.visible = !!f;
      if (f) {
        const p = cellCenter(...cube.a), i = AX[f.axis];
        p.setComponent(i, p.getComponent(i) + f.sign * B * 0.52);
        facePane.position.copy(p);
        facePane.rotation.set(f.axis === 'y' ? -Math.PI / 2 : 0, f.axis === 'x' ? Math.PI / 2 : 0, 0);
        facePane.scale.setScalar(B * 1.02);
      }
      return;
    }
    // spreading: the far corner goes where the pointer meets the chosen side's plane, either way along it
    if (!ray || !ray.intersectPlane(cube.plane, hitP)) return;
    const b = cellOfPoint(hitP), i = AX[cube.axis];
    b[i] = cube.a[i];
    cube.b = b;
    showCube();
  }
  function setVal(k, v) {   // (a block's or a pad's number changes, for everyone)
    if (isPadKey(k)) {
      const d = padOfKey(k);
      if (!d) return;
      d.r = ringOf(v); d.c = decodeNum(v);
      update(ref(db, 'game/pads/' + k.slice(2)), { r: d.r, c: d.c }).catch(() => {});
    } else { blocks[k] = v; set(ref(db, 'game/blocks/' + k), v).catch(() => {}); }
  }
  const cellOfKey = k => {   // (the block spot a block or a pad is in: [gx, l, gz])
    if (isPadKey(k)) { const p = posOf(k); return [Math.floor(p.x / B), clampI(Math.floor((p.y - BASE) / B), 0, MAX - 1), Math.floor(p.z / B)]; }
    const [ix, iz, u, v, l] = k.split('_').map(Number); return [ix * 3 + u, l, iz * 3 + v];
  };
  function bucketFace(hits) {   // (the bucket: the block under the pointer and which of its sides: { c, axis, sign }, or null)
    const h = hits.find(x => isBlockObj(x.object) || x.object.userData.floor);
    if (!h || !isBlockObj(h.object) || !h.face) return null;
    const k = keyOfObj(h);
    if (!k) return null;
    const n = h.face.normal, a = [Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)];
    const i = a[1] >= a[0] && a[1] >= a[2] ? 1 : a[0] >= a[2] ? 0 : 2;
    return { c: cellOfKey(k), axis: ['x', 'y', 'z'][i], sign: Math.sign([n.x, n.y, n.z][i]) || 1 };
  }
  function placeFace(c, axis, sign) {   // (the blue pane on that side of that spot)
    const p = cellCenter(...c), i = AX[axis];
    p.setComponent(i, p.getComponent(i) + sign * B * 0.52);
    facePane.position.copy(p);
    facePane.rotation.set(axis === 'y' ? -Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 0);
    facePane.scale.setScalar(B * 1.02);
  }
  function bucketPress(hits) {   // (the bucket: pressing on a block's side starts spreading across that side, no lock)
    const f = hits && bucketFace(hits);
    if (!f) return false;
    const normal = new THREE.Vector3(f.axis === 'x' ? 1 : 0, f.axis === 'y' ? 1 : 0, f.axis === 'z' ? 1 : 0);
    cube = { stage: 'spread', axis: f.axis, a: f.c, b: f.c, depth: 0, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, cellCenter(...f.c)) };
    facePane.visible = false;
    showCube();
    return true;
  }
  // Pad mode in the cube: the grid point nearest the pointer on the floor or on a block's top: [gx, l, gz], or null
  function padPoint(hits) {
    const h = hits.find(x => isBlockObj(x.object) || x.object.userData.floor);
    if (!h) return null;
    let l;
    if (h.object.userData.floor) l = height > 0 ? height - 1 : 0;
    else {
      const k = keyOfObj(h);
      if (!k || !h.face || Math.abs(h.face.normal.y) < 0.7) return null;   // (only on top of blocks)
      l = Number(k.split('_')[4]) + 1;
    }
    const gx = clampI(Math.round(h.point.x / B), GX0 + 1, GX1), gz = clampI(Math.round(h.point.z / B), GZ0 + 1, GZ1);
    if (l < 0 || l >= MAX) return null;
    return [gx, l, gz];
  }
  function cubeClick(hits, ray) {
    if (cube && cube.stage === 'pad') {   // (Pad mode: a click drops the pad there)
      const [gx, l, gz] = cube.at;
      if (padFree(gx, gz, l)) put(cellKey(gx, gz, l), padValue());
      return;
    }
    if (onBlocks() && !cube) { bucketPress(hits); return; }   // (the bucket, clicked rather than pressed and dragged: same start)
    if (!cube) cubeAim(hits, ray);
    if (!cube) return;
    if (cube.stage === 'aim') { cube.stage = 'locked'; showCube(); cubeAim(hits, ray); return; }   // (lock it there)
    if (cube.stage === 'locked') {   // (a side picked: spread across that side's plane; clicking off it moves the lock)
      const f = ray && lockedFace(ray);
      if (!f) { cube = null; if (onBlocks()) { cubeClick(hits, ray); return; } cubeAim(hits, ray); if (cube) { cube.stage = 'locked'; showCube(); } return; }
      const normal = new THREE.Vector3(f.axis === 'x' ? 1 : 0, f.axis === 'y' ? 1 : 0, f.axis === 'z' ? 1 : 0);
      Object.assign(cube, { stage: 'spread', axis: f.axis, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, cellCenter(...cube.a)) });
      showCube();
      return;
    }
    cubeFill_();   // (spreading: fill it)
  }
  function cubeDepth(d) {   // (Page Up / Down while spreading: thicker out of the plane, or back)
    if (!cube || cube.stage !== 'spread') return false;
    const i = AX[cube.axis], lim = [[GX0, GX1], [0, MAX - 1], [GZ0, GZ1]][i];
    const nd = cube.depth + d;
    if (cube.a[i] + nd < lim[0] || cube.a[i] + nd > lim[1]) return true;
    cube.depth = nd; showCube();
    return true;
  }
  function padsInBox(lo, hi) {   // (the free pads whose spot is inside a box of spots)
    return Object.keys(pads).map(id => 'p_' + id).filter(k => { const c = cellOfKey(k); return c.every((v, i) => v >= lo[i] && v <= hi[i]); });
  }
  function cubeFill_() {
    const [lo, hi] = cubeBounds();
    cube = null; showCube();
    const add = {};
    let n = 0;
    if (smashOn) {   // (the wrecker: every block in the box is smashed, for everyone)
      const gone = [];
      for (let gx = lo[0]; gx <= hi[0]; gx++)
        for (let gz = lo[2]; gz <= hi[2]; gz++)
          for (let l = lo[1]; l <= hi[1]; l++) {
            const c = cellAt(gx, gz, l);
            if (c && !add.hasOwnProperty(c[0])) { add[c[0]] = null; gone.push(c); }
          }
      for (const k of padsInBox(lo, hi)) { gone.push([k, valOf(k)]); delete pads[k.slice(2)]; remove(ref(db, 'game/pads/' + k.slice(2))).catch(() => {}); }   // (free pads in it too)
      if (!gone.length) return 0;
      for (const [k] of gone) if (!isPadKey(k)) delete blocks[k];
      rebuild();
      if (Object.keys(add).length) update(ref(db, 'game/blocks'), add).catch(() => {});
      gone.forEach(([k, v], i) => { if (i < 60 || Math.random() < 60 / gone.length) { pop(k, v, true); if (i % 3 === 0) ring(spotOfKey(k), v); } });   // (a burst for each, thinned out on big ones)
      try { sfx.blockPop(); } catch (e) {}
      return gone.length;
    }
    if (boxPaint()) {   // (the bucket: every block in the box takes the paint; empty spots stay empty)
      const nv = valueOf(color, shade);
      for (let gx = lo[0]; gx <= hi[0]; gx++)
        for (let gz = lo[2]; gz <= hi[2]; gz++)
          for (let l = lo[1]; l <= hi[1]; l++) {
            const k = cellKey(gx, gz, l), old = blocks[k];
            if (old == null) continue;
            const v = isPad(old) ? (padMode ? padValue() : padNumber(ringOf(old), nv)) : nv;
            if (v !== old) { add[k] = v; blocks[k] = v; n++; }
          }
      for (const k of padsInBox(lo, hi)) {   // (free pads in it too)
        const old = valOf(k), v = padMode ? padValue() : padNumber(ringOf(old), nv);
        if (v !== old) { setVal(k, v); n++; }
      }
      if (!n) return 0;
      rebuild();
      if (Object.keys(add).length) update(ref(db, 'game/blocks'), add).catch(() => {});
      try { sfx.blockPaint(); } catch (e) {}
      return n;
    }
    if (false) {   // (pads aren't laid with the cube any more)
      const l = lo[1], pv = padValue();
      for (let ix = Math.floor(lo[0] / 3); ix <= Math.floor(hi[0] / 3); ix++)
        for (let iz = Math.floor(lo[2] / 3); iz <= Math.floor(hi[2] / 3); iz++)
          if (padFree(ix, iz, l)) { const k = cellKey(ix, iz, l); add[k] = pv; blocks[k] = pv; n++; }
    } else {
      const v = valueOf(color, shade);
      for (let gx = lo[0]; gx <= hi[0] && n < CUBE_MAX; gx++)
        for (let gz = lo[2]; gz <= hi[2] && n < CUBE_MAX; gz++)
          for (let l = lo[1]; l <= hi[1] && n < CUBE_MAX; l++) {
            const k = cellKey(gx, gz, l);
            if (blocks[k] == null && !padCovers(gx, gz, l)) { add[k] = v; blocks[k] = v; n++; }
          }
    }
    if (!n) return 0;
    rebuild();
    update(ref(db, 'game/blocks'), add).catch(() => {});
    try { sfx.blockPlace(); } catch (e) {}
    return n;
  }
  function cubeCancel() { cube = null; showCube(); }
  const cubeBusy = () => !!cube && cube.stage !== 'aim' && cube.stage !== 'pad';

  // ---------- Placing (never taking away: that's the hammer's job) ----------
  const PAD = { Numpad7: [0, 0], Numpad8: [1, 0], Numpad9: [2, 0], Numpad4: [0, 1], Numpad5: [1, 1], Numpad6: [2, 1], Numpad1: [0, 2], Numpad2: [1, 2], Numpad3: [2, 2] };
  let yawNow = 0;
  function spotFor(code) {   // (the numpad turned to match the way you're facing, so 8 is always the far middle)
    let [a, b] = PAD[code];
    const turns = ((Math.round(-yawNow / (Math.PI / 2)) % 4) + 4) % 4;
    for (let i = 0; i < turns; i++) [a, b] = [2 - b, a];
    return [a, b];
  }
  const top = (u, v) => { for (let l = MAX - 1; l >= 0; l--) if (blocks[keyAt(sel.ix, sel.iz, u, v, l)] != null) return l; return -1; };
  const colTop = (gx, gz) => { for (let l = MAX - 1; l >= 0; l--) if (cellAt(gx, gz, l)) return l; return -1; };   // (the highest thing on a spot)
  function put(k, v) { blocks[k] = v; rebuild(); set(ref(db, 'game/blocks/' + k), v).catch(() => {}); try { sfx.blockPlace(); } catch (e) {} }
  function build(code) {
    if (!sel) return;
    const { ix, iz } = sel;
    if (padMode) return;   // (pads are held and set down with a click now, not the numpad)
    if (false) {
      const [u, v] = spotFor(code);
      if (u === 1 || v === 1) return;
      const gx = ix * 3 + (u ? 3 : 0), gz = iz * 3 + (v ? 3 : 0);
      if (gx <= GX0 || gx > GX1 || gz <= GZ0 || gz > GZ1) return;   // (not against the room's walls)
      let l = height > 0 ? height - 1 : 0;
      if (height === 0) for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) { const t = colTop(gx + dx, gz + dz); l = Math.max(l, t + 1); }   // (Auto: on top of what's there)
      while (l < MAX && !padFree(gx, gz, l)) l++;
      if (l >= MAX) return;
      put(cellKey(gx, gz, l), padValue());
      return;
    }
    const [u, v] = spotFor(code);
    const taken = l => blocks[keyAt(ix, iz, u, v, l)] != null || padCovers(ix * 3 + u, iz * 3 + v, l);   // (a pad's spots are full)
    let l;
    if (height === 0) { l = top(u, v) + 1; while (l < MAX && taken(l)) l++; }   // (Auto: on top of what's there)
    else for (l = height - 1; l < MAX && taken(l); l++);   // (that height, or the first free spot above it)
    if (l >= MAX) return;
    put(keyAt(ix, iz, u, v, l), valueOf(color, shade));
  }
  // T: the test wall: the picked square and the one to its right, each color its own column (eight spots each),
  // Dark at the bottom, then Normal, Bright, Glow and Glowing on top
  function testWall() {
    if (!sel) return;
    const add = {};
    let c = 0;
    for (const dx of [0, 1]) {
      const ix = sel.ix + dx;
      if (ix > IX1) break;
      for (let v = 0; v < 3; v++) for (let u = 0; u < 3; u++) {
        if (u === 1 && v === 1) continue;   // (the middle spot left open)
        SHADES.forEach((_, s) => { const k = keyAt(ix, sel.iz, u, v, s); add[k] = valueOf(c, s); blocks[k] = add[k]; });
        c++;
      }
    }
    rebuild();
    update(ref(db, 'game/blocks'), add).catch(() => {});
  }

  // ---------- Moving sections: pick floor squares (every block on each, all the way up), lift, carry, set down ----------
  const moveSel = new Set();   // the picked squares, "ix_iz"
  const carryGroup = new THREE.Group();
  scene.add(carryGroup);
  const carrySet = makeSet(carryGroup, MAX_BLOCKS, MAX_GLOW);   // (any size section can be carried)
  carrySet.mesh.raycast = carrySet.glowMesh.raycast = () => {};
  for (const P of [carrySet.ring, carrySet.top]) P.soft.raycast = P.glow.raycast = () => {};
  const selMarks = new THREE.Group();
  scene.add(selMarks);
  const colGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(TILE, MAX * B, TILE));
  const goldLine = new THREE.LineBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false });
  const redLine = new THREE.LineBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const sqOf = c => [Math.floor(c.gx / 3), Math.floor(c.gz / 3)];
  const keyOfCell = c => { const [ix, iz] = sqOf(c); return keyAt(ix, iz, c.gx - ix * 3, c.gz - iz * 3, c.l); };
  function carryFits() {   // (every block lands inside the room, and nowhere a block already is)
    return carry.cells.every(c => {
      const [ix, iz] = sqOf(c), k = keyOfCell(c);
      return ix >= IX0 && ix <= IX1 && iz >= IZ0 && iz <= IZ1 && c.l >= 0 && c.l < MAX && (blocks[k] == null || carry.from.has(k));
    });
  }
  function showMoveMarks() {   // (gold columns round the picked squares; while carrying, where it'll land: red if it can't)
    for (const m of [...selMarks.children]) selMarks.remove(m);
    if (!editing || !moveOn) return;
    let squares, mat = goldLine;
    if (carry) { squares = new Set(carry.cells.map(c => sqOf(c).join('_'))); mat = carryFits() ? goldLine : redLine; }
    else squares = moveSel;
    for (const sq of squares) {
      const [ix, iz] = sq.split('_').map(Number);
      const m = new THREE.LineSegments(colGeo, mat);
      m.position.set(ix * TILE + TILE / 2, BASE + MAX * B / 2, iz * TILE + TILE / 2);
      m.raycast = () => {};
      selMarks.add(m);
    }
  }
  function showCarry() {
    if (carry) fill(carrySet, carry.cells.map(c => [keyOfCell(c), c.v]));
    else fill(carrySet, []);
    showMoveMarks();
  }
  function lift() {
    const from = new Set(Object.keys(blocks).filter(k => { const [ix, iz] = k.split('_'); return moveSel.has(ix + '_' + iz); }));
    if (!from.size) return;
    carry = { from, cells: [...from].map(k => { const [ix, iz, u, v, l] = k.split('_').map(Number); return { gx: ix * 3 + u, gz: iz * 3 + v, l, v: blocks[k] }; }) };
    rebuild(); showCarry();
  }
  function putBack() { carry = null; rebuild(); showCarry(); }
  function drop() {
    if (!carry) return;
    if (!carryFits()) return;
    const changes = {};
    for (const k of carry.from) { changes[k] = null; delete blocks[k]; }
    for (const c of carry.cells) { const k = keyOfCell(c); changes[k] = c.v; blocks[k] = c.v; }
    moveSel.clear();
    for (const c of carry.cells) moveSel.add(sqOf(c).join('_'));   // (the squares it landed on stay picked, to move again)
    carry = null;
    rebuild(); showCarry();
    update(ref(db, 'game/blocks'), changes).catch(() => {});
  }
  function turn(dir) {   // (a quarter turn round the middle of the squares being carried; it stays on the squares)
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const c of carry.cells) { const [ix, iz] = sqOf(c); x0 = Math.min(x0, ix); x1 = Math.max(x1, ix); z0 = Math.min(z0, iz); z1 = Math.max(z1, iz); }
    const cx = (x0 + x1 + 1) * 1.5, cz = (z0 + z1 + 1) * 1.5;
    const rot = (x, z) => dir > 0 ? [cx - (z - cz), cz + (x - cx)] : [cx + (z - cz), cz - (x - cx)];
    const box = (ax, az, bx, bz) => { const pts = [rot(ax, az), rot(bx, az), rot(ax, bz), rot(bx, bz)]; return [Math.min(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1]))]; };
    const [mx, mz] = box(x0 * 3, z0 * 3, (x1 + 1) * 3, (z1 + 1) * 3);
    const sx = 3 * Math.round(mx / 3) - mx, sz = 3 * Math.round(mz / 3) - mz;   // (lined back up with the squares)
    for (const c of carry.cells) { const [nx, nz] = box(c.gx, c.gz, c.gx + 1, c.gz + 1); c.gx = Math.round(nx + sx); c.gz = Math.round(nz + sz); }
    showCarry();
  }
  function setMove(on) {
    if (!on && carry) putBack();
    moveOn = on;
    if (on) { paintOn = false; cubeOn = false; smashOn = false; cubeCancel(); refreshTools(); }
    if (!on) moveSel.clear();
    moveBtn.classList.toggle('on', moveOn);
    moveHelp.style.display = moveOn ? 'block' : 'none';
    showMoveMarks();
  }
  // the arrow keys: a whole floor square at a time, turned to the way you face (up is always away from you); the
  // picked square (or what you're carrying) moves, and you move with it
  function arrowStep(key) {
    const f = [-Math.sin(yawNow), -Math.cos(yawNow)], r = [Math.cos(yawNow), -Math.sin(yawNow)];
    const snap = ([x, z]) => Math.abs(x) > Math.abs(z) ? [Math.sign(x), 0] : [0, Math.sign(z)];
    const [dx, dz] = key === 'ArrowUp' ? snap(f) : key === 'ArrowDown' ? snap(f).map(x => -x) : key === 'ArrowRight' ? snap(r) : snap(r).map(x => -x);
    if (carry) { for (const c of carry.cells) { c.gx += dx * 3; c.gz += dz * 3; } showCarry(); }
    else {
      const ix = sel.ix + dx, iz = sel.iz + dz;
      if (ix < IX0 || ix > IX1 || iz < IZ0 || iz > IZ1) return;
      sel = { ix, iz }; showMarks();
    }
    pos.x += dx * TILE; pos.z += dz * TILE;
  }

  // ---------- The "are you sure?" box (clearing, loading, deleting a save): Enter says yes, Esc no ----------
  const ask = document.createElement('div');
  ask.id = 'clearAsk';
  ask.innerHTML = '<div class="q"></div><div class="row"><button class="h yes"></button><button class="h no"></button></div>';
  let onYes = null;
  function confirmBox(question, yes, no, fn) {
    ask.querySelector('.q').innerHTML = question;
    ask.querySelector('.yes').textContent = yes;
    ask.querySelector('.no').textContent = no;
    onYes = fn;
    ask.classList.add('up');
  }
  const askOpen = () => ask.classList.contains('up');
  function closeAsk() { ask.classList.remove('up'); onYes = null; }
  function sayYes() { const fn = onYes; closeAsk(); if (fn) fn(); }
  window.addEventListener('close-panels', () => { if (askOpen()) closeAsk(); if (savesCard.classList.contains('up')) setSaves(false); });   // (right-click: no, and the saves close)
  ask.querySelector('.yes').addEventListener('click', e => { e.currentTarget.blur(); sayYes(); });
  ask.querySelector('.no').addEventListener('click', e => { e.currentTarget.blur(); closeAsk(); });

  // ---------- Saving and loading builds (shared: anyone can load anyone's) ----------
  // game/saveList/<id>: { name, by, t, n }   the list (small, so it loads quickly)
  // game/saveData/<id>: "key:value,key:value,..."   the blocks themselves, only fetched to load one
  // Nothing is kept automatically: the room's build is only saved when someone names it and saves it.
  const BLOCK_KEY = /^-?[0-9]+_-?[0-9]+_[0-2]_[0-2]_(1?[0-9]|2[01])$/;
  // (a save: the blocks as key:number, then the pads as @x;z;y;ring;center, all comma separated)
  const pack = (b, pd) => Object.entries(b).map(([k, v]) => k + ':' + v)
    .concat(Object.values(pd || {}).map(d => '@' + [d.x, d.z, d.y, d.r, d.c].join(';'))).join(',');
  function unpackPads(str) {
    const out = {};
    let i = 0;
    for (const part of String(str || '').split(',')) {
      if (part[0] !== '@') continue;
      const [x, z, y, r, c] = part.slice(1).split(';').map(Number);
      if ([x, z, y].every(Number.isFinite) && Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r <= 79 && c >= 0 && c <= 79) out['s' + Date.now().toString(36) + (i++)] = { x, z, y, r, c };
    }
    return out;
  }
  function unpack(str) {
    const out = {};
    for (const part of String(str || '').split(',')) {
      const [k, v] = part.split(':'), n = Number(v);
      if (BLOCK_KEY.test(k) && Number.isInteger(n) && n >= 0 && n <= 79) out[k] = n;   // (the old grid pads are gone)
    }
    return out;
  }
  function saveAs(id, name) {
    const n = Object.keys(blocks).length + Object.keys(pads).length;
    return Promise.all([
      set(ref(db, 'game/saveData/' + id), pack(blocks, pads)),
      set(ref(db, 'game/saveList/' + id), { name: String(name).slice(0, 30), by: String(S.myName || 'Someone').slice(0, 20), t: Date.now(), n })
    ]);
  }
  function replaceRoom(next, nextPads = {}) {   // (the room's build becomes this one, for everyone, in one go)
    const padChanges = {};
    for (const id of Object.keys(pads)) padChanges[id] = null;
    for (const [id, d] of Object.entries(nextPads)) padChanges[id] = d;
    pads = { ...nextPads };
    if (Object.keys(padChanges).length) update(ref(db, 'game/pads'), padChanges).catch(() => {});
    const changes = {};
    for (const k of Object.keys(blocks)) changes[k] = null;
    for (const [k, v] of Object.entries(next)) changes[k] = v;
    if (carry) { carry = null; showCarry(); }
    blocks = { ...next }; rebuild();
    if (Object.keys(changes).length) update(ref(db, 'game/blocks'), changes).catch(() => {});
  }
  function clearAll() { replaceRoom({}); }
  function loadSave(id) {
    get(ref(db, 'game/saveData/' + id)).then(s => replaceRoom(unpack(s.val()), unpackPads(s.val()))).catch(() => {});
  }
  let saveList = {};
  const savesCard = document.createElement('div');
  savesCard.id = 'savesCard';
  savesCard.innerHTML = '<div class="top"><b>Saved builds</b><button class="h x" title="Close">✕</button></div>' +
    '<div class="row"><input id="saveName" maxlength="30" placeholder="Name this build"><button class="h yes" id="saveGo">Save</button></div>' +
    '<div class="list"></div>';
  const saveName = savesCard.querySelector('#saveName'), saveListEl = savesCard.querySelector('.list');
  function drawSaves() {
    saveListEl.textContent = '';
    const items = Object.entries(saveList).filter(([id, it]) => id !== 'unsaved' && it && it.name)
      .sort(([, x], [, y]) => (y.t || 0) - (x.t || 0));   // (newest first)
    if (!items.length) { const d = document.createElement('div'); d.className = 'none'; d.textContent = 'Nothing saved yet'; saveListEl.appendChild(d); }
    for (const [id, it] of items) {
      const row = document.createElement('div'); row.className = 'item';
      const words = document.createElement('div'); words.className = 'words';
      const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = it.name;
      const sub = document.createElement('div'); sub.className = 'sub';
      sub.textContent = `${it.by || ''} · ${it.n || 0} blocks · ${it.t ? new Date(it.t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}`;
      words.append(nm, sub);
      const load = document.createElement('button'); load.className = 'h yes'; load.textContent = 'Load';
      load.addEventListener('click', () => { load.blur(); confirmBox(`Load “${escapeHtml(it.name)}”?<br>It replaces the room's build (save that first if you want to keep it).`, 'Load it', 'Cancel', () => loadSave(id)); });
      row.append(words, load);
      {
        const del = document.createElement('button'); del.className = 'h'; del.textContent = '🗑'; del.title = 'Delete this save';
        del.addEventListener('click', () => { del.blur(); confirmBox(`Delete the save “${escapeHtml(it.name)}”?<br>This can't be undone.`, 'Delete it', 'Keep it',
          () => { remove(ref(db, 'game/saveList/' + id)).catch(() => {}); remove(ref(db, 'game/saveData/' + id)).catch(() => {}); }); });
        row.appendChild(del);
      }
      saveListEl.appendChild(row);
    }
  }
  function escapeHtml(t) { return String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
  function doSave() {
    const name = saveName.value.trim();
    if (!name) { saveName.focus(); return; }
    if (!Object.keys(blocks).length) return;
    saveAs('s' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name).then(() => { saveName.value = ''; }).catch(() => {});
    try { sfx.ping(); } catch (e) {}
  }
  savesCard.querySelector('#saveGo').addEventListener('click', e => { e.currentTarget.blur(); doSave(); });
  saveName.addEventListener('keydown', e => { if (e.key === 'Enter') doSave(); e.stopPropagation(); });
  savesCard.querySelector('.x').addEventListener('click', () => setSaves(false));
  function setSaves(on) { savesCard.classList.toggle('up', on); saveBtn.classList.toggle('on', on); if (!on) saveName.blur(); }

  // ---------- The tray along the bottom, the build button, the hammer and the x-ray ----------
  const css = document.createElement('style');
  css.textContent = `
    #buildBtn { left: 16px; bottom: 68px; font-size: 20px; }
    #moveBtn { position: absolute; right: -14px; top: -14px; width: 38px; height: 38px; font-size: 18px; z-index: 1; }
    #moveHelp { display: none; color: #f3e6cf; opacity: 0.8; font-size: 12px; text-align: center; }
    #buildBtn.on, #paintBtn.on, #xrayBtn.on, #moveBtn.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #paintBtn { left: 16px; bottom: 172px; font-size: 20px; display: none; }
    #bucketBtn { left: 68px; bottom: 172px; font-size: 20px; display: none; }
    #bucketBtn.on { background: rgba(233,201,143,0.92); }
    #xrayBtn { left: 16px; bottom: 224px; font-size: 20px; display: none; }
    #clearBtn { left: 16px; bottom: 276px; font-size: 20px; display: none; }
    #cubeBtn { left: 16px; bottom: 120px; font-size: 20px; display: none; }
    #smashBtn { left: 68px; bottom: 120px; font-size: 20px; display: none; }
    #smashBtn.on { background: rgba(233,201,143,0.92); }
    #cubeBtn.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #buildTray { position: fixed; left: 50%; bottom: 14px; z-index: 12; transform: translate(-50%, 160%); transition: transform 0.35s cubic-bezier(.2,1.3,.4,1);
      display: flex; flex-direction: column; align-items: center; gap: 7px; padding: 10px 14px; border-radius: 16px; max-width: calc(100vw - 130px);
      background: rgba(20,16,12,0.82); box-shadow: 0 4px 16px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(201,162,39,0.6); }
    #buildTray.up { transform: translate(-50%, 0); }
    #buildTray .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; justify-content: center; }
    #buildTray .sw { width: 30px; height: 30px; border-radius: 8px; border: 2px solid rgba(0,0,0,0.35); cursor: pointer; padding: 0;
      box-shadow: inset 0 -5px 8px rgba(0,0,0,0.2), inset 0 4px 6px rgba(255,255,255,0.35); transition: transform 0.12s; }
    #buildTray .sw.on { transform: translateY(-3px) scale(1.12); outline: 3px solid #ffd36a; outline-offset: 2px; }
    #buildTray .h { min-width: 28px; height: 26px; border-radius: 8px; border: none; cursor: pointer; font: 600 13px inherit; padding: 0 7px;
      color: #f3e6cf; background: rgba(255,255,255,0.08); box-shadow: inset 0 0 0 1px rgba(201,162,39,0.45); }
    #buildTray .h.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #buildTray .lbl { color: #f3e6cf; opacity: 0.7; font-size: 13px; margin-right: 2px; }
    #clearAsk { position: fixed; left: 50%; top: 50%; z-index: 20; transform: translate(-50%, -50%) scale(0.9); opacity: 0; pointer-events: none;
      transition: opacity 0.2s, transform 0.2s; display: flex; flex-direction: column; align-items: center; gap: 14px; padding: 18px 22px;
      border-radius: 16px; background: rgba(20,16,12,0.92); box-shadow: 0 6px 24px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7); }
    #clearAsk.up { opacity: 1; pointer-events: auto; transform: translate(-50%, -50%) scale(1); }
    #clearAsk .q { color: #f3e6cf; font-size: 17px; text-align: center; line-height: 1.4; }
    #clearAsk .row { display: flex; gap: 10px; }
    #clearAsk .h { height: 34px; border-radius: 9px; border: none; cursor: pointer; font: 600 15px inherit; padding: 0 14px;
      color: #f3e6cf; background: rgba(255,255,255,0.08); box-shadow: inset 0 0 0 1px rgba(201,162,39,0.45); }
    #clearAsk .yes { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #saveBtn { position: absolute; left: -14px; top: -14px; width: 38px; height: 38px; font-size: 17px; z-index: 1; }
    #saveBtn.on { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #savesCard { position: fixed; left: 50%; bottom: 200px; z-index: 16; transform: translateX(-50%); display: none; width: min(420px, calc(100vw - 32px));
      max-height: calc(100vh - 280px); flex-direction: column; gap: 10px; padding: 14px 16px; border-radius: 16px; color: #f3e6cf;
      background: rgba(20,16,12,0.92); box-shadow: 0 6px 24px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(201,162,39,0.7); }
    #savesCard.up { display: flex; }
    #savesCard .top { display: flex; justify-content: space-between; align-items: center; color: #ffd36a; }
    #savesCard .row { display: flex; gap: 8px; }
    #savesCard input { flex: 1; min-width: 0; height: 34px; border-radius: 9px; border: none; padding: 0 10px; font: 15px inherit;
      background: rgba(255,255,255,0.1); color: #f3e6cf; box-shadow: inset 0 0 0 1px rgba(201,162,39,0.45); }
    #savesCard .h { height: 34px; min-width: 34px; border-radius: 9px; border: none; cursor: pointer; font: 600 14px inherit; padding: 0 12px;
      color: #f3e6cf; background: rgba(255,255,255,0.08); box-shadow: inset 0 0 0 1px rgba(201,162,39,0.45); }
    #savesCard .yes { background: rgba(233,201,143,0.92); color: #2a1c10; }
    #savesCard .list { overflow-y: auto; display: flex; flex-direction: column; gap: 6px; }
    #savesCard .item { display: flex; gap: 8px; align-items: center; padding: 6px 8px; border-radius: 10px; background: rgba(255,255,255,0.05); }
    #savesCard .words { flex: 1; min-width: 0; }
    #savesCard .nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 600; }
    #savesCard .sub, #savesCard .none { font-size: 12px; opacity: 0.65; }`;
  document.head.appendChild(css);
  const corner = (id, title, icon) => {
    const b = document.createElement('button');
    b.id = id; b.className = 'corner'; b.title = title; b.textContent = icon;
    document.body.appendChild(b);
    return b;
  };
  const btn = corner('buildBtn', 'Build', '🧱');
  const paintBtn = corner('paintBtn', 'Paint (P)', '');
  const bucketBtn = corner('bucketBtn', 'Bucket: click to lock, press a side and drag, click to paint the whole box (G)', '');
  bucketBtn.innerHTML = BUCKET_ICON;
  bucketBtn.addEventListener('click', () => { bucketBtn.blur(); setBucket(!bucketOn); });
  paintBtn.innerHTML = BRUSH_ICON;
  const xrayBtn = corner('xrayBtn', 'X-ray (X)', '👁');
  const clearBtn = corner('clearBtn', 'Clear the room (R)', '🧹');
  const smashBtn = corner('smashBtn', 'Wrecker: point at a block (its side flashes red), press and drag, click to smash the whole box (H)', '🔨');
  smashBtn.addEventListener('click', () => { smashBtn.blur(); setSmash(!smashOn); });
  const cubeBtn = corner('cubeBtn', 'Cube: click to lock, press a side and drag, click to place (B)', '');
  cubeBtn.innerHTML = CUBE_ICON;
  cubeBtn.addEventListener('click', () => { cubeBtn.blur(); setCube(!cubeOn); });
  const tray = document.createElement('div');
  tray.id = 'buildTray';
  const colorRows = [document.createElement('div'), document.createElement('div')];
  for (const r of colorRows) r.className = 'row';
  const shadeRow = document.createElement('div'); shadeRow.className = 'row';
  shadeRow.innerHTML = '<span class="lbl">Shade</span>';
  const heightRow = document.createElement('div'); heightRow.className = 'row';
  heightRow.innerHTML = '<span class="lbl">Height</span>';
  const swatches = COLORS.map(([name], i) => {
    const b = document.createElement('button');
    b.className = 'sw'; b.title = name;
    b.addEventListener('click', () => { b.blur(); if (padMode && padPart === 1) ringColor = i; else color = i; refreshTray(); });
    colorRows[i < 8 ? 0 : 1].appendChild(b);
    return b;
  });
  const shades = SHADES.map(([name], i) => {
    const b = document.createElement('button');
    b.className = 'h'; b.textContent = name;
    b.addEventListener('click', () => { b.blur(); if (padMode && padPart === 1) ringShade = i; else shade = i; refreshTray(); });
    shadeRow.appendChild(b);
    return b;
  });
  // Block or bounce pad: what the numpad places
  const placeLbl = document.createElement('span'); placeLbl.className = 'lbl'; placeLbl.textContent = 'Place'; placeLbl.style.marginLeft = '14px';
  shadeRow.appendChild(placeLbl);
  const kinds = ['Block', 'Pad'].map((name, i) => {
    const b = document.createElement('button');
    b.className = 'h'; b.textContent = name; b.title = i ? 'Bounce pad: walk on it for little hops, hold Space on it to fly six blocks up' : 'Blocks';
    b.addEventListener('click', () => { b.blur(); padMode = !!i; if (padMode) { setCube(false); setSmash(false); } cubeCancel(); refreshTray(); });
    shadeRow.appendChild(b);
    return b;
  });
  // A pad has two colors: Center and Ring pick which one the swatches and shades set (shown only with Place: Pad)
  const padParts = ['Center', 'Ring'].map((name, i) => {
    const b = document.createElement('button');
    b.className = 'h'; b.textContent = name; b.title = 'The swatches and shades color the pad\'s ' + name.toLowerCase();
    b.style.display = 'none';
    b.addEventListener('click', () => { b.blur(); padPart = i; refreshTray(); });
    shadeRow.appendChild(b);
    return b;
  });
  const heights = Array.from({ length: MAX + 1 }, (_, i) => {
    const b = document.createElement('button');
    b.className = 'h'; b.textContent = i === 0 ? 'Auto' : String(i);
    b.addEventListener('click', () => { b.blur(); height = i; refreshTray(); showMarks(); });
    heightRow.appendChild(b);
    return b;
  });
  const moveBtn = document.createElement('button');
  moveBtn.id = 'moveBtn'; moveBtn.className = 'corner'; moveBtn.title = 'Move sections (M)'; moveBtn.textContent = '✋';
  moveBtn.addEventListener('click', () => { moveBtn.blur(); setMove(!moveOn); });
  const moveHelp = document.createElement('div');
  moveHelp.id = 'moveHelp';
  moveHelp.textContent = 'Click squares to pick them · Enter lifts · arrows carry · Q E turn · Page Up/Down raise · Enter sets down · Esc puts back';
  const saveBtn = document.createElement('button');
  saveBtn.id = 'saveBtn'; saveBtn.className = 'corner'; saveBtn.title = 'Saved builds'; saveBtn.textContent = '💾';
  saveBtn.addEventListener('click', () => { saveBtn.blur(); setSaves(!savesCard.classList.contains('up')); });
  tray.append(saveBtn, moveBtn, moveHelp, ...colorRows, shadeRow, heightRow);
  document.body.appendChild(savesCard);
  document.body.appendChild(tray);
  document.body.appendChild(ask);
  const css3 = c => `rgb(${Math.min(255, Math.round(c.r * 255))},${Math.min(255, Math.round(c.g * 255))},${Math.min(255, Math.round(c.b * 255))})`;
  let paintCursor = null;   // (the paint cursor, made in the tray's color and shade, again when they change)
  function refreshTray() {
    paintCursor = null; if (cube) showCube();
    const ring = padMode && padPart === 1, c0 = ring ? ringColor : color, s0 = ring ? ringShade : shade;   // (a pad's ring: the tray shows and sets its own color)
    swatches.forEach((b, i) => {   // (the swatches show the colors in the shade you've got, the glows with a halo)
      const c = tint(new THREE.Color(), valueOf(i, s0)).convertLinearToSRGB();
      b.style.background = css3(c);
      b.style.filter = s0 >= 3 ? `drop-shadow(0 0 ${s0 === 4 ? 9 : 5}px ${css3(c)})` : '';
      b.classList.toggle('on', i === c0);
    });
    shades.forEach((b, i) => b.classList.toggle('on', i === s0));
    padParts.forEach((b, i) => { b.style.display = padMode ? '' : 'none'; b.classList.toggle('on', i === padPart); });
    heights.forEach((b, i) => b.classList.toggle('on', i === height));
    kinds.forEach((b, i) => b.classList.toggle('on', i === (padMode ? 1 : 0)));
  }
  refreshTray();
  function refreshTools() {
    paintBtn.classList.toggle('on', paintOn); cubeBtn.classList.toggle('on', cubeOn); bucketBtn.classList.toggle('on', bucketOn); smashBtn.classList.toggle('on', smashOn);
    facePane.material.color.setHex(smashOn ? 0xff4a4a : 0x4fd2ff);   // (the side under the pointer flashes red for the wrecker, blue otherwise)
    bucketBtn.style.display = editing && paintOn ? 'block' : 'none';   // (the bucket pops out beside the brush while painting)
    paintCursor = null; if (!boxOn()) cubeCancel();
  }
  function setPaint(on) { if (on && moveOn) setMove(false); paintOn = on; if (on) cubeOn = smashOn = false; refreshTools(); }
  function setSmash(on) { if (on && moveOn) setMove(false); smashOn = on; if (on) { cubeOn = paintOn = false; padMode = false; refreshTray(); } cubeCancel(); refreshTools(); }
  function setBucket(on) { bucketOn = on; cubeCancel(); refreshTools(); }
  function setCube(on) { if (on && moveOn) setMove(false); cubeOn = on; if (on) { paintOn = smashOn = false; padMode = false; refreshTray(); } else cubeCancel(); refreshTools(); }
  function setXray(on) { xray = on; xrayBtn.classList.toggle('on', xray); }
  paintBtn.addEventListener('click', () => { paintBtn.blur(); setPaint(!paintOn); });
  xrayBtn.addEventListener('click', () => { xrayBtn.blur(); setXray(!xray); });
  clearBtn.addEventListener('click', () => { clearBtn.blur(); askClear(); });
  function askClear() { confirmBox('This will clear the whole room.<br>Are you sure? (Only what\'s been saved is kept.)', 'Clear it', 'Keep building', clearAll); }

  // ---------- Edit mode: floating ----------
  const pos = new THREE.Vector3();
  function toggle() {
    editing = !editing;
    btn.classList.toggle('on', editing);
    tray.classList.toggle('up', editing);
    paintBtn.style.display = xrayBtn.style.display = clearBtn.style.display = cubeBtn.style.display = smashBtn.style.display = editing ? 'block' : 'none';
    if (editing) pos.copy(camera.position);
    else { closeAsk(); setPaint(false); setCube(false); setSmash(false); setXray(false); setMove(false); setSaves(false); }
    showMarks(); showMoveMarks();
    if (onEdit) onEdit(editing, pos);
  }
  btn.addEventListener('click', () => { btn.blur(); toggle(); });

  const wrap = (x, n) => ((x % n) + n) % n;
  let bobT = 0;
  return {
    get editing() { return editing; },
    get cursor() {
      if (holding()) return 'none';   // (holding a pad: the pad is the cursor)
      if (editing && cubeOn) return cube && cube.stage === 'locked' ? DOT_CURSOR : 'none';
      if (editing && onBlocks()) return DOT_CURSOR;   // (the bucket: you point at the block with the little glowing blue dot)   // (cube mode: the cube is the cursor; a little glowing blue dot only while picking a side)
      if (!editing || !paintOn) return null;
      if (!paintCursor) paintCursor = brushCursor(css3(tint(new THREE.Color(), valueOf(color, shade)).convertLinearToSRGB()));
      return paintCursor;
    },
    toggle,
    get canSweep() { return editing && paintOn && !bucketOn && !xray && !carry; },   // (paint on: holding the left button paints across blocks)
    cubeAim(hits, ray) { if (editing && boxOn() && !xray && !carry) cubeAim(hits, ray); },   // (cube mode: the box follows the pointer)
    cubeClick(hits, ray) { cubeClick(hits, ray); },
    cubePress(ray, hits) {   // (the button going down: on a locked cube's side, or with the bucket on a block's side, the spread starts right away)
      if (editing && onBlocks() && !cube && !xray && !carry) return bucketPress(hits);
      if (!editing || !boxOn() || !cube || cube.stage !== 'locked' || !ray) return false;
      if (!lockedFace(ray)) return false;
      cubeClick(null, ray);
      return true;
    },
    get cubeBusy() { return cubeBusy(); },   // (a box started: right-click lets it go)
    get cubeMode() { return editing && boxOn(); },   // (the cube, or the paint bucket)
    get canCube() { return editing && cubeOn && !xray && !carry; },   // (cube on: press and drag to stretch a box)
    cubeCancel,
    sweepStart() { stroke = new Set(); },
    sweepHit(hits) {   // (one point along the sweep: the block under it takes the paint, once per sweep)
      if (!stroke) return;
      const k = keyOfHit(hits);
      if (!k || stroke.has(k)) return;
      stroke.add(k); paint(k);
    },
    sweepEnd() { const n = stroke ? stroke.size : 0; stroke = null; return n; },
    smashAt(hits) {   // (a right-click in build mode: the hammer comes down on the block under the pointer; true if there was one)
      if (!editing || xray || carry) return false;
      const k = keyOfHit(hits);
      if (!k) return false;
      smash(k);
      return true;
    },
    blockedAt, groundAt, roofAt, padUnder, bounce,   // (for walking: blocks are solid, pads bounce you)
    get holding() { return holding(); },   // (holding a pad to set down)
    padAim(hits) { if (holding()) padAim(hits); else if (ghost.visible) ghost.visible = false; },
    padPlace() { if (holding()) padPlace(); },
    start() {
      onValue(ref(db, 'game/saveList'), s => { saveList = s.val() || {}; drawSaves(); });
      onValue(ref(db, 'game/pads'), s => {   // (the free pads)
        const next = s.val() || {}, gone = Object.keys(pads).filter(id => !next[id]);
        if (gone.length <= 10) for (const id of gone) pop('p_' + id, padNumber(pads[id].r, pads[id].c), true);
        pads = next; rebuild();
      });
      onValue(ref(db, 'game/blocks'), s => {
        const next = s.val() || {};
        const oldPads = Object.keys(next).filter(k => isPad(next[k]));   // (the old grid pads: cleared away)
        if (oldPads.length) { const rm = {}; for (const k of oldPads) { rm[k] = null; delete next[k]; } update(ref(db, 'game/blocks'), rm).catch(() => {}); }
        const gone = Object.keys(blocks).filter(k => next[k] == null);
        const moved = Object.keys(next).some(k => blocks[k] == null);   // (blocks gone and others come at once: a move, not a smash)
        if (gone.length <= 30 && !moved) for (const k of gone) pop(k, blocks[k], true);   // (someone else's: it pops for you too; a whole clear just goes)
        blocks = next; rebuild();
      });
    },
    onKey(e) {   // (the numpad builds while in edit mode, and the keys for the tray, the hammer, the x-ray, the clear, the test)
      if (!editing) return false;
      if (askOpen()) {   // (the question is up: Enter says yes, Esc no, everything else waits)
        if (e.type === 'keydown') { if (e.key === 'Enter') sayYes(); else if (e.key === 'Escape') closeAsk(); }
        e.preventDefault(); return true;
      }
      if (e.type !== 'keydown') return false;
      if (PAD[e.code]) { e.preventDefault(); if (!e.repeat) build(e.code); return true; }
      if (e.code === 'NumpadMultiply' || e.code === 'NumpadDivide') { e.preventDefault(); color = wrap(color + (e.code === 'NumpadMultiply' ? 1 : -1), COLORS.length); refreshTray(); return true; }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (boxOn() || (!carry && !sel)) return false;   // (nothing picked, or cube mode: the arrows are for you, as before / turning the view)
        e.preventDefault(); arrowStep(e.key); return true;
      }
      if (carry && (e.key === 'PageUp' || e.key === 'PageDown')) { e.preventDefault(); for (const c of carry.cells) c.l += e.key === 'PageUp' ? 1 : -1; showCarry(); return true; }
      if (moveOn && e.key === 'Enter') { e.preventDefault(); if (carry) drop(); else lift(); return true; }
      if (carry && e.key === 'Escape') { putBack(); return true; }
      if (e.key === 'Escape' && cubeBusy()) { cubeCancel(); return true; }
      if (carry && !e.repeat && (e.key.toLowerCase() === 'q' || e.key.toLowerCase() === 'e')) { turn(e.key.toLowerCase() === 'e' ? 1 : -1); return true; }
      if (e.code === 'NumpadAdd' || e.code === 'NumpadSubtract') { e.preventDefault(); shade = Math.max(0, Math.min(SHADES.length - 1, shade + (e.code === 'NumpadAdd' ? 1 : -1))); refreshTray(); return true; }
      if ((e.key === 'PageUp' || e.key === 'PageDown') && cubeDepth(e.key === 'PageUp' ? 1 : -1)) { e.preventDefault(); return true; }   // (a box started: its thickness)
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); height = wrap(height + (e.key === 'PageUp' ? 1 : -1), MAX + 1); refreshTray(); showMarks(); return true; }
      if (e.repeat) return false;
      const k = e.key.toLowerCase();
      if (k === 'p') { setPaint(!paintOn); return true; }
      if (k === 'b') { setCube(!cubeOn); return true; }
      if (k === 'h') { setSmash(!smashOn); return true; }
      if (k === 'g' && paintOn) { setBucket(!bucketOn); return true; }
      if (k === 'm') { setMove(!moveOn); return true; }
      if (k === 'x') { setXray(!xray); return true; }
      if (k === 'r') { askClear(); return true; }
      if (k === 't') { testWall(); return true; }
      return false;
    },
    pick(hits) {   // (a click: with the hammer, the block under the pointer gets smashed; otherwise that square's picked)
      if (xray) {   // (x-ray: a click on an orb picks up its color and shade, ready to build or paint with)
        const o = hits.find(x => x.object === nodeHalo && x.instanceId != null && orderNodes[x.instanceId]);
        if (o) {
          [color, shade] = decode(blocks[orderNodes[o.instanceId]]);
          refreshTray();
          return;
        }
      }
      const h = hits.find(x => isBlockObj(x.object) || x.object.userData.floor);
      if (!h) return;
      if (carry) return;   // (carrying: clicks wait till it's set down)
      if (paintOn) {
        const k = keyOfObj(h);
        if (k) paint(k);
        return;
      }
      const p = h.point.clone();
      if (isBlockObj(h.object) && h.face) p.addScaledVector(h.face.normal, -0.02);   // (just inside the block that was clicked)
      const ix = Math.floor(p.x / TILE), iz = Math.floor(p.z / TILE);
      if (ix < IX0 || ix > IX1 || iz < IZ0 || iz > IZ1) return;
      sel = { ix, iz };
      showMarks();
      if (moveOn && !carry) { const sq = ix + '_' + iz; if (moveSel.has(sq)) moveSel.delete(sq); else moveSel.add(sq); showMoveMarks(); }   // (moving: the square's added to the section, or taken out)
    },
    fly(dt, keys, yaw, pitch) {   // (floating: W A S D along the way you face, Space up, C down, Shift faster)
      yawNow = yaw;
      const sp = (keys.has('shift') ? 6 : 3) * dt;
      const arrows = !boxOn();   // (in cube mode the arrow keys turn the view instead)
      const f = (keys.has('w') || (arrows && keys.has('arrowup')) ? 1 : 0) - (keys.has('s') || (arrows && keys.has('arrowdown')) ? 1 : 0);
      const s = (keys.has('d') ? 1 : 0) - (keys.has('a') ? 1 : 0);
      pos.x += (-Math.sin(yaw) * f + Math.cos(yaw) * s) * sp;
      pos.z += (-Math.cos(yaw) * f - Math.sin(yaw) * s) * sp;
      pos.y += ((keys.has(' ') ? 1 : 0) - (keys.has('c') ? 1 : 0)) * sp;
      pos.x = Math.max(-HX + 0.3, Math.min(HX - 0.3, pos.x));
      pos.z = Math.max(-HZ + 0.3, Math.min(HZ - 0.3, pos.z));
      pos.y = Math.max(0.5, Math.min(RH - 0.3, pos.y));
      camera.position.copy(pos);
      camera.rotation.set(pitch, yaw, 0);
    },
    update(dt) {   // (every frame: the hammer swinging, the x-ray, blocks squishing, chunks bouncing, what's carried bobbing)
      swingFrame(dt);
      ringFrame(dt);
      if (facePane.visible) facePane.material.opacity = 0.35 + 0.3 * Math.sin(performance.now() * 0.012);   // (the blue flash)
      padFrame(dt);
      bobT += dt;
      carryGroup.position.y = carry ? 0.32 + Math.sin(bobT * 3) * 0.05 : 0;
      xrayFrame(dt);
      for (let i = squishes.length - 1; i >= 0; i--) {
        const s = squishes[i];
        s.t += dt;
        const e = Math.min(s.t / 0.05, 1);
        s.m.scale.set(1 + 0.38 * e, 1 - 0.7 * e, 1 + 0.38 * e);
        s.m.position.y = s.y0 - B * 0.31 * e;   // (it squishes down onto where it sat)
        if (e >= 1) { scene.remove(s.m); burst(s.m.position, s.v, 18, 1, 1.25); squishes.splice(i, 1); }
      }
      let n = 0;
      for (let i = parts.length - 1; i >= 0; i--) {
        const c = parts[i];
        c.life += dt;
        if (c.life >= c.end) { parts.splice(i, 1); continue; }
        c.v.y -= 9.8 * dt;
        c.p.addScaledVector(c.v, dt);
        const floorY = 0.1 + B * 0.17 * c.s;
        if (c.p.y < floorY) { c.p.y = floorY; c.v.y = Math.abs(c.v.y) * 0.38; c.v.x *= 0.7; c.v.z *= 0.7; c.spin.multiplyScalar(0.6); }
        c.r.x += c.spin.x * dt; c.r.y += c.spin.y * dt;
        const k = c.s * Math.min(1, (c.end - c.life) / 0.35);
        q.setFromEuler(c.r); sc.setScalar(Math.max(0.001, k));
        chunks.setMatrixAt(n, m4.compose(c.p, q, sc));
        chunks.setColorAt(n, c.c);
        n++;
      }
      chunks.count = n;
      chunks.instanceMatrix.needsUpdate = true;
      if (chunks.instanceColor) chunks.instanceColor.needsUpdate = true;
    }
  };
}
// >>>>> END OF FILE: Haven/rooms/blocks/blocks.js <<<<<
