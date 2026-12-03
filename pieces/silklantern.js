// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pieces/silklantern.js <<<<<
// A hanging red silk lantern, from your lantern picture: a tall oval of red silk over slim vertical ribs, fine rings
// round it, a black cap top and bottom each with a patterned gold band, a short black fringe hanging from the bottom
// cap, then a gold ring and bead and a slim red silk tassel, all hung on a red cord from a small brass ceiling rose.
// It glows from inside: brightest through the middle, the ribs and rings showing as faint lines, dimmer toward the
// caps. It sways very slowly, as if there's a faint draft.
// The light it throws (a soft warm white pool down onto the table and a red glow round it) is the room's to add.
//   lantern({ drop })   drop: how far below the ceiling rose the lantern's middle hangs (m). Its origin is the ceiling
//                       rose: everything hangs below y = 0. .userData.tick(dt, t) sways it; .userData.bottom: how far
//                       down its lower cap is, for the room to put its light there
//   build()             the Workshop's look at one, hung from a little bar
// =====================================================================================================================
import * as THREE from 'three';
import { make } from './materials.js';

const H = 0.62, R = 0.235, MOUTH = 0.105;   // the silk body: its height, its widest radius, the openings at the caps
const RIBS = 14, RINGS = 44;

let silkPic = null, haloTex = null;
function silkPicture() {   // (the glow through the silk: wrapped round it, u round, v up)
  if (silkPic) return silkPic;
  const W = 1024, Hh = 512, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d'), img = g.createImageData(W, Hh), d = img.data;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fibre = new Float32Array(W);
  for (let x = 0; x < W; x++) fibre[x] = 0.94 + rnd() * 0.08;
  for (let y = 0; y < Hh; y++) {
    const v = y / (Hh - 1), mid = Math.pow(Math.sin(Math.PI * v), 1.4);   // (brightest round the middle)
    const gather = 1 - 0.22 * Math.pow(Math.abs(Math.cos(v * Math.PI * RINGS)), 60);   // (the fine rings round it)
    for (let x = 0; x < W; x++) {
      const u = x / W, rib = Math.abs(Math.sin(u * Math.PI * RIBS));
      const shade = (0.55 + 0.45 * Math.pow(rib, 0.25)) * gather * fibre[x] * (0.96 + 0.04 * rnd());
      const k = 0.12 + 0.88 * mid * shade, i = (y * W + x) * 4;
      d[i] = 255 * k; d[i + 1] = 18 + 70 * k * k * k; d[i + 2] = 10 + 30 * k * k * k * k; d[i + 3] = 255;   // (deep red, warming a little where it's brightest)
    }
  }
  g.putImageData(img, 0, 0);
  silkPic = new THREE.CanvasTexture(c); silkPic.colorSpace = THREE.SRGBColorSpace; silkPic.anisotropy = 8;
  return silkPic;
}

