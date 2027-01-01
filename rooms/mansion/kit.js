// =====================================================================================================================
// >>>>> START OF FILE: Haven/rooms/mansion/kit.js <<<<<
// The Mansion's toolbox: its materials, the pictures it draws in code, and the batcher that welds the whole house into
// a few hundred big meshes (one per material) so it draws fast.
//   setEnv(envMap)          once, first: the reflections every polished thing uses
//   loaded()                a promise: every picture loaded (the room waits for it behind the cover)
//   Batch                   b.add(geometry, material, matrix): kept; b.build(parent): welded into one mesh per material
//   boxW / planeW           a box / a flat plane whose picture repeats every `tile` meters (so nothing stretches)
//   at(x, y, z, ry)         a placement (Matrix4); wallFrame(x, z, nx, nz): a wall's own frame, facing n
//   MAT                     the shared materials (brass, gold, marble, wood, candles, crystal, ...)
//   paperMat / floorMat / woodMat / rugMat / ceilingMat (theme)   each theme's own, made once
//   paintingMat(i)          one of the drawn paintings (dark landscapes)
//   flames                  every candle flame's spot: the house draws them all at once as glowing points
// The pictures: Nate's Kindroid tiles from shared/textures (straight mahogany, black wood, white and gold marble,
// red damask, brushed brass); the wallpapers, rugs, tiles, carpets and paintings are drawn here as stand-ins.
// =====================================================================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let ENV = null;
export function setEnv(env) { ENV = env; }

// ---------- Pictures ----------
const loader = new THREE.TextureLoader();
const waits = [];
const pics = {};
export function pic(file, color = true) {
  if (!pics[file]) {
    let done;
    waits.push(new Promise(r => { done = r; }));
    const t = loader.load(new URL('../../shared/textures/' + file, import.meta.url).href, () => done(), undefined, () => done());
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    pics[file] = t;
  }
  return pics[file];
}
export function picImage(file) {   // the picture itself, for drawing with (the foyer's checkered marble)
  return new Promise(r => { const im = new Image(); im.onload = () => r(im); im.onerror = () => r(null); im.src = new URL('../../shared/textures/' + file, import.meta.url).href; });
}
export function addWait(p) { waits.push(p); }
// A picture with its lighting evened out, so it repeats without light and dark edges where the copies meet: each pixel
// is divided by the picture's soft overall brightness there (the picture shrunk to a few pixels and blown back up),
// leaving the pattern and the color but none of the shading across it; and the copies alternate, mirrored.
export function evenPic(file, size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const t = new THREE.CanvasTexture(c);
  // (every other copy flipped like a mirror: each edge meets its own reflection, so there's never a seam)
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8;
  addWait(picImage(file).then(im => {
    if (!im) return;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, size, size);
    const px = g.getImageData(0, 0, size, size);
    const s = document.createElement('canvas'); s.width = s.height = 6;
    s.getContext('2d').drawImage(im, 0, 0, 6, 6);
    const b = document.createElement('canvas'); b.width = b.height = size;
    const bg = b.getContext('2d'); bg.imageSmoothingQuality = 'high'; bg.drawImage(s, 0, 0, size, size);
    const low = bg.getImageData(0, 0, size, size).data, d = px.data;
    let mean = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { mean[0] += d[i]; mean[1] += d[i + 1]; mean[2] += d[i + 2]; }
    mean = mean.map(v => v / (d.length / 4));
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) d[i + k] = Math.min(255, d[i + k] * mean[k] / Math.max(8, low[i + k]));
    g.putImageData(px, 0, 0);
    t.needsUpdate = true;
  }));
  return t;
}
export function loaded() { return Promise.all(waits); }

export function drawTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}
let seed = 11;
export function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
function shade(hex, k) {   // lighter (k > 0) or darker (k < 0)
  const c = new THREE.Color(hex);
  return k > 0 ? c.lerp(new THREE.Color(1, 1, 1), k) : c.multiplyScalar(1 + k);
}
const css = c => '#' + c.getHexString();
function grain(g, w, h, amount, n) {   // fine speckle, so flat color reads as cloth, plaster or pile
  for (let i = 0; i < n; i++) {
    const v = Math.random() < 0.5 ? 0 : 255;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * amount})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5);
  }
}

