// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/poolset.js <<<<<
// The pool set: the sixteen balls, a cue, the wooden triangle and chalk.
//   Balls:    regulation size (57 mm), glossy as glass, the real colors: solids 1 to 7, the black 8, stripes 9 to 15
//             (white with a wide colored band), each number in a white circle on two sides; a plain white cue ball.
//             Drawn in code so the numbers and bands are exact.
//   Cue:      147 cm, long glossy black wood: Nate's red diamond and flame inlay up the forearm, its red a glittering
//             crystal; a short band of red crystal just behind the ivory ferrule; thin gold rings; a dark blue tip
//   Triangle: glossy black with gold lines, bands and round corner pieces (Nate's picture), sized to hold the fifteen snug
//   Chalk:    a little cube of billiard chalk (blue, or red for the red room), its top worn into a cup
//   BALL_R          a ball's radius (m)
//   ball(n)         one ball (0 the cue ball), centered on its middle
//   rack(table)     all sixteen set for a game on the table (pieces/pooltable.js): the fifteen racked on the foot spot,
//                   the cue ball on the head spot; each ball with a soft contact shadow under it
//   cue(), triangle(), chalk()
//   build()         the Workshop's look: the balls racked on a square of cloth, a cue, the triangle and chalk
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { make } from '../../shared/materials.js';

export const BALL_R = 0.028575;
const COLORS = ['#ffffff', '#f2b705', '#1d3fae', '#cc1f1f', '#4e2380', '#ee6a10', '#13703a', '#6e1620', '#0b0b0b'];   // (0 cue, 1 to 8)

