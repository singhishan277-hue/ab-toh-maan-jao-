import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { MeshReflectorMaterial } from '@react-three/drei';
import * as THREE from 'three';
import { mulberry32 } from './formations';

const POND = { rx: 9.85, rz: 6.3, z: 0.5 };

/* ---------- geometry builders ---------- */

export function createPondGeometry(rx, rz, seed = 1) {
  const N = 112;
  const shape = new THREE.Shape();
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const wobble = 1 + 0.036 * Math.sin(3 * t + 0.6 + seed) + 0.022 * Math.sin(5 * t + 2.0) + 0.012 * Math.cos(7 * t + 1.2);
    const x = Math.cos(t) * rx * wobble;
    const y = Math.sin(t) * rz * wobble;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function createBankGeometry() {
  const N = 112;
  const rx = POND.rx * 1.13;
  const rz = POND.rz * 1.125;
  const shape = new THREE.Shape();
  for (let i = 0; i < N; i++) {
    const t = (i / N) * Math.PI * 2;
    const wobble = 1 + 0.045 * Math.sin(3 * t + 0.9) + 0.03 * Math.sin(5 * t + 1.4) + 0.015 * Math.cos(8 * t + 0.2);
    const x = Math.cos(t) * rx * wobble;
    const y = Math.sin(t) * rz * wobble;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return new THREE.ShapeGeometry(shape);
}

function createDistortionTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n =
        0.5 +
        0.24 * Math.sin(u * Math.PI * 2 * 3 + Math.sin(v * Math.PI * 2 * 2) * 1.5) +
        0.16 * Math.sin(v * Math.PI * 2 * 4 + Math.cos(u * Math.PI * 2 * 2) * 1.2) +
        0.1 * Math.sin((u + v) * Math.PI * 2 * 5);
      const c = Math.max(0, Math.min(255, n * 255));
      const idx = (y * size + x) * 4;
      data[idx] = c;
      data[idx + 1] = c;
      data[idx + 2] = c;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1.6, 1.1);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function createLilyGeometry() {
  const notch = 0.3;
  const start = notch * 0.5;
  const end = Math.PI * 2 - notch * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(Math.cos(start) * 0.98, Math.sin(start) * 0.98);
  shape.absarc(0, 0, 1, start, end, false);
  shape.lineTo(0, 0);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape, 48);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.5 + 0.5, pos.getY(i) * 0.5 + 0.5);
  }
  uv.needsUpdate = true;
  return geo;
}

export function createLilyTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;
  const grad = ctx.createRadialGradient(cx - 20, cy - 24, 10, cx, cy, 132);
  grad.addColorStop(0, '#2f775c');
  grad.addColorStop(0.55, '#1a5a45');
  grad.addColorStop(0.88, '#0e3d31');
  grad.addColorStop(1, '#0a2d27');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(150, 207, 160, 0.2)';
  ctx.lineWidth = 1.7;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.quadraticCurveTo(Math.cos(a + 0.09) * 62, Math.sin(a + 0.09) * 62, Math.cos(a) * 124, Math.sin(a) * 124);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(178, 224, 170, 0.28)';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ---------- lotus petal geometry ---------- */

const PETAL_PALETTES = {
  pink: {
    base: [1.0, 0.89, 0.86],
    mid: [1.0, 0.61, 0.75],
    tip: [0.86, 0.28, 0.52],
  },
  rose: {
    base: [1.0, 0.84, 0.84],
    mid: [0.99, 0.5, 0.68],
    tip: [0.78, 0.2, 0.44],
  },
  ivory: {
    base: [1.0, 0.985, 0.94],
    mid: [1.0, 0.9, 0.89],
    tip: [1.0, 0.67, 0.8],
  },
};

function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function petalColor(v, variant) {
  const p = PETAL_PALETTES[variant] || PETAL_PALETTES.rose;
  if (v < 0.5) return mix3(p.base, p.mid, Math.pow(v / 0.5, 1.25));
  return mix3(p.mid, p.tip, Math.pow((v - 0.5) / 0.5, 1.15));
}

