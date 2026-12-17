import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp, mulberry32 } from './formations';

const DELAY_ZONE = 0.36;
const RNG_SEED = 0x51ed270b;

const BURST_HEX = ['#ffb0c2', '#ffd689', '#ffe8c4', '#ff8caa', '#fff2d6', '#ffc66e', '#c9e5ff'];
const BURST_PALETTE = BURST_HEX.map((hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
});

const vertexShader = /* glsl */ `
  attribute vec3 aTarget;
  attribute vec3 aCtrl;
  attribute vec3 aColorFrom;
  attribute vec3 aColorTo;
  attribute float aDelay;
  attribute float aSeed;
  attribute float aSize;
  attribute float aGroup;

  uniform float uTime;
  uniform float uStart;
  uniform float uDuration;
  uniform float uPixelScale;
  uniform float uHoverYes;
  uniform float uHoverNo;
  uniform float uIntensity;
  uniform float uSparkle;
  uniform float uSoft;
  uniform float uDriftScale;
  uniform float uTextFade;
  uniform float uCelebrate;
  uniform float uHeartEnd;
  uniform float uTextEnd;

  varying vec3 vColor;
  varying float vTextFade;
  varying float vSpark;

  const float DELAY_ZONE = ${DELAY_ZONE.toFixed(2)};

  void main() {
    float raw = (uTime - uStart) / max(uDuration, 0.0001);
    float travel = 1.0 - DELAY_ZONE * aDelay;
    float p = clamp((raw - DELAY_ZONE * aDelay) / max(travel, 0.0001), 0.0, 1.0);
    float e = p * p * p * (p * (p * 6.0 - 15.0) + 10.0);

    vec3 a = mix(mix(position, aCtrl, e), mix(aCtrl, aTarget, e), e);

    // Tiny, slow drift once a particle has settled. It keeps the text alive
    // without ever softening the letter shapes.
    float settled = smoothstep(0.91, 1.0, p);
    vec3 drift = vec3(
      sin(uTime * 0.62 + aSeed * 61.0),
      sin(uTime * 0.53 + aSeed * 47.0 + 1.3),
      cos(uTime * 0.41 + aSeed * 33.0)
    );
    a += drift * settled * (0.009 + 0.017 * fract(aSeed * 7.31)) * uDriftScale;

    float textFade = 1.0;
    if (uCelebrate > 0.5 && float(gl_VertexID) >= uHeartEnd && float(gl_VertexID) < uTextEnd) {
      textFade = uTextFade;
    }

    vec4 mvPosition = modelViewMatrix * vec4(a, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float hover = 0.0;
    if (aGroup > 1.5 && aGroup < 2.5) hover = uHoverYes;
    else if (aGroup > 2.5 && aGroup < 3.5) hover = uHoverNo;
    float soft = (aGroup > 3.5) ? uSoft : 0.0;

    float shimmer = 0.82 + 0.18 * sin(uTime * (1.25 + aSeed * 1.9) + aSeed * 86.0);
    float pop = 1.0 + 0.08 * sin(3.14159265 * p);
    float sizeBoost = 1.0 + hover * 0.5 + uSparkle * 0.14 + soft * 0.2;
    float pointSize = aSize * pop * sizeBoost * uPixelScale / max(1.0, -mvPosition.z);
    pointSize *= 0.92 + 0.14 * shimmer;
    pointSize *= max(textFade, 0.0);
    gl_PointSize = clamp(pointSize, 0.0, 84.0);

    vec3 col = mix(aColorFrom, aColorTo, e);
    col *= uIntensity * (0.86 + 0.22 * shimmer) * (1.0 + hover * 0.55 + uSparkle * 0.16 + soft * 0.42);
    vColor = col;
    vSpark = shimmer + hover * 0.4;
    vTextFade = textFade;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uReveal;
  varying vec3 vColor;
  varying float vSpark;
  varying float vTextFade;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;
    if (vTextFade < 0.01) discard;

    float core = exp(-d * d * 8.0);
    float halo = exp(-d * d * 2.4) * 0.34;
    float edge = 1.0 - smoothstep(0.7, 1.0, d);
    float alpha = (core + halo) * edge;
    alpha *= vTextFade;

    vec3 col = vColor * (0.72 + core * 0.8) * vTextFade;
    gl_FragColor = vec4(col, alpha * uReveal);
  }
`;

function easeQuintic(p) {
  return p * p * p * (p * (p * 6 - 15) + 10);
}