// ---------- A ball's picture: wrapped round it, its number on two sides ----------
const pics = {};
function ballPicture(n) {
  if (pics[n]) return pics[n];
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const stripe = n >= 9, col = COLORS[stripe ? n - 8 : n];
  g.fillStyle = stripe ? '#f7f4ec' : col; g.fillRect(0, 0, W, H);
  if (stripe) { g.fillStyle = col; g.fillRect(0, H * (0.5 - 0.19), W, H * 0.38); }   // (the band: about 34 degrees either side of the middle)
  if (n > 0) for (const u of [0.25, 0.75]) {   // (the number circle, twice round)
    const cx = u * W, cy = H / 2, rad = 21 * W / 360;   // (21 degrees across, round on the ball)
    g.fillStyle = '#f7f4ec'; g.beginPath(); g.arc(cx, cy, rad, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#111'; g.font = `bold ${n >= 10 ? 40 : 46}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), cx, cy + 3);
    if (n === 6 || n === 9) g.fillRect(cx - 11, cy + 26, 22, 3.5);   // (6 and 9 underlined)
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (pics[n] = t);
}
const ballGeo = new THREE.SphereGeometry(BALL_R, 48, 32);
export function ball(n) {
  const m = new THREE.Mesh(ballGeo, new THREE.MeshPhysicalMaterial({
    map: ballPicture(n), roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, ior: 1.5, specularIntensity: 0.45, envMapIntensity: 0.5
  }));
  m.castShadow = true;
  m.userData.ball = n;
  return m;
}

// ---------- A soft dark spot under each ball, where it sits on the cloth ----------
let spotTex = null;
function contactSpot() {
  if (!spotTex) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grd.addColorStop(0, 'rgba(0,0,0,0.75)'); grd.addColorStop(0.35, 'rgba(0,0,0,0.35)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    spotTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Mesh(new THREE.PlaneGeometry(BALL_R * 2.6, BALL_R * 2.6), new THREE.MeshBasicMaterial({ map: spotTex, transparent: true, depthWrite: false }));
  s.rotation.x = -Math.PI / 2;
  return s;
}

// ---------- The balls set for a game ----------
const RACK = [[1], [9, 2], [10, 8, 3], [11, 7, 14, 4], [5, 13, 15, 6, 12]];   // (8 in the middle, a solid and a stripe in the back corners)
export function rack(T) {
  const g = new THREE.Group();
  const put = (n, x, z) => {
    const b = ball(n);
    b.position.set(x, T.BED + BALL_R, z);
    b.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    const s = contactSpot();
    s.position.set(x, T.BED + 0.0008, z);
    g.add(b, s);
  };
  const foot = T.L / 4, gap = BALL_R * 2 * 1.0004;
  RACK.forEach((row, i) => row.forEach((n, j) => put(n, foot + i * gap * Math.cos(Math.PI / 6), (j - (row.length - 1) / 2) * gap)));
  put(0, -T.L / 4, 0);
  return g;
}

// ---------- The cue: standing up along +y, butt on y = 0, the tip at the top ----------
// Ebony and red, from your cue picture: a black bumper with a brass cap, an ebony butt sleeve with thin gold rings and a
// ring of gold dots, a red lacquer forearm with four ebony points and a fine gold inlay line, an ebony collar at the
// joint, a pale maple shaft (your maple tile), a brass ferrule and a blue tip.
export const CUE_LEN = 1.47;
// the cue: long glossy black wood; Nate's red diamond and flame inlay up the forearm (its red a glittering crystal); a short
// band of red crystal just behind the ferrule, the bit you see up front while you aim; thin gold rings
export function cue() {
  const g = new THREE.Group();
  const part = (pts, mat) => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32), mat);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const rubber = new THREE.MeshStandardMaterial({ color: 0x0c0c0c, roughness: 0.8 });
  const tip = new THREE.MeshStandardMaterial({ color: 0x1d2c55, roughness: 0.9 });
  const ferrule = new THREE.MeshPhysicalMaterial({ color: 0xf1e8d6, roughness: 0.3, clearcoat: 0.6 });
  const black = make('Wood, black lacquer'), gold = make('Gold, polished'), inlay = make('Cue inlay, red sparkle'), crystal = make('Crystal, red sparkle');
  const ring = (y, r, h = 0.003) => part([[r - 0.0004, y], [r + 0.0002, y], [r + 0.0002, y + h], [r - 0.0004, y + h]], gold);
  part([[0, 0], [0.0135, 0], [0.0152, 0.004], [0.0156, 0.012]], rubber);
  part([[0, 0.0005], [0.006, 0.0005], [0.006, -0.0005], [0, -0.0005]], gold);
  part([[0.0156, 0.012], [0.0154, 0.2], [0.0151, 0.24], [0, 0.24]], black);   // (the butt sleeve)
  for (const y of [0.03, 0.038, 0.19, 0.198, 0.232]) ring(y, 0.0155);
  part([[0.0151, 0.24], [0.0128, 0.74]], inlay);   // (the forearm: the inlay picture once round, bottom to top)
  ring(0.736, 0.013, 0.004);
  part([[0.013, 0.74], [0.0128, 0.768], [0, 0.768]], black);
  ring(0.752, 0.0129, 0.002); ring(0.762, 0.0128, 0.002);
  part([[0.0126, 0.768], [0.0098, 1.2], [0.00824, 1.318]], black);   // (the shaft)
  ring(1.315, 0.0083, 0.003);
  part([[0.00824, 1.318], [0.0066, 1.442]], crystal);                  // (the red crystal band up front)
  ring(1.437, 0.0068, 0.003);
  part([[0.0067, 1.442], [0.0067, 1.462], [0, 1.462]], ferrule);
  part([[0.0064, 1.462], [0.0063, 1.466], [0.004, 1.4695], [0, 1.47]], tip);
  return g;
}

// ---------- The triangle: glossy black, after Nate's picture: rounded bars with a thin gold line along the top, round
// corner pieces with a hole through each, gold bands where the bars meet them; sized to hold the fifteen snug ----------
export function triangle() {
  const g = new THREE.Group(), black = make('Wood, black lacquer'), gold = make('Gold, polished');
  const inner = BALL_R * (8 + 2 * Math.sqrt(3)) * 1.01, bar = 0.026, h = 0.042;
  const rIn = inner / Math.sqrt(3);   // (from the middle to an inside corner)
  const mid = rIn / 2 + bar / 2;      // (a side's middle, out from the triangle's middle)
  const cornerR = rIn + bar * 1.15;   // (a corner piece's middle, out from the triangle's middle)
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3 + Math.PI / 2;
    const len = inner + bar * Math.sqrt(3) * 1.2 - 0.07;   // (the bar, between the corner pieces)
    const side = new THREE.Group();
    side.position.set(Math.cos(a + Math.PI) * mid, 0, Math.sin(a + Math.PI) * mid);
    side.rotation.y = -(a + Math.PI / 2);
    const b = new THREE.Mesh(new RoundedBoxGeometry(len, h, bar, 4, 0.011), black);
    b.position.y = h / 2; b.castShadow = true;
    const line = new THREE.Mesh(new THREE.BoxGeometry(len - 0.02, 0.0012, 0.0016), gold);
    line.position.set(0, h + 0.0002, bar * 0.18);
    side.add(b, line);
    for (const s of [-1, 1]) {   // (gold bands at its ends)
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.005, h * 0.96, bar * 1.04), gold);
      band.position.set(s * (len / 2 - 0.004), h / 2, 0);
      side.add(band);
    }
    g.add(side);
    // the corner piece: a rounded black knob with a hole down through it, a gold band round its foot
    const ca = a + Math.PI / 3 * 0;   // (corners sit opposite the sides)
    const cx = Math.cos(ca) * cornerR, cz = Math.sin(ca) * cornerR;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.031, h * 1.05, 32), black);
    knob.position.set(cx, h * 0.525, cz); knob.castShadow = true;
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.03, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), black);
    top.scale.y = 0.25; top.position.set(cx, h * 1.05, cz);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.011, 24), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.9 }));
    hole.rotation.x = -Math.PI / 2; hole.position.set(cx, h * 1.05 + 0.0078, cz);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.0315, 0.0315, 0.004, 32), gold);
    foot.position.set(cx, 0.003, cz);
    g.add(knob, top, hole, foot);
  }
  return g;
}

