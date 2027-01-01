// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/cards/cards.js <<<<<
// Haven's playing cards, shared by the card games (Solitaire now, Poker next).
//   The back (Nate's Kindroid art, textures/): his black stardust depth tile in a clean edge frame (a polished gold
//     band, a fine silver line inside it), the same on every card; only the center symbol changes, slowly fading through the onyx spade, ruby heart, amethyst diamond, emerald club and
//     the mask, each card picking its next one at random (never the one it just showed). Every card fades on its own timing, so a table of cards shimmers. A holographic foil sheen slides over its gold as the card
//     or your view moves.
//   The face (drawn in code on Nate's linen tile): soft dull white linen card stock with a thin gold double border, vivid ink: deep crimson red
//     and rich black suits. Number cards get the classic pip layout,
//     aces one big suit, jacks, queens and kings a gold crown over their letter.
//   CARD_W, CARD_H     a card's size (scene units: 1 wide)
//   SUITS, RANKS       'S H D C', 'A 2 3 4 5 6 7 8 9 T J Q K'; a card is rank + suit, like 'TH' (ten of hearts)
//   isRed(card), rankOf(card) (1..13), suitOf(card)
//   makeCard(card)     { group, setUp(up, now), card, pick } a card lying flat (face up when up), its own flip
//                      .group's children carry userData.card (the card) for clicks
//   tickCards(t)       every frame: the backs' fading and shimmer
//   suitSymbols()      the four suit pictures (spade, heart, diamond, club; not the mask), for showing off elsewhere
// =====================================================================================================================
import * as THREE from 'three';

export const CARD_W = 1, CARD_H = 1.445;   // (the shape of Nate's card art)
export const SUITS = ['S', 'H', 'D', 'C'];
export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];
export const isRed = c => c[1] === 'H' || c[1] === 'D';
export const rankOf = c => RANKS.indexOf(c[0]) + 1;
export const suitOf = c => c[1];

