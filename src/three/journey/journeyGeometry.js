import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../formations';
import { createLilyTexture, createPetalGeometry, LAYERS } from '../LotusPond';
import {
  CLEARING_RADIUS,
  JOURNEY_PONDS,
  distanceToPathSq,
  groundPathSamples,
  inClearing,
  pondAt,
} from './journeyPath';

export const CHUNK_SIZE = 40;
export const GARDEN_COUNTS = {
  low: { grass: 150, flowers: 40, sprites: 180, canopy: 46 },
  medium: { grass: 260, flowers: 88, sprites: 400, canopy: 66 },
  high: { grass: 340, flowers: 112, sprites: 500, canopy: 82 },
};

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;

/* ---------- canvas textures ---------- */

function makeGlowTexture(stops) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeBlossomTexture() {
  return makeGlowTexture([
    [0, 'rgba(255,255,255,1)'],
    [0.22, 'rgba(255,255,255,0.9)'],
    [0.5, 'rgba(255,255,255,0.28)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
}

function makeFlowerTexture() {
  const S = 96;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.translate(S / 2, S / 2);
  for (let i = 0; i < 6; i++) {
    ctx.save();
    ctx.rotate((i / 6) * Math.PI * 2 + 0.2);
    const g = ctx.createRadialGradient(0, -S * 0.18, 1, 0, -S * 0.24, S * 0.26);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.82)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -S * 0.23, S * 0.13, S * 0.24, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, S * 0.17);
  core.addColorStop(0, 'rgba(255,250,225,1)');
  core.addColorStop(0.5, 'rgba(255,225,160,0.7)');
  core.addColorStop(1, 'rgba(255,215,150,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, S * 0.17, 0, TAU);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- shaders ---------- */

const GRASS_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCamPos;
  attribute vec3 aColor;
  attribute float aBend;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vGlow;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    float wind = sin(uTime * 1.05 + aPhase * 6.283 + p.x * 0.16 + p.z * 0.11)
      + 0.45 * sin(uTime * 2.15 + aPhase * 13.0 + p.z * 0.33);
    p.x += wind * aBend * 0.115;
    p.z += wind * aBend * 0.06;
    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;
    float near = 1.0 - smoothstep(4.0, 22.0, distance(worldPos.xyz, uCamPos));
    vGlow = near * 0.55;
    vColor = aColor * (1.0 + near * 0.45);
    #include <fog_vertex>
  }
`;

const FLOWER_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform vec3 uCamPos;
  attribute vec3 aColor;
  attribute float aBend;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vGlow;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    float wind = sin(uTime * 1.15 + aPhase * 6.283 + p.x * 0.21 + p.z * 0.17)
      + 0.5 * sin(uTime * 2.3 + aPhase * 17.0 + p.x * 0.4);
    p.x += wind * aBend * 0.085;
    p.z += wind * aBend * 0.05;
    vec4 worldPos = modelMatrix * vec4(p, 1.0);
    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;
    float near = 1.0 - smoothstep(3.0, 17.0, distance(worldPos.xyz, uCamPos));
    vGlow = near;
    vColor = aColor * (1.0 + near * 0.85);
    #include <fog_vertex>
  }
`;

const WIND_FRAGMENT = /* glsl */ `
  uniform float uFade;
  uniform float uNight;
  varying vec3 vColor;
  varying float vGlow;
  #include <fog_pars_fragment>
  void main() {
    if (uFade < 0.01) discard;
    vec3 tint = mix(vec3(1.18, 0.95, 0.72), vec3(1.0, 1.0, 1.0), uNight);
    vec3 col = vColor * (1.0 + vGlow) * tint;
    gl_FragColor = vec4(col, uFade);
    #include <fog_fragment>
  }
`;

const SOFT_POINTS_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aPhase;
  attribute float aSway;
  uniform float uTime;
  uniform float uPixelScale;
  uniform float uFade;
  uniform float uOpacity;
  uniform float uTwinkle;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float sx = sin(uTime * (0.31 + aPhase * 0.4) + aPhase * 21.0) + 0.5 * sin(uTime * 0.17 + aPhase * 7.0);
    float sy = sin(uTime * (0.57 + aPhase * 0.3) + aPhase * 13.0);
    float sz = cos(uTime * (0.27 + aPhase * 0.35) + aPhase * 17.0);
    p += vec3(sx, sy * 0.55, sz * 0.8) * 0.4 * aSway;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;

    float tw = mix(1.0, 0.62 + 0.38 * sin(uTime * (1.0 + aPhase * 2.1) + aPhase * 70.0), uTwinkle);
    float far = 1.0 - smoothstep(68.0, 108.0, -mv.z);
    vColor = aColor;
    vAlpha = uOpacity * uFade * far * tw;
    gl_PointSize = clamp(aSize * uPixelScale / max(1.0, -mv.z) * (0.88 + 0.22 * tw), 1.0, 46.0);
  }
`;

const SOFT_POINTS_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 tex = texture2D(uMap, gl_PointCoord);
    if (tex.a < 0.012) discard;
    gl_FragColor = vec4(vColor * tex.rgb, tex.a * vAlpha);
  }
`;

const HEART_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute vec3 aCenter;
  attribute vec3 aLocal;
  attribute float aPhase;
  attribute float aSize;
  uniform float uTime;
  uniform float uPixelScale;
  uniform float uFade;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float arg = uTime * 0.33 + aPhase;
    float gate = smoothstep(0.35, 0.92, sin(arg));
    vec3 p = aCenter + aLocal + vec3(
      sin(uTime * 0.3 + aPhase * 9.0) * 0.18,
      cos(uTime * 0.24 + aPhase * 7.0) * 0.12,
      sin(uTime * 0.2 + aPhase * 5.0) * 0.16
    );
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.68 + 0.32 * sin(uTime * (1.2 + aPhase) + aPhase * 50.0);
    vColor = aColor;
    vAlpha = gate * uFade * tw;
    gl_PointSize = clamp(aSize * uPixelScale / max(1.0, -mv.z) * (0.85 + 0.25 * tw), 1.0, 26.0);
  }
`;

const HEART_FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
    if (d > 1.0) discard;
    float core = exp(-d * d * 8.0);
    float halo = exp(-d * d * 2.2) * 0.4;
    float alpha = (core + halo) * (1.0 - smoothstep(0.68, 1.0, d)) * vAlpha;
    gl_FragColor = vec4(vColor * (0.75 + core * 0.7), alpha);
  }
`;

const MEADOW_VERTEX = /* glsl */ `
  varying vec3 vWorld;
  #include <fog_pars_vertex>
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorld = worldPos.xyz;
    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const MEADOW_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
  uniform float uNight;
  varying vec3 vWorld;
  #include <fog_pars_fragment>
  void main() {
    vec2 p = vWorld.xz;
    float n = sin(p.x * 0.085 + sin(p.y * 0.06) * 1.7) * 0.5 + 0.5;
    float m = sin(p.y * 0.12 - p.x * 0.035 + 1.7) * 0.5 + 0.5;
    float fine = sin(p.x * 0.9 + p.y * 0.7) * 0.5 + 0.5;
    vec3 aE = vec3(0.05, 0.035, 0.02);
    vec3 bE = vec3(0.09, 0.06, 0.035);
    vec3 aN = vec3(0.02, 0.045, 0.032);
    vec3 bN = vec3(0.036, 0.08, 0.05);
    vec3 a = mix(aE, aN, uNight);
    vec3 b = mix(bE, bN, uNight);
    vec3 col = mix(a, b, n * 0.55 + m * 0.3 + fine * 0.06);
    col *= 0.94 + 0.06 * sin(p.x * 0.02 + uTime * 0.06);
    gl_FragColor = vec4(col, uFade);
    #include <fog_fragment>
  }
`;

const WATER_VERTEX = /* glsl */ `
  varying vec2 vP;
  varying vec3 vWorld;
  uniform vec2 uRadius;
  #include <fog_pars_vertex>
  void main() {
    vP = vec2(position.x / uRadius.x, -position.y / uRadius.y);
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorld = worldPos.xyz;
    vec4 mvPosition = viewMatrix * worldPos;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const WATER_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
  uniform float uNight;
  uniform vec3 uMoonDir;
  varying vec2 vP;
  varying vec3 vWorld;
  #include <fog_pars_fragment>

  float ring(vec2 p, vec2 c, float speed, float off, float reach) {
    float d = length(p - c);
    float ph = fract(uTime * speed + off - d * 4.6);
    float pulse = smoothstep(0.02, 0.09, ph) * (1.0 - smoothstep(0.09, 0.32, ph));
    return pulse * (1.0 - smoothstep(reach * 0.55, reach, d));
  }

  float heightAt(vec2 p) {
    float h = 0.0;
    h += ring(p, vec2(-0.32, 0.24), 0.105, 0.12, 0.72) * 0.5;
    h += ring(p, vec2(0.28, -0.16), 0.09, 0.55, 0.66) * 0.45;
    h += sin(p.x * 12.0 + uTime * 0.85 + sin(p.y * 6.5 + uTime * 0.38) * 1.35) * 0.04;
    h += sin(p.y * 10.0 - uTime * 0.72 + sin(p.x * 5.5 - uTime * 0.3) * 1.2) * 0.038;
    return h;
  }

  void main() {
    vec2 p = vP;
    float r = length(p);
    float e = 0.025;
    float hC = heightAt(p);
    float hX = heightAt(p + vec2(e, 0.0));
    float hY = heightAt(p + vec2(0.0, e));
    vec3 N = normalize(vec3(-(hX - hC) / e * 0.3, 1.0, -(hY - hC) / e * 0.3));
    vec3 V = normalize(cameraPosition - vWorld);
    float fres = pow(1.0 - max(dot(V, N), 0.0), 2.2);

    float ngt = uNight;
    vec3 deep = mix(vec3(0.12, 0.06, 0.035), vec3(0.008, 0.026, 0.055), ngt);
    vec3 sky = mix(vec3(0.32, 0.18, 0.09), vec3(0.038, 0.082, 0.195), ngt);
    vec3 col = mix(deep, sky, 0.16 + 0.46 * fres);

    vec3 R = reflect(-V, N);
    float spec = pow(max(dot(R, normalize(uMoonDir)), 0.0), 46.0);
    vec3 specCol = mix(vec3(1.0, 0.82, 0.55), vec3(0.95, 0.9, 0.76), ngt);
    col += specCol * spec * 0.72;

    float rings = ring(p, vec2(-0.32, 0.24), 0.105, 0.12, 0.72) * 0.7
      + ring(p, vec2(0.28, -0.16), 0.09, 0.55, 0.66) * 0.6;
    vec3 ringCol = mix(vec3(0.45, 0.30, 0.18), vec3(0.22, 0.36, 0.68), ngt);
    col += ringCol * rings * 0.1;

    float glint = pow(max(sin(p.x * 34.0 + uTime * 1.05) * sin(p.y * 29.0 - uTime * 0.78), 0.0), 20.0);
    vec3 glintCol = mix(vec3(0.85, 0.70, 0.50), vec3(0.55, 0.68, 0.96), ngt);
    col += glintCol * glint * 0.12;

    float bloomZone = exp(-r * r * 2.0);
    vec3 bloomCol = mix(vec3(0.25, 0.12, 0.06), vec3(0.18, 0.045, 0.085), ngt);
    col += bloomCol * bloomZone * (0.18 + 0.1 * sin(uTime * 0.8 + p.x * 4.0));

    float shore = smoothstep(1.02, 0.86, r);
    vec3 shoreCol = mix(vec3(0.05, 0.03, 0.02), vec3(0.015, 0.035, 0.045), ngt);
    col = mix(shoreCol, col, 0.3 + 0.7 * shore);

    gl_FragColor = vec4(col, uFade);
    #include <fog_fragment>
  }
`;

function makeFogUniforms(extra) {
  return THREE.UniformsUtils.merge([THREE.UniformsLib.fog, extra]);
}

export function createWaterMaterial(pond) {
  return new THREE.ShaderMaterial({
    uniforms: makeFogUniforms({
      uTime: { value: 0 },
      uFade: { value: 1 },
      uNight: { value: 1 },
      uMoonDir: { value: new THREE.Vector3(-0.24, 0.22, -0.94).normalize() },
      uRadius: { value: new THREE.Vector2(pond.rx, pond.rz) },
    }),
    vertexShader: WATER_VERTEX,
    fragmentShader: WATER_FRAGMENT,
    transparent: true,
    depthWrite: true,
    fog: true,
    toneMapped: false,
  });
}

function makeSoftPointsMaterial(map, { opacity = 1, twinkle = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: map },
      uTime: { value: 0 },
      uPixelScale: { value: 900 },
      uFade: { value: 1 },
      uOpacity: { value: opacity },
      uTwinkle: { value: twinkle },
    },
    vertexShader: SOFT_POINTS_VERTEX,
    fragmentShader: SOFT_POINTS_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    fog: false,
  });
}

