// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/arcade/cabinet.js <<<<<
// The Arcade's centerpiece (Nate, Dec 12: the egg pod read wrong; now a cool arcade game that looks like the Star
// Shooter ship, standing in the middle of the room, shown at an angle like a car in a showroom).
//   - The ship: Star Shooter's own ship (games/shooter/ship.js), built big (about 2.6 m long), full gold edged wings
//     out, engines burning. It hovers over the floor, nose toward you as you come in and off to your right, tipped up
//     a little as if about to lift off, bobbing gently. Under it, a showroom pad: two gold rings on the floor, a pool
//     of emerald light and a faint beam of light rising to the ship.
//   - The console: in the far left corner as you come in (Nate, Dec 12), 10% smaller, turned toward the door: a black gloss arcade stand with glowing amethyst crystal
//     fins down its sides, a gold trimmed control deck (a gold joystick with an amethyst ball, three amethyst buttons
//     in gold rings), a tall screen in a gold bezel showing the Arcade menu (drawn in code: a gold title bar, the
//     games as gold framed tiles, the picked one glowing purple), and a glowing HAVEN ARCADE marquee on top.
//   build({ envMap })   the whole piece in room meters (put the group at the room's middle, y = 0): the ship at
//                       LAYOUT.ship, the console at LAYOUT.console
//     .userData.tick(dt, t)   every frame (the ship, the crystal, the screen, the lights)
//     every part carries userData.cabinet = true (for clicks)
//   LAYOUT  { ship: { x, z, keep }, console: { x, z, ry, keep }, screen: { x, y, z, ry, tilt } }   (in the room: where
//           each stands and how close you can walk to it, the console's turn; the screen's middle, its turn and how
//           far it leans back, for gliding up to it)
// =====================================================================================================================
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { crystalMaterial, tickCrystal } from '../../shared/crystal.js';
import { makeShip } from '../../games/shooter/ship.js';

const SHIP_S = 3.0;                              // the ship's size here (it's about 1 m long in the game)
const SHIP_AT = { x: 0.3, z: -0.6, y: 1.45 };      // where it hovers in the room (Nate, Dec 12: the middle)
const CON_AT = { x: -4.25, z: -3.25, ry: 0.63, s: 0.9 };   // the console: in the far left corner as you come in, turned toward the door, 10% smaller (Nate, Dec 12)
const SHIP_TURN = Math.PI + 0.55;                 // its nose toward you and off to your right (the showroom angle)
const HOUSE_Y = 1.0, HOUSE_Z = -0.06, HOUSE_TILT = 0.12;   // the screen housing: its bottom, how far back, how far it leans back
const SCR_W = 0.42, SCR_H = 0.7, SCR_Y = 0.47;   // the screen (the menu is drawn tall: 480 by 800)
const SCREEN_Y = HOUSE_Y + SCR_Y * Math.cos(HOUSE_TILT) + 0.093 * Math.sin(HOUSE_TILT), SCREEN_Z = HOUSE_Z - SCR_Y * Math.sin(HOUSE_TILT) + 0.093 * Math.cos(HOUSE_TILT);
export const LAYOUT = {
  ship: { x: SHIP_AT.x, z: SHIP_AT.z, keep: 1.6 },
  console: { x: CON_AT.x, z: CON_AT.z, ry: CON_AT.ry, keep: 0.6 * CON_AT.s },
  // the screen's middle in the room, the way it faces (its turn) and how far it leans back
  screen: { x: CON_AT.x + Math.sin(CON_AT.ry) * SCREEN_Z * CON_AT.s, y: SCREEN_Y * CON_AT.s, z: CON_AT.z + Math.cos(CON_AT.ry) * SCREEN_Z * CON_AT.s, ry: CON_AT.ry, tilt: HOUSE_TILT }
};

const time = { value: 0 };   // (the screen's clock)