export function createPetalGeometry(variant, inner = false) {
  const segU = 8;
  const segV = 16;
  const length = 1;
  const width = inner ? 0.46 : 0.56;
  const cup = inner ? 0.3 : 0.25;
  const bend = inner ? 0.28 : 0.38;

  const positions = [];
  const colors = [];
  const indices = [];
  const normDen = Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * 0.44)), 0.56);

  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    const wNorm = Math.pow(Math.max(0, Math.sin(Math.PI * (0.12 + 0.88 * v))), 0.56) / normDen;
    const halfW = width * wNorm;
    // Bow gently outward, then curl the tip back up like a real lotus petal.
    const centerZ = bend * (1.32 * v - 1.62 * v * v + 0.48 * v * v * v);
    const cupEnvelope = Math.pow(Math.sin(Math.PI * Math.min(1, v * 0.98)), 0.68);
    for (let i = 0; i <= segU; i++) {
      const u = -1 + (2 * i) / segU;
      const au = Math.abs(u);
      const x = u * halfW;
      const y = length * (0.02 + v * 0.96);
      const z = centerZ - cup * Math.pow(au, 1.7) * cupEnvelope - 0.05 * Math.pow(v, 3.0) * au * au;
      positions.push(x, y, z);
      const col = petalColor(v, variant);
      // A soft highlight near the middle of each petal.
      const rib = 1.0 + 0.07 * Math.exp(-au * au * 8.0) * Math.sin(Math.PI * v);
      colors.push(col[0] * rib, col[1] * rib, col[2] * rib);
    }
  }
  for (let j = 0; j < segV; j++) {
    for (let i = 0; i < segU; i++) {
      const a = j * (segU + 1) + i;
      const b = a + 1;
      const c = a + segU + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export const LAYERS = [
  { geo: 'outer', count: 8, tilt: 1.38, offset: 0.0, length: 1.02, width: 1.0, y: 0.055, spread: 1.0 },
  { geo: 'outer', count: 8, tilt: 1.14, offset: Math.PI / 8, length: 0.97, width: 0.96, y: 0.085, spread: 0.96 },
  { geo: 'inner', count: 8, tilt: 0.9, offset: Math.PI / 16, length: 0.9, width: 0.95, y: 0.115, spread: 0.93 },
  { geo: 'inner', count: 6, tilt: 0.62, offset: 0.22, length: 0.8, width: 0.88, y: 0.145, spread: 0.88 },
];

const FLOWER_SETS = {
  wide: [
    { position: [-3.55, 0.08, 3.15], scale: 1.46, rot: 0.35, phase: 0.2, variant: 'rose' },
    { position: [3.25, 0.08, 2.25], scale: 1.28, rot: 2.2, phase: 1.7, variant: 'ivory' },
    { position: [-6.1, 0.08, -1.5], scale: 0.95, rot: 4.1, phase: 3.3, variant: 'pink' },
    { position: [6.2, 0.08, -1.35], scale: 1.0, rot: 1.0, phase: 5.0, variant: 'ivory' },
    { position: [-0.95, 0.08, -2.7], scale: 0.8, rot: 2.9, phase: 2.6, variant: 'rose' },
    { position: [1.55, 0.08, 4.35], scale: 0.8, rot: 5.2, phase: 4.2, variant: 'pink' },
  ],
  tall: [
    { position: [-2.65, 0.08, 2.75], scale: 1.22, rot: 0.4, phase: 0.2, variant: 'rose' },
    { position: [2.75, 0.08, 1.55], scale: 1.12, rot: 2.0, phase: 1.7, variant: 'ivory' },
    { position: [-4.95, 0.08, -1.8], scale: 0.9, rot: 4.0, phase: 3.3, variant: 'pink' },
    { position: [5.05, 0.08, -1.6], scale: 0.92, rot: 1.0, phase: 5.0, variant: 'ivory' },
    { position: [-0.55, 0.08, -2.8], scale: 0.74, rot: 2.8, phase: 2.6, variant: 'rose' },
  ],
};

/* ---------- water ---------- */

function Water({ live, lowPower, reflRes }) {
  const pondGeo = useMemo(() => createPondGeometry(POND.rx, POND.rz, 1.2), []);
  const overlayGeo = useMemo(() => {
    const g = createPondGeometry(POND.rx * 0.994, POND.rz * 0.994, 1.2);
    return g;
  }, []);
  const bankGeo = useMemo(() => createBankGeometry(), []);
  const distortionMap = useMemo(() => createDistortionTexture(), []);

  const overlayMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uGlow: { value: 0 },
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        vertexShader: /* glsl */ `
          varying vec2 vP;
          void main() {
            vP = position.xy / vec2(${POND.rx.toFixed(2)}, ${POND.rz.toFixed(2)});
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uGlow;
          varying vec2 vP;

                      float ring(vec2 p, vec2 c, float speed, float freq, float off, float reach) {
            float d = length(p - c);
            float ph = fract(uTime * speed + off - d * freq);
            float pulse = smoothstep(0.02, 0.09, ph) * (1.0 - smoothstep(0.09, 0.34, ph));
            return pulse * (1.0 - smoothstep(reach * 0.6, reach, d));
          }

          float softNoise(vec2 p, float t) {
            return 0.5 + 0.5 * sin(p.x * 7.0 + t * 0.6 + sin(p.y * 5.0 - t * 0.4) * 1.2);
          }

          void main() {
            vec2 p = vP;
            float r = length(p);
            float edge = 1.0 - smoothstep(0.86, 1.0, r);

            float ripples = 0.0;
            ripples += ring(p, vec2(-0.39, 0.29), 0.11, 4.6, 0.13, 0.62) * 0.55;
            ripples += ring(p, vec2(0.33, 0.17), 0.095, 5.0, 0.48, 0.60) * 0.5;
            ripples += ring(p, vec2(-0.08, -0.46), 0.085, 4.2, 0.77, 0.72) * 0.45;
            ripples += ring(p, vec2(0.62, -0.17), 0.12, 5.4, 0.26, 0.48) * 0.4;
            ripples += ring(p, vec2(-0.64, -0.3), 0.1, 4.8, 0.62, 0.5) * 0.38;
            // Soft irregular waves so ripples don't read as perfect rings.
            float waveA = sin(p.x * 14.0 + uTime * 0.7 + sin(p.y * 6.0 - uTime * 0.35) * 1.4);
            float waveB = sin(p.y * 12.0 - uTime * 0.55 + sin(p.x * 5.0 + uTime * 0.28) * 1.2);
            ripples += pow(max(waveA * waveB, 0.0), 3.0) * 0.35;
            ripples *= 0.7 + 0.3 * softNoise(p, uTime);

            // Fine drifting wave lines and scattered liquid glints.
            float w1 = sin(p.x * 22.0 + uTime * 1.05 + sin(p.y * 9.0 - uTime * 0.5) * 1.6);
            float w2 = sin(p.y * 19.0 - uTime * 0.85 + sin(p.x * 8.0 + uTime * 0.42) * 1.4);
            float waves = pow(max(w1 * w2, 0.0), 5.0);
            float glints = pow(max(sin(p.x * 47.0 + uTime * 0.9) * sin(p.y * 39.0 - uTime * 0.7), 0.0), 14.0);

            vec3 rippleCol = mix(vec3(0.34, 0.6, 1.0), vec3(0.95, 0.62, 0.86), 0.38 + 0.3 * uGlow);
            vec3 col = rippleCol * ripples * (0.15 + 0.15 * uGlow);
            col += vec3(0.22, 0.36, 0.68) * waves * 0.14;
            col += vec3(0.65, 0.76, 1.0) * glints * (0.24 + 0.32 * uGlow);
            col += vec3(1.0, 0.68, 0.5) * waves * uGlow * 0.22;
            gl_FragColor = vec4(col * edge, edge * 0.9);
          }
        `,
      }),
    [],
  );

  useFrame((state, delta) => {
    overlayMat.uniforms.uTime.value = state.clock.elapsedTime;
    const mood = live?.current?.mood || 'calm';
    const target = mood === 'yes' ? 1 : 0;
    overlayMat.uniforms.uGlow.value = THREE.MathUtils.damp(overlayMat.uniforms.uGlow.value, target, 1.6, Math.min(0.05, delta || 0.016));
  });

  return (
    <group>
      <mesh geometry={bankGeo} rotation-x={-Math.PI / 2} position={[0, -0.025, POND.z]}>
        <meshStandardMaterial color="#081c1d" roughness={0.96} metalness={0} />
      </mesh>

      <mesh geometry={pondGeo} rotation-x={-Math.PI / 2} position={[0, 0.02, POND.z]}>
        <MeshReflectorMaterial
          resolution={reflRes || (lowPower ? 512 : 1024)}
          blur={lowPower ? [150, 60] : [240, 80]}
          mixBlur={0.55}
          mixStrength={3.9}
          mixContrast={1.08}
          mirror={0.72}
          depthScale={0.6}
          minDepthThreshold={0.3}
          maxDepthThreshold={1.3}
          depthToBlurRatioBias={0.25}
          distortion={0.06}
          distortionMap={distortionMap}
          color="#143a63"
          emissive="#0a2142"
          emissiveIntensity={0.55}
          roughness={0.5}
          metalness={0.26}
        />
      </mesh>

      <mesh geometry={overlayGeo} rotation-x={-Math.PI / 2} position={[0, 0.038, POND.z]} material={overlayMat} renderOrder={2} />
    </group>
  );
}