function initialStageForMount(name) {
  if (name === 'scatter' || name === 'main' || name === 'question' || name === 'buttons' || name === 'soft' || name === 'celebrate') {
    return name;
  }
  return 'buttons';
}

function buildRuntime(formationSet, initName) {
  const { total } = formationSet;
  const heartEnd = Math.round(total * 0.115);
  const textEnd = heartEnd + Math.round(total * 0.47) + Math.round(total * 0.335);
  const init = formationSet.getTargets(initName);
  const start = new Float32Array(init.pos);
  const target = new Float32Array(init.pos);
  const ctrl = new Float32Array(init.pos);
  const delays = new Float32Array(total);
  const fromCol = new Float32Array(init.col);
  const toCol = new Float32Array(init.col);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(start, 3));
  geometry.setAttribute('aTarget', new THREE.BufferAttribute(target, 3));
  geometry.setAttribute('aCtrl', new THREE.BufferAttribute(ctrl, 3));
  geometry.setAttribute('aColorFrom', new THREE.BufferAttribute(fromCol, 3));
  geometry.setAttribute('aColorTo', new THREE.BufferAttribute(toCol, 3));
  geometry.setAttribute('aDelay', new THREE.BufferAttribute(delays, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(formationSet.seeds, 1));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(formationSet.sizes, 1));
  geometry.setAttribute('aGroup', new THREE.BufferAttribute(formationSet.groups, 1));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 5.5, 0), 60);

  const now = performance.now() / 1000;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: now },
      uStart: { value: now - 5000 },
      uDuration: { value: 1 },
      uPixelScale: { value: 1400 },
      uHoverYes: { value: 0 },
      uHoverNo: { value: 0 },
      uIntensity: { value: 1.04 },
      uSparkle: { value: 0 },
      uSoft: { value: 0 },
      uReveal: { value: 1 },
      uTextFade: { value: 1 },
      uCelebrate: { value: 0 },
      uHeartEnd: { value: heartEnd },
      uTextEnd: { value: textEnd },
      uDriftScale: { value: formationSet.layout.driftScale },
    },
    vertexShader,
    fragmentShader,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });

  return {
    start,
    target,
    ctrl,
    delays,
    fromCol,
    toCol,
    geometry,
    material,
    transitionCount: 0,
    burstCount: 0,
  };
}

