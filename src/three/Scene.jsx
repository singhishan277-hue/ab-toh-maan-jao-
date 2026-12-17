import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, DepthOfField, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import CinematicCamera from './CinematicCamera';
import DroneSwarm from './DroneSwarm';
import SkyAndGarden from './SkyAndGarden';
import LotusPond from './LotusPond';
import Atmosphere from './Atmosphere';
import JourneyCamera from './journey/JourneyCamera';
import JourneyWorld from './journey/JourneyWorld';

const QUALITY = {
  low: { tier: 'low', maxDpr: 1.0, msaa: 0, reflRes: 128, bloomLevels: 4, dof: false, dofScale: 0.4 },
  medium: { tier: 'medium', maxDpr: 0.8, msaa: 0, reflRes: 128, bloomLevels: 5, dof: false, dofScale: 0.4 },
  high: { tier: 'high', maxDpr: 1.35, msaa: 2, reflRes: 512, bloomLevels: 6, dof: true, dofScale: 0.5 },
};

function detectGpuTier() {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return 'low';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const lose = gl.getExtension('WEBGL_lose_context');
    if (lose) lose.loseContext();
    if (/swiftshader|llvmpipe|software/i.test(renderer)) return 'low';
    if (/intel|uhd graphics|hd graphics|iris|radeon graphics|\bvega\b/i.test(renderer)) return 'medium';
    return 'high';
  } catch {
    return 'high';
  }
}

function SceneLights({ live }) {
  const hemiRef = useRef();
  const ambRef = useRef();
  const keyRef = useRef();
  const fillRef = useRef();
  useFrame(() => {
    const n = live?.current?.dayNight ?? 1;
    // evening 0 -> night 1
    if (hemiRef.current) {
      hemiRef.current.color.setHex(n < 0.5 ? 0xffb37a : 0x88a6ff);
      hemiRef.current.groundColor.setHex(n < 0.5 ? 0x4a2a1a : 0x08151d);
      hemiRef.current.intensity = 0.45 + (1 - n) * 0.25;
    }
    if (ambRef.current) {
      ambRef.current.color.setHex(n < 0.5 ? 0xffd9b0 : 0x647bb8);
      ambRef.current.intensity = 0.28 + (1 - n) * 0.16;
    }
    if (keyRef.current) {
      keyRef.current.color.setHex(n < 0.5 ? 0xffd2a0 : 0xdbe8ff);
      keyRef.current.intensity = 1.4 + (1 - n) * 0.9;
    }
    if (fillRef.current) {
      fillRef.current.color.setHex(n < 0.5 ? 0xffb89a : 0xffd9d2);
      fillRef.current.intensity = 0.6 + (1 - n) * 0.5;
    }
  });
  return (
    <>
      <hemisphereLight ref={hemiRef} args={['#88a6ff', '#08151d', 0.7]} />
      <ambientLight ref={ambRef} intensity={0.34} color="#647bb8" />
      <directionalLight ref={keyRef} position={[-7, 14, 8]} intensity={2.1} color="#dbe8ff" />
      <directionalLight ref={fillRef} position={[4, 6, 12]} intensity={0.9} color="#ffd9d2" />
    </>
  );
}

function DayNightDriver({ live }) {
  const { scene } = useThree();
  useFrame(() => {
    const n = live?.current?.dayNight ?? 1;
    const eveBg = new THREE.Color('#f0a060');
    const nightBg = new THREE.Color('#030817');
    const eveFog = new THREE.Color('#c98a5a');
    const nightFog = new THREE.Color('#061329');
    if (scene.background && scene.background.isColor) {
      scene.background.lerpColors(eveBg, nightBg, n);
    }
    if (scene.fog && scene.fog.color) {
      scene.fog.color.lerpColors(eveFog, nightFog, n);
      scene.fog.density = 0.006 + (0.0105 - 0.006) * n;
    }
  });
  return null;
}

/* Keeps the untouched destination pond out of the render while the camera
   explores far away, then shows it before the route turns towards it. */
function FinalPondGate({ journeyActive, live, children }) {
  const ref = useRef();
  useFrame(() => {
    const group = ref.current;
    if (!group) return;
    if (!journeyActive) {
      group.visible = true;
      return;
    }
    const p = live?.current?.journeyProgress ?? 0;
    group.visible = p >= 0.52;
  });
  return <group ref={ref}>{children}</group>;
}