function makeWindMaterial(vertexShader) {
  return new THREE.ShaderMaterial({
    uniforms: makeFogUniforms({
      uTime: { value: 0 },
      uFade: { value: 1 },
      uNight: { value: 1 },
      uCamPos: { value: new THREE.Vector3() },
    }),
    vertexShader,
    fragmentShader: WIND_FRAGMENT,
    transparent: true,
    depthWrite: true,
    depthTest: true,
    side: THREE.DoubleSide,
    fog: true,
    toneMapped: false,
  });
}

/* ---------- shared assets ---------- */

export function createJourneyAssets() {
  const glowTex = makeBlossomTexture();
  const blossomTex = makeBlossomTexture();
  const flowerTex = makeFlowerTexture();
  const lilyTex = createLilyTexture();

  const grassMat = makeWindMaterial(GRASS_VERTEX);
  const flowerMat = makeWindMaterial(FLOWER_VERTEX);

  const spritesMat = makeSoftPointsMaterial(glowTex, { opacity: 0.55, twinkle: 0.6 });
  const canopyMat = makeSoftPointsMaterial(blossomTex, { opacity: 0.8, twinkle: 0.7 });
  const pathGlowMat = makeSoftPointsMaterial(flowerTex, { opacity: 0.95, twinkle: 0.5 });
  const ambientMat = makeSoftPointsMaterial(glowTex, { opacity: 1, twinkle: 1 });
  const pondGlowMat = makeSoftPointsMaterial(glowTex, { opacity: 0.35, twinkle: 0.5 });

  const skyHeartMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelScale: { value: 900 },
      uFade: { value: 1 },
    },
    vertexShader: HEART_VERTEX,
    fragmentShader: HEART_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
    fog: false,
  });

  const meadowMat = new THREE.ShaderMaterial({
    uniforms: makeFogUniforms({ uTime: { value: 0 }, uFade: { value: 1 }, uNight: { value: 1 } }),
    vertexShader: MEADOW_VERTEX,
    fragmentShader: MEADOW_FRAGMENT,
    transparent: true,
    depthWrite: true,
    fog: true,
    toneMapped: false,
  });

  const barkMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    fog: true,
  });

  const hillMats = ['#10284c', '#0f2648', '#122b51', '#0d2444', '#0c2240'].map(
    (c) => new THREE.MeshBasicMaterial({ color: c, transparent: true, fog: true }),
  );

  const ribbonMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    fog: true,
  });

  const lotusMats = {
    rose: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0,
      side: THREE.DoubleSide,
      emissive: new THREE.Color('#ff5f90'),
      emissiveIntensity: 0.26,
      transparent: true,
      opacity: 0.93,
      fog: true,
    }),
    pink: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0,
      side: THREE.DoubleSide,
      emissive: new THREE.Color('#ff6f9a'),
      emissiveIntensity: 0.24,
      transparent: true,
      opacity: 0.93,
      fog: true,
    }),
    ivory: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0,
      side: THREE.DoubleSide,
      emissive: new THREE.Color('#ff85a8'),
      emissiveIntensity: 0.22,
      transparent: true,
      opacity: 0.93,
      fog: true,
    }),
  };

  const padMat = new THREE.MeshStandardMaterial({
    map: lilyTex,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#0e3a2b'),
    emissiveIntensity: 0.4,
    transparent: true,
    fog: true,
  });

  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.9, 1.5, 0.8),
    toneMapped: false,
    transparent: true,
    fog: true,
  });

  const petalMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    color: '#ffffff',
    roughness: 0.62,
    metalness: 0,
    side: THREE.DoubleSide,
    emissive: new THREE.Color('#ff6f9e'),
    emissiveIntensity: 0.36,
    transparent: true,
    fog: true,
  });

  const shaderMats = [
    grassMat,
    flowerMat,
    spritesMat,
    canopyMat,
    pathGlowMat,
    ambientMat,
    pondGlowMat,
    skyHeartMat,
    meadowMat,
  ];

  const fadeMaterials = [
    barkMat,
    ...hillMats,
    ribbonMat,
    lotusMats.rose,
    lotusMats.pink,
    lotusMats.ivory,
    padMat,
    coreMat,
    petalMat,
  ];

  return {
    glowTex,
    blossomTex,
    flowerTex,
    lilyTex,
    grassMat,
    flowerMat,
    spritesMat,
    canopyMat,
    pathGlowMat,
    ambientMat,
    pondGlowMat,
    skyHeartMat,
    meadowMat,
    barkMat,
    hillMats,
    ribbonMat,
    lotusMats,
    padMat,
    coreMat,
    petalMat,
    shaderMats,
    fadeMaterials,
  };
}

