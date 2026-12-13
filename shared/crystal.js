// =====================================================================================================================
// >>>>> START OF FILE: Haven/shared/crystal.js <<<<<
// Haven's glowing crystal (first made for the Arcade cabinet, Dec 11): a glossy black material whose crystal parts glow
// from inside: a deep base color, a drifting haze in clouds, and sparkles at three depths that twinkle and shift as you
// move past (drawn in the shader, so it has real depth no flat picture can).
//   CRYSTALS        the color sets: amethyst (the cabinet), emerald (the Star Shooter ship)
//   crystalMaterial({ look, base, all, envMap, scale })
//     look    'amethyst' | 'emerald' (or a set of your own: { deep, haze, haze2, sparkA, sparkB })
//     base    MeshPhysicalMaterial settings for the non crystal parts (black gloss by default)
//     all     true: crystal everywhere; false: only where the mesh's aD attribute says (0 none .. 1 crystal)
//     scale   how fine the sparkles are (1 = cabinet size; bigger = finer, for small things)
//   tickCrystal(t)  every frame, once (all crystal shares one clock)
// =====================================================================================================================
import * as THREE from 'three';

export const CRYSTALS = {
  amethyst: { deep: [0.025, 0.005, 0.06], haze: [0.42, 0.08, 0.62], haze2: [0.16, 0.04, 0.32], sparkA: [1.0, 0.9, 0.78], sparkB: [0.85, 0.6, 1.0] },
  emerald:  { deep: [0.004, 0.03, 0.02], haze: [0.06, 0.55, 0.32], haze2: [0.02, 0.24, 0.16], sparkA: [0.92, 1.0, 0.85], sparkB: [0.55, 1.0, 0.8] }
};
const time = { value: 0 };
export function tickCrystal(t) { time.value = t; }

const GLSL = `
  uniform float uTime, uScale; uniform vec3 uDeep, uHaze, uHaze2, uSparkA, uSparkB, uDark;
  float h1(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  vec4 h4(vec3 p) { return vec4(h1(p), h1(p + 17.1), h1(p + 41.7), h1(p + 73.3)); }
  float vn(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h1(i), h1(i + vec3(1, 0, 0)), f.x), mix(h1(i + vec3(0, 1, 0)), h1(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(h1(i + vec3(0, 0, 1)), h1(i + vec3(1, 0, 1)), f.x), mix(h1(i + vec3(0, 1, 1)), h1(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * vn(p); p *= 2.03; a *= 0.5; } return s; }
  vec3 stars(vec3 q, float layer) {   // one sparkle per cell, only in some cells, twinkling
    vec3 c = floor(q), f = fract(q);
    vec4 r = h4(c + layer * 31.0);
    if (r.w < 0.45) return vec3(0.0);
    vec3 at = r.xyz * 0.6 + 0.2;
    float d = length(f - at);
    float size = 0.07 + 0.11 * fract(r.w * 7.3);
    float tw = 0.55 + 0.45 * sin(uTime * (1.2 + 3.0 * r.x) + r.y * 40.0);
    float core = smoothstep(size, 0.0, d), halo = smoothstep(size * 2.6, 0.0, d) * 0.35;
    return mix(uSparkA, uSparkB, step(0.6, r.z)) * (core * core * 1.6 + halo) * tw;
  }
  vec3 crystal(vec3 p, vec3 v) {   // p: where (object space, meters), v: the look direction into the crystal
    p *= uScale;
    vec3 col = uDeep;
    float h = fbm(p * 6.0 + vec3(0.0, uTime * 0.04, uTime * 0.02));
    col += uHaze * pow(h, 3.0) * 0.55;                                                  // the haze, in drifting clouds
    col += uHaze2 * pow(fbm(p * 2.2 + 7.0), 2.5) * 0.6;
    for (int i = 0; i < 3; i++) {                                                       // sparkles at three depths
      float fi = float(i), d = (0.004 + fi * 0.014) * uScale;
      col += stars((p + v * d) * (95.0 - fi * 28.0), fi) * (1.0 - fi * 0.22);
    }
    return col;
  }`;
const BLACK = { color: 0x050308, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.75 };

export function crystalMaterial({ look = 'amethyst', base = BLACK, all = false, envMap = null, scale = 1 } = {}) {
  const L = typeof look === 'string' ? CRYSTALS[look] : look;
  const m = new THREE.MeshPhysicalMaterial(all ? { ...base, roughness: 0.04, clearcoatRoughness: 0.02 } : base);
  if (envMap) m.envMap = envMap;
  const uni = { uTime: time, uScale: { value: scale } };
  for (const k of ['deep', 'haze', 'haze2', 'sparkA', 'sparkB']) uni['u' + k[0].toUpperCase() + k.slice(1)] = { value: new THREE.Vector3(...L[k]) };
  uni.uDark = { value: new THREE.Vector3(...L.deep).multiplyScalar(2) };   // (the crystal's own dark under its glow)
  m.customProgramCacheKey = () => (all ? 'haven-crystal-all' : 'haven-crystal-mask');   // (two different shaders: never share one)
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        ${all ? '' : 'attribute float aD;'}
        varying float vD; varying vec3 vOP; varying vec3 vCamO;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vD = ${all ? '1.0' : 'aD'}; vOP = position;
        vCamO = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vD; varying vec3 vOP; varying vec3 vCamO;
        ${GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cm = smoothstep(0.08, 0.2, vD);
        diffuseColor.rgb = mix(diffuseColor.rgb, uDark, cm);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.05, cm);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += crystal(vOP, normalize(vOP - vCamO)) * cm;`);
  };
  return m;
}
// >>>>> END OF FILE: Haven/shared/crystal.js <<<<<