// ---------- The batcher ----------
export class Batch {
  constructor() { this.lists = new Map(); }
  add(geo, mat, m, jitter = false) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g.applyMatrix4(m);
    if (jitter && mat.userData.grain && g.attributes.uv) {   // (wood, marble, brass: each part starts somewhere else in the grain, so it never runs from one piece into the next; pictures like dials and paintings stay put)
      const uv = g.attributes.uv, ou = rnd() * 7, ov = rnd() * 7;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) + ou, uv.getY(i) + ov);
    }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!mat.vertexColors && g.attributes.color) g.deleteAttribute('color');
    if (!this.lists.has(mat)) this.lists.set(mat, []);
    this.lists.get(mat).push(g);
  }
  build(parent, { shadows = false } = {}) {
    for (const [mat, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.receiveShadow = true; mesh.castShadow = shadows;
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
    }
    this.lists.clear();
  }
}

// ---------- Shapes whose pictures repeat by the meter ----------
export function boxW(w, h, d, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
export function planeW(w, h, tile = 1) {
  const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / tile, uv.getY(i) * h / tile);
  return g;
}
const Q = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), YAX = new THREE.Vector3(0, 1, 0);
export function at(x, y, z, ry = 0, s = 1) {
  return new THREE.Matrix4().compose(V.set(x, y, z), Q.setFromAxisAngle(YAX, ry), typeof s === 'number' ? S1.set(s, s, s) : s);
}
export function wallFrame(x, z, nx, nz, y = 0) {   // local x runs along the wall, y up, z out of the wall along n
  const n = new THREE.Vector3(nx, 0, nz), ax = new THREE.Vector3().crossVectors(YAX, n);
  return new THREE.Matrix4().makeBasis(ax, YAX, n).setPosition(x, y, z);
}
export const mul = (a, b) => a.clone().multiply(b);