export function disposeJourneyAssets(assets) {
  if (!assets) return;
  for (const t of [assets.glowTex, assets.blossomTex, assets.flowerTex, assets.lilyTex]) t?.dispose?.();
  for (const m of assets.shaderMats) m?.dispose?.();
  for (const m of assets.fadeMaterials) m?.dispose?.();
}

/* ---------- terrain and path ---------- */

export function buildRibbonGeometry() {
  const samples = groundPathSamples(230);
  const half = 1.25;
  const positions = [];
  const colors = [];
  const indices = [];
  let runStart = -1;

  const flushRun = (endIndex) => {
    if (runStart < 0) return;
    const count = endIndex - runStart;
    if (count < 2) {
      runStart = -1;
      return;
    }
    const base = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const k = runStart + i;
      const s = samples[k];
      const prev = samples[Math.max(0, k - 1)];
      const next = samples[Math.min(samples.length - 1, k + 1)];
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;
      const y = -0.102;
      positions.push(s.x - nx * half, y, s.z - nz * half);
      positions.push(s.x, y + 0.002, s.z);
      positions.push(s.x + nx * half, y, s.z + nz * half);
      colors.push(0.024, 0.058, 0.082, 0.07, 0.15, 0.195, 0.024, 0.058, 0.082);
    }
    for (let i = 0; i < count - 1; i++) {
      const a = base + i * 3;
      const b = a + 3;
      indices.push(a, b, a + 1, a + 1, b, b + 1, a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
    }
    runStart = -1;
  };

  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const valid =
      !pondAt(s.x, s.z, 0.35) &&
      !inClearing(s.x, s.z, -CLEARING_RADIUS + 27);
    if (valid) {
      if (runStart < 0) runStart = i;
    } else {
      flushRun(i);
    }
  }
  flushRun(samples.length);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  return geo;
}

