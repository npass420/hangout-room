// =====================================================================================================================
// >>>>> START OF FILE: Studio/rooms/mansion/house.js (file 2 of 5, 360 lines) <<<<<
// Builds the Mansion (the Dec 13 rebuild) from layout.js: big plain rooms, nice and solid, ready for puzzles.
//   Floors:     white marble with gold veins (textures/mansion_floor_marble.jpg), laid as 3 m tiles with thin dark
//               seams; every tile turned and flipped its own way, so the picture never reads as repeating.
//   Walls:      white marble with grey veins (mansion_wall_marble.jpg), 3 m panels the same way.
//   Trim:       black marble with gold veins (mansion_trim_black.jpg): the baseboards, the door casings and the cove
//               ledge near the top of every wall.
//   Light:      no chandeliers: a warm strip hidden on top of the cove ledge washes the top of the walls and the
//               ceiling's edge. The few real lights in the house (6 on a computer, 3 on a phone) follow you, lighting
//               the rooms nearest you.
//   Doors:      wood double doors (mansion_door_wood.jpg) with gold handles, in every wall between two rooms. They
//               swing open, away from you, as anyone walks up, and close behind (none lock yet).
// buildHouse({ envMap, phone, skin }) gives back:
//   { group, solids, doors, rooms, portalSpot, tick(dt, t, people), roomAt(x, z), isFloor(mesh), reveal, ready }
//   setDim(id, on): while you're in a room set dim, the soft fill light and the following lights dim right down (the
//   Star Room, while its galaxy is up: lights shine through walls, so they have to go down, not just stay out).
//   solids: boxes you can't walk through, { x0, x1, z0, z1, y0, y1, on } (on: false while a door is open);
//   people: [{ x, y, z }] (you first), for the doors and the lights; ready: a promise, every picture loaded.
//   skin (optional): a room whose own surfaces (its side of every wall, the trim, floor, ceiling, cove glow, and the
//   leaves of its doors) are drawn only inside a circle: reveal { center (x, z), radius }. A radius below 0 hides them
//   all (the Star Room's galaxy is drawn there instead); a growing radius sweeps the marble back in; huge shows all.
// =====================================================================================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAN, CELL, WALL, DOOR_W, DOOR_H } from './layout.js';

const W2 = WALL / 2, H = CELL / 2, DW = DOOR_W / 2, PI = Math.PI;
const TILE = 3;            // floor tiles and wall panels, meters
const SEAM = 0.006;        // half the gap between two tiles
const BASE = 0.32;         // baseboard height
const COVE = 1.0;          // the cove ledge sits this far below the ceiling
const CASING = 0.32;       // the door casing's width

// ---------- Pictures ----------
const loader = new THREE.TextureLoader();
const waits = [];
function pic(file) {
  let done;
  waits.push(new Promise(r => { done = r; }));
  const t = loader.load(new URL('./textures/' + file, import.meta.url).href, () => done(), undefined, () => done());
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function glowStrip() {   // a soft wash: bright along one edge, fading to nothing
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const g = c.getContext('2d'), grd = g.createLinearGradient(0, 128, 0, 0);
  grd.addColorStop(0, 'rgba(255,236,200,1)'); grd.addColorStop(0.25, 'rgba(255,226,180,0.45)'); grd.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- The batcher: everything of one material welded into one mesh, so the whole house draws fast ----------
class Batch {
  constructor() { this.lists = new Map(); }
  add(geo, mat, m) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (m) g.applyMatrix4(m);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!this.lists.has(mat)) this.lists.set(mat, []);
    this.lists.get(mat).push(g);
  }
  build(parent) {
    const out = [];
    for (const [mat, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list), mat);
      mesh.matrixAutoUpdate = false;
      parent.add(mesh);
      out.push(mesh);
    }
    this.lists.clear();
    return out;
  }
}

