import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { mulberry32 } from '../formations';
import { createLilyGeometry, createPondGeometry } from '../LotusPond';
import { createFloatingPetalGeometry } from '../Atmosphere';
import {
  JOURNEY_PONDS,
  currentJourneyProgress,
  journeyFadeAt,
} from './journeyPath';
import {
  CHUNK_SIZE,
  GARDEN_COUNTS,
  LANDMARK_TREES,
  buildAmbientPointsGeometry,
  buildBloomGeometry,
  buildChunkGeometry,
  buildLandmarkTree,
  buildPathGlow,
  buildRibbonGeometry,
  buildSkyHeartGeometry,
  createJourneyAssets,
  createWaterMaterial,
  disposeChunkGeometry,
  disposeJourneyAssets,
  getPondLotusList,
  getPondPadList,
} from './journeyGeometry';

const START_FOCUS = { x: 42, z: 134 };
const START_CAMERA = new THREE.Vector3(54, 12, 140);

const DISTANT_HILLS = [
  { p: [-125, -5, 128], s: [44, 10, 24] },
  { p: [118, -6, 122], s: [46, 11, 24] },
  { p: [-88, -4, 62], s: [34, 8, 18] },
  { p: [96, -5, 58], s: [40, 9, 20] },
  { p: [-34, -6, 218], s: [62, 13, 28] },
  { p: [60, -5, 196], s: [42, 9, 20] },
  { p: [0, -7, 252], s: [82, 14, 34] },
  { p: [-152, -5, 22], s: [38, 10, 22] },
  { p: [154, -6, 14], s: [42, 10, 24] },
  { p: [-32, -6, 162], s: [52, 10, 26] },
  { p: [42, -6, 172], s: [50, 11, 24] },
  { p: [-78, -5, 150], s: [42, 10, 22] },
  { p: [84, -5, 158], s: [44, 10, 22] },
  { p: [-66, -6, -112], s: [70, 12, 30] },
  { p: [56, -6, -126], s: [64, 12, 28] },
  { p: [0, -8, -172], s: [95, 15, 36] },
];

/* ---------- ground and distant hills ---------- */

function JourneyMeadow({ assets }) {
  const meshRef = useRef();
  const { camera } = useThree();
  useFrame(() => {
    const m = meshRef.current;
    if (!m) return;
    m.position.x = camera.position.x;
    m.position.z = camera.position.z + 20;
  });
  return (
    <mesh ref={meshRef} rotation-x={-Math.PI / 2} position={[0, -0.142, 78]} material={assets.meadowMat} renderOrder={-5}>
      <planeGeometry args={[1200, 1200, 1, 1]} />
    </mesh>
  );
}

