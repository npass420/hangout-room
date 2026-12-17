// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/gallery/cardpicker.js <<<<<
// The card table's game picker: sit down at the table and three glowing gold medallions rise out of the big ruby and
// float over the table in front of you, Solitaire, Poker and Blackjack, each a polished gold ring round a dark velvet
// window with its cards painted in it, its name in gold under it, a soft gold halo behind. Point at one and it glows up
// and leans toward you; click it and you're away into that game. Stand up and they sink back into the ruby.
//   makeCardPicker({ top })   top: the table top's height
//     gives back { group, show(angle), hide(), hover(game), update(dt, t) }
//       show(angle): rise, facing the seat at that angle round the table (0 = the +z side); hover(game or null)
//   Every medallion's parts carry userData.cardGame: its game ('solitaire', 'poker' or 'blackjack').
// =====================================================================================================================
import * as THREE from 'three';
import { softEnv } from '../../shared/pieceenv.js';

export const CARD_GAMES = [['solitaire', 'Solitaire'], ['poker', 'Poker'], ['blackjack', 'Blackjack']];
const RING = 0.12;   // a medallion's size (its ring's radius)

// ---------- the paintings in the windows ----------
function card(g, x, y, w, rank, suit, tilt = 0) {
  const red = suit === '♥' || suit === '♦', h = w * 1.4;
  g.save(); g.translate(x, y); g.rotate(tilt);
  g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 18; g.shadowOffsetY = 6;
  const r = w * 0.09;
  g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, r);
  const face = g.createLinearGradient(0, -h / 2, 0, h / 2); face.addColorStop(0, '#fbf6ea'); face.addColorStop(1, '#e8dcc2');
  g.fillStyle = face; g.fill(); g.shadowColor = 'transparent';
  g.lineWidth = w * 0.03; g.strokeStyle = '#c9a24a'; g.stroke();
  g.fillStyle = red ? '#b3121e' : '#141018';
  g.font = `bold ${w * 0.26}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(rank, -w * 0.28, -h * 0.34); g.font = `${w * 0.2}px Georgia, serif`; g.fillText(suit, -w * 0.28, -h * 0.17);
  g.font = `${w * 0.55}px Georgia, serif`; g.fillText(suit, 0, h * 0.08);
  g.restore();
}
function painting(game) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(S / 2, S * 0.45, 10, S / 2, S / 2, S / 2);   // dark velvet, a little red light in the middle
  bg.addColorStop(0, '#2a0a10'); bg.addColorStop(0.6, '#10060a'); bg.addColorStop(1, '#050305');
  g.fillStyle = bg; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 140; i++) {   // gold stardust
    const x = Math.random() * S, y = Math.random() * S, r = Math.random() * 1.8 + 0.3;
    g.fillStyle = `rgba(255,${200 + Math.random() * 40 | 0},120,${Math.random() * 0.7 + 0.2})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  if (game === 'solitaire') {   // a column cascading down
    [['K', '♠'], ['Q', '♥'], ['J', '♣'], ['10', '♦']].forEach(([r, s], i) => card(g, S / 2 - 30 + i * 20, 170 + i * 55, 150, r, s));
  } else if (game === 'poker') {   // a fanned hand of five
    [['10', '♠'], ['J', '♠'], ['Q', '♠'], ['K', '♠'], ['A', '♠']].forEach(([r, s], i) => {
      const a = (i - 2) * 0.24; card(g, S / 2 + Math.sin(a) * 210, S * 0.62 - Math.cos(a) * 170 + 60, 120, r, s, a); });
  } else {   // an ace and a king: twenty-one
    card(g, S / 2 - 52, S / 2 - 10, 170, 'A', '♠', -0.18); card(g, S / 2 + 52, S / 2 + 10, 170, 'K', '♥', 0.16);
    g.font = 'bold 92px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const gold = g.createLinearGradient(0, 370, 0, 460); gold.addColorStop(0, '#fff2c0'); gold.addColorStop(0.5, '#f0c040'); gold.addColorStop(1, '#a8701c');
    g.shadowColor = 'rgba(255,190,80,0.9)'; g.shadowBlur = 24; g.fillStyle = gold; g.fillText('21', S / 2, 430);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
function namePlate(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const gold = g.createLinearGradient(0, 30, 0, 100); gold.addColorStop(0, '#fff4c8'); gold.addColorStop(0.5, '#f2c24a'); gold.addColorStop(1, '#a86e1a');
  g.shadowColor = 'rgba(255,180,60,0.95)'; g.shadowBlur = 22; g.fillStyle = gold; g.fillText(text, 256, 66);
  g.shadowBlur = 0; g.lineWidth = 1.5; g.strokeStyle = 'rgba(80,40,0,0.6)'; g.strokeText(text, 256, 66);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.075), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false }));
}
function haloTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,220,140,0.9)'); r.addColorStop(0.35, 'rgba(255,180,70,0.35)'); r.addColorStop(1, 'rgba(255,160,40,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeCardPicker({ top = 0.76 } = {}) {
  const group = new THREE.Group(); group.visible = false;
  const halo = haloTex();
  const items = CARD_GAMES.map(([game, name], i) => {
    const holder = new THREE.Group(), m = new THREE.Group(); holder.add(m); group.add(holder);
    const gold = new THREE.MeshPhysicalMaterial({ color: 0xffd27a, metalness: 1, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.2,
      emissive: 0xffa020, emissiveIntensity: 0.22 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(RING, 0.012, 20, 96), gold);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(RING - 0.016, 0.004, 10, 96), gold);
    const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0065, 10, 8), gold, 24);
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; beads.setMatrixAt(k, new THREE.Matrix4().makeTranslation(Math.cos(a) * (RING + 0.017), Math.sin(a) * (RING + 0.017), 0)); }
    const win = new THREE.Mesh(new THREE.CircleGeometry(RING - 0.006, 64), new THREE.MeshBasicMaterial({ map: painting(game), toneMapped: false, color: 0xd8d8d8 }));
    const back = new THREE.Mesh(new THREE.CircleGeometry(RING + 0.012, 64), gold); back.rotation.y = Math.PI; back.position.z = -0.004;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    glow.scale.setScalar(RING * 4.2); glow.position.z = -0.02; glow.raycast = () => {};
    const plate = namePlate(name); plate.position.y = -RING - 0.06;
    const hit = new THREE.Mesh(new THREE.CircleGeometry(RING + 0.03, 24), new THREE.MeshBasicMaterial({ visible: false }));
    m.add(glow, back, win, ring, inner, beads, plate, hit);
    m.traverse(o => { o.userData.cardGame = game; });
    holder.position.set((i - 1) * 0.36, 0, (i === 1 ? -0.04 : 0.04));
    holder.rotation.y = -(i - 1) * 0.22;   // (the outer two turned in a little toward you)
    return { game, holder, m, gold, glow, lit: 0, phase: i * 2.1 };
  });
  const golds = items.map(it => it.gold);
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false; ticker.raycast = () => {}; group.add(ticker);
  let envSet = false;   // (the gold's soft reflections, set once)
  ticker.onBeforeRender = renderer => { if (envSet) return; envSet = true; const e = softEnv(renderer); for (const m of golds) { m.envMap = e; m.needsUpdate = true; } };
  let target = 0, rise = 0, hovered = null;
  function show(angle) {
    group.rotation.y = angle;   // (the picker's front, +z, toward the seat)
    target = 1; group.visible = true;
  }
  function hide() { target = 0; hovered = null; }
  function hover(game) { hovered = game; }
  function update(dt, t) {
    rise += (target - rise) * Math.min(1, dt * (target ? 3 : 5));
    if (!target && rise < 0.01) { group.visible = false; rise = 0; return; }
    for (const it of items) {
      const on = hovered === it.game && target ? 1 : 0;
      it.lit += (on - it.lit) * Math.min(1, dt * 8);
      const e = Math.min(1, Math.max(0, rise * 1.25 - 0.1));
      it.holder.position.y = top + 0.04 + e * (0.28 + Math.sin(t * 1.3 + it.phase) * 0.012);
      it.m.scale.setScalar(Math.max(0.001, e) * (1 + it.lit * 0.12));
      it.m.position.z = it.lit * 0.04;
      it.m.rotation.y = Math.sin(t * 0.7 + it.phase) * 0.06;
      it.gold.emissiveIntensity = 0.22 + it.lit * 0.55 + Math.sin(t * 2 + it.phase) * 0.04;
      it.glow.material.opacity = (0.3 + it.lit * 0.5) * e;
    }
  }
  return { group, show, hide, hover, update };
}
// >>>>> END OF FILE: Haven/rooms/gallery/cardpicker.js <<<<<