// ---------- Shapes ----------
const at = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
function wallFrame(x, z, nx, nz) {   // local x runs along the wall, y up, z out of the wall (toward the room)
  const n = new THREE.Vector3(nx, 0, nz), ax = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), n);
  return new THREE.Matrix4().makeBasis(ax, new THREE.Vector3(0, 1, 0), n).setPosition(x, 0, z);
}
const FLOOR = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0));
function ceilingFrame(h) { return new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, -1, 0)).setPosition(0, h, 0); }
// A flat rectangle in a frame's own x/y (facing its +z), u0..u1 by v0..v1, lifted `out` off the surface. uv(u, v) says
// where each corner lands in the picture.
function quad(u0, u1, v0, v1, out, uv) {
  const g = new THREE.BufferGeometry();
  const P = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap(([u, v]) => [u, v, out]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(P.flatMap(() => [0, 0, 1]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap(([u, v]) => uv(u, v)), 2));
  return g;
}
function box(w, h, d, tile = 1.5) {   // a box whose picture repeats every `tile` meters, so nothing stretches
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * dims[f][0] / tile + f * 0.37, uv.getY(i) * dims[f][1] / tile + f * 0.21); }
  return g;
}
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
function orient(s, t, o) {   // one of the eight ways a square picture can lie: turned 0/90/180/270, flipped or not
  if (o & 4) s = 1 - s;
  for (let k = 0; k < (o & 3); k++) [s, t] = [t, 1 - s];
  return [s, t];
}
// Lay tiles over a rectangle (a frame's u0..u1 by v0..v1), seams on a TILE grid starting at (gu, gv), each tile its own
// way round; `cut` (optional) is a rectangle left empty (a doorway).
function tiles(B, mat, F, u0, u1, v0, v1, gu, gv, out, cut) {
  const i0 = Math.floor((u0 - gu) / TILE + 1e-6), i1 = Math.ceil((u1 - gu) / TILE - 1e-6);
  const j0 = Math.floor((v0 - gv) / TILE + 1e-6), j1 = Math.ceil((v1 - gv) / TILE - 1e-6);
  for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) {
    const fu0 = gu + i * TILE, fv0 = gv + j * TILE, o = Math.floor(rnd() * 8);
    const a0 = Math.max(u0, fu0), a1 = Math.min(u1, fu0 + TILE), b0 = Math.max(v0, fv0), b1 = Math.min(v1, fv0 + TILE);
    if (a1 - a0 < 0.01 || b1 - b0 < 0.01) continue;
    let pieces = [[a0, a1, b0, b1]];
    if (cut) {   // (cut the doorway out: whatever's left of the tile left of it, right of it and above it)
      const [c0, c1, d0, d1] = cut;
      if (a0 < c1 && a1 > c0 && b0 < d1 && b1 > d0) {
        pieces = [];
        if (a0 < c0) pieces.push([a0, c0, b0, b1]);
        if (a1 > c1) pieces.push([c1, a1, b0, b1]);
        const m0 = Math.max(a0, c0), m1 = Math.min(a1, c1);
        if (b1 > d1 && m1 > m0) pieces.push([m0, m1, Math.max(b0, d1), b1]);
        if (b0 < d0 && m1 > m0) pieces.push([m0, m1, b0, Math.min(b1, d0)]);
      }
    }
    for (const [p0, p1, q0, q1] of pieces) {
      if (p1 - p0 < 0.01 || q1 - q0 < 0.01) continue;
      const s0 = p0 + (p0 <= fu0 + 1e-6 ? SEAM : 0), s1 = p1 - (p1 >= fu0 + TILE - 1e-6 ? SEAM : 0);
      const t0 = q0 + (q0 <= fv0 + 1e-6 ? SEAM : 0), t1 = q1 - (q1 >= fv0 + TILE - 1e-6 ? SEAM : 0);
      B.add(quad(s0, s1, t0, t1, out, (u, v) => orient((u - fu0) / TILE, (v - fv0) / TILE, o)), mat, F);
    }
  }
}

// A copy of a material drawn only inside the reveal circle (for the skin room's own surfaces)
function revealed(mat, R) {
  const m = mat.clone();
  m.onBeforeCompile = sh => {
    sh.uniforms.uRevC = R.center; sh.uniforms.uRevR = R.radius;
    sh.vertexShader = 'varying vec2 vRevW;\n' + sh.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n  vRevW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = 'uniform vec2 uRevC;\nuniform float uRevR;\nvarying vec2 vRevW;\n' + sh.fragmentShader.replace('void main() {',
      'void main() {\n  if (distance(vRevW, uRevC) > uRevR) discard;');
  };
  m.customProgramCacheKey = () => 'revealed';
  return m;
}