export function buildPathGlow() {
  const rng = mulberry32(0x0f10a3);
  const samples = groundPathSamples(260);
  const pos = [];
  const col = [];
  const size = [];
  const phase = [];
  const sway = [];
  const palette = [
    [1.35, 0.95, 0.55],
    [1.35, 0.68, 0.85],
    [0.85, 0.72, 1.3],
    [1.1, 0.55, 0.95],
    [1.25, 0.8, 1.0],
    [0.95, 1.1, 0.7],
  ];
  for (let i = 2; i < samples.length - 2; i += 2) {
    const s = samples[i];
    if (pondAt(s.x, s.z, 0.5) || inClearing(s.x, s.z, -CLEARING_RADIUS + 28)) continue;
    const prev = samples[i - 1];
    const next = samples[i + 1];
    let tx = next.x - prev.x;
    let tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;
    for (const side of [-1, 1]) {
      if (rng() < 0.18) continue;
      const off = side * (1.42 + rng() * 1.1);
      const n = 2 + Math.floor(rng() * 2);
      for (let k = 0; k < n; k++) {
        const x = s.x + nx * off + (rng() - 0.5) * 0.42;
        const z = s.z + nz * off + (rng() - 0.5) * 0.42;
        if (pondAt(x, z, 0.5)) continue;
        const y = 0.12 + rng() * 0.38;
        pos.push(x, y, z);
        const c = palette[Math.floor(rng() * palette.length)];
        const lift = 0.85 + rng() * 0.3;
        col.push(c[0] * lift, c[1] * lift, c[2] * lift);
        size.push(0.11 + rng() * 0.13);
        phase.push(rng());
        sway.push(0.22 + rng() * 0.25);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  geo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  geo.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  return geo;
}

/* ---------- chunk geometry ---------- */

function chunkSeed(cx, cz) {
  return (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663) ^ 0x51ed270b) >>> 0;
}

const GRASS_TIP_A = [0.06, 0.2, 0.12];
const GRASS_TIP_B = [0.1, 0.27, 0.18];
const GRASS_BASE = [0.014, 0.042, 0.032];

const FLOWER_PALETTES = [
  { weight: 0.34, base: [0.95, 0.34, 0.58], tip: [1.28, 0.6, 0.84], center: [1.6, 1.18, 0.58] },
  { weight: 0.12, base: [0.9, 0.86, 0.8], tip: [1.2, 1.15, 1.05], center: [1.55, 1.22, 0.64] },
  { weight: 0.24, base: [0.42, 0.26, 0.9], tip: [0.86, 0.6, 1.3], center: [1.5, 1.1, 0.66] },
  { weight: 0.16, base: [0.66, 0.46, 0.96], tip: [1.05, 0.8, 1.24], center: [1.5, 1.15, 0.62] },
  { weight: 0.14, base: [1.0, 0.82, 0.34], tip: [1.32, 1.05, 0.5], center: [1.6, 1.4, 0.7] },
];

function pickPalette(rng) {
  const roll = rng();
  let acc = 0;
  for (const p of FLOWER_PALETTES) {
    acc += p.weight;
    if (roll <= acc) return p;
  }
  return FLOWER_PALETTES[0];
}

function validGrass(x, z) {
  return !inClearing(x, z, 1.2) && !pondAt(x, z, 0.35) && distanceToPathSq(x, z) > 0.95;
}
function validFlower(x, z) {
  return !inClearing(x, z, 2.4) && !pondAt(x, z, 0.65) && distanceToPathSq(x, z) > 1.9 * 1.9;
}
function validSprite(x, z) {
  return !inClearing(x, z, 2.2) && !pondAt(x, z, 0.5) && distanceToPathSq(x, z) > 1.45 * 1.45;
}
function validTree(x, z) {
  return !inClearing(x, z, 3.4) && !pondAt(x, z, 1.7) && distanceToPathSq(x, z) > 5.4 * 5.4;
}

function buildGrassGeometry(x0, z0, rng, count) {
  const pos = [];
  const col = [];
  const bend = [];
  const phase = [];
  const idx = [];
  let v = 0;
  for (let i = 0; i < count; i++) {
    let x = 0;
    let z = 0;
    let ok = false;
    for (let k = 0; k < 5; k++) {
      x = x0 + rng() * CHUNK_SIZE;
      z = z0 + rng() * CHUNK_SIZE;
      if (validGrass(x, z)) {
        ok = true;
        break;
      }
    }
    if (!ok) continue;
    const tint = rng();
    const tip = [
      mix(GRASS_TIP_A[0], GRASS_TIP_B[0], tint),
      mix(GRASS_TIP_A[1], GRASS_TIP_B[1], tint),
      mix(GRASS_TIP_A[2], GRASS_TIP_B[2], tint),
    ];
    const bladePhase = rng() * TAU;
    for (let b = 0; b < 3; b++) {
      const ang = rng() * TAU;
      const rad = rng() * 0.24;
      const bx = x + Math.cos(ang) * rad;
      const bz = z + Math.sin(ang) * rad;
      const lean = (rng() - 0.5) * 0.3;
      const h = 0.3 + rng() * 0.46;
      const w = 0.015 + rng() * 0.02;
      const dirA = rng() * TAU;
      const wdx = Math.cos(dirA) * w;
      const wdz = Math.sin(dirA) * w;
      const y0 = -0.12;
      const verts = [
        [bx - wdx, y0, bz - wdz, 0],
        [bx + wdx, y0, bz + wdz, 0],
        [bx - wdx * 0.65 + lean * 0.35, y0 + h * 0.52, bz - wdz * 0.65, 0.5],
        [bx + wdx * 0.65 + lean * 0.35, y0 + h * 0.52, bz + wdz * 0.65, 0.5],
        [bx + lean, y0 + h, bz + lean * 0.4, 1],
      ];
      const pph = bladePhase + b * 1.7 + rng() * 0.4;
      for (const [px, py, pz, t] of verts) {
        pos.push(px, py, pz);
        const k = Math.pow(t, 0.8);
        col.push(mix(GRASS_BASE[0], tip[0], k), mix(GRASS_BASE[1], tip[1], k), mix(GRASS_BASE[2], tip[2], k));
        bend.push(Math.pow(t, 1.7));
        phase.push(pph);
      }
      idx.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4);
      v += 5;
    }
  }
  if (!v) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aBend', new THREE.Float32BufferAttribute(bend, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setIndex(idx);
  return g;
}

function pickFlowerSpot(x0, z0, rng, centers, validator) {
  for (let k = 0; k < 6; k++) {
    let x;
    let z;
    if (centers.length && rng() < 0.72) {
      const c = centers[Math.floor(rng() * centers.length)];
      const a = rng() * TAU;
      const r = Math.pow(rng(), 0.7) * 3.4;
      x = c.x + Math.cos(a) * r;
      z = c.z + Math.sin(a) * r;
    } else {
      x = x0 + rng() * CHUNK_SIZE;
      z = z0 + rng() * CHUNK_SIZE;
    }
    if (x < x0 || x >= x0 + CHUNK_SIZE || z < z0 || z >= z0 + CHUNK_SIZE) continue;
    if (validator(x, z)) return { x, z };
  }
  return null;
}

function addFlowerHead(pos, col, bend, phase, idx, vRef, hx, hy, hz, size, pal, rng, pph, style) {
  const baseY = hy;
  const cfg = style === 'daisy'
    ? { n: 12, width: 0.5, cup: 0.16, tiltMin: 0.35, tiltMax: 0.7 }
    : style === 'bell'
      ? { n: 5, width: 0.85, cup: 0.55, tiltMin: 0.7, tiltMax: 1.05 }
      : style === 'star'
        ? { n: 7, width: 0.62, cup: 0.22, tiltMin: 0.45, tiltMax: 0.85 }
        : { n: 6, width: 1.0, cup: 0.26, tiltMin: 0.45, tiltMax: 0.9 };
  const n = cfg.n;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + (rng() - 0.5) * (style === 'daisy' ? 0.06 : 0.22);
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const len = size * (0.86 + rng() * 0.3);
    const tilt = cfg.tiltMin + rng() * (cfg.tiltMax - cfg.tiltMin);
    const sinT = Math.sin(tilt);
    const perp = (0.16 + 0.08 * rng()) * len * cfg.width;
    const start = vRef.v;
    const push = (x, y, z, c, t) => {
      pos.push(x, y, z);
      col.push(c[0], c[1], c[2]);
      bend.push(t);
      phase.push(pph);
    };
    push(hx + ca * len * 0.05, baseY + 0.012 * len, hz + sa * len * 0.05, pal.base, 0.96);
    const midR = len * (0.48 + rng() * 0.12);
    const midY = baseY + sinT * midR + 0.03 * len;
    const midC = [mix(pal.base[0], pal.tip[0], 0.5), mix(pal.base[1], pal.tip[1], 0.5), mix(pal.base[2], pal.tip[2], 0.5)];
    push(hx + ca * midR - sa * perp, midY, hz + sa * midR + ca * perp, midC, 0.99);
    push(hx + ca * midR + sa * perp, midY, hz + sa * midR - ca * perp, midC, 0.99);
    const tipLift = style === 'bell' ? 0.35 : 0.12;
    push(hx + ca * len, baseY + sinT * len + tipLift * len, hz + sa * len, pal.tip, 1);
    idx.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
    vRef.v += 4;
  }
  // Bright centre with a soft glow halo.
  const c0 = vRef.v;
  const cr = size * (style === 'daisy' ? 0.11 : 0.17);
  const cy = baseY + 0.05 * size;
  pos.push(hx - cr, cy, hz, hx + cr, cy, hz, hx, cy + 0.02, hz - cr, hx, cy + 0.02, hz + cr);
  for (let i = 0; i < 4; i++) {
    col.push(pal.center[0], pal.center[1], pal.center[2]);
    bend.push(1);
    phase.push(pph);
  }
  idx.push(c0, c0 + 1, c0 + 2, c0, c0 + 1, c0 + 3);
  vRef.v += 4;
  // A few extra glow specks around the centre for softness.
  for (let g = 0; g < 3; g++) {
    const ga = (g / 3) * TAU + rng() * 0.6;
    const gr = size * (0.09 + rng() * 0.06);
    const gx = hx + Math.cos(ga) * gr;
    const gz = hz + Math.sin(ga) * gr;
    const gy = cy + (rng() - 0.5) * 0.04 * size;
    const start = vRef.v;
    const s = size * (0.05 + rng() * 0.04);
    pos.push(gx - s, gy, gz, gx + s, gy, gz, gx, gy + 0.02, gz - s, gx, gy + 0.02, gz + s);
    for (let i = 0; i < 4; i++) {
      col.push(pal.center[0] * 0.85, pal.center[1] * 0.85, pal.center[2] * 0.85);
      bend.push(1);
      phase.push(pph);
    }
    idx.push(start, start + 1, start + 2, start, start + 1, start + 3);
    vRef.v += 4;
  }
}