function JourneyHills({ assets }) {
  return (
    <group>
      {DISTANT_HILLS.map((h, i) => (
        <mesh key={i} position={h.p} scale={h.s} material={assets.hillMats[i % assets.hillMats.length]}>
          <sphereGeometry args={[1, 20, 12]} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------- winding path and its glowing flowers ---------- */

function PathTrail({ assets }) {
  const ribbonGeo = useMemo(() => buildRibbonGeometry(), []);
  const glowGeo = useMemo(() => buildPathGlow(), []);
  useEffect(
    () => () => {
      ribbonGeo.dispose();
      glowGeo.dispose();
    },
    [ribbonGeo, glowGeo],
  );
  return (
    <>
      <mesh geometry={ribbonGeo} material={assets.ribbonMat} frustumCulled={false} renderOrder={1} />
      <points geometry={glowGeo} material={assets.pathGlowMat} frustumCulled={false} renderOrder={3} />
    </>
  );
}

/* ---------- endless chunked garden ---------- */

function cellsAround(fx, fz) {
  // A 4x4 block that reaches far ahead of the camera and 14 m behind it.
  const cx = Math.floor(fx / CHUNK_SIZE);
  const cz = Math.floor(fz / CHUNK_SIZE);
  const list = [];
  for (let dx = -1; dx <= 2; dx++) {
    for (let dz = -1; dz <= 2; dz++) {
      const x = cx + dx;
      const z = cz + dz;
      list.push({ cx: x, cz: z, key: `${x}:${z}` });
    }
  }
  return list;
}

function Chunk({ cx, cz, assets, counts }) {
  const parts = useMemo(() => buildChunkGeometry(cx, cz, counts), [cx, cz, counts]);
  useEffect(() => () => disposeChunkGeometry(parts), [parts]);
  if (!parts) return null;
  return (
    <group>
      {parts.grass && <mesh geometry={parts.grass} material={assets.grassMat} frustumCulled={false} />}
      {parts.flowers && <mesh geometry={parts.flowers} material={assets.flowerMat} frustumCulled={false} />}
      {parts.bark && <mesh geometry={parts.bark} material={assets.barkMat} frustumCulled={false} />}
      {parts.sprites && (
        <points geometry={parts.sprites} material={assets.spritesMat} frustumCulled={false} renderOrder={2} />
      )}
      {parts.canopy && (
        <points geometry={parts.canopy} material={assets.canopyMat} frustumCulled={false} renderOrder={3} />
      )}
    </group>
  );
}

function JourneyChunks({ assets, counts }) {
  const { camera } = useThree();
  const [cells, setCells] = useState(() => cellsAround(START_FOCUS.x, START_FOCUS.z));
  const lastRef = useRef({ cx: 1, cz: 3 });
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    camera.getWorldDirection(tmp);
    const fx = camera.position.x + tmp.x * 26;
    const fz = camera.position.z + tmp.z * 26;
    const cx = Math.floor(fx / CHUNK_SIZE);
    const cz = Math.floor(fz / CHUNK_SIZE);
    if (lastRef.current.cx !== cx || lastRef.current.cz !== cz) {
      lastRef.current.cx = cx;
      lastRef.current.cz = cz;
      setCells(cellsAround(fx, fz));
    }
  });

  return (
    <group>
      {cells.map((c) => (
        <Chunk key={c.key} cx={c.cx} cz={c.cz} assets={assets} counts={counts} />
      ))}
    </group>
  );
}

function LandmarkTrees({ assets, counts }) {
  const trees = useMemo(
    () => LANDMARK_TREES.map((tree) => ({ ...tree, ...buildLandmarkTree(tree, counts.canopy) })),
    [counts],
  );
  useEffect(
    () => () => {
      for (const tree of trees) {
        tree.bark?.dispose();
        tree.canopy?.dispose();
      }
    },
    [trees],
  );
  return (
    <group>
      {trees.map((tree, i) => (
        <group key={i} position={[tree.x, 0, tree.z]} scale={tree.scale}>
          <mesh geometry={tree.bark} material={assets.barkMat} frustumCulled={false} />
          {tree.canopy && (
            <points geometry={tree.canopy} material={assets.canopyMat} frustumCulled={false} renderOrder={3} />
          )}
        </group>
      ))}
    </group>
  );
}

/* ---------- journey lotus ponds ---------- */

function JourneyPonds({ assets, fadeRef, live }) {
  const bloomGeos = useMemo(
    () => ({
      rose: buildBloomGeometry('rose'),
      pink: buildBloomGeometry('pink'),
      ivory: buildBloomGeometry('ivory'),
    }),
    [],
  );
  const pondGeos = useMemo(() => JOURNEY_PONDS.map((p) => createPondGeometry(p.rx, p.rz, p.seed)), []);
  const bankGeos = useMemo(() => JOURNEY_PONDS.map((p) => createPondGeometry(p.rx * 1.15, p.rz * 1.15, p.seed + 1.7)), []);
  const waterMats = useMemo(() => JOURNEY_PONDS.map((p) => createWaterMaterial(p)), []);
  const bankMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#081c1d',
        roughness: 0.96,
        metalness: 0,
        transparent: true,
        fog: true,
      }),
    [],
  );

  const lotusList = useMemo(() => getPondLotusList(), []);
  const padList = useMemo(() => getPondPadList(), []);
  const padGeo = useMemo(() => createLilyGeometry(), []);

  const objects = useMemo(() => {
    const dummy = new THREE.Object3D();
    const byVariant = { rose: [], pink: [], ivory: [] };
    lotusList.forEach((l) => byVariant[l.variant].push(l));
    const blooms = Object.entries(byVariant).map(([variant, items]) => {
      const mesh = new THREE.InstancedMesh(bloomGeos[variant], assets.lotusMats[variant], items.length);
      items.forEach((l, i) => {
        dummy.position.set(l.x, 0.055, l.z);
        dummy.rotation.set(0, l.rot, 0);
        dummy.scale.setScalar(l.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      mesh.renderOrder = 4;
      return mesh;
    });

    const coreGeo = new THREE.SphereGeometry(0.108, 8, 6);
    const cores = new THREE.InstancedMesh(coreGeo, assets.coreMat, lotusList.length);
    lotusList.forEach((l, i) => {
      dummy.position.set(l.x, 0.055 + 0.36 * l.scale, l.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(l.scale * 1.05);
      dummy.updateMatrix();
      cores.setMatrixAt(i, dummy.matrix);
    });
    cores.instanceMatrix.needsUpdate = true;
    cores.frustumCulled = false;
    cores.renderOrder = 5;

    const pads = padList.length ? new THREE.InstancedMesh(padGeo, assets.padMat, padList.length) : null;
    if (pads) {
      pads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      pads.frustumCulled = false;
      pads.renderOrder = 2;
    }

    // Soft glowing reflections sitting on the water below each bloom.
    const rng = mulberry32(0x5eed11);
    const pos = [];
    const col = [];
    const size = [];
    const phase = [];
    const sway = [];
    const tint = {
      rose: [1.2, 0.5, 0.7],
      pink: [1.15, 0.6, 0.78],
      ivory: [1.15, 0.98, 0.9],
    };
    lotusList.forEach((l) => {
      const c = tint[l.variant] || tint.pink;
      pos.push(l.x, 0.035, l.z);
      col.push(c[0], c[1], c[2]);
      size.push(0.55 + l.scale * 0.45);
      phase.push(rng());
      sway.push(0.05);
    });
    const reflectionGeo = new THREE.BufferGeometry();
    reflectionGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    reflectionGeo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
    reflectionGeo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 1));
    reflectionGeo.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
    reflectionGeo.setAttribute('aSway', new THREE.Float32BufferAttribute(sway, 1));

    return { blooms, cores, coreGeo, pads, reflectionGeo };
  }, [assets, bloomGeos, lotusList, padGeo, padList]);

  useEffect(
    () => () => {
      for (const g of pondGeos) g.dispose();
      for (const g of bankGeos) g.dispose();
      for (const m of waterMats) m.dispose();
      bankMat.dispose();
      padGeo.dispose();
      objects.coreGeo.dispose();
      objects.reflectionGeo.dispose();
      for (const m of objects.blooms) m.dispose();
      objects.cores.dispose();
      objects.pads?.dispose();
    },
    [pondGeos, bankGeos, waterMats, bankMat, objects, padGeo],
  );
  useEffect(
    () => () => {
      for (const g of Object.values(bloomGeos)) g.dispose();
    },
    [bloomGeos],
  );

  const dummyRef = useRef(new THREE.Object3D());

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const fade = fadeRef.current.fade;
    const p = fadeRef?.current?.progress ?? 1;
    const night = p * p * (3 - 2 * p);
    for (const m of waterMats) {
      m.uniforms.uTime.value = t;
      m.uniforms.uFade.value = fade;
      if (m.uniforms.uNight) m.uniforms.uNight.value = night;
    }
    bankMat.opacity = fade;
    const pads = objects.pads;
    if (pads) {
      const dummy = dummyRef.current;
      for (let i = 0; i < padList.length; i++) {
        const p = padList[i];
        dummy.position.set(p.x, 0.05 + Math.sin(t * 0.5 + p.phase) * 0.012, p.z);
        dummy.rotation.set(-Math.PI / 2 + Math.sin(t * 0.42 + p.phase) * 0.012, 0, p.rot + Math.sin(t * 0.11 + p.phase) * 0.05);
        dummy.scale.set(p.scale, p.scale, 1);
        dummy.updateMatrix();
        pads.setMatrixAt(i, dummy.matrix);
      }
      pads.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {JOURNEY_PONDS.map((p, i) => (
        <group key={i}>
          <mesh
            geometry={bankGeos[i]}
            rotation-x={-Math.PI / 2}
            position={[p.x, -0.03, p.z]}
            material={bankMat}
            renderOrder={0}
          />
          <mesh
            geometry={pondGeos[i]}
            rotation-x={-Math.PI / 2}
            position={[p.x, 0.02, p.z]}
            material={waterMats[i]}
            renderOrder={1}
          />
        </group>
      ))}
      {objects.pads && <primitive object={objects.pads} />}
      {objects.blooms.map((mesh, i) => (
        <primitive key={i} object={mesh} />
      ))}
      <primitive object={objects.cores} />
      <points geometry={objects.reflectionGeo} material={assets.pondGlowMat} frustumCulled={false} renderOrder={5} />
    </group>
  );
}

/* ---------- fireflies, dust, companions and drifting petals ---------- */

function JourneyAtmosphere({ assets, tier, fadeRef }) {
  const { camera } = useThree();
  const fireflyRef = useRef();
  const dustRef = useRef();
  const companionRef = useRef();
  const petalsRef = useRef();
  const petalGeo = useMemo(() => createFloatingPetalGeometry(), []);

  const geos = useMemo(
    () => ({
      fireflies: buildAmbientPointsGeometry('fireflies'),
      dust: buildAmbientPointsGeometry('dust'),
      companion: buildAmbientPointsGeometry('companion'),
    }),
    [],
  );

  const petalCount = tier === 'low' ? 16 : tier === 'high' ? 32 : 26;
  const petals = useMemo(() => {
    const rng = mulberry32(0x9e77a1);
    const list = [];
    for (let i = 0; i < petalCount; i++) {
      list.push({
        x: START_CAMERA.x + (rng() - 0.5) * 36,
        y: 0.5 + rng() * 5.2,
        z: START_CAMERA.z + (rng() - 0.5) * 36,
        size: 0.15 + rng() * 0.15,
        phase: rng() * Math.PI * 2,
        spinX: (rng() - 0.5) * 1.1,
        spinY: (rng() - 0.5) * 0.9,
        spinZ: (rng() - 0.5) * 0.8,
        drift: 0.22 + rng() * 0.28,
        life: rng() * 8,
        maxLife: 10 + rng() * 8,
        rotX: rng() * Math.PI * 2,
        rotY: rng() * Math.PI * 2,
        rotZ: rng() * Math.PI * 2,
      });
    }
    return list;
  }, [petalCount]);

  const petalMesh = useMemo(() => {
    const mesh = new THREE.InstancedMesh(petalGeo, assets.petalMat, petalCount);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    return mesh;
  }, [assets, petalCount, petalGeo]);

  useEffect(
    () => () => {
      for (const g of Object.values(geos)) g.dispose();
      petalGeo.dispose();
      petalMesh.dispose();
    },
    [geos, petalGeo, petalMesh],
  );

  const dummyRef = useRef(new THREE.Object3D());

  useFrame((state, delta) => {
    const dt = Math.min(0.05, delta || 0.016);
    const t = state.clock.elapsedTime;
    const cam = camera.position;
    if (fireflyRef.current) fireflyRef.current.position.set(cam.x, 0, cam.z);
    if (dustRef.current) dustRef.current.position.copy(cam);
    if (companionRef.current) {
      const g = companionRef.current.position;
      g.x = THREE.MathUtils.damp(g.x, cam.x, 2.2, dt);
      g.y = THREE.MathUtils.damp(g.y, cam.y, 2.2, dt);
      g.z = THREE.MathUtils.damp(g.z, cam.z, 2.2, dt);
    }

    const fade = fadeRef?.current?.fade ?? 1;
    const dummy = dummyRef.current;
    for (let i = 0; i < petals.length; i++) {
      const p = petals[i];
      p.life += dt;
      p.x += (p.drift + 0.24 * Math.sin(t * 0.31 + p.phase)) * dt;
      p.z += (0.12 + 0.16 * Math.cos(t * 0.27 + p.phase)) * dt;
      p.y += (-0.055 + 0.13 * Math.sin(t * 0.62 + p.phase * 1.7)) * dt;
      p.rotX += p.spinX * dt;
      p.rotY += p.spinY * dt;
      p.rotZ += p.spinZ * dt;

      const dx = p.x - cam.x;
      const dz = p.z - cam.z;
      const far = dx * dx + dz * dz > 24 * 24 || p.life > p.maxLife;
      if (far) {
        const r = mulberry32((Math.floor(p.life * 1000) ^ (i * 7919)) >>> 0);
        p.x = cam.x + (r() - 0.5) * 36;
        p.y = 0.5 + r() * 5.2;
        p.z = cam.z + (r() - 0.5) * 36;
        p.life = 0;
        p.maxLife = 10 + r() * 8;
        p.rotX = r() * Math.PI * 2;
        p.rotY = r() * Math.PI * 2;
      }
      const grow = Math.min(1, p.life / 1.2);
      const fadeOut = 1 - Math.min(1, Math.max(0, (p.life - (p.maxLife - 2)) / 2));
      const s = p.size * grow * fadeOut * fade;
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rotX, p.rotY, p.rotZ);
      dummy.scale.setScalar(Math.max(0.0001, s));
      dummy.updateMatrix();
      petalMesh.setMatrixAt(i, dummy.matrix);
    }
    petalMesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <points ref={fireflyRef} geometry={geos.fireflies} material={assets.ambientMat} frustumCulled={false} renderOrder={3} />
      <points ref={dustRef} geometry={geos.dust} material={assets.ambientMat} frustumCulled={false} renderOrder={3} />
      <points ref={companionRef} geometry={geos.companion} material={assets.ambientMat} frustumCulled={false} renderOrder={4} />
      <primitive object={petalMesh} />
    </group>
  );
}

/* ---------- occasional sky hearts ---------- */

function SkyHearts({ assets }) {
  const geo = useMemo(() => buildSkyHeartGeometry(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return <points geometry={geo} material={assets.skyHeartMat} frustumCulled={false} renderOrder={4} />;
}

/* ---------- main journey layer ---------- */

export default function JourneyWorld({ live, tier = 'medium' }) {
  const counts = GARDEN_COUNTS[tier] || GARDEN_COUNTS.medium;
  const assets = useMemo(() => createJourneyAssets(), []);
  useEffect(() => () => disposeJourneyAssets(assets), [assets]);

  const fadeRef = useRef({ fade: 1, progress: 0, camPos: new THREE.Vector3() });
  const groupRef = useRef();

  useFrame(({ camera, gl, clock }) => {
    const progress =
      live?.current?.journeyProgress !== undefined
        ? live.current.journeyProgress
        : currentJourneyProgress(live);
    const fade = journeyFadeAt(progress);
    fadeRef.current.fade = fade;
    fadeRef.current.progress = progress;
    fadeRef.current.camPos.copy(camera.position);

    const pxScale = gl.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov || 40) / 2));
    const night = live?.current?.dayNight ?? 1;
    for (const m of assets.shaderMats) {
      const u = m.uniforms;
      if (u.uTime) u.uTime.value = clock.elapsedTime;
      if (u.uFade) u.uFade.value = fade;
      if (u.uNight) u.uNight.value = night;
      if (u.uCamPos) u.uCamPos.value.copy(camera.position);
      if (u.uPixelScale) u.uPixelScale.value = pxScale;
    }
    for (const m of assets.hillMats) {
      const eve = new THREE.Color('#4a3020');
      const ngt = new THREE.Color('#10284c');
      m.color.copy(eve).lerp(ngt, night);
    }
    for (const m of assets.fadeMaterials) m.opacity = fade;
    if (groupRef.current) groupRef.current.visible = fade > 0.004;
    // Let the destination's drone stars shimmer in as the garden fades away.
    if (live?.current) {
      const t = Math.min(1, Math.max(0, (progress - 0.82) / 0.165));
      live.current.droneReveal = t * t * (3 - 2 * t);
    }
  });

  return (
    <group ref={groupRef}>
      <JourneyMeadow assets={assets} />
      <JourneyHills assets={assets} />
      <PathTrail assets={assets} />
      <JourneyChunks assets={assets} counts={counts} />
      <LandmarkTrees assets={assets} counts={counts} />
      <SkyHearts assets={assets} />
      <JourneyPonds assets={assets} fadeRef={fadeRef} live={live} />
      <JourneyAtmosphere assets={assets} tier={tier} fadeRef={fadeRef} />
    </group>
  );
}
