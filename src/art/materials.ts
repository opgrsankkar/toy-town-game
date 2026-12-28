import * as THREE from 'three';
import { N, packed, type Cloth } from './textures.ts';

/** Dye pots and milk paint. Everything in the town picks from here. */
export const C = {
  cream: '#f4e6c8', oat: '#dcc6a0', white: '#fbf6ea', ink: '#3a2c2e', bark: '#7b5238', beech: '#dcb27c', walnut: '#8a5a3b',
  meadow: '#93b552', lawn: '#7fa648', moss: '#6b9142', pine: '#3f7a58', sage: '#a9c08a',
  pond: '#63b3bd', deep: '#3e8f9f', sky: '#a5d3dc', slate: '#5d7788',
  honey: '#f2b63c', butter: '#f8d775', apricot: '#f0945a', coral: '#e8674c', brick: '#bf4f3c', rose: '#e78a94', blush: '#f4b9b4', plum: '#7d4a78', lilac: '#b596c9', navy: '#38507d',
  brass: '#e0b25a',
} as const;

export type Kind = 'felt' | 'wool' | 'ribbon' | 'wood' | 'paint' | 'linen' | 'paper' | 'yarn' | 'cotton' | 'enamel' | 'brass' | 'glow';
/** World units covered by one tile of the texture. */
export const TILE: Record<Kind, number> = { felt: 2.5, wool: 1.1, ribbon: 1.6, wood: 2.4, paint: 1.8, linen: 1.5, paper: 2, yarn: 0.5, cotton: 1.6, enamel: 1, brass: 1, glow: 1 };

const LAYERS: Cloth[] = ['felt', 'wool', 'ribbon', 'linen', 'yarn', 'cotton', 'wood', 'paper'];
/** How each kind is drawn: texture layer, roughness, and a flag (0 plain, 1 paint, 2 smooth, 3 metal, 4 glow). */
export const LOOK: Record<Kind, { cloth: boolean; layer: number; rough: number; flag: number }> = {
  felt: { cloth: true, layer: 0, rough: 0.95, flag: 0 },
  wool: { cloth: true, layer: 1, rough: 0.95, flag: 0 },
  ribbon: { cloth: true, layer: 2, rough: 0.8, flag: 0 },
  linen: { cloth: true, layer: 3, rough: 0.95, flag: 0 },
  yarn: { cloth: true, layer: 4, rough: 0.92, flag: 0 },
  cotton: { cloth: true, layer: 5, rough: 0.98, flag: 0 },
  wood: { cloth: false, layer: 6, rough: 0.6, flag: 0 },
  paint: { cloth: false, layer: 6, rough: 0.46, flag: 1 },
  paper: { cloth: false, layer: 7, rough: 0.95, flag: 0 },
  enamel: { cloth: false, layer: 7, rough: 0.2, flag: 2 },
  brass: { cloth: false, layer: 7, rough: 0.34, flag: 3 },
  glow: { cloth: false, layer: 7, rough: 0.6, flag: 4 },
};

let sheet: THREE.DataArrayTexture | undefined;
function texture() {
  if (sheet) return sheet;
  const all = new Uint8Array(N * N * 4 * LAYERS.length);
  LAYERS.forEach((c, i) => all.set(packed(c), i * N * N * 4));
  sheet = new THREE.DataArrayTexture(all, N, N, LAYERS.length);
  sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping;
  sheet.magFilter = THREE.LinearFilter;
  sheet.minFilter = THREE.LinearMipmapLinearFilter;
  sheet.generateMipmaps = true;
  sheet.anisotropy = 8;
  sheet.needsUpdate = true;
  return sheet;
}

const glow = { value: 0.12 };
const SHEEN = 0.6;
const made: Partial<Record<'cloth' | 'hard', THREE.MeshPhysicalMaterial>> = {};

/**
 * Two materials for the whole game: cloth, and everything hard. The dye, the weave and the
 * polish come from each vertex, so any model is one or two draws however many materials it
 * mixes. That is what keeps the town smooth on a tablet.
 */
export function material(set: 'cloth' | 'hard'): THREE.MeshPhysicalMaterial {
  const hit = made[set];
  if (hit) return hit;
  const m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 1 });
  if (set === 'cloth') {
    m.sheen = SHEEN;
    m.sheenRoughness = 0.5;
    m.sheenColor = new THREE.Color('#fff0dc');
  }
  m.onBeforeCompile = (s) => {
    s.uniforms.kitTex = { value: texture() };
    s.uniforms.kitGlow = glow;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 kit; varying vec4 vKit; varying vec2 vKitUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKit = kit; vKitUv = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform highp sampler2DArray kitTex; uniform float kitGlow; varying vec4 vKit; varying vec2 vKitUv;')
      .replace(
        '#include <color_fragment>',
        /* glsl */ `
        // r,g: normal   b: tone   a: chip noise.   vKit: layer, roughness, flag, wear
        vec4 kt = texture(kitTex, vec3(vKitUv, floor(vKit.x * 255.0 + 0.5)));
        float kitFlag = floor(vKit.z * 255.0 + 0.5);
        float tone = kt.b * 1.5;
        ${set === 'cloth' ? 'diffuseColor.rgb *= vColor.rgb * tone;' : `
        if (kitFlag < 0.5) diffuseColor.rgb *= vColor.rgb * tone;
        else if (kitFlag < 1.5) {
          float bare = smoothstep(0.80, 0.98, vKit.w + (kt.a - 0.5) * 0.85);
          diffuseColor.rgb = mix(vColor.rgb * mix(1.0, tone, 0.42), vec3(0.62, 0.40, 0.21) * tone, bare * 0.9);
        } else diffuseColor.rgb *= vColor.rgb;`}`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vKit.y;')
      .replace('#include <metalnessmap_fragment>', set === 'cloth' ? 'float metalnessFactor = 0.0;' : 'float metalnessFactor = (kitFlag > 2.5 && kitFlag < 3.5) ? 0.7 : 0.0;')
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `
        if (kitFlag < 1.5) {
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 s0 = dFdx(vKitUv), s1 = dFdy(vKitUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
          float dt = max(dot(T, T), dot(B, B)), sc = dt == 0.0 ? 0.0 : inversesqrt(dt);
          vec2 kn = (kt.rg * 2.0 - 1.0) * (kitFlag > 0.5 ? 0.45 : 1.0);
          normal = normalize(T * sc * kn.x + B * sc * kn.y + normal * sqrt(max(0.05, 1.0 - dot(kn, kn))));
        }`,
      )
      .replace('#include <emissivemap_fragment>', set === 'cloth' ? '' : 'if (kitFlag > 3.5) totalEmissiveRadiance += vec3(1.0, 0.62, 0.28) * kitGlow;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + (set === 'cloth' ? '\n#ifdef USE_SHEEN\nmaterial.sheenColor *= mix(vec3(0.25), vColor.rgb, 0.65) * 1.5;\n#endif' : ''));
  };
  m.customProgramCacheKey = () => 'kit-' + set;
  made[set] = m;
  return m;
}

/** The soft glow of cloth costs a good deal of light maths, so weak tablets go without. */
export function setSheen(on: boolean) {
  const m = material('cloth');
  if (m.sheen > 0 === on) return;
  m.sheen = on ? SHEEN : 0;
  m.needsUpdate = true;
}
export const setGlow = (k: number) => (glow.value = k);