function buildFlowerGeometry(x0, z0, rng, count) {
  const pos = [];
  const col = [];
  const bend = [];
  const phase = [];
  const idx = [];
  const vRef = { v: 0 };
  const centers = [];
  for (let i = 0; i < 9; i++) {
    const s = pickFlowerSpot(x0, z0, rng, [], validFlower);
    if (s) centers.push(s);
  }
  const styles = ['pinwheel', 'daisy', 'bell', 'star', 'pinwheel', 'daisy'];
  for (let i = 0; i < count; i++) {
    const spot = pickFlowerSpot(x0, z0, rng, centers, validFlower);
    if (!spot) continue;
    const { x, z } = spot;
    const pal = pickPalette(rng);
    const h = 0.26 + rng() * 0.46;
    let size = 0.06 + rng() * 0.16;
    if (rng() < 0.18) size *= 1.7;
    if (rng() < 0.08) size *= 0.55;
    const y0 = -0.12;
    const lx = (rng() - 0.5) * 0.2;
    const lz = (rng() - 0.5) * 0.2;
    const pph = rng();
    const style = styles[Math.floor(rng() * styles.length)];
    // Stem: two crossed thin quads.
    for (let q = 0; q < 2; q++) {
      const ang = q * (Math.PI / 2) + rng() * 0.5;
      const wx = Math.cos(ang) * 0.013;
      const wz = Math.sin(ang) * 0.013;
      const start = vRef.v;
      pos.push(x - wx, y0, z - wz, x + wx, y0, z + wz, x + lx - wx * 0.7, y0 + h, z + lz - wz * 0.7, x + lx + wx * 0.7, y0 + h, z + lz + wz * 0.7);
      const cb = [0.02, 0.075, 0.05];
      const ct = [0.045, 0.15, 0.095];
      col.push(cb[0], cb[1], cb[2], cb[0], cb[1], cb[2], ct[0], ct[1], ct[2], ct[0], ct[1], ct[2]);
      bend.push(0, 0, 0.86, 0.86);
      phase.push(pph, pph, pph, pph);
      idx.push(start, start + 1, start + 2, start + 1, start + 3, start + 2);
      vRef.v += 4;
    }
    // Small leaf hint on the stem.
    if (rng() < 0.7) {
      const leafY = y0 + h * (0.35 + rng() * 0.3);
      const leafAng = rng() * TAU;
      const leafLen = 0.07 + rng() * 0.06;
      const lx2 = Math.cos(leafAng) * leafLen;
      const lz2 = Math.sin(leafAng) * leafLen;
      const start = vRef.v;
      pos.push(x + lx, leafY, z + lz, x + lx + lx2, leafY + 0.02, z + lz + lz2, x + lx - (lz2) * 0.35, leafY - 0.01, z + lz + (lx2) * 0.35);
      const lc = [0.05, 0.18, 0.1];
      col.push(lc[0], lc[1], lc[2], lc[0] * 0.7, lc[1] * 0.7, lc[2] * 0.7, lc[0] * 0.85, lc[1] * 0.85, lc[2] * 0.85);
      bend.push(0.6, 0.6, 0.6);
      phase.push(pph, pph, pph);
      idx.push(start, start + 1, start + 2);
      vRef.v += 3;
    }
    addFlowerHead(pos, col, bend, phase, idx, vRef, x + lx, y0 + h, z + lz, size, pal, rng, pph, style);
  }
  if (!vRef.v) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aBend', new THREE.Float32BufferAttribute(bend, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setIndex(idx);
  return g;
}