let chalkWrap = null;
export function chalk(red = false) {
  const g = new THREE.Group();
  const blue = new THREE.MeshStandardMaterial({ color: red ? 0xa3141c : 0x2c63c6, roughness: 1 });
  const cube = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.02, 0.022, 2, 0.002), blue);
  cube.position.y = 0.01;
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.011, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: red ? 0x6a0a10 : 0x1b3f86, roughness: 1, side: THREE.BackSide }));
  cup.scale.y = 0.3; cup.position.y = 0.0205;
  g.add(cube, cup);
  if (red) {   // (the red chalk's paper wrap round its lower half: black, a small gold laurel emblem on each side)
    if (!chalkWrap) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64;
      const x = c.getContext('2d');
      x.fillStyle = '#121010'; x.fillRect(0, 0, 128, 64);
      x.strokeStyle = '#d8a84a'; x.lineWidth = 3;
      x.beginPath(); x.arc(64, 30, 18, Math.PI * 0.65, Math.PI * 1.35); x.stroke();
      x.beginPath(); x.arc(64, 30, 18, -Math.PI * 0.35, Math.PI * 0.35); x.stroke();
      x.fillStyle = '#d8a84a'; x.font = 'bold 22px Georgia'; x.textAlign = 'center'; x.fillText('8', 64, 38);
      chalkWrap = new THREE.CanvasTexture(c); chalkWrap.colorSpace = THREE.SRGBColorSpace;
    }
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.0228, 0.009, 0.0228), [0, 1, 2, 3, 4, 5].map(f => f === 2 || f === 3
      ? new THREE.MeshStandardMaterial({ color: 0x121010, roughness: 0.7 }) : new THREE.MeshStandardMaterial({ map: chalkWrap, roughness: 0.6 })));
    wrap.position.y = 0.005;
    g.add(wrap);
  }
  return g;
}

export function build() {
  const g = new THREE.Group();
  const T = { L: 1.1, BED: 0.02 };
  const pad = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.6), make('Billiard cloth, green'));
  pad.position.y = 0.01; pad.receiveShadow = true;
  g.add(pad);
  const r = rack(T); r.position.x = -0.05; g.add(r);
  const c = cue(); c.rotation.z = -Math.PI / 2; c.position.set(-0.74, 0.04, 0.2); g.add(c);
  const t = triangle(); t.position.set(-0.4, 0.02, -0.15); t.rotation.y = 0.4; g.add(t);
  const k = chalk(); k.position.set(0.45, 0.02, -0.2); g.add(k);
  return g;
}
// >>>>> END OF FILE: Haven/rooms/olympus/poolset.js <<<<<
