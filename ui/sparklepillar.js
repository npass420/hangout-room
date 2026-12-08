// =====================================================================================================================
// >>>>> START OF FILE: Haven/ui/sparklepillar.js <<<<<
// The sparkle pillar: a tall column of soft gold light with sparkles drifting up it, for travelling between rooms.
// (Its light and sparkles came from the old den's pillar of portal nodes.)
//   makeSparklePillar({ height, radius })   { group (standing on y = 0, its middle at 0), set(k): 0 .. 1 how strong,
//                                             update(t, viewHeight): call each frame while it shows }
// =====================================================================================================================
import * as THREE from 'three';

export function makeSparklePillar({ height = 4, radius = 0.6 } = {}) {
  const group = new THREE.Group();
  group.visible = false;
  const U = { pT: { value: 0 }, pK: { value: 0 } };
  const glowMat = inner => new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vU; varying float vF; void main() { vU = uv; vec3 n = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float pT, pK; varying vec2 vU; varying float vF;
      void main() {
        float up = vU.y;
        float ends = smoothstep(0.0, 0.12, up) * (1.0 - smoothstep(0.8, 1.0, up));
        float streak = 0.65 + 0.35 * sin(vU.x * 6.2832 * 9.0 + up * 6.0 - pT * 1.4) * sin(vU.x * 6.2832 * 4.0 - pT * 0.9);
        float rise = 0.8 + 0.2 * sin(up * 14.0 - pT * 3.0);
        float a = pow(vF, ${inner ? '2.0' : '3.0'}) * ends * streak * rise * pK * ${inner ? '0.5' : '0.24'};
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.45) * a, 1.0);
      }`
  });
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.9, height, 48, 1, true).translate(0, height / 2, 0), glowMat(false)));
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.35, radius * 0.3, height, 32, 1, true).translate(0, height / 2, 0), glowMat(true)));
  const N = 700, pos = new Float32Array(N * 3), seed = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const a = Math.random() * 6.2832, r = Math.sqrt(Math.random()) * radius;
    pos.set([Math.cos(a) * r, Math.random() * height, Math.sin(a) * r], i * 3);
    seed[i] = Math.random();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const px = { value: 400 };
  const sparks = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { ...U, pPx: px, pH: { value: height } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float pT, pK, pPx, pH; attribute float seed; varying float vA, vS;
      void main() {
        vS = seed;
        vec3 p = position; p.y = mod(p.y + pT * (0.25 + seed * 0.45), pH);   // (rising up the pillar)
        p.x += sin(pT * 0.6 + seed * 40.0) * 0.04; p.z += cos(pT * 0.5 + seed * 30.0) * 0.04;
        float tw = 0.5 + 0.5 * sin(pT * (4.0 + seed * 8.0) + seed * 50.0);
        vA = pK * (0.3 + 0.7 * tw * tw) * smoothstep(0.0, 0.4, p.y) * (1.0 - smoothstep(pH - 0.6, pH, p.y));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = pPx * (0.008 + 0.016 * seed * seed) / -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vA, vS;
      void main() { vec2 q = gl_PointCoord - 0.5; float a = (exp(-dot(q, q) * 60.0) + (exp(-abs(q.x) * 30.0) * exp(-abs(q.y) * 5.0) + exp(-abs(q.y) * 30.0) * exp(-abs(q.x) * 5.0)) * step(0.86, vS)) * vA;
        gl_FragColor = vec4(mix(vec3(1.0, 0.7, 0.3), vec3(1.0, 0.94, 0.8), step(0.75, vS)) * a * 1.8, a); }`
  }));
  sparks.frustumCulled = false;
  group.add(sparks);
  return {
    group,
    set(k) { U.pK.value = k; group.visible = k > 0.001; },
    update(t, viewHeight) {
      U.pT.value = t;
      px.value = (viewHeight || 800) * Math.min(window.devicePixelRatio || 1, 2) * 0.5;
    }
  };
}
// >>>>> END OF FILE: Haven/ui/sparklepillar.js <<<<<