// ---------- Shared materials ----------
export const MAT = {};
export function makeShared() {
  const brassMap = pic('brass_brushed.jpg');
  MAT.brass = new THREE.MeshStandardMaterial({ color: 0xd8b070, map: brassMap, metalness: 0.92, roughness: 0.32, envMap: ENV, envMapIntensity: 1.0 });
  MAT.gold = new THREE.MeshStandardMaterial({ color: 0xd9ae4a, metalness: 0.95, roughness: 0.22, envMap: ENV, envMapIntensity: 1.1 });
  const marble = pic('marble_white_gold.jpg');
  MAT.marble = new THREE.MeshPhysicalMaterial({ map: marble, roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.1, envMap: ENV, envMapIntensity: 0.5 });
  MAT.blackGloss = new THREE.MeshPhysicalMaterial({ color: 0x0a0808, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05, envMap: ENV, envMapIntensity: 0.7 });
  MAT.mahogany = new THREE.MeshPhysicalMaterial({ map: pic('mahogany_straight.jpg'), color: 0xb08a7a, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.18, envMap: ENV, envMapIntensity: 0.45 });
  MAT.blackwood = new THREE.MeshPhysicalMaterial({ map: pic('wood_black.jpg'), color: 0xd8d0c8, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.25, envMap: ENV, envMapIntensity: 0.35 });
  MAT.cream = new THREE.MeshStandardMaterial({ color: 0xece2cc, roughness: 0.6, envMap: ENV, envMapIntensity: 0.25 });
  MAT.candle = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffe2a8, emissiveIntensity: 0.35, roughness: 0.6 });
  MAT.bulb = new THREE.MeshBasicMaterial({ color: 0xfff0c8, toneMapped: false });
  MAT.crystal = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0, transparent: true, opacity: 0.55, envMap: ENV, envMapIntensity: 2.4, clearcoat: 1 });
  MAT.glass = new THREE.MeshPhysicalMaterial({ color: 0x2a3434, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.22, envMap: ENV, envMapIntensity: 0.9, clearcoat: 1, depthWrite: false });
  MAT.dial = new THREE.MeshStandardMaterial({ map: drawTex(512, 512, dialMap), roughness: 0.45, metalness: 0.1, emissive: 0x2a2418, envMap: ENV, envMapIntensity: 0.3 });
  MAT.moon = new THREE.MeshStandardMaterial({ map: drawTex(256, 256, moonMap), roughness: 0.4, emissive: 0x0a0c18 });
  MAT.iron = new THREE.MeshStandardMaterial({ color: 0x18161a, metalness: 0.7, roughness: 0.45, envMap: ENV, envMapIntensity: 0.4 });
  MAT.soot = new THREE.MeshStandardMaterial({ color: 0x0c0908, roughness: 1 });
  MAT.log = new THREE.MeshStandardMaterial({ color: 0x3a2416, roughness: 0.95 });
  MAT.ember = new THREE.MeshBasicMaterial({ color: 0xff7a2a, toneMapped: false });
  MAT.white = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.4, envMap: ENV, envMapIntensity: 0.3 });
  MAT.cloth = new THREE.MeshStandardMaterial({ color: 0xf2ede2, roughness: 0.85 });
  MAT.terracotta = new THREE.MeshStandardMaterial({ color: 0xa8583a, roughness: 0.85 });
  MAT.soil = new THREE.MeshStandardMaterial({ color: 0x2a1c12, roughness: 1 });
  MAT.leaf = new THREE.MeshPhysicalMaterial({ color: 0x3e7a38, roughness: 0.55, sheen: 0.5, sheenColor: 0x9ad08a, side: THREE.DoubleSide });
  MAT.leafDark = new THREE.MeshPhysicalMaterial({ color: 0x255a2c, roughness: 0.6, sheen: 0.4, sheenColor: 0x7ab07a, side: THREE.DoubleSide });
  MAT.foliage = new THREE.MeshStandardMaterial({ roughness: 0.8, map: drawTex(256, 256, (g, w, h) => {   // a clipped hedge: little leaves packed tight
    g.fillStyle = '#1c3a1c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1400; i++) {
      const v = rnd();
      g.fillStyle = v < 0.4 ? '#2e5a2a' : v < 0.75 ? '#3e7236' : v < 0.93 ? '#5a8e46' : '#86b066';
      g.beginPath(); g.ellipse(rnd() * w, rnd() * h, 3 + rnd() * 5, 1.5 + rnd() * 2.5, rnd() * 3.2, 0, 7); g.fill();
    }
  }) });
  MAT.rose = new THREE.MeshPhysicalMaterial({ color: 0x8a0f1c, roughness: 0.6, sheen: 1, sheenColor: 0xff6a7a });
  MAT.roseWhite = new THREE.MeshPhysicalMaterial({ color: 0xf2e8dc, roughness: 0.6, sheen: 1, sheenColor: 0xffffff });
  MAT.books = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  MAT.paper = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.9 });
  MAT.clockFace = new THREE.MeshStandardMaterial({ color: 0xf4ead2, emissive: 0x3a3020, roughness: 0.5 });
  MAT.keysWhite = new THREE.MeshStandardMaterial({ color: 0xf6f2e8, roughness: 0.35 });
  MAT.runner = new THREE.MeshPhysicalMaterial({ color: 0x8a1420, roughness: 0.85, sheen: 0.8, sheenColor: 0xff7080 });
  MAT.globe = new THREE.MeshPhysicalMaterial({ map: drawTex(512, 256, globeMap), roughness: 0.35, clearcoat: 0.6, envMap: ENV, envMapIntensity: 0.4 });
  MAT.door = MAT.mahogany;
  for (const k of ['brass', 'marble', 'mahogany', 'blackwood']) MAT[k].userData.grain = true;
}
function dialMap(g, w, h) {   // a clock dial: brass corners, a cream chapter ring with Roman numerals and minute ticks
  const c = w / 2;
  const br = g.createLinearGradient(0, 0, w, h); br.addColorStop(0, '#e8c470'); br.addColorStop(0.5, '#a87a30'); br.addColorStop(1, '#e0b860');
  g.fillStyle = br; g.fillRect(0, 0, w, h);
  g.strokeStyle = 'rgba(80,50,10,0.55)'; g.lineWidth = 4;
  for (const [x, y] of [[0, 0], [w, 0], [0, h], [w, h]]) {   // the corner pieces: a curl in each
    g.beginPath(); g.arc(x + (x ? -1 : 1) * 70, y + (y ? -1 : 1) * 70, 34, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(x + (x ? -1 : 1) * 70, y + (y ? -1 : 1) * 70, 14, 0, Math.PI * 2); g.stroke();
  }
  g.fillStyle = '#f2e8d0'; g.beginPath(); g.arc(c, c, c - 14, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2a2018'; g.lineWidth = 3;
  for (const r of [c - 18, c - 92, c - 112]) { g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
  for (let i = 0; i < 60; i++) {
    const a = i / 60 * Math.PI * 2, r0 = c - 18, r1 = i % 5 ? c - 32 : c - 42;
    g.lineWidth = i % 5 ? 2 : 5;
    g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.stroke();
  }
  g.fillStyle = '#1a140e'; g.font = 'bold 38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((n, i) => {
    const a = i / 12 * Math.PI * 2, r = c - 66;
    g.save(); g.translate(c + Math.sin(a) * r, c - Math.cos(a) * r); g.rotate(a); g.fillText(n, 0, 0); g.restore();
  });
  const sh = g.createRadialGradient(c, c, 0, c, c, c); sh.addColorStop(0.7, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(60,40,10,0.18)');
  g.fillStyle = sh; g.fillRect(0, 0, w, h);
}
function moonMap(g, w, h) {   // the moon dial in the clock's arch: a night sky, stars and a golden moon
  const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#0c1636'); sky.addColorStop(1, '#1e2c5a');
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = '#f0d890';
  for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.5, 1 + rnd() * 2, 0, 7); g.fill(); }
  const m = g.createRadialGradient(w * 0.38, h * 0.26, 4, w * 0.4, h * 0.28, 40); m.addColorStop(0, '#fff2c0'); m.addColorStop(1, '#d8a840');
  g.fillStyle = m; g.beginPath(); g.arc(w * 0.4, h * 0.28, 38, 0, 7); g.fill();
}
function globeMap(g, w, h) {   // an old map: sea and a few lands
  g.fillStyle = '#c8b484'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5a7a7a'; g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.9;
  for (let i = 0; i < 9; i++) {
    g.fillStyle = i % 2 ? '#c8b07a' : '#b89c64';
    const cx = rnd() * w, cy = h * (0.2 + rnd() * 0.6);
    g.beginPath();
    for (let a = 0; a <= 20; a++) { const t = a / 20 * Math.PI * 2, r = 20 + rnd() * 34; g.lineTo(cx + Math.cos(t) * r * 1.6, cy + Math.sin(t) * r); }
    g.fill();
  }
  g.globalAlpha = 0.25; g.strokeStyle = '#3a2a1a';
  for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  g.globalAlpha = 1;
}

