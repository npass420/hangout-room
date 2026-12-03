// =====================================================================================================================
// >>>>> START OF FILE: HangoutRoom/pieces/materials.js <<<<<
// The material library: every material the site's pieces are made of, shared by the gallery and the Workshop (whose
// material loader, key 3, lists them). Materials have no glow built in: glow is an effect a piece adds on top.
//   LIST        folders of material names (what the Workshop's loader shows)
//   make(name)  a new material by that name (its pictures fill in as they load)
// Pictures sit in pieces/textures (or with the room that already has them).
// The billiard room's materials are Nate's Kindroid tiles (walnut, pressed tin, mahogany burl, billiard cloth, black
// leather, brushed brass, maple, mother of pearl, straight mahogany, damask; logged in billiards-note.md). Ebony is
// still drawn in code. The lacquers are plain colors under a deep clear coat.
// =====================================================================================================================
import * as THREE from 'three';

export const LIST = {
  'Stone': ['White marble, gold veins', 'Black marble, gold veins', 'Porcelain, gold kintsugi'],
  'Metal': ['Gold, polished'],
  'Fabric': ['Velvet, black stardust'],
  'Billiards': ['Billiard cloth, red', 'Billiard cloth, green', 'Lacquer, piano black', 'Lacquer, red', 'Mahogany, polished', 'Mahogany burl', 'Brass, old', 'Leather, black', 'Mother of pearl', 'Maple, satin', 'Ebony',
    'Walnut planks', 'Damask, oxblood', 'Pressed tin, bronze']
};

const loader = new THREE.TextureLoader();
const cache = {};
function picture(file, color = true) {   // (each picture loaded once, shared by every material using it)
  if (!cache[file]) {
    const t = loader.load(new URL(file, import.meta.url).href);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;   // (if it repeats, it mirrors, so there's no seam)
    t.anisotropy = 8;
    cache[file] = t;
  }
  return cache[file];
}

