// =====================================================================================================================
// >>>>> START OF FILE: Haven/games/shooter/asteroids.js <<<<<
// Star Shooter's asteroids (Nate, Dec 14): classic splitting rocks you can shoot. A big one breaks into two medium,
// a medium into two small, a small crumbles to dust. Each one tumbles on its own; they kill you on contact (your
// shield takes the first one).
//   The look  (Nate, Dec 14: not polygons) smooth, rounded, lumpy stone: a finely made ball pushed in and out by
//             layered noise, with a few craters (a bowl with a raised rim), darker down in the hollows and craters,
//             lighter on the ridges, a faint violet cast, and a fine grain over the surface drawn in the shader so it
//             holds up close. Amethyst crystal shards grow out of the bigger ones (the same crystal as the enemies).
//   ROCK_TYPES   each size's hit points, hit radius, score, what it splits into, its steady drifting speed
//   makeRocks({ envMap })  the shared stone and crystal; rocks.make(type) gives a model: { group, spin(dt, t), r }
// =====================================================================================================================
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { crystalMaterial } from '../../shared/crystal.js';

export const ROCK_TYPES = {
  // (drift: each size's steady speed, m/s: Nate, Dec 14: big ones slow, the small ones quicker)
  rockL: { hp: 160, r: 1.05, score: 30, color: 'dust', big: 1.6, rock: true, split: 'rockM', drift: 1.6 },
  rockM: { hp: 60,  r: 0.62, score: 20, color: 'dust', big: 1.1, rock: true, split: 'rockS', drift: 2.3 },
  rockS: { hp: 20,  r: 0.34, score: 10, color: 'dust', big: 0.7, rock: true, drift: 3.0 }
};

// smooth 3D value noise and layers of it (for the lumps)
function hash(x, y, z) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
  const L = (a, b, t) => a + (b - a) * t, h = (a, b, c) => hash(ix + a, iy + b, iz + c);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v), L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
function fbm(x, y, z) { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * (vnoise(x, y, z) - 0.5); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; }

// the fine grain, drawn in the shader: it tilts the surface by a noise field, so the stone looks pitted and rough
const GRAIN = `
  varying vec3 vRockPos, vAX, vAY, vAZ;
  float rh(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float rn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(rh(i), rh(i + vec3(1, 0, 0)), f.x), mix(rh(i + vec3(0, 1, 0)), rh(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(rh(i + vec3(0, 0, 1)), rh(i + vec3(1, 0, 1)), f.x), mix(rh(i + vec3(0, 1, 1)), rh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float grain(vec3 p) { return rn(p * 7.0) * 0.55 + rn(p * 17.0) * 0.3 + rn(p * 39.0) * 0.15; }
`;