export function buildHouse({ envMap, phone, skin = -1 }) {
  const dim = new Set();
  const group = new THREE.Group();
  const B = new Batch(), BS = new Batch();   // (BS: the skin room's own surfaces)
  const reveal = { center: { value: new THREE.Vector2() }, radius: { value: 1e5 } };
  const solids = [];
  const solid = (x0, x1, z0, z1, y0, y1) => { const s = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, on: true }; solids.push(s); return s; };
  const { rooms, segs } = PLAN;
  const B0 = B;

  // ---------- Materials ----------
  const M = {
    floor: new THREE.MeshPhysicalMaterial({ map: pic('mansion_floor_marble.jpg'), roughness: 0.16, clearcoat: 0.7, clearcoatRoughness: 0.08, envMap, envMapIntensity: 0.55 }),
    wall: new THREE.MeshStandardMaterial({ map: pic('mansion_wall_marble.jpg'), roughness: 0.3, envMap, envMapIntensity: 0.3 }),
    trim: new THREE.MeshPhysicalMaterial({ map: pic('mansion_trim_black.jpg'), roughness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.06, envMap, envMapIntensity: 0.8 }),
    door: new THREE.MeshPhysicalMaterial({ map: pic('mansion_door_wood.jpg'), roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.15, envMap, envMapIntensity: 0.45 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd9ae4a, metalness: 0.95, roughness: 0.22, envMap, envMapIntensity: 1.1 }),
    seam: new THREE.MeshStandardMaterial({ color: 0x3a3530, roughness: 0.85 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf3eee6, roughness: 0.9, envMap, envMapIntensity: 0.15 }),
    strip: new THREE.MeshBasicMaterial({ color: 0xfff0d6, toneMapped: false })
  };
  // (the seams' backing sits just behind the tiles: pushed back in the depth test too, so far away it can never show
  //  through them in patches)
  M.seam.polygonOffset = true; M.seam.polygonOffsetFactor = 4; M.seam.polygonOffsetUnits = 8;
  const wash = glowStrip();
  M.washWall = new THREE.MeshBasicMaterial({ map: wash, color: 0xffd9a8, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  M.washCeil = new THREE.MeshBasicMaterial({ map: wash, color: 0xffd9a8, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const M0 = M, MS = {};   // (the same materials, drawn only inside the reveal circle)
  for (const k of Object.keys(M)) MS[k] = revealed(M[k], reveal);

  // which room owns each square
  const owner = new Map();
  for (const rm of rooms) for (const [c, r] of rm.cells) owner.set(c + ',' + r, rm.id);
  function roomAt(x, z) {
    const c = Math.floor((x + PLAN.width / 2) / CELL), r = Math.floor((PLAN.depth / 2 - z) / CELL);
    const id = owner.get(c + ',' + r);
    return id === undefined ? -1 : id;
  }

  // ---------- Walls: every room's side of every wall ----------
  // (a wall's face runs to the corner, unless the same room's wall carries on straight past it: then it joins up)
  const sides = [];
  for (const s of segs) {
    const pairs = s.axis === 'z' ? [[s.a, -1, 0], [s.b, 1, 0]] : [[s.a, 0, -1], [s.b, 0, 1]];
    for (const [id, nx, nz] of pairs) if (id >= 0) sides.push({ s, id, nx, nz });
  }
  const sameSide = (x, z, axis, id, nx, nz) => sides.some(o => o.s.axis === axis && Math.abs(o.s.x - x) < 0.1 && Math.abs(o.s.z - z) < 0.1 && o.id === id && o.nx === nx && o.nz === nz);
  for (const f of sides) {
    const { s, id, nx, nz } = f, h = rooms[id].h;
    const B = id === skin ? BS : B0, M = id === skin ? MS : M0;
    const F = wallFrame(s.x, s.z, nx, nz);
    const ax = new THREE.Vector3().setFromMatrixColumn(F, 0);
    const carries = k => sameSide(s.x + ax.x * CELL * k, s.z + ax.z * CELL * k, s.axis, id, nx, nz);
    const lo = carries(-1) ? -H : -H + W2, hi = carries(1) ? H : H - W2;
    f.lo = lo; f.hi = hi; f.F = F;
    const cut = s.door ? [-DW, DW, 0, DOOR_H] : null;
    const back = s.door ? [[lo, -DW, BASE, h], [DW, hi, BASE, h], [-DW, DW, DOOR_H, h]] : [[lo, hi, BASE, h]];
    for (const [u0, u1, v0, v1] of back) B.add(quad(u0, u1, v0, v1, W2, () => [0, 0]), M.seam, F);   // (the backing the seams show, with the doorway left open)
    tiles(B, M.wall, F, lo, hi, BASE, h, -H, BASE, W2 + 0.012, cut);
    // the baseboard, either side of the door
    const spans = s.door ? [[lo, -DW - CASING], [DW + CASING, hi]] : [[lo, hi]];
    for (const [u0, u1] of spans) {
      B.add(box(u1 - u0, BASE, 0.05), M.trim, F.clone().multiply(at((u0 + u1) / 2, BASE / 2, W2 + 0.025)));
      B.add(box(u1 - u0, 0.03, 0.07), M.gold, F.clone().multiply(at((u0 + u1) / 2, BASE + 0.015, W2 + 0.035)));
    }
    // the cove ledge near the top: a black marble shelf with a lip, the light strip hidden on it, the glow it throws
    const cy = h - COVE;
    B.add(box(hi - lo, 0.16, 0.42), M.trim, F.clone().multiply(at((lo + hi) / 2, cy - 0.08, W2 + 0.21)));
    B.add(box(hi - lo, 0.14, 0.05), M.trim, F.clone().multiply(at((lo + hi) / 2, cy + 0.07, W2 + 0.4)));
    B.add(box(hi - lo, 0.025, 0.04), M.gold, F.clone().multiply(at((lo + hi) / 2, cy - 0.17, W2 + 0.4)));
    B.add(box(hi - lo, 0.04, 0.06), M.strip, F.clone().multiply(at((lo + hi) / 2, cy + 0.02, W2 + 0.08)));
    B.add(quad(lo, hi, cy, h, W2 + 0.02, (u, v) => [0.5, (v - cy) / COVE]), M.washWall, F);
  }

  // ---------- Doorways: casings, the opening's lining, and the doors themselves ----------
  const doors = [];
  const HINGE = DW - 0.045;   // (the hinges sit just inside the opening, so an open leaf clears the frame)
  const leafGeo = (() => {   // one leaf, hinged at x 0, reaching +x
    const LW = HINGE - 0.005, LH = DOOR_H - 0.02, wood = [], gold = [];
    const put = (list, g, x, y, z) => { g.translate(x, y, z); list.push(g.index ? g.toNonIndexed() : g); };
    put(wood, box(LW, LH, 0.08, LH), LW / 2, LH / 2, 0);
    for (const z of [-0.048, 0.048]) {
      put(wood, box(LW - 0.3, LH * 0.5, 0.02, LH), LW / 2, LH * 0.68, z);
      put(wood, box(LW - 0.3, LH * 0.25, 0.02, LH), LW / 2, LH * 0.22, z);
      put(gold, new THREE.BoxGeometry(0.04, 0.6, 0.03), LW - 0.12, 1.15, z * 1.3);
      put(gold, new THREE.BoxGeometry(LW - 0.24, 0.02, 0.012), LW / 2, LH * 0.43 + 0.02, z * 1.25);
    }
    const merge = list => mergeGeometries(list.map(g => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
    return { wood: merge(wood), gold: merge(gold) };
  })();
  for (const s of segs) {
    const hh = Math.max(s.a >= 0 ? rooms[s.a].h : 0, s.b >= 0 ? rooms[s.b].h : 0);
    const along = s.axis === 'x';
    const wbox = (a0, a1, w0, w1, y0, y1) => along ? solid(s.x + a0, s.x + a1, s.z + w0, s.z + w1, y0, y1) : solid(s.x + w0, s.x + w1, s.z + a0, s.z + a1, y0, y1);
    if (!s.door) { wbox(-H - W2, H + W2, -W2, W2, 0, hh); continue; }
    wbox(-H - W2, -DW, -W2, W2, 0, hh);
    wbox(DW, H + W2, -W2, W2, 0, hh);
    wbox(-DW, DW, -W2, W2, DOOR_H, hh);
    const nx = along ? 0 : 1, nz = along ? 1 : 0;
    const F = wallFrame(s.x, s.z, nx, nz);
    // the lining of the opening, and the casing on both faces
    for (const sx of [-1, 1]) B.add(box(0.04, DOOR_H, WALL), M.trim, F.clone().multiply(at(sx * (DW + 0.02), DOOR_H / 2, 0)));
    B.add(box(DOOR_W + 0.08, 0.04, WALL), M.trim, F.clone().multiply(at(0, DOOR_H + 0.02, 0)));
    B.add(box(DOOR_W, 0.02, WALL + 0.02, 1), M.trim, F.clone().multiply(at(0, 0.01, 0)));
    for (const side of [-1, 1]) {
      const FF = side > 0 ? F : F.clone().multiply(at(0, 0, 0, PI));
      const mine = (side > 0 ? s.b : s.a) === skin, BB = mine ? BS : B, MM = mine ? MS : M;   // (the casing on the skin room's face is its own)
      for (const sx of [-1, 1]) BB.add(box(CASING, DOOR_H, 0.08), MM.trim, FF.clone().multiply(at(sx * (DW + CASING / 2), DOOR_H / 2, W2 + 0.04)));
      BB.add(box(DOOR_W + CASING * 2 + 0.16, 0.42, 0.12), MM.trim, FF.clone().multiply(at(0, DOOR_H + 0.21, W2 + 0.06)));   // (the header, sitting right on the opening)
      BB.add(box(DOOR_W + CASING * 2 + 0.2, 0.03, 0.14), MM.gold, FF.clone().multiply(at(0, DOOR_H + 0.435, W2 + 0.07)));
    }
    // the two leaves
    const g = new THREE.Group();
    g.matrixAutoUpdate = false; g.matrix.copy(F);
    const hinges = [];
    for (const sx of [-1, 1]) {
      const hinge = new THREE.Group();
      hinge.position.set(sx * HINGE, 0, 0);
      const holder = new THREE.Group();
      holder.scale.x = -sx;   // (the left leaf reaches +x from its hinge, the right one -x)
      const skinned = s.a === skin || s.b === skin;   // (the skin room's doors swing into it: they go with its surfaces)
      holder.add(new THREE.Mesh(leafGeo.wood, skinned ? MS.door : M.door), new THREE.Mesh(leafGeo.gold, skinned ? MS.gold : M.gold));
      hinge.add(holder);
      g.add(hinge);
      hinges.push(hinge);
    }
    group.add(g);
    doors.push({ seg: s, x: s.x, z: s.z, nx, nz, hinges, k: 0, side: 1, locked: false, solid: wbox(-DW, DW, -0.08, 0.08, 0, DOOR_H) });
  }

  // ---------- Floors and ceilings ----------
  const anchors = [];   // where the real lights can go
  for (const rm of rooms) {
    const B = rm.id === skin ? BS : B0, M = rm.id === skin ? MS : M0;
    const x0 = rm.x0 + W2, x1 = rm.x1 - W2, z0 = rm.z0 + W2, z1 = rm.z1 - W2;
    B.add(quad(x0, x1, -z1, -z0, -0.006, () => [0, 0]), M.seam, FLOOR);
    tiles(B, M.floor, FLOOR, x0, x1, -z1, -z0, rm.cx - Math.ceil((rm.cx - x0) / TILE) * TILE, -rm.cz - Math.ceil((z1 - rm.cz) / TILE) * TILE, 0, null);
    const CF = ceilingFrame(rm.h);
    B.add(quad(x0, x1, z0, z1, 0, () => [0, 0]), M.ceiling, CF);
    // the ceiling's edge, lit by the cove
    const band = 2.2;
    for (const [a0, a1, b0, b1, dir] of [[x0, x1, z0, z0 + band, 'z0'], [x0, x1, z1 - band, z1, 'z1'], [x0, x0 + band, z0, z1, 'x0'], [x1 - band, x1, z0, z1, 'x1']]) {
      B.add(quad(a0, a1, b0, b1, 0.01, (u, v) => {
        const k = dir === 'z0' ? (v - z0) / band : dir === 'z1' ? (z1 - v) / band : dir === 'x0' ? (u - x0) / band : (x1 - u) / band;
        return [0.5, 1 - Math.min(1, k) * 0.999];
      }), M.washCeil, CF);
    }
    for (const [c, r] of rm.cells) anchors.push({ x: (c - 1.5) * CELL, y: rm.h - 2.5, z: (1 - r) * CELL, room: rm.id });
  }
  const meshes = [...B.build(group), ...BS.build(group)];
  for (const m of meshes) if (m.material === M.floor || m.material === MS.floor) m.userData.floor = true;

  // the way home: the middle of the entry hall's front wall
  const entry = rooms[PLAN.entry];
  const portalSpot = { x: entry.cx, y: 3.2, z: entry.z1 - W2 };

  // ---------- Light: a soft fill everywhere, and the few real lights following you ----------
  const FILL = 1.15, FILL_DIM = 0.16;
  const fill = new THREE.HemisphereLight(0xfff4e6, 0x4a4238, FILL);
  group.add(fill);
  const slots = [];
  const SLOTS = phone ? 3 : 6;
  for (let i = 0; i < SLOTS; i++) {
    const l = new THREE.PointLight(0xffecd0, 0, 36, 1.3);
    group.add(l);
    slots.push({ l, a: null, k: 0 });
  }

  // ---------- Each frame ----------
  function tick(dt, t, people, myRoom) {
    // the soft fill dims while you're in a dim room, so it stays dark in there
    fill.intensity += ((dim.has(myRoom) ? FILL_DIM : FILL) - fill.intensity) * Math.min(1, dt * 2.5);
    // doors: open as anyone comes near (away from whoever opened it), close once nobody's near
    for (const d of doors) {
      let near = null;
      if (!d.locked) for (const p of people) if (p.y < 3 && Math.hypot(p.x - d.x, p.z - d.z) < 2.6) { near = p; break; }
      if (near && d.k < 0.02) d.side = ((near.x - d.x) * d.nx + (near.z - d.z) * d.nz) > 0 ? -1 : 1;
      const want = near ? 1 : 0;
      d.k += Math.sign(want - d.k) * Math.min(Math.abs(want - d.k), dt * 1.5);
      const e = d.k * d.k * (3 - 2 * d.k), a = e * PI * 0.5;
      d.hinges[0].rotation.y = -d.side * a;
      d.hinges[1].rotation.y = d.side * a;
      d.solid.on = d.k < 0.25;
    }
    // the lights: the nearest few, each fading out before it moves on
    const me = people[0];
    const want = anchors.map(a => ({ a, d: Math.hypot(a.x - me.x, a.z - me.z) - (a.room === myRoom ? 20 : 0) }))
      .sort((p, q) => p.d - q.d).slice(0, SLOTS).map(p => p.a);
    for (const s of slots) {
      if (s.a && want.includes(s.a)) s.k = Math.min(1, s.k + dt * 2);
      else s.k = Math.max(0, s.k - dt * 2.5);
      if (s.k <= 0) {
        const free = want.find(a => !slots.some(o => o.a === a));
        s.a = free || null;
        if (s.a) s.l.position.set(s.a.x, s.a.y, s.a.z);
      }
      s.l.intensity = s.a ? 120 * s.k * (fill.intensity / FILL) : 0;   // (and dims with the fill in a dim room: lights shine through walls)
    }
  }

  return {
    group, solids, doors, rooms, portalSpot, tick, roomAt, reveal,
    setDim: (id, on) => { if (on) dim.add(id); else dim.delete(id); },
    isFloor: m => !!(m && m.userData.floor), ready: Promise.all(waits)
  };
}
// >>>>> END OF FILE: Studio/rooms/mansion/house.js (file 2 of 5, 360 lines) <<<<<