export function lantern({ drop = 1.6 } = {}) {
  const root = new THREE.Group();   // (the ceiling rose: it sways from here)
  const swing = new THREE.Group();
  root.add(swing);
  const brass = make('Brass, old');
  const lacquer = new THREE.MeshPhysicalMaterial({ color: 0x080606, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 });
  const redSilk = new THREE.MeshStandardMaterial({ color: 0xa3121a, roughness: 0.55 });

  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.025, 32), brass);
  rose.position.y = -0.0125;
  root.add(rose);
  const cordLen = drop - H / 2 - 0.05;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, cordLen, 8), redSilk);
  cord.position.y = -cordLen / 2;
  swing.add(cord);

  // the silk body: an oval spun round, the silk sagging in a little between the ribs
  const body = new THREE.Group();
  body.position.y = -drop;
  swing.add(body);
  const prof = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    prof.push(new THREE.Vector2(MOUTH + (R - MOUTH) * Math.pow(Math.sin(Math.PI * t), 0.55), -H / 2 + H * t));   // (a tall oval, fairly straight sided)
  }
  const geo = new THREE.LatheGeometry(prof, RIBS * 8);
  {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), y = p.getY(i), phi = Math.atan2(z, x), t = (y + H / 2) / H;
      const sag = 1 - 0.02 * Math.pow(Math.sin(phi * RIBS / 2), 2) * Math.sin(Math.PI * t);
      p.setXYZ(i, x * sag, y, z * sag);
    }
    geo.computeVertexNormals();
  }
  const silk = new THREE.MeshStandardMaterial({ color: 0x5a0a0a, roughness: 0.75, emissive: 0xffffff, emissiveMap: silkPicture(), emissiveIntensity: 1.5 });
  body.add(new THREE.Mesh(geo, silk));
  const inside = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3a0804, side: THREE.BackSide }));   // (seen up through the bottom opening)
  inside.scale.setScalar(0.995);
  body.add(inside);
  // the ribs: slim strips standing just proud of the silk, lit red from inside
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x3a0806, roughness: 0.6, emissive: 0xff2a10, emissiveIntensity: 0.35 });
  for (let k = 0; k < RIBS; k++) {
    const a = k / RIBS * Math.PI * 2;
    const pts = prof.map(v => new THREE.Vector3(Math.cos(a) * (v.x + 0.002), v.y, Math.sin(a) * (v.x + 0.002)));
    const rib = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0025, 5), ribMat);
    body.add(rib);
  }
  // the caps: black lacquer, each with a patterned gold band
  for (const [y, h] of [[H / 2 + 0.024, 0.05], [-H / 2 - 0.026, 0.052]]) {
    const r = MOUTH + 0.012;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 48), lacquer);
    cap.position.y = y;
    body.add(cap);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.0015, r + 0.0015, h * 0.45, 48, 1, true), brass);
    band.position.y = y - Math.sign(y) * h * 0.08;
    body.add(band);
  }
  // the black fringe hanging from the bottom cap
  const bottomY = -H / 2 - 0.052;
  const FRINGE = 140, FL = 0.05;
  const fringeGeo = new THREE.CylinderGeometry(0.0012, 0.0012, FL, 3);
  fringeGeo.translate(0, -FL / 2, 0);
  const fringe = new THREE.InstancedMesh(fringeGeo, new THREE.MeshStandardMaterial({ color: 0x141010, roughness: 0.7 }), FRINGE);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), at = new THREE.Vector3();
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < FRINGE; i++) {
    const a = i / FRINGE * Math.PI * 2;
    at.set(Math.cos(a) * (MOUTH + 0.008), bottomY, Math.sin(a) * (MOUTH + 0.008));
    s.set(1, 0.9 + rnd() * 0.12, 1);
    fringe.setMatrixAt(i, m.compose(at, q.identity(), s));
  }
  body.add(fringe);
  // the gold ring, a bead, and the slim red tassel
  const ringY = bottomY - 0.045;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0025, 8, 24), brass);
  ring.position.y = ringY;
  body.add(ring);
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.009, 16, 12), brass);
  bead.position.y = ringY - 0.022;
  body.add(bead);
  const binding = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.03, 16), brass);
  binding.position.y = ringY - 0.045;
  body.add(binding);
  const STRANDS = 40, LEN = 0.2;
  const strandGeo = new THREE.CylinderGeometry(0.0011, 0.0011, LEN, 4);
  strandGeo.translate(0, -LEN / 2, 0);
  const strands = new THREE.InstancedMesh(strandGeo, redSilk, STRANDS);
  for (let i = 0; i < STRANDS; i++) {
    const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * 0.006;
    at.set(Math.cos(a) * rr, ringY - 0.058, Math.sin(a) * rr);
    e.set(Math.sin(a) * rr * 6, 0, -Math.cos(a) * rr * 6);   // (a slight flare toward the end)
    s.set(1, 0.92 + rnd() * 0.08, 1);
    strands.setMatrixAt(i, m.compose(at, q.setFromEuler(e), s));
  }
  body.add(strands);

  // a soft red halo round it (its glow on the air: drawn, not a light, so it never floods the room)
  if (!haloTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d'), grd = g.createRadialGradient(64, 64, 8, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,60,30,0.32)'); grd.addColorStop(0.45, 'rgba(255,40,20,0.12)'); grd.addColorStop(1, 'rgba(255,30,10,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
    haloTex = new THREE.CanvasTexture(c);
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(1.0, 1.25, 1);
  halo.userData.glow = true;
  body.add(halo);

  const phase = Math.random() * 10;
  root.userData.tick = (dt, t) => {
    swing.rotation.x = Math.sin(t * 0.31 + phase) * 0.006;
    swing.rotation.z = Math.sin(t * 0.23 + phase * 1.7) * 0.008;
    body.rotation.y = Math.sin(t * 0.07 + phase) * 0.2;
  };
  root.userData.bottom = drop + H / 2 + 0.06;
  root.userData.tip = drop + H / 2 + 0.052 + 0.045 + 0.058 + LEN;   // (the tassel's end: the room hangs the light just under it)
  root.userData.middle = drop;
  return root;
}

export function build() {
  const g = new THREE.Group();
  const bar = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.03, 0.06), make('Mahogany, polished'));
  bar.position.y = 1.45;
  const l = lantern({ drop: 0.55 });
  l.position.y = 1.43;
  const glow = new THREE.PointLight(0xff6a40, 1.2, 4, 2);
  glow.position.y = 1.43 - 0.55;
  g.add(bar, l, glow);
  const ticker = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  ticker.frustumCulled = false;
  let last = performance.now(), clock = 0;
  ticker.onBeforeRender = () => { const now = performance.now(); clock += Math.min(0.1, (now - last) / 1000); last = now; l.userData.tick(0, clock); };
  g.add(ticker);
  return g;
}
// >>>>> END OF FILE: HangoutRoom/pieces/silklantern.js <<<<<
