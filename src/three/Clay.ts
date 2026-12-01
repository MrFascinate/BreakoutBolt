import * as THREE from 'three';

// Claymation look: every surface is a lit, matte material whose normals are
// roughed up by 3D noise, so it reads as hand-pressed clay (or crinkled foil)
// without needing UVs. The noise is sampled in object space, so the lumps stay
// stuck to the surface while a character animates.

/** Stop-motion pose rate: characters hold each pose for 1/12 s. */
export const STOP_MOTION_STEP = 1 / 12;

interface Surface {
  /** Noise cells per world unit. */
  freq: number;
  bump: number;
  /** Colour variation, 0..1. */
  mottle: number;
  /** Foil uses sharp creases instead of soft lumps. */
  ridged: boolean;
}

const SURFACES = {
  clay: { freq: 7, bump: 0.028, mottle: 0.16, ridged: false },
  foil: { freq: 13, bump: 0.03, mottle: 0.1, ridged: true },
} satisfies Record<string, Surface>;

const NOISE_GLSL = /* glsl */ `
  varying vec3 vClayPos;
  float clayHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float clayNoise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(clayHash(i), clayHash(i + vec3(1, 0, 0)), f.x), mix(clayHash(i + vec3(0, 1, 0)), clayHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(clayHash(i + vec3(0, 0, 1)), clayHash(i + vec3(1, 0, 1)), f.x), mix(clayHash(i + vec3(0, 1, 1)), clayHash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
`;

function applySurface(mat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial, name: keyof typeof SURFACES): void {
  const s: Surface = SURFACES[name];
  const height = s.ridged
    ? 'abs(clayNoise(p) * 2.0 - 1.0) * 0.7 + abs(clayNoise(p * 2.3 + 7.1) * 2.0 - 1.0) * 0.3'
    : 'clayNoise(p) * 0.65 + clayNoise(p * 2.7 + 3.3) * 0.35';
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vClayPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClayPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE_GLSL}\nfloat clayHeight(vec3 p) { return ${height}; }`)
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb *= ${(1 - s.mottle / 2).toFixed(3)} + ${s.mottle.toFixed(3)} * clayNoise(vClayPos * 2.6);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // Bump from the procedural height. Fades out once the lumps get smaller than a pixel.
          vec3 cp = vClayPos * ${s.freq.toFixed(1)};
          float cFade = 1.0 - smoothstep(0.2, 0.6, length(fwidth(cp)));
          float ch = clayHeight(cp);
          vec3 sp = -vViewPosition;
          vec3 dpdx = dFdx(sp);
          vec3 dpdy = dFdy(sp);
          vec3 r1 = cross(dpdy, normal);
          vec3 r2 = cross(normal, dpdx);
          float det = dot(dpdx, r1);
          vec3 grad = sign(det) * (dFdx(ch) * r1 + dFdy(ch) * r2) / (abs(det) + 1e-7);
          normal = normalize(normal - ${s.bump.toFixed(3)} * cFade * grad);
        }`
      );
  };
  mat.customProgramCacheKey = () => `clay-surface-${name}-${mat.type}`;
}

const cache = new Map<string, THREE.Material>();

/**
 * Matte modelling clay (Lambert: no highlights, and cheap enough for phones).
 * Materials are shared by colour; pass a `variant` to get a private copy
 * (Bolt tints his own materials when hit).
 */
export function clay(color: number, variant = ''): THREE.MeshLambertMaterial {
  const key = `clay-${color}-${variant}`;
  let m = cache.get(key) as THREE.MeshLambertMaterial | undefined;
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    applySurface(m, 'clay');
    cache.set(key, m);
  }
  return m;
}

/** Crinkled kitchen foil, for Bolt's silver parts. */
export function foil(color: number, variant = ''): THREE.MeshStandardMaterial {
  const key = `foil-${color}-${variant}`;
  let m = cache.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.85 });
    applySurface(m, 'foil');
    cache.set(key, m);
  }
  return m;
}

/** Mark every mesh under `root` as a shadow caster (except flat blob shadows and glows). */
export function castShadows(root: THREE.Object3D): void {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = mesh.material as THREE.Material;
    if (m.transparent) return;
    mesh.castShadow = true;
  });
}

/** Fuzzy fibre texture for felt (road, grass) and paper grain for cardboard. */
export function fibreTexture(base: string, fibres: [number, number, number][], size = 256, count = 5000, len = 7): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  ctx.lineWidth = 1;
  for (let i = 0; i < count; i++) {
    const [r, g, b] = fibres[Math.floor(Math.random() * fibres.length)];
    ctx.strokeStyle = `rgba(${r},${g},${b},${0.18 + Math.random() * 0.3})`;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const a = Math.random() * Math.PI * 2;
    const l = len * (0.4 + Math.random());
    // Draw wrapped copies so the texture tiles without seams
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox < -len * 2 || x + ox > size + len * 2 || y + oy < -len * 2 || y + oy > size + len * 2) continue;
        ctx.beginPath();
        ctx.moveTo(x + ox, y + oy);
        ctx.quadraticCurveTo(x + ox + Math.cos(a + 0.6) * l * 0.5, y + oy + Math.sin(a + 0.6) * l * 0.5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l);
        ctx.stroke();
      }
    }
  }
  return c;
}