// ---------- Pictures drawn in code (the billiard room's stand-ins), each drawn once and shared ----------
function drawn(key, w, h, draw, color = true) {
  if (!cache[key]) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    cache[key] = t;
  }
  return cache[key];
}
function seeded(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
// wood grain running along the picture (it repeats seamlessly both ways): base color, streak color, how busy
function grain(g, w, h, base, streak, busy, seed) {
  const r = seeded(seed), img = g.createImageData(w, h), d = img.data;
  const waves = Array.from({ length: 6 }, () => ({ k: 1 + Math.floor(r() * 3), a: r() * 6.28, amp: (0.5 + r()) * 0.012 }));
  const lines = Array.from({ length: busy }, () => ({ k: 3 + Math.floor(r() * 40), a: r() * 6.28, s: 0.3 + r() * 0.7 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = y / h;
    for (const wv of waves) v += Math.sin(x / w * 6.2832 * wv.k + wv.a) * wv.amp;
    let t = 0;
    for (const l of lines) t += Math.pow(0.5 + 0.5 * Math.sin(v * 6.2832 * l.k + l.a), 6) * l.s;
    t = Math.min(1, t / (busy * 0.18)) * 0.8 + ((x * 7 + y * 13) % 5) / 25;
    const i = (y * w + x) * 4;
    for (let c = 0; c < 3; c++) d[i + c] = base[c] + (streak[c] - base[c]) * t;
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
}
const WOOD = {
  ebony: () => drawn('ebony', 512, 128, (g, w, h) => grain(g, w, h, [26, 18, 15], [10, 7, 6], 20, 9))
};

export function make(name) {
  switch (name) {
    case 'White marble, gold veins':   // (your white Calacatta tile: polished stone, its gold veins real gold, softly luminous)
      return new THREE.MeshPhysicalMaterial({
        map: picture('textures/marble_white_gold.jpg'),
        roughnessMap: picture('textures/marble_white_gold_mr.jpg', false), roughness: 1,   // (green: how rough)
        metalnessMap: picture('textures/marble_white_gold_mr.jpg', false), metalness: 1,   // (blue: where the gold is)
        clearcoat: 0.6, clearcoatRoughness: 0.06,
        color: new THREE.Color(0.97, 0.99, 1.04),                                     // (a touch cool, so warm rooms don't turn it cream)
        emissive: 0xffffff, emissiveMap: picture('textures/marble_white_gold.jpg'), emissiveIntensity: 0.16   // (a soft glow of its own)
      });
    case 'Porcelain, gold kintsugi':   // (your porcelain tile: glossy ivory glaze, its cracks mended in raised real gold)
      return new THREE.MeshPhysicalMaterial({
        map: picture('textures/porcelain_kintsugi.jpg'),
        roughnessMap: picture('textures/porcelain_kintsugi_mr.jpg', false), roughness: 1,   // (green: how rough)
        metalnessMap: picture('textures/porcelain_kintsugi_mr.jpg', false), metalness: 1,   // (blue: where the gold is)
        bumpMap: picture('textures/porcelain_kintsugi_bump.jpg', false), bumpScale: 1.5,     // (the gold stands up a little)
        clearcoat: 1, clearcoatRoughness: 0.04,
        color: new THREE.Color(1.18, 1.15, 1.12),                                       // (lifted to a warm porcelain white)
        sheen: 0.25, sheenColor: new THREE.Color(0xfff1dc), sheenRoughness: 0.5,
        emissive: 0xd9a548, emissiveMap: picture('textures/porcelain_kintsugi_bump.jpg'), emissiveIntensity: 0.45   // (the gold veins keep a warm shine even facing dark)
      });
    case 'Black marble, gold veins':   // (the gallery's own marble)
      return new THREE.MeshPhysicalMaterial({
        map: picture('../studio/marble.jpg'), roughness: 0.25, clearcoat: 0.7, clearcoatRoughness: 0.06
      });
    case 'Velvet, black stardust': {   // (deep black crushed velvet: a soft violet sheen that rolls over its folds as you move, and only now and then a fine speck of stardust catching the light)
      const m = new THREE.MeshPhysicalMaterial({
        map: picture('textures/velvet_black_stardust.jpg'), color: new THREE.Color(0.42, 0.4, 0.46),   // (the picture dimmed: its specks gone quiet)
        bumpMap: picture('textures/velvet_black_stardust_bump.jpg', false), bumpScale: 0.5,
        roughness: 0.95, sheen: 1, sheenColor: new THREE.Color(0x5b4f7a), sheenRoughness: 0.55
      });
      m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', `#include <common>
            varying vec3 vWPos;
            float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
              return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y); }`)
          .replace('#include <opaque_fragment>', `#include <opaque_fragment>
            {
              float far = length(cameraPosition - vWPos);
              vec3 fn = abs(normalize(cross(dFdx(vWPos), dFdy(vWPos))));   // (which way this bit of cloth faces, so the pattern lies flat on it)
              vec2 pl = fn.y > max(fn.x, fn.z) ? vWPos.xz : (fn.x > fn.z ? vWPos.zy : vWPos.xy);
              // crushed velvet: the pile lies different ways in soft patches, some catching more light than others
              float crush = vnoise(pl * 16.0) * 0.6 + vnoise(pl * 41.0 + 3.1) * 0.4;
              gl_FragColor.rgb *= 0.7 + 0.6 * crush;
              // stardust: only a few fine specks, dark until one catches the light just right, then a brief glint
              vec2 g = pl * 700.0, id = floor(g);
              float h = hash2(id), h2 = hash2(id + 17.3);
              if (h > 0.94) {
                vec2 at = fract(g) - 0.5 - (vec2(h2, fract(h * 13.7)) - 0.5) * 0.5;
                float fleck = smoothstep(0.22, 0.0, length(at));
                vec3 tilt = normalize(vec3(h2 - 0.5, 1.3, fract(h * 7.1) - 0.5));
                float flash = pow(max(0.0, sin(dot(normalize(cameraPosition - vWPos), tilt) * 46.0 + h * 40.0)), 30.0);
                vec3 col = mix(vec3(0.8, 0.86, 1.0), vec3(1.0, 0.86, 0.6), step(0.62, h2));
                gl_FragColor.rgb += col * fleck * flash * 0.9 * smoothstep(2.5, 0.4, far);
              }
            }`);
      };
      m.customProgramCacheKey = () => 'velvet-stardust-2';
      return m;
    }
    case 'Billiard cloth, red':     // (the table's cloth: your green cloth tile's weave, dyed deep red; a soft nap)
    case 'Billiard cloth, green':   // (your green cloth tile)
      return new THREE.MeshPhysicalMaterial({ map: picture(name.endsWith('red') ? 'textures/cloth_red.jpg' : 'textures/cloth_green.jpg'),
        roughness: 0.92, sheen: 0.7, sheenRoughness: 0.6, sheenColor: new THREE.Color(name.endsWith('red') ? 0xb0303a : 0x3f9a68) });
    case 'Lacquer, piano black':   // (deep glossy black, sleek: the table's rails and body)
      return new THREE.MeshPhysicalMaterial({ color: 0x060606, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12 });   // (the lanterns' light spreads soft across it, not a blinding spot)
    case 'Lacquer, red':           // (deep glossy red: the table's accent line, the cue forearms)
      return new THREE.MeshPhysicalMaterial({ color: 0x780a12, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.12 });
    case 'Mahogany, polished':   // (your straight grain mahogany tile under a thick glossy lacquer: the wall paneling and baseboards; grain runs along u)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/mahogany_straight.jpg'), roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07 });
    case 'Maple, satin':   // (your pale maple tile: the cue shafts, a satin finish)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/maple.jpg'), roughness: 0.38, clearcoat: 0.4, clearcoatRoughness: 0.2 });
    case 'Ebony':   // (near black, a high polish)
      return new THREE.MeshPhysicalMaterial({ map: WOOD.ebony(), roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.05 });
    case 'Brass, old':   // (your brushed brass tile, its brush lines and all)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/brass_brushed.jpg'), color: new THREE.Color(1.25, 1.15, 1.0), metalness: 1, roughness: 0.3 });
    case 'Leather, black':   // (your black leather tile: pebbled, a low satin shine)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/leather_black.jpg'), bumpMap: picture('textures/leather_black_bump.jpg', false), bumpScale: 1.5,
        roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0x3a332e), sheenRoughness: 0.5 });
    case 'Mother of pearl':   // (your mother of pearl tile: rainbow nacre that shifts a little as you move)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/pearl.jpg'), roughness: 0.15, iridescence: 0.5, iridescenceIOR: 1.5,
        emissive: 0xffffff, emissiveMap: picture('textures/pearl.jpg'), emissiveIntensity: 0.25 });
    case 'Walnut planks': {   // (the floor: your walnut tile cut into long planks, each a different stretch of it, a little lighter or darker, fine dark seams; 1 picture = 2.4 m square; long planks, few joints)
      if (!cache.walnutPlanks) {
        const c = document.createElement('canvas'); c.width = c.height = 2048;
        const g = c.getContext('2d'); g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 2048, 2048);
        const t = new THREE.CanvasTexture(c);
        t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
        cache.walnutPlanks = t;
        const img = new Image();
        img.onload = () => {
          const r = seeded(21), rows = 10, ph = 2048 / rows, src = img.width, srcH = src * 0.4;   // (a plank is about a third of the tile across)
          for (let row = 0; row < rows; row++) {
            let x = -r() * 2048;
            while (x < 2048) {
              const len = 2048 * (0.9 + r() * 0.7), tone = 0.86 + r() * 0.22, sy = r() * (src - srcH), flip = r() < 0.5;
              for (const shift of [0, 2048]) {   // (drawn twice, so a plank running off the edge comes in on the other side)
                g.save(); g.beginPath(); g.rect(x - shift, row * ph, len, ph); g.clip();
                g.filter = `brightness(${tone})`;
                g.translate(x - shift + (flip ? len : 0), row * ph); g.scale(flip ? -1 : 1, 1);
                g.drawImage(img, 0, sy, src, srcH, 0, 0, len, ph);
                g.restore();
              }
              g.fillStyle = 'rgba(10,5,2,0.9)'; g.fillRect(((x % 2048) + 2048) % 2048, row * ph, 3, ph);   // (the end joint)
              x += len;
            }
            g.fillStyle = 'rgba(10,5,2,0.9)'; g.fillRect(0, row * ph, 2048, 3);                      // (the long seam)
          }
          t.needsUpdate = true;
        };
        img.src = new URL('textures/wood_walnut.jpg', import.meta.url).href;
      }
      return new THREE.MeshPhysicalMaterial({ map: cache.walnutPlanks, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.25 });
    }
    case 'Mahogany burl':   // (your swirling mahogany tile: for the raised wall panels, under a deep gloss)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/mahogany_burl.jpg'), roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.06 });
    case 'Damask, oxblood':   // (the upper walls: your oxblood damask tile, a soft satin sheen; 1 picture = 0.75 m square)
      return new THREE.MeshPhysicalMaterial({ map: picture('textures/damask_oxblood.jpg'), roughness: 0.7, sheen: 0.6, sheenRoughness: 0.45, sheenColor: new THREE.Color(0x9a3a40) });
    case 'Pressed tin, bronze':   // (the ceiling: your pressed tin tile, dark bronze with worn copper, its raised pattern standing out; 1 picture = 0.6 m)
      return new THREE.MeshPhysicalMaterial({
        map: picture('textures/tin_bronze.jpg'), bumpMap: picture('textures/tin_bronze_bump.jpg', false), bumpScale: 1.4,
        color: new THREE.Color(0.62, 0.6, 0.58), metalness: 0.55, roughness: 0.5
      });
    case 'Gold, polished':
      return new THREE.MeshPhysicalMaterial({ color: 0xe6b450, metalness: 1, roughness: 0.18 });
  }
  return new THREE.MeshStandardMaterial({ color: 0xff00ff });   // (a name not in the library: bright pink, easy to spot)
}
// >>>>> END OF FILE: HangoutRoom/pieces/materials.js <<<<<