const loader = new THREE.TextureLoader();
const pic = file => { const t = loader.load(new URL('textures/' + file, import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
let backTex = null;
function backTextures() {
  if (!backTex) backTex = { frame: pic('back_frame.jpg'), sym: ['back_spades.png', 'back_hearts.png', 'back_diamonds.png', 'back_clubs.png', 'back_joker_mask.png'].map(pic) };
  return backTex;
}
const time = { value: 0 };
export function suitSymbols() { return backTextures().sym.slice(0, 4); }   // (the four suits' pictures: spade, heart, diamond, club; not the mask)
export function tickCards(t) { time.value = t; }

// ---------- The back: the frame, the center symbol fading through five in a random order, the holographic sheen ----------
const BACK_VERT = `
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vV = normalize(cameraPosition - w.xyz);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const BACK_FRAG = `
  uniform sampler2D frame, s0, s1, s2, s3, s4; uniform float time, offset; uniform int pick;
  varying vec2 vUv; varying vec3 vN; varying vec3 vV;
  vec4 sym(int i, vec2 p) { return i == 0 ? texture2D(s0, p) : i == 1 ? texture2D(s1, p) : i == 2 ? texture2D(s2, p) : i == 3 ? texture2D(s3, p) : texture2D(s4, p); }
  float corner(vec2 uv) {   // (the card's rounded corners)
    vec2 p = abs(uv - 0.5) * vec2(1.0, ${(CARD_H).toFixed(3)}) - vec2(0.5, ${(CARD_H / 2).toFixed(3)}) + 0.055;
    return length(max(p, 0.0)) - 0.055;
  }
  void main() {
    if (corner(vUv) > 0.0) discard;
    vec3 c = texture2D(frame, vUv).rgb;   // (the card: black stardust in its gold frame, nothing in the middle)
    // the center symbol: its square laid over the frame's middle; only the symbol's own shape (its alpha) shows
    vec2 lp = (vUv - vec2(0.5, 0.5)) / vec2(0.96, 0.665) + 0.5;   // (the image is most of the card, Nate Dec 5)
    float inside = step(0.0, lp.x) * step(lp.x, 1.0) * step(0.0, lp.y) * step(lp.y, 1.0);
    // (Nate's rhythm: the symbol glows in, holds, fades out, then the next one; the fades a little slow)
    // (which symbol this round is picked at random for each card, in code below: pick)
    float P = 4.4, k = time / P + offset;
    float f = fract(k) * P;
    float on = smoothstep(0.0, 1.4, f) * (1.0 - smoothstep(3.4, 4.3, f));
    vec4 s = sym(pick, lp);
    float sa = s.a * on * inside;
    c = mix(c, s.rgb * (0.85 + 0.25 * on), sa);
    c += s.rgb * s.a * inside * on * (1.0 - on) * 0.5;   // (a soft bloom of its color while it's glowing in or out)
    // holographic foil: a rainbow sheen sliding over the bright gold as the angle changes
    float lum = dot(c, vec3(0.3, 0.55, 0.15));
    float h = dot(vV, vec3(0.7, 0.4, 0.6)) * 2.5 + vUv.x * 1.4 + vUv.y * 0.9 + time * 0.05;
    vec3 rainbow = clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
    c += rainbow * smoothstep(0.35, 0.8, lum) * 0.22;
    // now and then a bright sweep of light slides across the card's gold and stardust, like a hologram catching the light
    float sweep = fract((vUv.x * 0.8 + vUv.y * 0.6) * 0.5 - time * 0.09 - offset * 0.25);
    c += vec3(1.0, 0.92, 0.75) * smoothstep(0.0, 0.03, sweep) * (1.0 - smoothstep(0.03, 0.08, sweep)) * smoothstep(0.25, 0.7, lum) * 0.9;
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;
const BACK_P = 4.4;   // (seconds per symbol; matches P in the shader)
function backMaterial() {
  const { frame, sym } = backTextures();
  const offset = { value: Math.random() * 4 }, pick = { value: Math.floor(Math.random() * 5) };
  const mat = new THREE.ShaderMaterial({ vertexShader: BACK_VERT, fragmentShader: BACK_FRAG,
    uniforms: { frame: { value: frame }, s0: { value: sym[0] }, s1: { value: sym[1] }, s2: { value: sym[2] }, s3: { value: sym[3] },
      s4: { value: sym[4] }, time, offset, pick } });
  // each round (between the fade out and the next glow in, when nothing shows) the card picks a new symbol at random,
  // never the one it just showed
  let round = Math.floor(time.value / BACK_P + offset.value);
  mat.userData.update = () => {
    const r = Math.floor(time.value / BACK_P + offset.value);
    if (r === round) return;
    round = r;
    pick.value = (pick.value + 1 + Math.floor(Math.random() * 4)) % 5;
  };
  return mat;
}

// ---------- The face, drawn in code ----------
const FW = 320, FH = Math.round(320 * CARD_H);
// (Nate, Dec 5: soft dull white faces, vivid ink: deep crimson red and rich black)
const RED = '#c8102e', RED_GLOW = 'rgba(120,0,20,0.35)', SILVER = '#16131c', SILVER_GLOW = 'rgba(0,0,0,0.35)';
function suitPath(g, s, size) {
  const k = size;
  g.beginPath();
  if (s === 'H') {
    g.moveTo(0, k * 0.45);
    g.bezierCurveTo(-k * 0.95, -k * 0.12, -k * 0.45, -k * 0.78, 0, -k * 0.26);
    g.bezierCurveTo(k * 0.45, -k * 0.78, k * 0.95, -k * 0.12, 0, k * 0.45);
  } else if (s === 'D') {
    g.moveTo(0, -k * 0.55); g.lineTo(k * 0.4, 0); g.lineTo(0, k * 0.55); g.lineTo(-k * 0.4, 0); g.closePath();
  } else if (s === 'S') {
    g.moveTo(0, -k * 0.52);
    g.bezierCurveTo(k * 0.95, k * 0.06, k * 0.42, k * 0.62, 0, k * 0.22);
    g.bezierCurveTo(-k * 0.42, k * 0.62, -k * 0.95, k * 0.06, 0, -k * 0.52);
    g.moveTo(0, k * 0.12); g.lineTo(k * 0.2, k * 0.56); g.lineTo(-k * 0.2, k * 0.56); g.closePath();
  } else {
    for (const [x, y] of [[0, -0.26], [-0.27, 0.08], [0.27, 0.08]]) { g.moveTo(x * k + k * 0.24, y * k); g.arc(x * k, y * k, k * 0.24, 0, Math.PI * 2); }
    g.moveTo(0, k * 0.05); g.lineTo(k * 0.18, k * 0.56); g.lineTo(-k * 0.18, k * 0.56); g.closePath();
  }
}
function drawSuit(g, s, x, y, size, flip = false) {
  g.save(); g.translate(x, y); if (flip) g.rotate(Math.PI);
  const red = s === 'H' || s === 'D';
  g.fillStyle = red ? RED : SILVER; g.shadowColor = red ? RED_GLOW : SILVER_GLOW;
  g.shadowBlur = size * 0.08; g.shadowOffsetY = size * 0.03; suitPath(g, s, size); g.fill();
  g.shadowOffsetY = 0;
  g.shadowBlur = 0;   // (a soft shine fading down from its top)
  const shine = g.createLinearGradient(0, -size * 0.6, 0, size * 0.2);
  shine.addColorStop(0, 'rgba(255,255,255,0.32)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = shine; g.fill();
  g.restore();
}
function crown(g, x, y, w) {
  g.save(); g.translate(x, y);
  const grd = g.createLinearGradient(0, -w * 0.4, 0, w * 0.3);
  grd.addColorStop(0, '#fff2b8'); grd.addColorStop(0.5, '#f0c25a'); grd.addColorStop(1, '#a8741c');
  g.fillStyle = grd; g.shadowColor = 'rgba(120,80,10,0.5)'; g.shadowBlur = 4;
  g.beginPath();
  g.moveTo(-w / 2, w * 0.28); g.lineTo(-w / 2, -w * 0.12); g.lineTo(-w / 4, w * 0.06); g.lineTo(0, -w * 0.32);
  g.lineTo(w / 4, w * 0.06); g.lineTo(w / 2, -w * 0.12); g.lineTo(w / 2, w * 0.28); g.closePath(); g.fill();
  g.shadowBlur = 0; g.fillStyle = '#fff6d8';
  for (const [px, py] of [[-w / 2, -w * 0.12], [0, -w * 0.32], [w / 2, -w * 0.12]]) { g.beginPath(); g.arc(px, py, w * 0.06, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
const PIPS = {   // (x in -1, 0, 1; y from -1 top to 1 bottom; bottom half turned upside down)
  2: [[0, -1], [0, 1]], 3: [[0, -1], [0, 0], [0, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  7: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  8: [[-1, -1], [1, -1], [0, -0.5], [-1, 0], [1, 0], [0, 0.5], [-1, 1], [1, 1]],
  9: [[-1, -1], [1, -1], [-1, -1 / 3], [1, -1 / 3], [0, 0], [-1, 1 / 3], [1, 1 / 3], [-1, 1], [1, 1]],
  10: [[-1, -1], [1, -1], [0, -2 / 3], [-1, -1 / 3], [1, -1 / 3], [-1, 1 / 3], [1, 1 / 3], [0, 2 / 3], [-1, 1], [1, 1]]
};
const faceCache = new Map();
// the card stock: Nate's Kindroid white linen tile (textures/face_linen.jpg). Until it's loaded the faces are drawn on
// plain soft white; once it arrives every face is drawn again on the linen.
const linen = new Image();
let linenReady = false;
linen.onload = () => { linenReady = true; for (const [card, t] of faceCache) { drawFace(t.image, card); t.needsUpdate = true; } };
linen.src = new URL('textures/face_linen.jpg', import.meta.url).href;
function faceTexture(card) {
  if (faceCache.has(card)) return faceCache.get(card);
  const c = document.createElement('canvas'); c.width = FW; c.height = FH;
  drawFace(c, card);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  faceCache.set(card, t);
  return t;
}
function drawFace(c, card) {
  const g = c.getContext('2d');
  g.clearRect(0, 0, FW, FH);
  const R = 18;
  // soft dull white linen card stock, a touch darker toward its edges
  g.save(); g.beginPath(); g.roundRect(0, 0, FW, FH, R); g.clip();
  if (linenReady) g.drawImage(linen, 0, 0, FW, FH);
  else { g.fillStyle = '#efebe2'; g.fillRect(0, 0, FW, FH); }
  const vig = g.createRadialGradient(FW / 2, FH / 2, FH * 0.25, FW / 2, FH / 2, FH * 0.75);
  vig.addColorStop(0, 'rgba(255,250,240,0)'); vig.addColorStop(1, 'rgba(110,95,70,0.22)');
  g.fillStyle = vig; g.fillRect(0, 0, FW, FH);
  g.restore();
  // a thin gold double border
  g.strokeStyle = '#b8862c'; g.lineWidth = 3; g.shadowColor = 'rgba(150,100,20,0.35)'; g.shadowBlur = 3;
  g.beginPath(); g.roundRect(8, 8, FW - 16, FH - 16, R - 6); g.stroke();
  g.lineWidth = 1.5; g.beginPath(); g.roundRect(15, 15, FW - 30, FH - 30, R - 9); g.stroke();
  g.shadowBlur = 0;
  const r = card[0], s = card[1], red = isRed(card), n = rankOf(card), label = r === 'T' ? '10' : r;
  // the corners: rank and a little suit, top left and (upside down) bottom right
  const cornerMark = () => {
    g.font = `bold ${label.length > 1 ? 50 : 58}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = red ? RED : SILVER; g.shadowColor = red ? RED_GLOW : SILVER_GLOW; g.shadowBlur = 2;
    g.fillText(label, 46, 56); g.shadowBlur = 0;
    drawSuit(g, s, 46, 108, 40);
  };
  cornerMark();
  g.save(); g.translate(FW, FH); g.rotate(Math.PI); cornerMark(); g.restore();
  // the middle
  const mx = FW / 2, my = FH / 2;
  if (n === 1) drawSuit(g, s, mx, my, 150);
  else if (n <= 10) {
    const px = 50, py = (FH - 200) / 2, size = n >= 9 ? 46 : 54;
    for (const [x, y] of PIPS[n]) drawSuit(g, s, mx + x * px, my + y * py, size, y > 0.01);
  } else {
    crown(g, mx, my - 92, 118);
    g.font = 'bold 150px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = red ? RED : SILVER; g.shadowColor = red ? RED_GLOW : SILVER_GLOW; g.shadowBlur = 4; g.shadowOffsetY = 3;
    g.fillText(r, mx, my + 28); g.shadowBlur = 0; g.shadowOffsetY = 0;
    drawSuit(g, s, mx, my + 132, 54);
  }
}

// ---------- A card: face and back, back to back, lying flat; it flips over its long edge ----------
const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
export function makeCard(card) {
  const group = new THREE.Group();     // where the card is (its middle, on the table)
  const flip = new THREE.Group();      // turns over
  group.add(flip);
  const face = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: faceTexture(card), color: 0xe4e0d8, transparent: true, alphaTest: 0.5, toneMapped: false }));   // (a touch dull, never glaring)
  face.rotation.x = -Math.PI / 2;      // (facing up)
  const back = new THREE.Mesh(cardGeo, backMaterial());
  back.onBeforeRender = () => back.material.userData.update();   // (its random next symbol)
  back.rotation.set(Math.PI / 2, 0, Math.PI);   // (facing down; turned in its own plane so it's the right way up once flipped over)
  face.position.y = 0.001; back.position.y = -0.001;
  flip.add(face, back);
  for (const m of [face, back]) m.userData.card = card;
  const st = { up: false, at: Math.PI, from: Math.PI, t: 1 };
  flip.rotation.z = Math.PI;           // (face down to begin with)
  return {
    group, card, face, back,
    get up() { return st.up; },
    setUp(up, now = false) {
      if (up === st.up) return;
      st.up = up; st.from = flip.rotation.z; st.at = up ? 0 : Math.PI; st.t = now ? 1 : 0;
      if (now) flip.rotation.z = st.at;
    },
    tick(dt) {   // (the flip, about a third of a second, lifting a little as it turns)
      if (st.t >= 1) return;
      st.t = Math.min(1, st.t + dt / 0.3);
      const e = st.t * st.t * (3 - 2 * st.t);
      flip.rotation.z = st.from + (st.at - st.from) * e;
      flip.position.y = Math.sin(Math.PI * st.t) * 0.35;
    }
  };
}
// >>>>> END OF FILE: Haven/games/cards/cards.js <<<<<