// ---------- The screen's menu, drawn in code ----------
const GAMES = [   // (what the Arcade will have: shown on the menu until each is built)
  { name: 'VIDEO POKER', icon: 'spade' },
  { name: 'VIDEO SLOTS', icon: 'seven' },
  { name: 'STAR SHOOTER', icon: 'ship' }
];
function makeMenu() {
  const W = 480, H = 800, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  // the stars behind, fixed
  const starPts = Array.from({ length: 140 }, (_, i) => [((i * 97.13) % 1) * W, ((i * 61.7) % 1) * H * 0.6, 0.5 + ((i * 13.37) % 1) * 1.4, (i * 7.9) % 6.28]);
  const gold = (y0, y1) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#fff1c2'); gr.addColorStop(0.45, '#e9b75a'); gr.addColorStop(1, '#8a5a1c'); return gr; };
  function frame(x, y, w, h, r, lw, glow, color) {
    g.save(); g.shadowColor = glow; g.shadowBlur = lw * 5;
    g.strokeStyle = color; g.lineWidth = lw;
    g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); g.restore();
  }
  function icon(kind, x, y, s, col) {
    g.save(); g.translate(x, y); g.fillStyle = col; g.strokeStyle = col; g.shadowColor = col; g.shadowBlur = 14; g.lineWidth = 4; g.lineJoin = 'round';
    g.beginPath();
    if (kind === 'spade') {
      g.moveTo(0, -s); g.bezierCurveTo(s * 1.3, -s * 0.1, s * 0.6, s * 0.7, 0, s * 0.3); g.bezierCurveTo(-s * 0.6, s * 0.7, -s * 1.3, -s * 0.1, 0, -s);
      g.fill(); g.beginPath(); g.moveTo(0, s * 0.2); g.lineTo(s * 0.3, s); g.lineTo(-s * 0.3, s); g.closePath(); g.fill();
    } else if (kind === 'seven') {
      g.font = `bold ${s * 2.1}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('7', 0, s * 0.08);
    } else {
      g.moveTo(0, -s); g.lineTo(s * 0.8, s * 0.8); g.lineTo(0, s * 0.4); g.lineTo(-s * 0.8, s * 0.8); g.closePath(); g.stroke();
      g.beginPath(); g.arc(0, -s * 0.15, s * 0.16, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  let last = -1;
  function draw(t) {
    const step = Math.floor(t * 15);   // (15 times a second is plenty for a menu)
    if (step === last) return;
    last = step;
    const pick = Math.floor(t / 2.6) % GAMES.length, pulse = 0.5 + 0.5 * Math.sin(t * 3);
    // the deep space behind, the purple grid floor running to the horizon
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#05020c'); bg.addColorStop(0.62, '#140626'); bg.addColorStop(1, '#2a0a45');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    for (const [x, y, r, ph] of starPts) { g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 1.7 + ph)); g.fillStyle = '#e8dcff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 1;
    const HZY = H * 0.68;
    g.save(); g.strokeStyle = '#b45cff'; g.shadowColor = '#b45cff'; g.shadowBlur = 8; g.lineWidth = 1.5;
    for (let i = -10; i <= 10; i++) { g.globalAlpha = 0.55; g.beginPath(); g.moveTo(W / 2 + i * 14, HZY); g.lineTo(W / 2 + i * 140, H); g.stroke(); }
    for (let k = 0; k < 9; k++) { const f = ((k + (t * 0.6) % 1) / 9), y = HZY + (H - HZY) * f * f; g.globalAlpha = 0.25 + 0.6 * f; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
    const hz = g.createLinearGradient(0, HZY - 30, 0, HZY + 10); hz.addColorStop(0, 'rgba(190,90,255,0)'); hz.addColorStop(1, 'rgba(190,90,255,0.45)');
    g.fillStyle = hz; g.fillRect(0, HZY - 30, W, 40);
    // the gold title bar
    g.save(); g.shadowColor = '#ffcc66'; g.shadowBlur = 22; g.fillStyle = gold(150, 220);
    g.beginPath(); g.roundRect(84, 150, W - 168, 70, 35); g.fill(); g.restore();
    g.fillStyle = '#2a1404'; g.font = 'bold 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('HAVEN ARCADE', W / 2, 186);
    // the games: gold framed tiles, the picked one glowing purple
    GAMES.forEach((gm, i) => {
      const on = i === pick, h = on ? 96 : 84, y = 262 + i * 108 - (on ? 6 : 0), x = on ? 40 : 56, w = W - x * 2;
      g.save(); g.fillStyle = on ? 'rgba(70,20,120,0.75)' : 'rgba(20,8,36,0.75)'; g.beginPath(); g.roundRect(x, y, w, h, 18); g.fill(); g.restore();
      frame(x, y, w, h, 18, on ? 5 : 3, on ? '#c070ff' : '#ffcc66', on ? '#d79bff' : '#e9b75a');
      if (on) frame(x - 6, y - 6, w + 12, h + 12, 22, 2, '#c070ff', `rgba(200,130,255,${0.35 + 0.5 * pulse})`);
      icon(gm.icon, x + 58, y + h / 2, 24, on ? '#e6c2ff' : '#ffd88a');
      g.fillStyle = on ? '#f3e2ff' : '#f2d9a0'; g.font = `bold ${on ? 31 : 28}px Georgia, serif`; g.textAlign = 'left';
      g.save(); g.shadowColor = on ? '#c070ff' : '#ffb84a'; g.shadowBlur = on ? 16 : 8; g.fillText(gm.name, x + 104, y + h / 2 + 2); g.restore();
    });
    // the line at the bottom, blinking
    g.globalAlpha = 0.45 + 0.55 * pulse; g.fillStyle = '#e6c2ff'; g.font = 'bold 24px Georgia, serif'; g.textAlign = 'center';
    g.save(); g.shadowColor = '#c070ff'; g.shadowBlur = 14; g.fillText('CLICK TO PLAY', W / 2, 610); g.restore();
    g.globalAlpha = 1;
    tex.needsUpdate = true;
  }
  return { tex, draw };
}

// ---------- Little helpers ----------
function roundRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function bezelGeo(w, h, r, t, depth) {   // (a gold frame: a rounded rectangle with a rounded hole)
  const s = roundRectShape(w + t * 2, h + t * 2, r + t);
  s.holes.push(roundRectShape(w, h, r));
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: t * 0.3, bevelSegments: 3, curveSegments: 10 });
}
function glowTex(inner, outer) {   // (a soft round pool of light)
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, inner); gr.addColorStop(0.45, outer); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function marqueeTex() {   // (the glowing HAVEN ARCADE sign on top of the console)
  const W = 640, H = 140, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#2a0a45'); bg.addColorStop(0.5, '#12041f'); bg.addColorStop(1, '#2a0a45');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.save(); g.strokeStyle = '#c070ff'; g.shadowColor = '#c070ff'; g.shadowBlur = 16; g.lineWidth = 3; g.strokeRect(10, 10, W - 20, H - 20); g.restore();
  const gold = g.createLinearGradient(0, 34, 0, 106); gold.addColorStop(0, '#fff4cc'); gold.addColorStop(0.45, '#f0c060'); gold.addColorStop(1, '#9a6420');
  g.font = 'bold 66px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save(); g.shadowColor = '#ffcc66'; g.shadowBlur = 24; g.fillStyle = gold; g.fillText('HAVEN ARCADE', W / 2, H / 2 + 3); g.restore();
  g.fillStyle = gold; g.fillText('HAVEN ARCADE', W / 2, H / 2 + 3);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// ---------- The piece ----------
export function build({ envMap = null } = {}) {
  const group = new THREE.Group();
  const black = { color: 0x050308, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.75 };
  const blackMat = new THREE.MeshPhysicalMaterial({ ...black, envMap });
  const crystalMat = crystalMaterial({ look: 'amethyst', base: { color: 0x0d0418, clearcoat: 1, envMapIntensity: 0.9 }, all: true, envMap });
  const goldMat = new THREE.MeshPhysicalMaterial({ color: 0xe0ab48, metalness: 1, roughness: 0.2, envMap, envMapIntensity: 1.2, emissive: 0x3a2306, emissiveIntensity: 0.6 });
  const add = (parent, geo, mat, setup) => { const m = new THREE.Mesh(geo, mat); if (setup) setup(m); parent.add(m); return m; };
  const noClick = m => { m.raycast = () => {}; };

  // ===== The ship, hovering behind the console at the showroom angle =====
  const ship = makeShip({ envMap });
  ship.setWings(2); ship.setThrust(0.75);
  const lean = new THREE.Group(); lean.position.set(SHIP_AT.x, SHIP_AT.y, SHIP_AT.z); lean.rotation.x = 0.38; group.add(lean);   // (its top tipped toward you, so the canopy and both wings show)
  const turn = new THREE.Group(); turn.rotation.y = SHIP_TURN; lean.add(turn);
  const tilt = new THREE.Group(); tilt.rotation.set(0.1, 0, -0.08); turn.add(tilt);   // (nose up a little, a touch of bank)
  ship.group.scale.setScalar(SHIP_S); tilt.add(ship.group);
  const shipLight = new THREE.PointLight(0x2dffa0, 3.2, 4.5, 2); shipLight.position.set(SHIP_AT.x, 0.55, SHIP_AT.z); group.add(shipLight);
  // the showroom pad under it: two gold rings on the floor, a pool of emerald light, a faint beam rising to the ship
  const pad = new THREE.Group(); pad.position.set(SHIP_AT.x, 0, SHIP_AT.z); group.add(pad);
  add(pad, new THREE.TorusGeometry(1.65, 0.03, 10, 96), goldMat, m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.02; });
  add(pad, new THREE.TorusGeometry(1.36, 0.015, 8, 96), goldMat, m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.015; });
  const poolMat = new THREE.MeshBasicMaterial({ map: glowTex('rgba(120,255,200,0.9)', 'rgba(30,200,130,0.35)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  add(pad, new THREE.PlaneGeometry(3.9, 3.9), poolMat, m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.012; noClick(m); });
  const beamMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main() {
        float up = vUv.y, a = (1.0 - up) * 0.16 * (0.8 + 0.2 * sin(vUv.x * 40.0 + uTime * 1.5 - up * 6.0));
        gl_FragColor = vec4(vec3(0.2, 1.0, 0.65) * a, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false
  });
  add(pad, new THREE.CylinderGeometry(0.75, 1.15, SHIP_AT.y - 0.25, 48, 1, true), beamMat, m => { m.position.y = (SHIP_AT.y - 0.25) / 2; noClick(m); });
  const sparks = [];   // (little specks drifting up the beam)
  const sparkMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 2.2, 1.5), toneMapped: false });
  const sparkGeo = new THREE.SphereGeometry(0.012, 6, 4);
  for (let i = 0; i < 26; i++) { const s = add(pad, sparkGeo, sparkMat, noClick); s.userData = { a: Math.random() * 6.28, r: 0.3 + Math.random() * 0.8, y: Math.random(), sp: 0.12 + Math.random() * 0.15 }; sparks.push(s); }

  // ===== The console, in the far left corner, turned to face the room =====
  const con = new THREE.Group(); con.position.set(CON_AT.x, 0, CON_AT.z); con.rotation.y = CON_AT.ry; con.scale.setScalar(CON_AT.s); group.add(con);
  // the base and the body
  add(con, new RoundedBoxGeometry(0.72, 0.08, 0.58, 4, 0.03), blackMat, m => { m.position.y = 0.04; });
  add(con, new RoundedBoxGeometry(0.75, 0.018, 0.61, 3, 0.008), goldMat, m => { m.position.y = 0.088; });
  add(con, new RoundedBoxGeometry(0.56, 0.86, 0.4, 5, 0.07), blackMat, m => { m.position.set(0, 0.52, -0.02); });
  const underGlow = new THREE.MeshBasicMaterial({ map: glowTex('rgba(200,120,255,0.9)', 'rgba(150,60,255,0.35)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  add(con, new THREE.PlaneGeometry(1.5, 1.3), underGlow, m => { m.rotation.x = -Math.PI / 2; m.position.y = 0.006; noClick(m); });
  // glowing amethyst crystal fins down both sides, in gold
  for (const s of [-1, 1]) {
    add(con, new RoundedBoxGeometry(0.035, 1.75, 0.2, 3, 0.015), crystalMat, m => { m.position.set(s * 0.305, 1.0, -0.06); m.rotation.x = -0.05; });
    add(con, new THREE.CylinderGeometry(0.009, 0.009, 1.76, 10), goldMat, m => { m.position.set(s * 0.305, 1.0, 0.045); m.rotation.x = -0.05; });   // (a thin gold rod down its front edge)
  }
  // the control deck, sloping toward you
  const deck = new THREE.Group(); deck.position.set(0, 0.97, 0.12); deck.rotation.x = 0.35; con.add(deck);
  add(deck, new RoundedBoxGeometry(0.66, 0.06, 0.34, 4, 0.025), blackMat);
  add(deck, new RoundedBoxGeometry(0.69, 0.025, 0.37, 3, 0.01), goldMat, m => { m.position.y = -0.03; });
  // the joystick: a gold stick on a gold ring, an amethyst ball on top
  add(deck, new THREE.TorusGeometry(0.035, 0.008, 8, 32), goldMat, m => { m.rotation.x = -Math.PI / 2; m.position.set(-0.17, 0.032, 0.01); });
  const stick = new THREE.Group(); stick.position.set(-0.17, 0.03, 0.01); deck.add(stick);
  add(stick, new THREE.CylinderGeometry(0.008, 0.01, 0.1, 12), goldMat, m => { m.position.y = 0.05; });
  add(stick, new THREE.SphereGeometry(0.032, 24, 16), crystalMat, m => { m.position.y = 0.11; });
  // three amethyst buttons in gold rings
  for (const [x, z] of [[0.03, 0.03], [0.12, -0.01], [0.21, 0.03]]) {
    add(deck, new THREE.TorusGeometry(0.03, 0.007, 8, 32), goldMat, m => { m.rotation.x = -Math.PI / 2; m.position.set(x, 0.032, z); });
    add(deck, new THREE.SphereGeometry(0.024, 20, 12), crystalMat, m => { m.scale.y = 0.5; m.position.set(x, 0.036, z); });
  }
  // the screen housing, leaning back a little, the screen in a gold bezel, the marquee on top
  const house = new THREE.Group(); house.position.set(0, HOUSE_Y, HOUSE_Z); house.rotation.x = -HOUSE_TILT; con.add(house);
  add(house, new RoundedBoxGeometry(0.58, 0.98, 0.18, 5, 0.05), blackMat, m => { m.position.y = 0.49; });
  const menu = makeMenu();
  add(house, new THREE.PlaneGeometry(SCR_W, SCR_H), new THREE.MeshBasicMaterial({ map: menu.tex, toneMapped: false }), m => { m.position.set(0, SCR_Y, 0.093); });
  add(house, bezelGeo(SCR_W, SCR_H, 0.025, 0.022, 0.01), goldMat, m => { m.position.set(0, SCR_Y, 0.088); });
  add(house, new RoundedBoxGeometry(0.62, 0.17, 0.22, 4, 0.04), blackMat, m => { m.position.set(0, 1.06, 0.0); });
  add(house, new THREE.PlaneGeometry(0.54, 0.118), new THREE.MeshBasicMaterial({ map: marqueeTex(), toneMapped: false }), m => { m.position.set(0, 1.06, 0.112); });
  add(house, bezelGeo(0.54, 0.118, 0.015, 0.014, 0.008), goldMat, m => { m.position.set(0, 1.06, 0.108); });
  const lightA = new THREE.PointLight(0xa855ff, 1.1, 2.2, 2); lightA.position.set(0, 0.25, 0.45); con.add(lightA);
  const lightB = new THREE.PointLight(0xc28bff, 0.5, 1.6, 2); lightB.position.set(0, SCREEN_Y, 0.5); con.add(lightB);

  group.traverse(o => { o.userData.cabinet = true; });
  group.userData.tick = (dt, t) => {
    time.value = t; tickCrystal(t);
    menu.draw(t);
    // the ship hovers: a slow bob and sway, the engines breathing
    lean.position.y = SHIP_AT.y + Math.sin(t * 1.1) * 0.06;
    tilt.rotation.z = -0.08 + Math.sin(t * 0.8) * 0.03; tilt.rotation.x = 0.1 + Math.sin(t * 0.95 + 1) * 0.015;
    ship.setThrust(0.7 + 0.15 * Math.sin(t * 2.3));
    ship.tick(dt, t);
    beamMat.uniforms.uTime.value = t;
    poolMat.opacity = 0.75 + 0.2 * Math.sin(t * 1.1);
    for (const s of sparks) {
      const u = s.userData; u.y = (u.y + dt * u.sp) % 1; u.a += dt * 0.3;
      const r = u.r * (1 - u.y * 0.35);
      s.position.set(Math.cos(u.a) * r, u.y * (SHIP_AT.y - 0.3), Math.sin(u.a) * r);
      s.scale.setScalar(Math.sin(u.y * Math.PI));
    }
    // the joystick and the screen light, alive
    stick.rotation.z = Math.sin(t * 1.7) * 0.15; stick.rotation.x = Math.sin(t * 1.3) * 0.12;
    lightB.intensity = 0.45 + 0.1 * Math.sin(t * 3);
  };
  group.userData.tick(0, 0);
  return group;
}
// >>>>> END OF FILE: Haven/rooms/arcade/cabinet.js <<<<<