function applyTransition(runtime, formationSet, name, newTargets, now, duration) {
  const { total, layout } = formationSet;
  const { start, target, ctrl, delays, fromCol, toCol, material } = runtime;
  const { worldWidth } = layout;
  const rng = mulberry32((layout.seed ^ (name.length * 7919) ^ (++runtime.transitionCount * 104729)) >>> 0);

  const oldStart = material.uniforms.uStart.value;
  const oldDuration = Math.max(0.0001, material.uniforms.uDuration.value);
  const raw = (now - oldStart) / oldDuration;

  const heartEnd = Math.round(total * 0.115);
  const line1End = heartEnd + Math.round(total * 0.47);
  const line2End = line1End + Math.round(total * 0.335);

  for (let i = 0; i < total; i++) {
    const o = i * 3;
    const tx = target[o];
    const ty = target[o + 1];
    const tz = target[o + 2];
    const nx = newTargets.pos[o];
    const ny = newTargets.pos[o + 1];
    const nz = newTargets.pos[o + 2];
    const dxT = nx - tx;
    const dyT = ny - ty;
    const dzT = nz - tz;
    const unchanged = dxT * dxT + dyT * dyT + dzT * dzT < 1e-8;

    if (unchanged) {
      start[o] = tx;
      start[o + 1] = ty;
      start[o + 2] = tz;
      ctrl[o] = tx;
      ctrl[o + 1] = ty;
      ctrl[o + 2] = tz;
      delays[i] = 0;
      fromCol[o] = newTargets.col[o];
      fromCol[o + 1] = newTargets.col[o + 1];
      fromCol[o + 2] = newTargets.col[o + 2];
      toCol[o] = newTargets.col[o];
      toCol[o + 1] = newTargets.col[o + 1];
      toCol[o + 2] = newTargets.col[o + 2];
      continue;
    }

    // Where is this particle right now in the old transition?
    const oldDelay = delays[i];
    const oldTravel = 1 - DELAY_ZONE * oldDelay;
    const oldP = clamp((raw - DELAY_ZONE * oldDelay) / Math.max(0.0001, oldTravel), 0, 1);
    const oldE = easeQuintic(oldP);

    const sx = start[o];
    const sy = start[o + 1];
    const sz = start[o + 2];
    const cxOld = ctrl[o];
    const cyOld = ctrl[o + 1];
    const czOld = ctrl[o + 2];

    const ax = (1 - oldE) * (1 - oldE) * sx + 2 * (1 - oldE) * oldE * cxOld + oldE * oldE * tx;
    const ay = (1 - oldE) * (1 - oldE) * sy + 2 * (1 - oldE) * oldE * cyOld + oldE * oldE * ty;
    const az = (1 - oldE) * (1 - oldE) * sz + 2 * (1 - oldE) * oldE * czOld + oldE * oldE * tz;

    const colOld = [
      fromCol[o] + (toCol[o] - fromCol[o]) * oldE,
      fromCol[o + 1] + (toCol[o + 1] - fromCol[o + 1]) * oldE,
      fromCol[o + 2] + (toCol[o + 2] - fromCol[o + 2]) * oldE,
    ];

    // New start is the exact current point, so transitions blend seamlessly.
    start[o] = ax;
    start[o + 1] = ay;
    start[o + 2] = az;
    target[o] = nx;
    target[o + 1] = ny;
    target[o + 2] = nz;

    const dx = nx - ax;
    const dy = ny - ay;
    const dz = nz - az;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.0001;
    const mx = (ax + nx) * 0.5;
    const my = (ay + ny) * 0.5;
    const mz = (az + nz) * 0.5;
    const hlen = Math.hypot(dx, dy) || 1;
    const lateral = (rng() * 2 - 1) * len * 0.23;
    const lift = len * (name === 'burst' ? 0.2 : 0.055) * (0.5 + rng());
    ctrl[o] = mx + (-dy / hlen) * lateral;
    ctrl[o + 1] = my + (dx / hlen) * lateral * 0.55 + lift + (rng() - 0.5) * len * 0.08;
    ctrl[o + 2] = mz + (rng() * 2 - 1) * len * (name === 'burst' ? 0.3 : 0.2);

    fromCol[o] = colOld[0];
    fromCol[o + 1] = colOld[1];
    fromCol[o + 2] = colOld[2];
    toCol[o] = newTargets.col[o];
    toCol[o + 1] = newTargets.col[o + 1];
    toCol[o + 2] = newTargets.col[o + 2];

    let delay = 0;
    const xn = clamp((nx / (worldWidth * 0.5)) * 0.5 + 0.5, 0, 1);
    if (name === 'burst') {
      delay = rng() * 0.26;
    } else if (name === 'celebrate') {
      if (i < heartEnd) delay = 0.02 + rng() * 0.14;
      else if (i < line1End) delay = 0.05 + 0.28 * xn + rng() * 0.06;
      else if (i < line2End) delay = 0.1 + 0.25 * xn + rng() * 0.06;
      else delay = 0.08 + rng() * 0.28;
    } else {
      delay = 0.02 + 0.29 * xn + rng() * 0.07;
    }
    delays[i] = clamp(delay, 0, 0.42);
  }

  material.uniforms.uStart.value = now;
  material.uniforms.uDuration.value = duration;

  const { geometry } = runtime;
  geometry.attributes.position.needsUpdate = true;
  geometry.attributes.aTarget.needsUpdate = true;
  geometry.attributes.aCtrl.needsUpdate = true;
  geometry.attributes.aColorFrom.needsUpdate = true;
  geometry.attributes.aColorTo.needsUpdate = true;
  geometry.attributes.aDelay.needsUpdate = true;
}

function triggerBurst(runtime, formationSet) {
  const { total, layout } = formationSet;
  const { target } = runtime;
  const rng = mulberry32((layout.seed ^ (++runtime.burstCount * 2654435761)) >>> 0);
  const pos = new Float32Array(total * 3);
  const col = new Float32Array(total * 3);
  const softMaxX = layout.worldWidth * 0.6;
  const softMaxY = layout.worldTop + 1.2;
  const centerY = layout.centerY;

  for (let i = 0; i < total; i++) {
    const o = i * 3;
    const tx = target[o];
    const ty = target[o + 1];
    const tz = target[o + 2];
    const dx = tx;
    const dy = ty - centerY;
    const len = Math.hypot(dx, dy) || 1;
    const rx = dx / len;
    const ry = dy / len;
    const spread = 1.8 + rng() * 4.6;

    let nx = tx + rx * spread + (rng() - 0.5) * 3.2;
    let ny = ty + Math.max(ry, -0.15) * spread * 0.9 + 1.4 + rng() * 4.4;
    let nz = tz + (rng() - 0.5) * 4.6;
    // Soft compression keeps the burst in view without piling particles on an edge.
    if (Math.abs(nx) > softMaxX) nx = Math.sign(nx) * (softMaxX + (Math.abs(nx) - softMaxX) * 0.35);
    if (ny > softMaxY) ny = softMaxY + (ny - softMaxY) * 0.4;
    pos[o] = nx;
    pos[o + 1] = ny;
    pos[o + 2] = nz;

    const color = BURST_PALETTE[Math.floor(rng() * BURST_PALETTE.length) % BURST_PALETTE.length];
    const lift = 0.95 + rng() * 0.16;
    col[o] = color[0] * lift;
    col[o + 1] = color[1] * lift;
    col[o + 2] = color[2] * lift;
  }

  const now = performance.now() / 1000;
  applyTransition(runtime, formationSet, 'burst', { pos, col }, now, 1.15);
}