/* ---------- lily pads ---------- */

function LilyPads() {
  const padRefs = useRef([]);
  const geo = useMemo(() => createLilyGeometry(), []);
  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: createLilyTexture(),
        roughness: 0.82,
        metalness: 0.04,
        side: THREE.DoubleSide,
        emissive: new THREE.Color('#0e3a2b'),
        emissiveIntensity: 0.38,
      }),
    [],
  );
  const pads = useMemo(
    () => [
      { x: -6.35, z: 3.25, s: 0.92, rot: 0.4, phase: 0.1 },
      { x: 5.6, z: 3.75, s: 0.82, rot: 1.3, phase: 1.2 },
      { x: -1.65, z: 4.85, s: 0.6, rot: 2.1, phase: 2.5 },
      { x: 1.25, z: 4.35, s: 0.48, rot: 4.0, phase: 3.4 },
      { x: -3.35, z: -2.95, s: 0.68, rot: 5.2, phase: 4.4 },
      { x: 3.55, z: -3.35, s: 0.78, rot: 2.9, phase: 5.1 },
      { x: 0.35, z: -4.05, s: 0.58, rot: 1.1, phase: 0.8 },
      { x: -7.65, z: 0.55, s: 0.7, rot: 3.3, phase: 2.9 },
      { x: 7.65, z: 0.85, s: 0.74, rot: 5.5, phase: 4.0 },
      { x: 4.85, z: -0.15, s: 0.5, rot: 0.7, phase: 1.9 },
      { x: -4.75, z: -0.45, s: 0.44, rot: 2.3, phase: 3.8 },
    ],
    [],
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    for (let i = 0; i < pads.length; i++) {
      const mesh = padRefs.current[i];
      if (!mesh) continue;
      const p = pads[i];
      mesh.position.set(p.x, 0.052 + Math.sin(t * 0.5 + p.phase) * 0.01, POND.z + (p.z - 0.5));
      mesh.rotation.set(-Math.PI / 2 + Math.sin(t * 0.42 + p.phase) * 0.012, 0, p.rot + Math.sin(t * 0.11 + p.phase) * 0.06);
    }
  });

  return (
    <group>
      {pads.map((p, i) => (
        <mesh
          key={i}
          ref={(el) => {
            padRefs.current[i] = el;
          }}
          geometry={geo}
          material={mat}
          position={[p.x, 0.052, p.z]}
          rotation={[-Math.PI / 2, 0, p.rot]}
          scale={[p.s, p.s, 1]}
          renderOrder={1}
        />
      ))}
    </group>
  );
}