function buildSpriteGeometry(x0, z0, rng, count) {
  const pos = [];
  const col = [];
  const size = [];
  const phase = [];
  const sway = [];
  const centers = [];
  for (let i = 0; i < 9; i++) {
    const s = pickFlowerSpot(x0, z0, rng, [], validSprite);
    if (s) centers.push(s);
  }
  for (let i = 0; i < count; i++) {
    const spot = pickFlowerSpot(x0, z0, rng, centers, validSprite);
    if (!spot) continue;
    const p = pickPalette(rng);
    const k = 0.7 + rng() * 0.3;
    const c = [mix(p.base[0], p.tip[0], 0.55) * k, mix(p.base[1], p.tip[1], 0.55) * k, mix(p.base[2], p.tip[2], 0.55) * k];
    pos.push(spot.x, 0.16 + rng() * 0.4, spot.z);
    col.push(c[0], c[1], c[2]);
    size.push(0.04 + rng() * 0.07);
    phase.push(rng());
    sway.push(0.12 + rng() * 0.12);
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  return g;
}

function addLimb(list, a, b, r0, r1, c0, c1) {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, 5, 1, true);
  g.translate(0, len / 2, 0);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = Math.min(1, Math.max(0, pos.getY(i) / len));
    colors[i * 3] = mix(c0[0], c1[0], t);
    colors[i * 3 + 1] = mix(c0[1], c1[1], t);
    colors[i * 3 + 2] = mix(c0[2], c1[2], t);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  list.push(g);
}

const BARK_LOW = [0.024, 0.022, 0.03];
const BARK_HIGH = [0.068, 0.05, 0.062];
const CANOPY_PALETTE = [
  [0.82, 0.4, 0.56],
  [0.9, 0.52, 0.64],
  [0.72, 0.48, 0.86],
  [0.96, 0.64, 0.56],
  [0.86, 0.38, 0.52],
  [0.86, 0.78, 0.9],
];

function treeCanopyPoints(rng, centers, scale, canopyPerTree, offsetX, offsetZ) {
  const out = [];
  const per = Math.max(8, Math.floor((canopyPerTree * 2.6) / centers.length));
  for (const c of centers) {
    for (let k = 0; k < per; k++) {
      const a = rng() * TAU;
      const r = Math.pow(rng(), 0.62) * (0.55 + rng() * 0.95) * scale;
      const px = offsetX + c.x + Math.cos(a) * r * 1.3;
      const py = c.y + Math.sin(a) * r * 0.7 - rng() * 0.3 * scale;
      const pz = offsetZ + c.z + (rng() - 0.5) * 1.45 * scale;
      const base = CANOPY_PALETTE[Math.floor(rng() * CANOPY_PALETTE.length)];
      const lift = 0.85 + rng() * 0.45;
      out.push({
        x: px,
        y: py,
        z: pz,
        color: [base[0] * lift, base[1] * lift, base[2] * lift],
        size: (0.12 + rng() * 0.14) * (0.9 + scale * 0.1),
        phase: rng(),
        sway: 0.04 + rng() * 0.08,
      });
    }
  }
  return out;
}

