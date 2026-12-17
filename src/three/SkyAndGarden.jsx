import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { getCameraConfig, mulberry32 } from './formations';

/* ---------- texture helpers ---------- */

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

function makeMoonTexture() {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  const cx = S / 2;
  const cy = S / 2;
  const R = 194;
  const rng = mulberry32(4417);

  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.clip();

  const base = ctx.createRadialGradient(cx - 54, cy - 64, 18, cx, cy, R + 24);
  base.addColorStop(0, '#fffaf0');
  base.addColorStop(0.42, '#f4eddf');
  base.addColorStop(0.8, '#dfdbd4');
  base.addColorStop(1, '#c3c8d4');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, S, S);

  const maria = [
    [212, 190, 58, 42, 0.24],
    [292, 222, 70, 48, 0.2],
    [254, 270, 44, 58, 0.16],
    [332, 292, 46, 34, 0.18],
    [182, 266, 34, 30, 0.16],
    [278, 178, 32, 28, 0.15],
    [226, 332, 36, 26, 0.12],
  ];
  for (const [x, y, rx, ry, alpha] of maria) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, Math.max(rx, ry));
    g.addColorStop(0, `rgba(116, 126, 150, ${alpha})`);
    g.addColorStop(0.68, `rgba(128, 137, 160, ${alpha * 0.72})`);
    g.addColorStop(1, 'rgba(140, 149, 170, 0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx / ry, 1);
    ctx.translate(-x, -y);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(rx, ry), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (let i = 0; i < 26; i++) {
    const a = rng() * Math.PI * 2;
    const d = Math.sqrt(rng()) * (R - 22);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const r = 4 + rng() * 12;
    ctx.fillStyle = `rgba(120, 129, 150, ${0.06 + rng() * 0.08})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 253, 244, ${0.1 + rng() * 0.08})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x - 1, y - 1, r, Math.PI * 0.9, Math.PI * 1.9);
    ctx.stroke();
  }

  const limb = ctx.createRadialGradient(cx - 40, cy - 46, R * 0.45, cx, cy, R);
  limb.addColorStop(0, 'rgba(24, 32, 68, 0)');
  limb.addColorStop(0.72, 'rgba(24, 32, 68, 0.08)');
  limb.addColorStop(1, 'rgba(18, 26, 62, 0.42)');
  ctx.fillStyle = limb;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/* ---------- sky ---------- */

function SkyDome({ live }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uNight: { value: 1 } },
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: false,
        fog: false,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform float uNight;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            float h = d.y;
            float n = uNight;
            // evening (0) -> night (1)
            vec3 topE = vec3(0.18, 0.26, 0.48);
            vec3 midE = vec3(0.52, 0.30, 0.24);
            vec3 horE = vec3(0.95, 0.52, 0.28);
            vec3 topN = vec3(0.004, 0.009, 0.030);
            vec3 midN = vec3(0.012, 0.032, 0.095);
            vec3 horN = vec3(0.045, 0.082, 0.185);
            vec3 top = mix(topE, topN, n);
            vec3 mid = mix(midE, midN, n);
            vec3 horizon = mix(horE, horN, n);
            vec3 col = mix(horizon, mid, smoothstep(-0.06, 0.18, h));
            col = mix(col, top, smoothstep(0.1, 0.72, h));

            float band = sin(d.x * 3.1 + sin(d.z * 2.4 + 0.8) * 1.35 + uTime * 0.012);
            band = pow(band * 0.5 + 0.5, 3.0);
            float veil = exp(-pow((h - 0.15) * 3.6, 2.0));
            vec3 veilCol = mix(vec3(0.18, 0.10, 0.06), vec3(0.035, 0.065, 0.16), n);
            col += veilCol * band * veil;

            float low = exp(-pow((h + 0.03) * 7.0, 2.0));
            vec3 lowCol = mix(vec3(0.18, 0.09, 0.05), vec3(0.055, 0.05, 0.075), n);
            col += lowCol * low;
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.elapsedTime;
    material.uniforms.uNight.value = live?.current?.dayNight ?? 1;
  });

  return (
    <mesh material={material} frustumCulled={false} renderOrder={-1000}>
      <sphereGeometry args={[260, 40, 24]} />
    </mesh>
  );
}

function Stars({ live }) {
  const { gl } = useThree();
  const { geo, mat } = useMemo(() => {
    const rng = mulberry32(3107);
    const count = 1500;
    const pos = new Float32Array(count * 3);
    const size = new Float32Array(count);
    const seed = new Float32Array(count);
    const tint = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const az = rng() * Math.PI * 2;
      const y = -0.02 + Math.pow(rng(), 0.8) * 0.96;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const R = 170 + rng() * 25;
      pos[i * 3] = Math.cos(az) * r * R;
      pos[i * 3 + 1] = y * R + 2;
      pos[i * 3 + 2] = Math.sin(az) * r * R;
      size[i] = 1.3 + Math.pow(rng(), 3.2) * 4.4;
      seed[i] = rng();
      const warm = rng();
      tint[i * 3] = 0.72 + warm * 0.28;
      tint[i * 3 + 1] = 0.8 + rng() * 0.18;
      tint[i * 3 + 2] = 1.0;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    geometry.setAttribute('aTint', new THREE.BufferAttribute(tint, 3));
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: Math.min(2, gl.getPixelRatio()) }, uNight: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      vertexShader: /* glsl */ `
        attribute float aSize;
        attribute float aSeed;
        attribute vec3 aTint;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        varying vec3 vTint;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float tw = 0.68 + 0.32 * sin(uTime * (0.5 + aSeed * 1.7) + aSeed * 90.0);
          vTwinkle = tw;
          vTint = aTint;
          gl_PointSize = aSize * uPixelRatio * (0.82 + 0.25 * tw);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uNight;
        varying float vTwinkle;
        varying vec3 vTint;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float core = exp(-d * d * 9.0);
          float halo = exp(-d * d * 2.5) * 0.3;
          float alpha = (core + halo) * (1.0 - smoothstep(0.8, 1.0, d));
          gl_FragColor = vec4(vTint * (0.7 + core * 0.8), alpha * vTwinkle * 0.8 * uNight);
        }
      `,
    });
    return { geo: geometry, mat: material };
  }, [gl]);

  useFrame((state) => {
    mat.uniforms.uTime.value = state.clock.elapsedTime;
    mat.uniforms.uPixelRatio.value = Math.min(2, gl.getPixelRatio());
    mat.uniforms.uNight.value = live?.current?.dayNight ?? 1;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={-900} />;
}

function Moon({ layoutId, live }) {
  const { size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const moonTex = useMemo(() => makeMoonTexture(), []);
  const haloBlue = useMemo(
    () =>
      makeGlowTexture([
        [0, 'rgba(205,222,255,0.6)'],
        [0.34, 'rgba(140,170,255,0.24)'],
        [0.7, 'rgba(70,100,220,0.06)'],
        [1, 'rgba(30,50,150,0)'],
      ]),
    [],
  );
  const haloWarm = useMemo(
    () =>
      makeGlowTexture([
        [0, 'rgba(255,240,210,0.45)'],
        [0.4, 'rgba(255,225,190,0.13)'],
        [1, 'rgba(255,210,170,0)'],
      ]),
    [],
  );

  const placement = useMemo(() => {
    const cfg = getCameraConfig(aspect, layoutId);
    const cam = new THREE.PerspectiveCamera(cfg.fov, aspect, 0.1, 600);
    cam.position.set(...cfg.position);
    cam.lookAt(new THREE.Vector3(...cfg.lookAt));
    cam.updateMatrixWorld();
    cam.updateProjectionMatrix();
    const ndc = layoutId === 'tall' ? { x: -0.48, y: 0.745, r: 0.108 } : { x: -0.7, y: 0.745, r: 0.16 };
    const dir = new THREE.Vector3(ndc.x, ndc.y, 0.5).unproject(cam).sub(cam.position).normalize();
    const dist = 120;
    const pos = cam.position.clone().addScaledVector(dir, dist);
    const radius = ndc.r * Math.tan(THREE.MathUtils.degToRad(cfg.fov / 2)) * dist;
    return { position: pos.toArray(), diameter: radius * 2 };
  }, [aspect, layoutId]);

  const groupRef = useRef();
  const baseOpacitiesRef = useRef(null);
  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const n = live?.current?.dayNight ?? 1;
    if (!baseOpacitiesRef.current) {
      baseOpacitiesRef.current = new Map();
      group.traverse((o) => {
        if (o.material) baseOpacitiesRef.current.set(o, o.material.opacity);
      });
    }
    group.traverse((o) => {
      if (o.material && baseOpacitiesRef.current.has(o)) {
        o.material.opacity = baseOpacitiesRef.current.get(o) * n;
      }
    });
  });

  return (
    <group ref={groupRef} position={placement.position}>
      <sprite scale={[placement.diameter * 3.4, placement.diameter * 3.4, 1]} renderOrder={-880}>
        <spriteMaterial map={haloBlue} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.46} fog={false} />
      </sprite>
      <sprite scale={[placement.diameter * 2.0, placement.diameter * 2.0, 1]} renderOrder={-879}>
        <spriteMaterial map={haloWarm} transparent depthWrite={false} blending={THREE.AdditiveBlending} opacity={0.42} fog={false} />
      </sprite>
      <sprite scale={[placement.diameter, placement.diameter, 1]} renderOrder={-878}>
        <spriteMaterial map={moonTex} transparent depthWrite={false} fog={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/* ---------- distant world ---------- */

function Hills({ live }) {
  const groupRef = useRef();
  const eveColor = useMemo(() => new THREE.Color('#4a2f1f'), []);
  const nightColor = useMemo(() => new THREE.Color('#10284c'), []);
  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    const n = live?.current?.dayNight ?? 1;
    const c = eveColor.clone().lerp(nightColor, n);
    group.traverse((o) => {
      if (o.material && o.material.color) o.material.color.copy(c);
    });
  });
  const hills = [
    { p: [-30, -0.8, -48], s: [26, 7.2, 12], c: '#10284c' },
    { p: [28, -1.2, -52], s: [31, 8.4, 13], c: '#0f2648' },
    { p: [0, -2.4, -58], s: [34, 7.0, 14], c: '#122b51' },
    { p: [-11, -1.8, -34], s: [17, 4.2, 8], c: '#0d2444' },
    { p: [14, -2.0, -36], s: [18, 4.6, 9], c: '#0c2240' },
  ];
  return (
    <group ref={groupRef}>
      {hills.map((h, i) => (
        <mesh key={i} position={h.p} scale={h.s}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshBasicMaterial color={h.c} />
        </mesh>
      ))}
    </group>
  );
}

function InstancedSilhouettes() {
  const conesRef = useRef();
  const blobsRef = useRef();
  const data = useMemo(() => {
    const rng = mulberry32(8871);
    const cones = [];
    const blobs = [];
    for (let i = 0; i < 34; i++) {
      const x = -27 + i * 1.64 + (rng() - 0.5) * 1.2;
      const z = -23 - rng() * 8;
      const h = 2.2 + rng() * 2.9;
      cones.push({ x, y: h / 2 - 0.4, z, sx: 0.9 + rng() * 0.7, sy: h, sz: 0.9 + rng() * 0.7, rot: rng() * Math.PI });
    }
    for (let i = 0; i < 40; i++) {
      const x = -29 + i * 1.5 + (rng() - 0.5) * 1.6;
      const z = -15 - rng() * 9;
      const r = 1.2 + rng() * 2.2;
      blobs.push({ x, y: r * 0.52 + rng() * 0.6, z, sx: r * (1 + rng() * 0.5), sy: r * (0.8 + rng() * 0.45), sz: r, rot: rng() * Math.PI });
    }
    return { cones, blobs };
  }, []);

  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    if (conesRef.current) {
      data.cones.forEach((c, i) => {
        dummy.position.set(c.x, c.y, c.z);
        dummy.rotation.set(0, c.rot, 0);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.updateMatrix();
        conesRef.current.setMatrixAt(i, dummy.matrix);
      });
      conesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (blobsRef.current) {
      data.blobs.forEach((b, i) => {
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, b.rot, 0);
        dummy.scale.set(b.sx, b.sy, b.sz);
        dummy.updateMatrix();
        blobsRef.current.setMatrixAt(i, dummy.matrix);
      });
      blobsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [data]);

  return (
    <group>
      <instancedMesh ref={conesRef} args={[null, null, data.cones.length]} frustumCulled={false}>
        <coneGeometry args={[0.8, 1, 7]} />
        <meshBasicMaterial color="#0c2039" />
      </instancedMesh>
      <instancedMesh ref={blobsRef} args={[null, null, data.blobs.length]} frustumCulled={false}>
        <sphereGeometry args={[1, 10, 8]} />
        <meshBasicMaterial color="#0c213b" />
      </instancedMesh>
    </group>
  );
}

/* ---------- blossom trees ---------- */

function Branch({ from, to, radius }) {
  const geo = useMemo(() => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const mid = a.clone().add(b).multiplyScalar(0.5);
    return { len, q, mid };
  }, [from, to]);
  return (
    <mesh position={geo.mid} quaternion={geo.q}>
      <cylinderGeometry args={[radius * 0.72, radius, geo.len, 6]} />
      <meshStandardMaterial color="#061419" roughness={0.95} metalness={0} />
    </mesh>
  );
}

function BlossomTree({ position, scale = 1, flip = 1, seed = 1, glowTex }) {
  const { geo, mat } = useMemo(() => {
    const rng = mulberry32(seed);
    const count = 240;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const palette = [
      [0.82, 0.4, 0.56],
      [0.9, 0.52, 0.62],
      [0.72, 0.48, 0.82],
      [0.95, 0.62, 0.52],
      [0.86, 0.36, 0.5],
    ];
    const centers = [
      [-1.65, 4.15, 0.2],
      [-0.35, 4.75, -0.2],
      [1.2, 4.45, 0.1],
      [2.15, 3.85, -0.3],
      [0.35, 3.6, 0.5],
    ];
    for (let i = 0; i < count; i++) {
      const center = centers[i % centers.length];
      const a = rng() * Math.PI * 2;
      const r = Math.pow(rng(), 0.6) * (0.7 + rng() * 0.75);
      pos[i * 3] = center[0] + Math.cos(a) * r * 1.3;
      pos[i * 3 + 1] = center[1] + Math.sin(a) * r * 0.7 - rng() * 0.35;
      pos[i * 3 + 2] = center[2] + (rng() - 0.5) * 1.5;
      const c = palette[Math.floor(rng() * palette.length)];
      const lift = 0.8 + rng() * 0.4;
      col[i * 3] = c[0] * lift;
      col[i * 3 + 1] = c[1] * lift;
      col[i * 3 + 2] = c[2] * lift;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const material = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.38,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.6,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      alphaTest: 0.01,
      fog: false,
    });
    return { geo: geometry, mat: material };
  }, [seed, glowTex]);

  return (
    <group position={position} scale={[scale * flip, scale, scale]}>
      <Branch from={[0, -0.1, 0]} to={[0.25, 2.6, 0.05]} radius={0.34} />
      <Branch from={[0.22, 2.3, 0.05]} to={[-1.6, 3.9, 0.2]} radius={0.18} />
      <Branch from={[0.24, 2.45, 0.05]} to={[1.35, 4.1, -0.15]} radius={0.17} />
      <Branch from={[0.25, 2.5, 0.05]} to={[0.45, 4.6, -0.25]} radius={0.16} />
      <Branch from={[0.25, 2.55, 0.05]} to={[2.15, 3.55, 0.15]} radius={0.12} />
      <points geometry={geo} material={mat} frustumCulled={false} renderOrder={2} />
    </group>
  );
}

/* ---------- shore flowers ---------- */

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
    ctx.ellipse(0, -S * 0.23, S * 0.13, S * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  const core = ctx.createRadialGradient(0, 0, 1, 0, 0, S * 0.17);
  core.addColorStop(0, 'rgba(255,250,225,1)');
  core.addColorStop(0.5, 'rgba(255,225,160,0.7)');
  core.addColorStop(1, 'rgba(255,215,150,0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, S * 0.17, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function GlowFlowers({ layoutId }) {
  const stemsRef = useRef();
  const { items, flowerGeo, haloGeo, flowerMat, haloMat } = useMemo(() => {
    const rng = mulberry32(layoutId === 'tall' ? 5503 : 5501);
    const count = layoutId === 'tall' ? 28 : 34;
    const list = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      const theta = Math.PI * (1.0 + t * 1.0) + (rng() - 0.5) * 0.05;
      const wobble = 1 + 0.03 * Math.sin(theta * 7.3 + 0.7);
      const x = Math.cos(theta) * 10.35 * wobble;
      const z = 0.45 + Math.sin(theta) * 6.72 * wobble;
      const height = 0.24 + rng() * 0.48;
      const kind = rng();
      let color;
      if (kind < 0.34) color = [1.15, 0.52, 0.72];
      else if (kind < 0.6) color = [1.2, 0.86, 0.48];
      else if (kind < 0.8) color = [1.12, 0.68, 0.8];
      else if (kind < 0.92) color = [0.8, 0.68, 1.22];
      else color = [1.15, 1.04, 0.8];
      list.push({ x, z, height, radius: 0.055 + rng() * 0.055, color, lean: (rng() - 0.5) * 0.16 });
    }
    const fp = new Float32Array(list.length * 3);
    const fc = new Float32Array(list.length * 3);
    const hp = new Float32Array(list.length * 6);
    const hc = new Float32Array(list.length * 6);
    list.forEach((f, i) => {
      fp[i * 3] = f.x + f.lean;
      fp[i * 3 + 1] = f.height + 0.03;
      fp[i * 3 + 2] = f.z;
      fc[i * 3] = f.color[0] * 1.12;
      fc[i * 3 + 1] = f.color[1] * 1.12;
      fc[i * 3 + 2] = f.color[2] * 1.12;
      for (let k = 0; k < 2; k++) {
        const idx = i * 2 + k;
        hp[idx * 3] = f.x + f.lean + (rng() - 0.5) * 0.2;
        hp[idx * 3 + 1] = f.height + 0.03 + (rng() - 0.5) * 0.16;
        hp[idx * 3 + 2] = f.z + (rng() - 0.5) * 0.16;
        hc[idx * 3] = f.color[0] * 0.36;
        hc[idx * 3 + 1] = f.color[1] * 0.36;
        hc[idx * 3 + 2] = f.color[2] * 0.36;
      }
    });
    const flowerGeometry = new THREE.BufferGeometry();
    flowerGeometry.setAttribute('position', new THREE.BufferAttribute(fp, 3));
    flowerGeometry.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    const flowerMaterial = new THREE.PointsMaterial({
      map: makeFlowerTexture(),
      size: 0.36,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.92,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      alphaTest: 0.01,
      fog: false,
    });
    const haloGeometry = new THREE.BufferGeometry();
    haloGeometry.setAttribute('position', new THREE.BufferAttribute(hp, 3));
    haloGeometry.setAttribute('color', new THREE.BufferAttribute(hc, 3));
    const haloMaterial = new THREE.PointsMaterial({
      map: makeBlossomTexture(),
      size: 0.52,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.16,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    return {
      items: list,
      flowerGeo: flowerGeometry,
      haloGeo: haloGeometry,
      flowerMat: flowerMaterial,
      haloMat: haloMaterial,
    };
  }, [layoutId]);

  useLayoutEffect(() => {
    if (!stemsRef.current) return;
    const dummy = new THREE.Object3D();
    items.forEach((f, i) => {
      dummy.position.set(f.x, f.height / 2, f.z);
      dummy.rotation.set(0, 0, -f.lean);
      dummy.scale.set(1, f.height, 1);
      dummy.updateMatrix();
      stemsRef.current.setMatrixAt(i, dummy.matrix);
    });
    stemsRef.current.instanceMatrix.needsUpdate = true;
  }, [items]);

  useFrame((state) => {
    haloMat.opacity = 0.18 + Math.sin(state.clock.elapsedTime * 0.8) * 0.035;
  });

  return (
    <group>
      <instancedMesh ref={stemsRef} args={[null, null, items.length]} frustumCulled={false}>
        <cylinderGeometry args={[0.015, 0.022, 1, 5]} />
        <meshStandardMaterial color="#0d332b" roughness={0.9} />
      </instancedMesh>
      <points geometry={haloGeo} material={haloMat} frustumCulled={false} renderOrder={3} />
      <points geometry={flowerGeo} material={flowerMat} frustumCulled={false} renderOrder={3} />
    </group>
  );
}

function Ground() {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.13, -2]}>
      <planeGeometry args={[160, 160]} />
      <meshStandardMaterial color="#07171c" roughness={1} metalness={0} />
    </mesh>
  );
}

export default function SkyAndGarden({ layoutId, live }) {
  const glowTex = useMemo(() => makeBlossomTexture(), []);
  return (
    <group>
      <SkyDome live={live} />
      <Stars live={live} />
      <Moon layoutId={layoutId} live={live} />
      <Hills live={live} />
      <InstancedSilhouettes />
      <Ground />
      <GlowFlowers layoutId={layoutId} />
      <BlossomTree position={[-12.2, 0.1, -8.8]} scale={1.18} flip={1} seed={771} glowTex={glowTex} />
      <BlossomTree position={[12.6, 0.05, -9.6]} scale={1.08} flip={-1} seed={992} glowTex={glowTex} />
      <BlossomTree position={[7.6, 0.0, -14.2]} scale={0.88} flip={-1} seed={516} glowTex={glowTex} />
    </group>
  );
}