/* ---------- lotus flowers ---------- */

function LotusCore({ glowTex }) {
  const seedRef = useRef();
  const seeds = useMemo(() => {
    const arr = [];
    for (let ring = 0; ring < 2; ring++) {
      const n = ring === 0 ? 5 : 8;
      const radius = ring === 0 ? 0.045 : 0.092;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + ring * 0.3;
        arr.push({ x: Math.cos(a) * radius, y: 0.408 + ring * 0.004, z: Math.sin(a) * radius, s: ring === 0 ? 1.0 : 0.82 });
      }
    }
    return arr;
  }, []);

  const { stamenGeo, tipGeo } = useMemo(() => {
    const rng = mulberry32(6671);
    const segs = [];
    const tips = [];
    const count = 26;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (rng() - 0.5) * 0.12;
      const r0 = 0.12 + rng() * 0.02;
      const r1 = 0.2 + rng() * 0.11;
      const y1 = 0.4 + rng() * 0.1;
      const x0 = Math.cos(a) * r0;
      const z0 = Math.sin(a) * r0;
      const x1 = Math.cos(a + (rng() - 0.5) * 0.18) * r1;
      const z1 = Math.sin(a + (rng() - 0.5) * 0.18) * r1;
      segs.push(x0, 0.235, z0, x1, y1, z1);
      tips.push(x1, y1, z1);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(segs, 3));
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(tips, 3));
    return { stamenGeo: sg, tipGeo: tg };
  }, []);

  const tipMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: glowTex,
        color: new THREE.Color(1.6, 1.25, 0.7),
        size: 0.11,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
    [glowTex],
  );

  useLayoutEffect(() => {
    if (!seedRef.current) return;
    const dummy = new THREE.Object3D();
    seeds.forEach((s, i) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.scale.setScalar(s.s);
      dummy.updateMatrix();
      seedRef.current.setMatrixAt(i, dummy.matrix);
    });
    seedRef.current.instanceMatrix.needsUpdate = true;
  }, [seeds]);

  return (
    <group>
      <mesh position={[0, 0.035, 0]}>
        <cylinderGeometry args={[0.19, 0.29, 0.12, 14]} />
        <meshStandardMaterial color="#21472f" roughness={0.85} metalness={0} />
      </mesh>
      <mesh position={[0, 0.235, 0]}>
        <cylinderGeometry args={[0.14, 0.105, 0.27, 14]} />
        <meshStandardMaterial color="#c9b257" roughness={0.5} metalness={0.1} emissive="#7c6220" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 0.372, 0]} scale={[0.148, 0.045, 0.148]}>
        <sphereGeometry args={[1, 16, 8]} />
        <meshStandardMaterial color="#e6cc6e" roughness={0.55} emissive="#917025" emissiveIntensity={0.45} />
      </mesh>
      <instancedMesh ref={seedRef} args={[null, null, seeds.length]} frustumCulled={false}>
        <sphereGeometry args={[0.027, 8, 6]} />
        <meshBasicMaterial color={[1.9, 1.5, 0.8]} toneMapped={false} />
      </instancedMesh>
      <lineSegments geometry={stamenGeo}>
        <lineBasicMaterial color="#ffcf7d" transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <points geometry={tipGeo} material={tipMat} frustumCulled={false} renderOrder={2} />
    </group>
  );
}