function FocusDriver({ target, focusY, journeyActive, live }) {
  const dir = useMemo(() => new THREE.Vector3(), []);
  const finalPoint = useMemo(() => new THREE.Vector3(0, focusY, 0), [focusY]);
  useFrame(({ camera }) => {
    if (!journeyActive) {
      target.copy(finalPoint);
      return;
    }
    const p = live?.current?.journeyProgress ?? 0;
    camera.getWorldDirection(dir);
    target.copy(camera.position).addScaledVector(dir, 17);
    // Near arrival, ease the focus onto the existing final focus point.
    const t = Math.min(1, Math.max(0, (p - 0.9) / 0.1));
    target.lerp(finalPoint, t * t * (3 - 2 * t));
  });
  return null;
}

function PostEffects({ focusY, withDof, msaa, bloomLevels, dofScale, journeyActive, live }) {
  const focusTarget = useMemo(() => new THREE.Vector3(0, focusY, 0), [focusY]);
  return (
    <EffectComposer multisampling={msaa} frameBufferType={THREE.HalfFloatType}>
      <Bloom
        intensity={0.62}
        luminanceThreshold={0.4}
        luminanceSmoothing={0.34}
        mipmapBlur
        radius={0.62}
        levels={bloomLevels}
      />
      {withDof && (
        <>
          <FocusDriver target={focusTarget} focusY={focusY} journeyActive={journeyActive} live={live} />
          <DepthOfField
            target={focusTarget}
            worldFocusRange={8.5}
            bokehScale={1.25}
            resolutionScale={dofScale}
          />
        </>
      )}
      <Vignette offset={0.18} darkness={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}

export default function Scene({ layout, formationSet, formation, viewport, live, lowPower, journey }) {
  const journeyActive = Boolean(journey?.active);
  const width = viewport?.width || window.innerWidth;
  const height = viewport?.height || window.innerHeight;

  const quality = useMemo(() => {
    const tier = lowPower ? 'low' : detectGpuTier();
    const base = QUALITY[tier] || QUALITY.high;
    if (tier !== 'medium') return base;
    // Keep the render buffer near 1180px on the long edge so integrated GPUs
    // stay smooth at 1920x1080 without changing the layout.
    const longEdge = Math.max(width, height);
    return { ...base, maxDpr: Math.min(0.8, Math.max(0.5, 1180 / longEdge)) };
  }, [lowPower, width, height]);

  return (
    <Canvas
      dpr={[0.5, quality.maxDpr]}
      gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'high-performance' }}
      camera={{ fov: 38, near: 0.1, far: 650, position: [0, 3.0, 18.5] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        gl.outputColorSpace = THREE.SRGBColorSpace;
      }}
    >
      <color attach="background" args={['#030817']} />
      <fogExp2 attach="fog" args={['#061329', 0.0105]} />
      <SceneLights live={live} />
      <DayNightDriver live={live} />
      <CinematicCamera layoutId={layout.id} live={live} active={!journeyActive} />
      {journeyActive && (
        <JourneyCamera layoutId={layout.id} live={live} onArrive={journey?.onArrive} />
      )}
      <SkyAndGarden layoutId={layout.id} live={live} />
      {journeyActive && <JourneyWorld live={live} tier={quality.tier} />}
      <FinalPondGate journeyActive={journeyActive} live={live}>
        <LotusPond layoutId={layout.id} live={live} lowPower={lowPower} reflRes={quality.reflRes} />
      </FinalPondGate>
      <Atmosphere layoutId={layout.id} live={live} />
      {formationSet && (
        <DroneSwarm
          key={`${layout.id}-${formationSet.total}`}
          formationSet={formationSet}
          formation={formation}
          live={live}
          initialStage={formation.name}
        />
      )}
      <PostEffects
        focusY={layout.centerY}
        withDof={quality.dof}
        msaa={quality.msaa}
        bloomLevels={quality.bloomLevels}
        dofScale={quality.dofScale}
        journeyActive={journeyActive}
        live={live}
      />
    </Canvas>
  );
}