function buildTreeAt(x, z, rng, scale, canopyPerTree) {
  const limbs = [];
  const base = new THREE.Vector3(x, -0.12, z);
  const leanX = (rng() - 0.5) * 0.8 * scale;
  const leanZ = (rng() - 0.5) * 0.6 * scale;
  const fork = new THREE.Vector3(x + leanX, 2.0 * scale, z + leanZ);
  addLimb(limbs, base, fork, 0.3 * scale, 0.15 * scale, BARK_LOW, BARK_HIGH);
  const dirs = [
    [-1.55, 1.75, 0.25],
    [1.4, 1.95, -0.2],
    [0.35, 2.2, -0.7],
    [-0.45, 1.65, 1.05],
    [0.95, 1.5, 0.9],
  ];
  const centers = [];
  for (const d of dirs) {
    const k = 0.82 + rng() * 0.3;
    const end = new THREE.Vector3(fork.x + d[0] * k * scale, fork.y + d[1] * k * scale, fork.z + d[2] * k * scale);
    addLimb(limbs, fork, end, 0.12 * scale, 0.045 * scale, BARK_LOW, BARK_HIGH);
    // A small side twig makes the crown read as a tree, not a bare fork.
    const mid = fork.clone().lerp(end, 0.58);
    const side = new THREE.Vector3(
      mid.x + (rng() - 0.5) * 1.1 * scale,
      mid.y + (0.55 + rng() * 0.35) * scale,
      mid.z + (rng() - 0.5) * 1.1 * scale,
    );
    addLimb(limbs, mid, side, 0.052 * scale, 0.024 * scale, BARK_LOW, BARK_HIGH);
    centers.push(end, side);
  }
  centers.push(new THREE.Vector3(fork.x + 0.2 * scale, fork.y + 2.35 * scale, fork.z + 0.25 * scale));
  const merged = mergeGeometries(limbs, false);
  for (const g of limbs) g.dispose();
  const pts = treeCanopyPoints(rng, centers, scale, canopyPerTree, 0, 0);
  return { bark: merged, pts };
}

