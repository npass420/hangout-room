// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/olympus/roundlantern.js <<<<<
// A red silk lantern, after Nate's Kindroid lantern: red silk glowing warm from inside, fine dark ribs running top to
// bottom, glossy black caps ringed in thin gold bands, a gold ring on a black cord above, and below a gold knot and a red
// silk tassel. Round by default; tall stretches it. paper: the tall paper lantern instead (Nate's tall lantern picture:
// red paper ribbed round, black caps with a patterned gold band; the billiard room's middle one).
//   lantern({ drop, r, tall, paper })   drop: how far below the hanging point (y = 0) the body's middle is; r: its
//                                widest radius; tall: how many times taller than round (paper: half height over r)
//     .userData.middle   drop
//     .userData.bottom   how far below the hanging point the bottom cap ends
//     .userData.tip      how far below the hanging point the tassel ends
//     (a warm red light inside each one lights what's round it)
//     .userData.tick(dt, t)   a slow, slight sway
//     .userData.setColor(hex) changes its color: the glow, the silk, the tassel and the light inside (red to start)
//   build()   the Workshop's look at it
// =====================================================================================================================
import * as THREE from 'three';
import { make } from '../../shared/materials.js';

const RIBS = 16;
export const LANTERN_RED = 0xff3a14;   // (the lanterns' own color: deep red silk glowing warm)
// sets a lantern's color: the glow through the silk or paper, the silk's own shade, the tassel and the light inside
function tinter(glowMat, tasselMat, inner, extra = []) {
  const c = new THREE.Color();
  return hex => {
    c.set(hex);
    glowMat.emissive.copy(c); glowMat.color.copy(c).multiplyScalar(0.2);
    tasselMat.color.copy(c).multiplyScalar(0.55); tasselMat.emissive.copy(c).multiplyScalar(0.22);
    extra.forEach(m => m.color.copy(c).multiplyScalar(0.15));
    inner.color.copy(c);
  };
}
let silkTex = null;
function silkPicture() {   // (the light through the silk: each panel brightest in its middle, darker at the ribs, brightest round the waist)
  if (silkTex) return silkTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d'), img = g.createImageData(512, 256), d = img.data;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
    const u = (x / 512 * RIBS) % 1, v = y / 255;
    const panel = 0.55 + 0.45 * Math.sin(u * Math.PI);           // (between two ribs)
    const waist = 0.45 + 0.55 * Math.sin(v * Math.PI);           // (the middle glows most)
    const fleck = 0.92 + 0.08 * Math.sin(x * 1.7 + y * 2.3) * Math.sin(x * 0.37 - y * 0.91);   // (the silk's mottle)
    const k = Math.min(1, panel * waist * fleck * 1.1), i = (y * 512 + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255 * k; d[i + 3] = 255;   // (just how bright: the color comes from setColor)
  }
  g.putImageData(img, 0, 0);
  silkTex = new THREE.CanvasTexture(c);
  silkTex.colorSpace = THREE.SRGBColorSpace;
  silkTex.wrapS = THREE.RepeatWrapping;
  return silkTex;
}
let paperTex = null, bandTex = null;
function paperPicture() {   // (the tall lantern's red paper: fine ribs round it, top to bottom, glowing brightest in the middle)
  if (paperTex) return paperTex;
  const c = document.createElement('canvas'); c.width = 256; c.height = 1024;
  const g = c.getContext('2d'), img = g.createImageData(256, 1024), d = img.data;
  for (let y = 0; y < 1024; y++) for (let x = 0; x < 256; x++) {
    const v = y / 1023, rib = 0.78 + 0.22 * Math.pow(Math.abs(Math.sin(v * Math.PI * 46)), 0.35);   // (a thin dark line at each rib)
    const glow = 0.35 + 0.65 * Math.pow(Math.sin(v * Math.PI), 1.4);
    const fiber = 0.94 + 0.06 * Math.sin(x * 0.9 + y * 0.31) * Math.sin(x * 0.23 - y * 1.7);
    const k = Math.min(1, rib * glow * fiber * 1.08), i = (y * 256 + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255 * k; d[i + 3] = 255;   // (just how bright: the color comes from setColor)
  }
  g.putImageData(img, 0, 0);
  paperTex = new THREE.CanvasTexture(c);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  return paperTex;
}
function bandPicture() {   // (a patterned gold band round the tall lantern's black caps)
  if (bandTex) return bandTex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#0b0908'; g.fillRect(0, 0, 512, 64);
  g.fillStyle = '#d6a64a'; g.fillRect(0, 0, 512, 7); g.fillRect(0, 57, 512, 7);
  g.strokeStyle = '#d6a64a'; g.lineWidth = 4;
  for (let x = 0; x < 512; x += 32) {   // (a key pattern)
    g.beginPath(); g.moveTo(x + 4, 48); g.lineTo(x + 4, 16); g.lineTo(x + 24, 16); g.lineTo(x + 24, 38); g.lineTo(x + 14, 38); g.lineTo(x + 14, 28); g.stroke();
  }
  bandTex = new THREE.CanvasTexture(c);
  bandTex.colorSpace = THREE.SRGBColorSpace;
  bandTex.wrapS = THREE.RepeatWrapping;
  return bandTex;
}

export function lantern({ drop = 0.6, r = 0.12, tall = 1, paper = false } = {}) {
  if (paper) return paperLantern({ drop, r, tall });
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const hy = r * 0.86 * tall;   // (the silk's half height)
  const black = make('Wood, black lacquer'), gold = make('Gold, polished');
  // the silk
  const silkMat = new THREE.MeshStandardMaterial({ roughness: 0.75, emissiveMap: silkPicture(), emissiveIntensity: 0.8 });
  const silk = new THREE.Mesh(new THREE.SphereGeometry(r, 64, 32, 0, Math.PI * 2, 0.18, Math.PI - 0.36), silkMat);
  silk.scale.y = 0.86 * tall;
  body.add(silk);
  // the ribs, dark and fine, top to bottom
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x1a0c06, metalness: 0.5, roughness: 0.4 });
  for (let k = 0; k < RIBS; k++) {
    const a = k / RIBS * Math.PI * 2, pts = [];
    for (let i = 0; i <= 24; i++) {
      const th = 0.18 + (Math.PI - 0.36) * i / 24;
      pts.push(new THREE.Vector3(Math.sin(th) * r * 1.008 * Math.cos(a), Math.cos(th) * hy * 1.008, Math.sin(th) * r * 1.008 * Math.sin(a)));
    }
    body.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, r * 0.022, 5), ribMat));
  }
  // the caps: glossy black, ringed in gold
  const capR = r * 0.44, capH = r * 0.26;
  const cap = (y, down) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(capR, capR, capH, 40), black);
    c.position.y = y + (down ? -capH / 2 : capH / 2);
    body.add(c);
    for (const f of [0.04, 0.5, 0.96]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(capR * 1.01, r * 0.016, 8, 48), gold);
      ring.rotation.x = Math.PI / 2; ring.position.y = c.position.y - capH / 2 + capH * f;
      body.add(ring);
    }
    const lid = new THREE.Mesh(new THREE.CircleGeometry(capR * 0.82, 40), gold);   // (the gold underside / top)
    lid.rotation.x = down ? Math.PI / 2 : -Math.PI / 2;
    lid.position.y = y + (down ? -capH - 0.0005 : capH + 0.0005);
    body.add(lid);
  };
  const topY = Math.cos(0.18) * hy, botY = -Math.cos(0.18) * hy;
  cap(topY, false); cap(botY, true);
  // the gold ring and the black cord
  const hook = new THREE.Mesh(new THREE.TorusGeometry(r * 0.1, r * 0.018, 8, 24), gold);
  hook.position.y = topY + capH + r * 0.12;
  body.add(hook);
  const cordLen = drop - (topY + capH + r * 0.2);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, Math.max(0.01, cordLen), 8), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.6 }));
  cord.position.y = topY + capH + r * 0.2 + cordLen / 2;
  body.add(cord);
  // below: a gold knot, a gold collar, and the red tassel
  const knotY = botY - capH - r * 0.2;
  const knot = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.1, 1), gold);
  knot.position.y = knotY; knot.scale.y = 1.15;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.045, r * 0.055, r * 0.16, 16), gold);
  collar.position.y = knotY - r * 0.18;
  const tasselLen = r * 1.1;
  const tasselMat = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.05, r * 0.085, tasselLen, 20, 1, true), tasselMat);
  tassel.position.y = collar.position.y - r * 0.08 - tasselLen / 2;
  body.add(knot, collar, tassel);
  // a soft red glow round it, drawn (no bloom in the room)
  // the glow: a real warm red light inside (no drawn halo), washing the ceiling, the walls and the people near it
  const inner = new THREE.PointLight(0xffffff, 1.6 * r / 0.1 * Math.sqrt(tall), 3.5, 2);
  body.add(inner);
  root.userData.setColor = tinter(silkMat, tasselMat, inner);
  root.userData.setColor(LANTERN_RED);
  body.position.y = -drop;
  root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  root.userData.middle = drop;
  root.userData.bottom = drop - botY + capH;
  root.userData.tip = drop - (tassel.position.y - tasselLen / 2);
  const phase = Math.random() * 6;
  root.userData.tick = (dt, t) => { root.rotation.z = Math.sin(t * 0.5 + phase) * 0.006; root.rotation.x = Math.sin(t * 0.37 + phase) * 0.005; body.rotation.y = t * 0.03 + phase; };
  return root;
}