function Lotus({ flower, index, geometries, materials, glowTex, live }) {
  const groupRef = useRef();
  const petalRefs = useRef([]);
  const openRef = useRef(0.82);

  const petals = useMemo(() => {
    const rng = mulberry32(7001 + index * 131);
    const list = [];
    LAYERS.forEach((layer, li) => {
      for (let k = 0; k < layer.count; k++) {
        const angle = layer.offset + (k / layer.count) * Math.PI * 2 + (rng() - 0.5) * 0.08;
        list.push({
          layerIndex: li,
          angle,
          roll: (rng() - 0.5) * 0.12,
          length: layer.length * (0.94 + rng() * 0.1),
          width: layer.width * (0.94 + rng() * 0.1),
          baseY: layer.y,
          spread: layer.spread * (0.95 + rng() * 0.08),
          zOff: 0.02 + li * 0.012,
          wobble: rng() * Math.PI * 2,
        });
      }
    });
    return list;
  }, [index]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const t = state.clock.elapsedTime;
    const mood = live?.current?.mood || 'calm';
    const breath = 0.82 + 0.025 * Math.sin(t * 0.62 + flower.phase);
    const targetOpen = mood === 'yes' ? 1.15 : mood === 'no' ? 0.62 : breath;
    openRef.current = THREE.MathUtils.damp(openRef.current, targetOpen, mood === 'yes' ? 1.5 : 1.8, dt);
    const open = openRef.current;

    const group = groupRef.current;
    if (group) {
      const pulse = mood === 'yes' ? 1 + 0.035 * Math.sin(t * 1.75 + flower.phase) : 1;
      const grow = flower.scale * pulse * (0.95 + 0.1 * open);
      group.scale.setScalar(grow);
      group.rotation.y = flower.rot + Math.sin(t * 0.14 + flower.phase) * 0.035;
      group.position.y = 0.07 + Math.sin(t * 0.5 + flower.phase) * 0.012;
    }

    for (let i = 0; i < petals.length; i++) {
      const mesh = petalRefs.current[i];
      if (!mesh) continue;
      const p = petals[i];
      const layer = LAYERS[p.layerIndex];
      const sway = Math.sin(t * 0.7 + p.wobble) * 0.018 * open;
      mesh.rotation.x = layer.tilt * open * p.spread + sway;
      mesh.rotation.z = p.roll + Math.sin(t * 0.55 + p.wobble * 1.7) * 0.012;
      mesh.scale.set(p.width, p.length * (0.89 + 0.12 * open), 1.03);
    }
  });

  const outerMat = materials[flower.variant];

  return (
    <group
      ref={groupRef}
      position={flower.position}
      rotation-y={flower.rot}
      scale={flower.scale * 0.96}
    >
      {petals.map((p, i) => {
        const layer = LAYERS[p.layerIndex];
        return (
          <mesh
            key={i}
            ref={(el) => {
              petalRefs.current[i] = el;
              if (el) el.rotation.order = 'YXZ';
            }}
            geometry={geometries[p.layerIndex < 2 ? `${flower.variant}-outer` : `${flower.variant}-inner`]}
            material={outerMat}
            position={[0, p.baseY, p.zOff]}
            rotation={[layer.tilt * 0.8 * p.spread, p.angle, p.roll]}
            scale={[p.width, p.length, 1.03]}
            castShadow={false}
          />
        );
      })}
      <LotusCore glowTex={glowTex} />
    </group>
  );
}