function buildChunkBark(geos) {
  if (!geos.length) return null;
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

function addPointsToBuffers(buffers, pts) {
  for (const p of pts) {
    buffers.pos.push(p.x, p.y, p.z);
    buffers.col.push(p.color[0], p.color[1], p.color[2]);
    buffers.size.push(p.size);
    buffers.phase.push(p.phase);
    buffers.sway.push(p.sway);
  }
}

function buildPointsGeometry(buffers) {
  if (!buffers.pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(buffers.pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(buffers.col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(buffers.size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(buffers.phase, 1));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(buffers.sway, 1));
  return g;
}

export function buildChunkGeometry(cx, cz, counts) {
  const x0 = cx * CHUNK_SIZE;
  const z0 = cz * CHUNK_SIZE;
  const corners = [
    [x0, z0],
    [x0 + CHUNK_SIZE, z0],
    [x0, z0 + CHUNK_SIZE],
    [x0 + CHUNK_SIZE, z0 + CHUNK_SIZE],
    [x0 + CHUNK_SIZE / 2, z0 + CHUNK_SIZE / 2],
  ];
  if (corners.every(([x, z]) => inClearing(x, z, -1))) return {};

  const rng = mulberry32(chunkSeed(cx, cz));
  const grass = buildGrassGeometry(x0, z0, rng, counts.grass);
  const flowers = buildFlowerGeometry(x0, z0, rng, counts.flowers);
  const sprites = buildSpriteGeometry(x0, z0, rng, counts.sprites);

  const barkList = [];
  const canopy = { pos: [], col: [], size: [], phase: [], sway: [] };
  const treeRoll = rng();
  const treeCount = treeRoll < 0.14 ? 2 : treeRoll < 0.74 ? 1 : 0;
  for (let t = 0; t < treeCount; t++) {
    let spot = null;
    for (let k = 0; k < 9; k++) {
      const x = x0 + 5 + rng() * (CHUNK_SIZE - 10);
      const z = z0 + 5 + rng() * (CHUNK_SIZE - 10);
      if (validTree(x, z)) {
        spot = { x, z };
        break;
      }
    }
    if (!spot) continue;
    const scale = 0.82 + rng() * 0.48;
    const built = buildTreeAt(spot.x, spot.z, rng, scale, counts.canopy);
    barkList.push(built.bark);
    addPointsToBuffers(canopy, built.pts);
  }
  const bark = buildChunkBark(barkList);
  const canopyGeo = buildPointsGeometry(canopy);

  return { grass, flowers, sprites, bark, canopy: canopyGeo };
}

export function disposeChunkGeometry(parts) {
  if (!parts) return;
  for (const g of [parts.grass, parts.flowers, parts.sprites, parts.bark, parts.canopy]) g?.dispose?.();
}

/* ---------- landmark trees ---------- */

export const LANDMARK_TREES = [
  { x: 64, z: 136, scale: 1.2, seed: 9121 },
  { x: 40, z: 127, scale: 1.08, seed: 9133 },
  { x: -8, z: 99, scale: 1.14, seed: 9147 },
  { x: 12, z: 74, scale: 1.16, seed: 9159 },
  { x: 39, z: 53, scale: 1.02, seed: 9171 },
  { x: -35, z: 57, scale: 1.1, seed: 9187 },
];

export function buildLandmarkTree(tree, canopyPerTree = 76) {
  const rng = mulberry32(tree.seed);
  const built = buildTreeAt(0, 0, rng, 1, canopyPerTree);
  const buffers = { pos: [], col: [], size: [], phase: [], sway: [] };
  addPointsToBuffers(buffers, built.pts);
  return { bark: built.bark, canopy: buildPointsGeometry(buffers) };
}

/* ---------- lotus ponds ---------- */

export function buildBloomGeometry(variant) {
  const rng = mulberry32(variant === 'rose' ? 311 : variant === 'ivory' ? 733 : 977);
  const parts = [];
  LAYERS.forEach((layer, li) => {
    const baseRngSeed = rng() * 1e9;
    for (let k = 0; k < layer.count; k++) {
      const r = mulberry32((baseRngSeed + k * 131) >>> 0);
      const angle = layer.offset + (k / layer.count) * TAU + (r() - 0.5) * 0.08;
      const roll = (r() - 0.5) * 0.1;
      const g = createPetalGeometry(variant, li >= 2);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(layer.tilt * 0.9 * layer.spread, angle, roll, 'YXZ'));
      const pos = new THREE.Vector3(0, layer.y, 0.02 + li * 0.012);
      const scale = new THREE.Vector3(layer.width * (0.94 + r() * 0.1), layer.length * (0.94 + r() * 0.1), 1.03);
      g.applyMatrix4(new THREE.Matrix4().compose(pos, q, scale));
      parts.push(g);
    }
  });
  const merged = mergeGeometries(parts, false);
  for (const g of parts) g.dispose();
  merged.computeBoundingSphere();
  return merged;
}

const POND_LOTUS = [
  [
    { lx: -5.6, lz: 1.6, variant: 'rose', scale: 1.15, rot: 0.4 },
    { lx: 1.8, lz: 2.4, variant: 'ivory', scale: 1.02, rot: 2.1 },
    { lx: 5.4, lz: -1.2, variant: 'pink', scale: 0.98, rot: 3.9 },
    { lx: -1.2, lz: -2.8, variant: 'rose', scale: 0.86, rot: 1.3 },
    { lx: -3.4, lz: -0.6, variant: 'pink', scale: 0.76, rot: 5.1 },
    { lx: 2.6, lz: -0.9, variant: 'ivory', scale: 0.72, rot: 2.8 },
  ],
  [
    { lx: -4.8, lz: 1.2, variant: 'pink', scale: 1.1, rot: 0.9 },
    { lx: 2.2, lz: 1.8, variant: 'rose', scale: 0.98, rot: 2.4 },
    { lx: 4.4, lz: -1.5, variant: 'ivory', scale: 0.92, rot: 4.2 },
    { lx: -1.5, lz: -2.1, variant: 'ivory', scale: 0.8, rot: 1.6 },
    { lx: -3.0, lz: -0.4, variant: 'rose', scale: 0.72, rot: 5.5 },
    { lx: 0.8, lz: 0.2, variant: 'pink', scale: 0.66, rot: 3.1 },
  ],
];

export function getPondLotusList() {
  const list = [];
  JOURNEY_PONDS.forEach((pond, pi) => {
    const items = POND_LOTUS[pi] || [];
    for (const item of items) {
      list.push({
        x: pond.x + item.lx,
        z: pond.z + item.lz,
        variant: item.variant,
        scale: item.scale,
        rot: item.rot,
      });
    }
  });
  return list;
}

export function getPondPadList() {
  const rng = mulberry32(0x77a1);
  const list = [];
  JOURNEY_PONDS.forEach((pond, pi) => {
    const items = POND_LOTUS[pi] || [];
    let placed = 0;
    let tries = 0;
    while (placed < 10 && tries < 80) {
      tries++;
      const a = rng() * TAU;
      const r = 0.25 + rng() * 0.62;
      const lx = Math.cos(a) * pond.rx * r;
      const lz = Math.sin(a) * pond.rz * r;
      let clash = false;
      for (const l of items) {
        if (Math.hypot(l.lx - lx, l.lz - lz) < 1.7) {
          clash = true;
          break;
        }
      }
      if (clash) continue;
      list.push({
        x: pond.x + lx,
        z: pond.z + lz,
        scale: 0.45 + rng() * 0.55,
        rot: rng() * TAU,
        phase: rng() * TAU,
      });
      placed++;
    }
  });
  return list;
}

/* ---------- sky hearts and atmosphere ---------- */

const SKY_HEART_SPECS = [
  { center: [18, 11.5, 104], size: 2.3, phase: 6.05, color: [1.5, 0.66, 0.92] },
  { center: [-22, 14, 76], size: 2.15, phase: 2.75, color: [1.42, 1.12, 0.72] },
  { center: [-36, 16.5, 22], size: 2.2, phase: 5.73, color: [1.05, 0.78, 1.35] },
  { center: [2, 16.5, 10], size: 2.35, phase: 2.44, color: [1.5, 0.86, 0.98] },
];

export function buildSkyHeartGeometry() {
  const rng = mulberry32(0x4ea27);
  const pos = [];
  const col = [];
  const center = [];
  const local = [];
  const phase = [];
  const size = [];
  for (const spec of SKY_HEART_SPECS) {
    const n = 88;
    for (let i = 0; i < n; i++) {
      const t = (i / n) * TAU + (rng() - 0.5) * 0.05;
      const hx = (16 * Math.pow(Math.sin(t), 3)) / 16;
      const hy = (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16;
      const lx = hx * spec.size * (1 - rng() * 0.06);
      const ly = (hy * 0.92 + 0.08) * spec.size + (rng() - 0.5) * 0.12;
      const lz = (rng() - 0.5) * 0.35;
      pos.push(0, 0, 0);
      col.push(spec.color[0], spec.color[1], spec.color[2]);
      center.push(spec.center[0], spec.center[1], spec.center[2]);
      local.push(lx, ly, lz);
      phase.push(spec.phase);
      size.push(0.18 + rng() * 0.14);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 3));
  g.setAttribute('aLocal', new THREE.Float32BufferAttribute(local, 3));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  return g;
}

export function buildAmbientPointsGeometry(kind) {
  const rng = mulberry32(kind === 'fireflies' ? 0xf1e1 : kind === 'companion' ? 0xc04a : 0xd057);
  const pos = [];
  const col = [];
  const size = [];
  const phase = [];
  const sway = [];
  const palette = kind === 'fireflies'
    ? [[1.65, 1.3, 0.7], [1.45, 1.5, 0.82], [1.7, 1.05, 0.72], [1.2, 1.45, 1.05], [1.55, 0.95, 1.25]]
    : kind === 'companion'
      ? [[1.7, 1.25, 0.72], [1.65, 0.95, 1.05], [1.5, 1.4, 0.95], [1.4, 0.95, 1.25]]
      : [[0.95, 1.1, 1.45], [1.2, 1.15, 1.35], [1.35, 1.15, 0.95], [1.25, 1.05, 1.3]];
  const count = kind === 'fireflies' ? 110 : kind === 'companion' ? 36 : 130;
  for (let i = 0; i < count; i++) {
    let x;
    let y;
    let z;
    if (kind === 'fireflies') {
      x = (rng() - 0.5) * 62;
      y = 0.35 + rng() * 5.2;
      z = (rng() - 0.5) * 62;
      if (rng() < 0.3) y = 0.3 + rng() * 1.6;
    } else if (kind === 'companion') {
      x = (rng() * 2 - 1) * 3.4;
      y = -1.4 + rng() * 3.4;
      z = -7.2 + rng() * 9.0;
    } else {
      x = (rng() - 0.5) * 48;
      y = 0.25 + rng() * 9.5;
      z = (rng() - 0.5) * 48;
    }
    const c = palette[Math.floor(rng() * palette.length)];
    const lift = 0.8 + rng() * 0.4;
    pos.push(x, y, z);
    col.push(c[0] * lift, c[1] * lift, c[2] * lift);
    size.push(kind === 'fireflies' ? 0.052 + rng() * 0.06 : kind === 'companion' ? 0.045 + rng() * 0.045 : 0.022 + rng() * 0.032);
    phase.push(rng());
    sway.push(kind === 'fireflies' ? 1.5 + rng() * 1.6 : kind === 'companion' ? 0.9 + rng() * 0.9 : 0.7 + rng() * 0.8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));
  return g;
}
