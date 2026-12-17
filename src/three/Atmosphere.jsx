import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp, mulberry32 } from './formations';

const nowSec = () => performance.now() / 1000;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- fireflies ---------- */

function Fireflies({ layoutId, live }) {
  const { gl } = useThree();
  const { geo, mat } = useMemo(() => {
    const rng = mulberry32(layoutId === 'tall' ? 8123 : 8117);
    const count = layoutId === 'tall' ? 42 : 68;
    const halfX = layoutId === 'tall' ? 5.8 : 11.5;
    const pos = new Float32Array(count * 3);
    const color = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const size = new Float32Array(count);
    const palette = [
      [1.7, 1.35, 0.72],
      [1.5, 1.55, 0.82],
      [1.75, 1.1, 0.7],
      [1.25, 1.5, 1.05],
    ];
    for (let i = 0; i < count; i++) {
      let x = (rng() * 2 - 1) * halfX;
      let y = 0.45 + rng() * 3.3;
      let z = -4.5 + rng() * 9.5;
      if (rng() < 0.45) {
        // Cluster a little more life near the banks and lotus leaves.
        x = (rng() * 2 - 1) * halfX * 0.8;
        y = 0.35 + rng() * 1.5;
        z = -3 + rng() * 8.5;
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      seed[i] = rng();
      size[i] = 0.085 + rng() * 0.075;
      const c = palette[Math.floor(rng() * palette.length)];
      color[i * 3] = c[0];
      color[i * 3 + 1] = c[1];
      color[i * 3 + 2] = c[2];
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aColor', new THREE.BufferAttribute(color, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPixelScale: { value: 1400 },
        uBoost: { value: 1 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSeed;
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelScale;
        uniform float uBoost;
        varying vec3 vColor;
        void main() {
          vec3 p = position;
          p.x += sin(uTime * 0.31 + aSeed * 21.0) * 0.75 + sin(uTime * 0.17 + aSeed * 7.0) * 0.4;
          p.y += sin(uTime * 0.57 + aSeed * 13.0) * 0.3;
          p.z += cos(uTime * 0.27 + aSeed * 17.0) * 0.5;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float pulse = 0.45 + 0.55 * pow(0.5 + 0.5 * sin(uTime * (1.1 + aSeed * 1.8) + aSeed * 70.0), 1.6);
          vColor = aColor * (0.6 + pulse * 0.8) * uBoost;
          gl_PointSize = clamp(aSize * uPixelScale / max(1.0, -mv.z) * (0.7 + 0.45 * pulse), 1.5, 42.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float core = exp(-d * d * 9.0);
          float halo = exp(-d * d * 2.4) * 0.4;
          float alpha = (core + halo) * (1.0 - smoothstep(0.7, 1.0, d));
          gl_FragColor = vec4(vColor * (0.75 + core * 0.8), alpha);
        }
      `,
    });
    return { geo: geometry, mat: material };
  }, [layoutId]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const mood = live?.current?.mood || 'calm';
    const target = mood === 'yes' ? 1.35 : mood === 'no' ? 0.7 : 1;
    mat.uniforms.uBoost.value = THREE.MathUtils.damp(mat.uniforms.uBoost.value, target, 1.5, dt);
    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uPixelScale.value = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(state.camera.fov || 40) / 2));
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={3} />;
}

/* ---------- drifting petals ---------- */

export function createFloatingPetalGeometry() {
  const segU = 6;
  const segV = 10;
  const positions = [];
  const colors = [];
  const indices = [];
  const width = 0.44;
  for (let j = 0; j <= segV; j++) {
    const v = j / segV;
    const wNorm = Math.pow(Math.sin(Math.PI * (0.12 + 0.88 * v)), 0.82);
    for (let i = 0; i <= segU; i++) {
      const u = -1 + (2 * i) / segU;
      const halfW = width * wNorm * 0.72;
      positions.push(u * halfW, (v - 0.5) * 1.0, 0.24 * v * v - 0.14 * u * u * Math.sin(Math.PI * v));
      const tip = Math.pow(v, 1.5);
      colors.push(1.0 - 0.1 * tip, 0.86 - 0.3 * tip, 0.88 - 0.16 * tip);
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

function FloatingPetals({ layoutId, live }) {
  const meshRef = useRef();
  const matRef = useRef();
  const geo = useMemo(() => createFloatingPetalGeometry(), []);
  const count = layoutId === 'tall' ? 24 : 36;

  const petals = useMemo(() => {
    const rng = mulberry32(layoutId === 'tall' ? 3331 : 3329);
    const halfX = layoutId === 'tall' ? 6.0 : 11.5;
    const list = [];
    for (let i = 0; i < count; i++) {
      const low = rng() < 0.35;
      list.push({
        baseX: (rng() * 2 - 1) * halfX,
        baseY: low ? 0.5 + rng() * 1.5 : 1.0 + rng() * 3.8,
        z: low ? 1.2 + rng() * 5.2 : -2.5 + rng() * 7.5,
        size: 0.17 + rng() * 0.16,
        phase: rng() * Math.PI * 2,
        seed: rng(),
        speed: 0.5 + rng() * 0.5,
        spin: 0.25 + rng() * 0.55,
        riseRate: 0.55 + rng() * 0.45,
        hueShift: rng(),
      });
    }
    return list;
  }, [count, layoutId]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const t = state.clock.elapsedTime;
    const now = nowSec();
    const mood = live?.current?.mood || 'calm';
    const yesAt = live?.current?.yesAt || 0;
    const elapsed = yesAt > 0 ? Math.max(0, now - yesAt) : 0;
    const rising = mood === 'yes' ? smooth(0, 1.7, elapsed) : 0;

    if (matRef.current) {
      const target = mood === 'yes' ? 1.25 : mood === 'no' ? 0.1 : 0.22;
      matRef.current.emissiveIntensity = THREE.MathUtils.damp(matRef.current.emissiveIntensity, target, 1.4, dt);
    }
    if (!meshRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      const calmX = p.baseX + Math.sin(t * 0.2 + p.phase) * 1.1 + Math.sin(t * 0.11 + p.seed * 9) * 0.6;
      const calmY = p.baseY + Math.sin(t * 0.61 + p.phase) * 0.28;
      const calmZ = p.z + Math.cos(t * 0.24 + p.phase) * 0.5;

      let x = calmX;
      let y = calmY;
      let z = calmZ;
      let fade = 1;

      if (rising > 0.0001) {
        const lifeMax = 8.4;
        const life = (elapsed * p.riseRate + p.seed * lifeMax) % lifeMax;
        const riseFade = smooth(0.0, 0.65, life) * (1 - smooth(lifeMax - 1.1, lifeMax, life));
        const rx = p.baseX + Math.sin(t * 0.5 + p.phase + life * 0.8) * (0.7 + life * 0.16);
        const ry = p.baseY + 0.25 + life * 0.92;
        const rz = p.z + Math.cos(t * 0.4 + p.phase + life * 0.55) * 0.55;
        x = calmX + (rx - calmX) * rising;
        y = calmY + (ry - calmY) * rising;
        z = calmZ + (rz - calmZ) * rising;
        fade = 1 - rising + rising * riseFade;
      }

      dummy.position.set(x, y, z);
      dummy.rotation.set(t * p.spin + p.phase, t * p.spin * 0.64 + p.seed * 6.0, Math.sin(t * 0.7 + p.phase) * 0.9);
      const s = p.size * Math.max(0.0001, fade);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    }
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[geo, null, count]} frustumCulled={false} renderOrder={2}>
      <meshStandardMaterial
        ref={matRef}
        vertexColors
        color="#ffffff"
        roughness={0.62}
        metalness={0}
        side={THREE.DoubleSide}
        emissive="#ff6f9e"
        emissiveIntensity={0.22}
      />
    </instancedMesh>
  );
}

/* ---------- celebration: hearts and golden sparks ---------- */

function CelebrationFx({ layoutId, live }) {
  const { gl } = useThree();
  const sparksRef = useRef();
  const heartsRef = useRef();

  const { sparkGeo, sparkMat, heartGeo, heartMat } = useMemo(() => {
    const rng = mulberry32(layoutId === 'tall' ? 6241 : 6247);
    const tall = layoutId === 'tall';
    const halfX = tall ? 4.7 : 10.2;

    // Rising gold sparks.
    const sCount = tall ? 210 : 360;
    const sPos = new Float32Array(sCount * 3);
    const sColor = new Float32Array(sCount * 3);
    const sSeed = new Float32Array(sCount);
    const sSize = new Float32Array(sCount);
    const sparkPalette = [
      [1.85, 1.45, 0.72],
      [1.9, 1.2, 0.85],
      [1.7, 1.0, 0.95],
      [1.95, 1.7, 1.0],
      [1.5, 0.95, 1.15],
    ];
    for (let i = 0; i < sCount; i++) {
      sPos[i * 3] = (rng() * 2 - 1) * halfX;
      sPos[i * 3 + 1] = rng();
      sPos[i * 3 + 2] = -3.8 + rng() * 9.2;
      sSeed[i] = rng();
      sSize[i] = 0.055 + rng() * 0.075;
      const c = sparkPalette[Math.floor(rng() * sparkPalette.length)];
      const lift = 0.8 + rng() * 0.35;
      sColor[i * 3] = c[0] * lift;
      sColor[i * 3 + 1] = c[1] * lift;
      sColor[i * 3 + 2] = c[2] * lift;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sg.setAttribute('aColor', new THREE.BufferAttribute(sColor, 3));
    sg.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
    sg.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    const sm = new THREE.ShaderMaterial({
      uniforms: {
        uElapsed: { value: 0 },
        uPixelScale: { value: 1400 },
        uStrength: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSeed;
        attribute float aSize;
        uniform float uElapsed;
        uniform float uPixelScale;
        uniform float uStrength;
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float lifeMax = 9.5;
          float life = mod(uElapsed * (0.55 + aSeed * 0.5) + aSeed * lifeMax, lifeMax);
          float rise = life * 1.18;
          vec3 p = position;
          p.x += sin(life * 1.25 + aSeed * 31.0 + uTime * 0.4) * 0.85;
          p.z += cos(life * 1.05 + aSeed * 19.0 + uTime * 0.3) * 0.7;
          p.y = 0.18 + life * 1.06 + sin(life * 2.0 + aSeed * 44.0) * 0.12;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float fade = smoothstep(0.0, 0.7, life) * (1.0 - smoothstep(lifeMax - 2.0, lifeMax, life));
          float twinkle = 0.65 + 0.35 * sin(uTime * (2.4 + aSeed * 3.0) + aSeed * 80.0);
          vAlpha = fade * uStrength * twinkle;
          vColor = aColor * (1.15 + 0.45 * twinkle);
          gl_PointSize = clamp(aSize * uPixelScale / max(1.0, -mv.z) * (0.85 + 0.35 * twinkle), 1.5, 48.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float core = exp(-d * d * 8.0);
          float halo = exp(-d * d * 2.2) * 0.4;
          float alpha = (core + halo) * (1.0 - smoothstep(0.7, 1.0, d)) * vAlpha;
          gl_FragColor = vec4(vColor * (0.7 + core * 0.8), alpha);
        }
      `,
    });

    // Small particle hearts that rise from the water and drift through the sky.
    const heartCount = tall ? 7 : 11;
    const perHeart = tall ? 28 : 30;
    const hCount = heartCount * perHeart;
    const hPos = new Float32Array(hCount * 3);
    const hColor = new Float32Array(hCount * 3);
    const hHeart = new Float32Array(hCount * 3); // (angle on heart, size, origin index)
    const hHeartMeta = new Float32Array(hCount * 4); // (origin x, origin z, origin y, seed)
    const heartPalette = [
      [2.1, 0.6, 0.9],
      [2.2, 0.82, 0.95],
      [2.0, 0.55, 0.72],
      [2.2, 1.05, 0.92],
      [1.85, 0.5, 0.78],
    ];
    for (let h = 0; h < heartCount; h++) {
      const ox = (rng() * 2 - 1) * (tall ? 2.7 : 6.7);
      const oz = -2.2 + rng() * 5.0;
      const oy = 0.7 + rng() * 2.1;
      const size = (tall ? 0.34 : 0.4) + rng() * 0.34;
      const seed = rng();
      const paletteC = heartPalette[h % heartPalette.length];
      for (let k = 0; k < perHeart; k++) {
        const idx = h * perHeart + k;
        const angle = (k / perHeart) * Math.PI * 2 + (rng() - 0.5) * 0.06;
        hPos[idx * 3] = rng() - 0.5; // local x placeholder
        hPos[idx * 3 + 1] = rng() - 0.5; // local y placeholder
        hPos[idx * 3 + 2] = (rng() - 0.5) * 0.1; // small z spread
        hHeart[idx * 3] = angle;
        hHeart[idx * 3 + 1] = size * (0.95 + rng() * 0.1);
        hHeart[idx * 3 + 2] = rng();
        hHeartMeta[idx * 4] = ox + (rng() - 0.5) * 0.15;
        hHeartMeta[idx * 4 + 1] = oz;
        hHeartMeta[idx * 4 + 2] = oy;
        hHeartMeta[idx * 4 + 3] = seed;
        const lift = 0.85 + rng() * 0.3;
        hColor[idx * 3] = paletteC[0] * lift;
        hColor[idx * 3 + 1] = paletteC[1] * lift;
        hColor[idx * 3 + 2] = paletteC[2] * lift;
      }
    }
    const hg = new THREE.BufferGeometry();
    hg.setAttribute('position', new THREE.BufferAttribute(hPos, 3));
    hg.setAttribute('aColor', new THREE.BufferAttribute(hColor, 3));
    hg.setAttribute('aHeart', new THREE.BufferAttribute(hHeart, 3));
    hg.setAttribute('aMeta', new THREE.BufferAttribute(hHeartMeta, 4));
    const hm = new THREE.ShaderMaterial({
      uniforms: {
        uElapsed: { value: 0 },
        uPixelScale: { value: 1400 },
        uStrength: { value: 0 },
        uTime: { value: 0 },
      },
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute vec3 aHeart;
        attribute vec4 aMeta;
        uniform float uElapsed;
        uniform float uPixelScale;
        uniform float uStrength;
        uniform float uTime;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float lifeMax = 10.5;
          float life = mod(uElapsed * 0.72 + aMeta.w * lifeMax, lifeMax);
          float fade = smoothstep(0.2, 1.5, life) * (1.0 - smoothstep(lifeMax - 2.2, lifeMax, life));
          float ang = aHeart.x;
          float s = aHeart.y;
          float hx = 16.0 * pow(sin(ang), 3.0) / 16.0;
          float hy = (13.0 * cos(ang) - 5.0 * cos(2.0 * ang) - 2.0 * cos(3.0 * ang) - cos(4.0 * ang)) / 16.0;
          float tilt = sin(uTime * 0.5 + aMeta.w * 12.0) * 0.22;
          float rx = hx * cos(tilt) - hy * sin(tilt);
          float ry = hx * sin(tilt) + hy * cos(tilt);
          vec3 p;
          p.x = aMeta.x + rx * s * 1.35 + sin(life * 0.9 + aMeta.w * 15.0) * 0.55;
          p.z = aMeta.y + cos(life * 0.75 + aMeta.w * 9.0) * 0.5;
          p.y = aMeta.z + life * 0.88 + ry * s * 1.1;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float twinkle = 0.75 + 0.25 * sin(uTime * (2.0 + aHeart.z * 2.0) + aMeta.w * 50.0);
          vAlpha = fade * uStrength * twinkle;
          vColor = aColor * (1.05 + 0.3 * twinkle);
          gl_PointSize = clamp(0.058 * uPixelScale / max(1.0, -mv.z) * (0.85 + 0.3 * twinkle), 1.4, 34.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float core = exp(-d * d * 7.5);
          float halo = exp(-d * d * 2.0) * 0.42;
          float alpha = (core + halo) * (1.0 - smoothstep(0.7, 1.0, d)) * vAlpha;
          gl_FragColor = vec4(vColor * (0.78 + core * 0.7), alpha);
        }
      `,
    });

    return { sparkGeo: sg, sparkMat: sm, heartGeo: hg, heartMat: hm };
  }, [layoutId]);

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const now = nowSec();
    const yesAt = live?.current?.yesAt || 0;
    const mood = live?.current?.mood || 'calm';
    const elapsed = yesAt > 0 ? Math.max(0, now - yesAt) : 0;
    const target = mood === 'yes' ? 1 : 0;
    const pxScale = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(state.camera.fov || 40) / 2));

    for (const mat of [sparkMat, heartMat]) {
      mat.uniforms.uStrength.value = THREE.MathUtils.damp(mat.uniforms.uStrength.value, target, 1.8, dt);
      mat.uniforms.uElapsed.value = elapsed;
      mat.uniforms.uPixelScale.value = pxScale;
      mat.uniforms.uTime.value = state.clock.elapsedTime;
    }
    const visible = sparkMat.uniforms.uStrength.value > 0.002;
    if (sparksRef.current) sparksRef.current.visible = visible;
    if (heartsRef.current) heartsRef.current.visible = visible;
  });

  return (
    <group>
      <points ref={sparksRef} geometry={sparkGeo} material={sparkMat} frustumCulled={false} visible={false} renderOrder={5} />
      <points ref={heartsRef} geometry={heartGeo} material={heartMat} frustumCulled={false} visible={false} renderOrder={5} />
    </group>
  );
}

export default function Atmosphere({ layoutId, live }) {
  return (
    <group>
      <Fireflies layoutId={layoutId} live={live} />
      <FloatingPetals layoutId={layoutId} live={live} />
      <CelebrationFx layoutId={layoutId} live={live} />
    </group>
  );
}