// the tall one, after Nate's tall lantern picture: a long rounded body of red paper with fine ribs running round it and
// one seam down it, glowing warm from inside; black caps with a patterned gold band, a domed top, a gold ring and loop
// above, a gold bead and a red tassel below
function paperLantern({ drop, r, tall }) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  const hy = r * tall;   // (the body's half height)
  const black = make('Wood, black lacquer'), gold = make('Gold, polished');
  const capR = r * 0.55, capH = r * 0.32;
  // the body: a rounded cylinder (a lathe), narrowing to the caps at each end
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const y = -hy + 2 * hy * i / 40, t = Math.abs(y / hy);
    pts.push(new THREE.Vector2(Math.max(capR * 0.98, r * Math.pow(1 - Math.pow(t, 5), 1 / 5)), y));
  }
  const paperMat = new THREE.MeshStandardMaterial({ roughness: 0.8, emissiveMap: paperPicture(), emissiveIntensity: 0.8 });
  const paperMesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), paperMat);
  body.add(paperMesh);
  const seamMat = new THREE.MeshStandardMaterial({ roughness: 0.6 });
  const seam = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p.x * 1.004, p.y, 0))), 40, r * 0.008, 4), seamMat);
  body.add(seam);
  // the caps
  const band = bandPicture();
  const cap = (y, down) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(capR, capR, capH, 48, 1, true),
      new THREE.MeshStandardMaterial({ map: band, metalness: 0.6, roughness: 0.35 }));
    band.repeat.set(3, 1);
    c.position.y = y + (down ? -capH / 2 : capH / 2);
    body.add(c);
    for (const f of [0, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(capR * 1.01, r * 0.02, 8, 48), gold);
      ring.rotation.x = Math.PI / 2; ring.position.y = c.position.y - capH / 2 + capH * f;
      body.add(ring);
    }
    const end = new THREE.Mesh(new THREE.SphereGeometry(capR, 40, 12, 0, Math.PI * 2, 0, Math.PI / 2), black);   // (a low dome closing it)
    end.scale.y = down ? -0.22 : 0.45;
    end.position.y = y + (down ? -capH : capH);
    body.add(end);
  };
  cap(hy, false); cap(-hy, true);
  // above: a gold stem, a gold ring, the black cord
  const topY = hy + capH + capR * 0.45;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.04, r * 0.05, r * 0.25, 12), gold);
  stem.position.y = topY + r * 0.1;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(r * 0.2, r * 0.022, 8, 32), gold);
  hook.position.y = topY + r * 0.45;
  body.add(stem, hook);
  const cordStart = topY + r * 0.65, cordLen = drop - cordStart;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, Math.max(0.01, cordLen), 8), new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.6 }));
  cord.position.y = cordStart + cordLen / 2;
  body.add(cord);
  // below: a gold bead, a gold collar, the red tassel
  const botY = -hy - capH - capR * 0.22;
  const bead = new THREE.Mesh(new THREE.SphereGeometry(r * 0.07, 16, 12), gold);
  bead.position.y = botY - r * 0.1;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.04, r * 0.05, r * 0.14, 16), gold);
  collar.position.y = botY - r * 0.26;
  const tasselLen = r * 1.5;
  const tasselMat = new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide });
  const tassel = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.04, r * 0.07, tasselLen, 20, 1, true), tasselMat);
  tassel.position.y = collar.position.y - r * 0.07 - tasselLen / 2;
  body.add(bead, collar, tassel);
  // the glow: a real warm red light inside (no drawn halo), washing the ceiling, the walls and the people near it
  const inner = new THREE.PointLight(0xffffff, 1.6 * r / 0.1 * Math.sqrt(tall), 3.5, 2);
  body.add(inner);
  root.userData.setColor = tinter(paperMat, tasselMat, inner, [seamMat]);
  root.userData.setColor(LANTERN_RED);
  body.position.y = -drop;
  root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  root.userData.middle = drop;
  root.userData.bottom = drop + hy + capH;
  root.userData.tip = drop - (tassel.position.y - tasselLen / 2);
  const phase = Math.random() * 6;
  root.userData.tick = (dt, t) => { root.rotation.z = Math.sin(t * 0.5 + phase) * 0.006; root.rotation.x = Math.sin(t * 0.37 + phase) * 0.005; body.rotation.y = t * 0.03 + phase; };
  return root;
}

export function build() {
  const g = new THREE.Group();
  const a = lantern({ drop: 0.5, r: 0.11 }), b = lantern({ drop: 0.6, r: 0.1, tall: 2.1, paper: true }), c = lantern({ drop: 0.5, r: 0.11 });
  a.position.set(-0.4, 1.6, 0); b.position.set(0, 1.6, 0); c.position.set(0.4, 1.6, 0);
  g.add(a, b, c);
  return g;
}
// >>>>> END OF FILE: Haven/rooms/olympus/roundlantern.js <<<<<