export function makeRocks({ envMap = null } = {}) {
  const stone = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.82, metalness: 0.0, clearcoat: 0.15, clearcoatRoughness: 0.6,
    envMap, envMapIntensity: 0.45 });
  stone.onBeforeCompile = sh => {
    // (the rock's own three directions, seen from the camera, so the grain's tilt can be turned to match the surface)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRockPos, vAX, vAY, vAZ;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRockPos = position; vAX = normalMatrix * vec3(1, 0, 0); vAY = normalMatrix * vec3(0, 1, 0); vAZ = normalMatrix * vec3(0, 0, 1);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GRAIN)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {   // (the grain: the slope of the noise field tips the surface a little; the deepest pits go a touch darker)
          float e = 0.012, g0 = grain(vRockPos);
          vec3 gr = vec3(grain(vRockPos + vec3(e, 0, 0)) - g0, grain(vRockPos + vec3(0, e, 0)) - g0, grain(vRockPos + vec3(0, 0, e)) - g0) / e;
          vec3 gv = normalize(gr.x * vAX + gr.y * vAY + gr.z * vAZ + 1e-5);
          normal = normalize(normal - (gv - dot(gv, normal) * normal) * 0.32 * length(gr) / (length(gr) + 3.0));
          diffuseColor.rgb *= 0.82 + 0.36 * g0;
        }`);
  };
  const crystal = crystalMaterial({ look: 'amethyst', base: { color: 0x0d0418, clearcoat: 1, envMapIntensity: 0.9 }, all: true, envMap, scale: 2.4 });
  const shard = new THREE.OctahedronGeometry(1, 0);
  // eight rock shapes, made once and shared (each rock picks one, then gets its own stretch and turn)
  const shapes = [];
  const base = new THREE.Color(0x6e6476), deep = new THREE.Color(0x221b29), ridge = new THREE.Color(0xa69cae), tint = new THREE.Color(0x6c4c8c);
  for (let i = 0; i < 8; i++) {
    let g = new THREE.IcosahedronGeometry(1, 4);
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    g = mergeVertices(g);   // (one point per corner, so pushing points in and out keeps the surface whole and smooth)
    const p = g.attributes.position, v = new THREE.Vector3(), o = [Math.random() * 50, Math.random() * 50, Math.random() * 50];
    const craters = Array.from({ length: 3 + ((Math.random() * 4) | 0) }, () => ({ c: new THREE.Vector3().randomDirection(), r: 0.25 + Math.random() * 0.35, d: 0.1 + Math.random() * 0.1 }));
    const cols = new Float32Array(p.count * 3), col = new THREE.Color();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k).normalize();
      let h = 0.75 * fbm(v.x * 0.75 + o[2], v.y * 0.75 + o[0], v.z * 0.75 + o[1])     // (the overall lopsided shape)
            + 0.42 * fbm(v.x * 1.6 + o[0], v.y * 1.6 + o[1], v.z * 1.6 + o[2])        // (big lumps)
            + 0.14 * fbm(v.x * 4.0 + o[1], v.y * 4.0 + o[2], v.z * 4.0 + o[0]);       // (smaller knobs)
      let cav = 0;
      for (const C of craters) {   // (a bowl, and a low rim round it)
        const t = v.distanceTo(C.c) / C.r;
        if (t < 1) { const bowl = (1 - t * t); h -= C.d * bowl; cav += bowl; }
        else if (t < 1.4) h += C.d * 0.35 * Math.sin((t - 1) / 0.4 * Math.PI);
      }
      v.multiplyScalar(1 + h); p.setXYZ(k, v.x, v.y, v.z);
      // (color: darker in the hollows and craters, lighter on the ridges, a faint violet cast here and there)
      const lift = THREE.MathUtils.clamp(h * 2.2 + 0.5, 0, 1);
      col.copy(deep).lerp(base, lift).lerp(ridge, Math.max(0, lift - 0.6) * 1.4);
      col.lerp(deep, Math.min(1, cav) * 0.5);
      col.lerp(tint, Math.max(0, fbm(v.x * 2 + o[2], v.y * 2, v.z * 2) * 1.6));
      cols[k * 3] = col.r; cols[k * 3 + 1] = col.g; cols[k * 3 + 2] = col.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.computeVertexNormals();
    shapes.push(g);
  }
  return {
    make(type) {
      const T = ROCK_TYPES[type], group = new THREE.Group(), body = new THREE.Group();
      group.add(body);
      const s = T.r * 0.92;
      const rock = new THREE.Mesh(shapes[(Math.random() * shapes.length) | 0], stone);
      const long = 1.05 + Math.random() * 0.35;   // (stretched out one way, like a real one)
      rock.scale.set(s * long, s * (0.78 + Math.random() * 0.15), s * (0.88 + Math.random() * 0.15) / Math.sqrt(long));
      body.add(rock);
      // crystal shards growing out of it (two or three on the big ones, one or two on the medium, none on the small)
      const n = type === 'rockL' ? 2 + ((Math.random() * 2) | 0) : type === 'rockM' ? 1 + ((Math.random() * 2) | 0) : 0;
      for (let i = 0; i < n; i++) {
        const dir = new THREE.Vector3().randomDirection();
        const c = new THREE.Mesh(shard, crystal), len = s * (0.4 + Math.random() * 0.25);
        c.scale.set(s * 0.14, len, s * 0.14);
        c.position.copy(dir).multiplyScalar(s * 0.95);
        c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        body.add(c);
      }
      body.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      const spinAxis = new THREE.Vector3().randomDirection();
      const spinSpeed = (0.4 + Math.random() * 0.9) / Math.sqrt(T.r);   // (small ones tumble faster)
      return { group, r: T.r, spin(dt) { body.rotateOnAxis(spinAxis, spinSpeed * dt); } };
    },
    dispose() { for (const g of shapes) g.dispose(); shard.dispose(); stone.dispose(); crystal.dispose(); }
  };
}
// >>>>> END OF FILE: Haven/games/shooter/asteroids.js <<<<<