// ---------- Each theme's own materials (made once each) ----------
const made = new Map();
function once(key, make) { if (!made.has(key)) made.set(key, make()); return made.get(key); }

function motifDamask(g, x, y, s) {   // a damask medallion: a tall leaf shape with curling sides and a little crown
  g.beginPath();
  g.moveTo(x, y - s);
  g.bezierCurveTo(x + s * 0.55, y - s * 0.55, x + s * 0.55, y + s * 0.35, x, y + s);
  g.bezierCurveTo(x - s * 0.55, y + s * 0.35, x - s * 0.55, y - s * 0.55, x, y - s);
  g.fill();
  for (const k of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + k * s * 0.2, y - s * 0.1);
    g.bezierCurveTo(x + k * s * 0.9, y - s * 0.6, x + k * s * 1.05, y + s * 0.2, x + k * s * 0.6, y + s * 0.45);
    g.bezierCurveTo(x + k * s * 0.85, y + s * 0.05, x + k * s * 0.6, y - s * 0.25, x + k * s * 0.2, y + s * 0.1);
    g.fill();
    g.beginPath(); g.arc(x + k * s * 0.62, y + s * 0.52, s * 0.08, 0, Math.PI * 2); g.fill();
  }
  g.beginPath(); g.arc(x, y - s * 1.12, s * 0.1, 0, Math.PI * 2); g.fill();
}
function motifFleur(g, x, y, s) {
  g.beginPath(); g.ellipse(x, y - s * 0.3, s * 0.22, s * 0.5, 0, 0, Math.PI * 2); g.fill();
  for (const k of [-1, 1]) { g.beginPath(); g.ellipse(x + k * s * 0.42, y + s * 0.05, s * 0.18, s * 0.38, k * 0.7, 0, Math.PI * 2); g.fill(); }
  g.fillRect(x - s * 0.5, y + s * 0.3, s, s * 0.12);
}
export function paperMat(theme) {
  return once('paper:' + theme.name, () => {
    if (theme.pat === 'damask-red') {
      return { mat: new THREE.MeshStandardMaterial({ map: evenPic('damask_red.jpg'), color: 0xd8c8c8, roughness: 0.8 }), tile: 1.5 };
    }
    const [base, accent] = theme.wall;
    const t = drawTex(512, 512, (g, w, h) => {
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      grain(g, w, h, 0.05, 9000);
      g.fillStyle = accent;
      if (theme.pat === 'stripe') {
        for (let x = 0; x < w; x += 128) {
          g.globalAlpha = 1; g.fillStyle = css(shade(base, 0.07)); g.fillRect(x, 0, 64, h);
          g.globalAlpha = 0.55; g.fillStyle = accent; g.fillRect(x + 64, 0, 3, h); g.fillRect(x + 125, 0, 3, h);
        }
      } else if (theme.pat === 'damask') {
        g.globalAlpha = 0.3;
        for (const [x, y] of [[128, 128], [384, 384], [384, -128], [128, 640], [-128, 384], [640, 384]]) motifDamask(g, x, y, 80);
        g.globalAlpha = 0.18;
        for (const [x, y] of [[384, 128], [128, 384], [-128, 128], [640, 128], [128, -128], [384, 640]]) motifFleur(g, x, y, 28);
      } else if (theme.pat === 'fleur') {
        g.globalAlpha = 0.38;
        for (let y = 0; y < h + 64; y += 128) for (let x = (y / 128) % 2 ? 64 : 0; x < w + 64; x += 128) motifFleur(g, x, y, 22);
      } else {   // plain: a soft mottle, like a painted plaster
        for (let i = 0; i < 40; i++) {
          const r = 80 + rnd() * 120, x = rnd() * w, y = rnd() * h;
          const grd = g.createRadialGradient(x, y, 0, x, y, r);
          const c = shade(base, rnd() < 0.5 ? 0.04 : -0.05);
          grd.addColorStop(0, `rgba(${c.r * 255 | 0},${c.g * 255 | 0},${c.b * 255 | 0},0.12)`); grd.addColorStop(1, 'rgba(0,0,0,0)');
          g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }
      g.globalAlpha = 1;
    });
    return { mat: new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 }), tile: 0.9 };
  });
}
export function woodMat(hex) {   // the woodwork: light colors are painted, dark ones are polished wood
  return once('wood:' + hex, () => {
    const c = new THREE.Color(hex), lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    if (lum > 0.45) return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.45, clearcoat: 0.3, envMap: ENV, envMapIntensity: 0.3 });
    const dark = lum < 0.14;
    return grained(new THREE.MeshPhysicalMaterial({ map: pic(dark ? 'wood_black.jpg' : 'mahogany_straight.jpg'), color: dark ? c.clone().lerp(new THREE.Color(1, 1, 1), 0.75) : c.clone().lerp(new THREE.Color(1, 1, 1), 0.5),
      roughness: 0.45, clearcoat: 0.6, clearcoatRoughness: 0.2, envMap: ENV, envMapIntensity: 0.4 }));
  });
}
function grained(m) { m.userData.grain = true; return m; }
export function furnMat(hex) {   // the furniture's wood: never the same wood as the paneling behind it
  return once('furn:' + hex, () => {
    const c = new THREE.Color(hex), lum = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
    if (lum > 0.45) return new THREE.MeshPhysicalMaterial({ color: c.clone().multiplyScalar(0.97), roughness: 0.38, clearcoat: 0.5, envMap: ENV, envMapIntensity: 0.35 });
    return grained(new THREE.MeshPhysicalMaterial({ map: pic('mahogany_straight.jpg'), color: new THREE.Color('#c09080').lerp(c, 0.25),
      roughness: 0.32, clearcoat: 0.9, clearcoatRoughness: 0.1, envMap: ENV, envMapIntensity: 0.55 }));
  });
}
export function floorMat(theme) {
  return once('floor:' + theme.name + theme.floor, () => {
    const f = theme.floor;
    if (f === 'wood') return { mat: new THREE.MeshPhysicalMaterial({ map: pic('mahogany_straight.jpg'), color: 0x9a7666, roughness: 0.4, clearcoat: 0.8, clearcoatRoughness: 0.12, envMap: ENV, envMapIntensity: 0.55 }), tile: 2.4 };
    if (f === 'darkwood') return { mat: new THREE.MeshPhysicalMaterial({ map: pic('wood_black.jpg'), color: 0xc8beb4, roughness: 0.38, clearcoat: 0.9, clearcoatRoughness: 0.1, envMap: ENV, envMapIntensity: 0.55 }), tile: 2 };
    if (f === 'marble') return { mat: new THREE.MeshPhysicalMaterial({ map: pic('marble_white_gold.jpg'), color: 0xe8e4dc, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.05, envMap: ENV, envMapIntensity: 0.6 }), tile: 2.2 };
    if (f === 'tile') return { mat: new THREE.MeshPhysicalMaterial({ map: drawTex(512, 512, (g, w, h) => {   // stone tiles, cream and warm grey
      g.fillStyle = '#5a5048'; g.fillRect(0, 0, w, h);
      const n = 4, s = w / n;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const c = shade('#d4c6aa', (rnd() - 0.5) * 0.18);
        g.fillStyle = css(c); g.fillRect(x * s + 3, y * s + 3, s - 6, s - 6);
        g.globalAlpha = 0.25;
        for (let i = 0; i < 6; i++) { g.fillStyle = rnd() < 0.5 ? '#a89a80' : '#efe6d4'; g.beginPath(); g.arc(x * s + rnd() * s, y * s + rnd() * s, 4 + rnd() * 16, 0, 7); g.fill(); }
        g.globalAlpha = 1;
      }
      grain(g, w, h, 0.08, 6000);
    }), roughness: 0.5, clearcoat: 0.4, envMap: ENV, envMapIntensity: 0.3 }), tile: 2 };
    if (f === 'carpet') return { mat: new THREE.MeshStandardMaterial({ map: drawTex(256, 256, (g, w, h) => {
      g.fillStyle = theme.carpet; g.fillRect(0, 0, w, h); grain(g, w, h, 0.12, 14000);
    }), roughness: 0.97 }), tile: 0.8 };
    // the checkered marble (foyer and stair hall): white and black squares of the marble, thin gold lines between
    const c = document.createElement('canvas'); c.width = c.height = 1024;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
    addWait(picImage('marble_white_gold.jpg').then(im => {
      const g = c.getContext('2d');
      for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
        if (im) g.drawImage(im, (x * 700 + y * 300) % 1024, (y * 600 + x * 200) % 1024, 1024, 1024, x * 512, y * 512, 512, 512);
        else { g.fillStyle = '#eee'; g.fillRect(x * 512, y * 512, 512, 512); }
        if ((x + y) % 2) {
          g.globalCompositeOperation = 'multiply'; g.fillStyle = '#2a2624'; g.fillRect(x * 512, y * 512, 512, 512);
          g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(8,6,6,0.55)'; g.fillRect(x * 512, y * 512, 512, 512);
        }
      }
      g.strokeStyle = '#b8913e'; g.lineWidth = 4;
      for (let k = 0; k <= 1024; k += 512) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 1024); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(1024, k); g.stroke(); }
      t.needsUpdate = true;
    }));
    return { mat: new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.04, envMap: ENV, envMapIntensity: 0.7 }), tile: 2.2 };
  });
}
export function ceilingMat(theme) {
  return once('ceil:' + theme.name, () => {
    const dark = new THREE.Color(theme.wall[0]), lum = dark.r * 0.3 + dark.g * 0.59 + dark.b * 0.11;
    const base = lum > 0.5 ? '#f0e8d6' : css(new THREE.Color('#e8dcc4').lerp(dark, 0.25));
    return { mat: new THREE.MeshStandardMaterial({ map: drawTex(256, 256, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); grain(g, w, h, 0.05, 5000); }), roughness: 0.9 }), tile: 2 };
  });
}
export function rugMat(theme) {
  return once('rug:' + theme.name, () => {
    const [field, border] = theme.rug;
    return new THREE.MeshStandardMaterial({ roughness: 0.96, map: drawTex(512, 512, (g, w, h) => {
      g.fillStyle = border; g.fillRect(0, 0, w, h);
      g.fillStyle = field; g.fillRect(34, 34, w - 68, h - 68);
      g.strokeStyle = border; g.lineWidth = 3; g.strokeRect(48, 48, w - 96, h - 96);
      g.fillStyle = css(shade(field, -0.35)); g.fillRect(10, 10, w - 20, 10); g.fillRect(10, h - 20, w - 20, 10); g.fillRect(10, 10, 10, h - 20); g.fillRect(w - 20, 10, 10, h - 20);
      g.fillStyle = border; g.globalAlpha = 0.75;
      g.beginPath(); g.moveTo(w / 2, h / 2 - 120); g.lineTo(w / 2 + 90, h / 2); g.lineTo(w / 2, h / 2 + 120); g.lineTo(w / 2 - 90, h / 2); g.closePath(); g.fill();
      g.fillStyle = field; g.beginPath(); g.moveTo(w / 2, h / 2 - 80); g.lineTo(w / 2 + 58, h / 2); g.lineTo(w / 2, h / 2 + 80); g.lineTo(w / 2 - 58, h / 2); g.closePath(); g.fill();
      g.fillStyle = border;
      for (const [x, y] of [[90, 90], [w - 90, 90], [90, h - 90], [w - 90, h - 90]]) { g.beginPath(); g.arc(x, y, 18, 0, 7); g.fill(); }
      g.globalAlpha = 0.35;
      for (let y = 70; y < h - 60; y += 36) for (let x = 70 + (y / 36 % 2) * 18; x < w - 60; x += 36) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
      g.globalAlpha = 1;
      grain(g, w, h, 0.1, 12000);
    }) });
  });
}
const paintings = [];
export function paintingMat(i) {   // six dark old landscapes, drawn once
  if (!paintings.length) {
    const skies = [['#0e1424', '#3a4a6a', '#c8b080'], ['#1a1018', '#6a3a2a', '#e8a860'], ['#0c1a16', '#2a4a3a', '#a8c0a0'],
                   ['#14141e', '#4a3a5a', '#d0b8e0'], ['#201410', '#7a4a20', '#f0c070'], ['#0a1018', '#24405a', '#90b0c8']];
    for (const [top, mid, glow] of skies) {
      paintings.push(new THREE.MeshStandardMaterial({ roughness: 0.6, map: drawTex(512, 384, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, top); grd.addColorStop(0.62, mid); grd.addColorStop(1, top);
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        const mx = w * (0.2 + rnd() * 0.6), my = h * (0.2 + rnd() * 0.2);
        const mg = g.createRadialGradient(mx, my, 0, mx, my, 90); mg.addColorStop(0, glow); mg.addColorStop(0.15, glow); mg.addColorStop(0.16, 'rgba(255,255,255,0.15)'); mg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = mg; g.fillRect(0, 0, w, h);
        for (let layer = 0; layer < 3; layer++) {   // hills, darker as they come forward
          g.fillStyle = css(shade(top, -0.2 - layer * 0.25).lerp(new THREE.Color(mid), 0.3 - layer * 0.1));
          g.beginPath(); g.moveTo(0, h);
          const base = h * (0.55 + layer * 0.12), ph = rnd() * 6;
          for (let x = 0; x <= w; x += 8) g.lineTo(x, base - Math.sin(x / (60 + layer * 30) + ph) * (18 - layer * 4) - Math.sin(x / 23 + ph * 2) * 5);
          g.lineTo(w, h); g.fill();
        }
        grain(g, w, h, 0.12, 9000);
        const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.6)');
        g.fillStyle = v; g.fillRect(0, 0, w, h);
      }) }));
    }
  }
  return paintings[i % paintings.length];
}
export function velvetMat(hex) {
  return once('velvet:' + hex, () => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: shade(hex, 0.4) }));
}

// ---------- Candle flames: every one goes in this list; the house draws them as one set of glowing points ----------
export const flames = [];
export function flame(x, y, z, s = 1) { flames.push([x, y, z, s]); }
// >>>>> END OF FILE: Haven/rooms/mansion/kit.js <<<<<