/* ---------- lights ---------- */

function PondLights({ live }) {
  const warmRef = useRef();
  const coolRef = useRef();
  const goldRef = useRef();
  const rimRef = useRef();
  const levelRef = useRef(0);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const mood = live?.current?.mood || 'calm';
    const target = mood === 'yes' ? 1 : mood === 'no' ? -0.55 : 0;
    levelRef.current = THREE.MathUtils.damp(levelRef.current, target, 1.25, dt);
    const l = levelRef.current;
    if (warmRef.current) warmRef.current.intensity = 40 + l * 90 + Math.sin(state.clock.elapsedTime * 1.6) * 3;
    if (coolRef.current) coolRef.current.intensity = 24 + Math.max(0, l) * 60;
    if (goldRef.current) goldRef.current.intensity = 24 + Math.max(0, l) * 72;
    if (rimRef.current) rimRef.current.intensity = 22 + Math.max(0, l) * 40;
  });

  return (
    <group>
      <pointLight ref={warmRef} position={[0.3, 2.1, 3.1]} color="#ffabc8" intensity={40} distance={22} decay={2} />
      <pointLight ref={coolRef} position={[-3.8, 1.9, -0.4]} color="#79c8ff" intensity={24} distance={20} decay={2} />
      <pointLight ref={goldRef} position={[3.4, 1.9, 0.3]} color="#ffd28c" intensity={24} distance={20} decay={2} />
      <pointLight ref={rimRef} position={[0.0, 1.4, -4.6]} color="#cfe4ff" intensity={22} distance={22} decay={2} />
    </group>
  );
}

function TinyGlowTexture() {
  return useMemo(() => {
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,244,210,0.85)');
    g.addColorStop(0.6, 'rgba(255,220,150,0.22)');
    g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
}

export default function LotusPond({ layoutId, live, lowPower, reflRes }) {
  const glowTex = TinyGlowTexture();

  const geometries = useMemo(() => {
    const out = {};
    for (const variant of Object.keys(PETAL_PALETTES)) {
      out[`${variant}-outer`] = createPetalGeometry(variant, false);
      out[`${variant}-inner`] = createPetalGeometry(variant, true);
    }
    return out;
  }, []);

  const materials = useMemo(() => {
    const make = (emissive) =>
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.5,
        metalness: 0.0,
        side: THREE.DoubleSide,
        emissive: new THREE.Color(emissive),
        emissiveIntensity: 0.16,
        transparent: true,
        opacity: 0.93,
      });
    return {
      rose: make('#ff5f90'),
      pink: make('#ff6f9a'),
      ivory: make('#ff85a8'),
    };
  }, []);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const mood = live?.current?.mood || 'calm';
    const target = mood === 'yes' ? 0.36 : mood === 'no' ? 0.07 : 0.14 + 0.02 * Math.sin(state.clock.elapsedTime * 0.7);
    for (const mat of Object.values(materials)) {
      mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, target, 1.4, dt);
    }
  });

  const flowers = FLOWER_SETS[layoutId] || FLOWER_SETS.wide;

  return (
    <group>
      <Water live={live} lowPower={lowPower} reflRes={reflRes} />
      <LilyPads />
      {flowers.map((flower, i) => (
        <Lotus
          key={`${layoutId}-${i}`}
          flower={flower}
          index={i}
          geometries={geometries}
          materials={materials}
          glowTex={glowTex}
          live={live}
        />
      ))}
      <PondLights live={live} />
    </group>
  );
}