export default function DroneSwarm({ formationSet, formation, live, initialStage }) {
  const { gl, camera } = useThree();
  const runtimeRef = useRef(null);
  const lastIdRef = useRef(formation.id);
  const mountedRef = useRef(false);

  const runtime = useMemo(() => {
    const built = buildRuntime(formationSet, initialStageForMount(initialStage || formation.name));
    runtimeRef.current = built;
    return built;
    // The component is remounted with a key when the layout mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formationSet]);

  useEffect(() => {
    return () => {
      runtime.geometry.dispose();
      runtime.material.dispose();
      if (runtimeRef.current === runtime) runtimeRef.current = null;
    };
  }, [runtime]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      lastIdRef.current = formation.id;
      return;
    }
    if (lastIdRef.current === formation.id) return;
    lastIdRef.current = formation.id;

    const current = runtimeRef.current;
    if (!current) return;
    if (formation.name === 'burst') {
      triggerBurst(current, formationSet);
      return;
    }
    const next = formationSet.getTargets(formation.name);
    const durations = { main: 5.0, question: 4.7, buttons: 4.3, soft: 2.8, celebrate: 4.9 };
    applyTransition(current, formationSet, formation.name, next, performance.now() / 1000, durations[formation.name] || 3.2);
  }, [formation.id, formation.name, formationSet]);

  useFrame((state, delta) => {
    const current = runtimeRef.current;
    if (!current) return;
    const now = performance.now() / 1000;
    const uniforms = current.material.uniforms;
    const fovRad = THREE.MathUtils.degToRad(camera.fov || 40);
    uniforms.uTime.value = now;
    uniforms.uPixelScale.value = gl.domElement.height / (2 * Math.tan(fovRad / 2));
    uniforms.uReveal.value = typeof live?.current?.droneReveal === 'number' ? live.current.droneReveal : 1;

    const hover = live?.current?.hover;
    const yesTarget = hover === 'yes' ? 1 : 0;
    const noTarget = hover === 'no' ? 1 : 0;
    const dt = Math.min(0.05, delta || 0.016);
    const celebrate = formation?.name === 'celebrate';
    uniforms.uCelebrate.value = celebrate ? 1 : 0;
    const lyricsActive = !!live?.current?.songStarted && !live?.current?.songFinished;
    const targetTextFade = celebrate && lyricsActive ? 0 : 1;
    uniforms.uTextFade.value = THREE.MathUtils.damp(uniforms.uTextFade.value, targetTextFade, 3, dt);
    uniforms.uHoverYes.value = THREE.MathUtils.damp(uniforms.uHoverYes.value, yesTarget, 7, dt);
    uniforms.uHoverNo.value = THREE.MathUtils.damp(uniforms.uHoverNo.value, noTarget, 7, dt);

    const mood = live?.current?.mood || 'calm';
    const sparkTarget = mood === 'yes' ? 1 : 0;
    uniforms.uSparkle.value = THREE.MathUtils.damp(uniforms.uSparkle.value, sparkTarget, 2.4, dt);
    const softTarget = mood === 'no' ? 1 : 0;
    uniforms.uSoft.value = THREE.MathUtils.damp(uniforms.uSoft.value, softTarget, 2.4, dt);
    const intensityTarget = mood === 'yes' ? 1.26 : mood === 'no' ? 0.98 : 1.04;
    uniforms.uIntensity.value = THREE.MathUtils.damp(uniforms.uIntensity.value, intensityTarget, 1.8, dt);
    void state;
  });

  return <points geometry={runtime.geometry} material={runtime.material} frustumCulled={false} renderOrder={4} />;
}
