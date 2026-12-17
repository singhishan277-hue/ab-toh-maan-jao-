import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp, getCameraConfig } from './formations';

const smoother = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};

function wideKeys(pos, look) {
  const [fx, fy, fz] = pos;
  const [lx, ly] = look;
  return [
    { t: 0, p: [fx - fz * 0.43, fy + fz * 0.175, fz * 1.28], l: [lx - 1.9, ly - 2.5, 0.9] },
    { t: 5.2, p: [fx - fz * 0.25, fy + fz * 0.095, fz * 1.155], l: [lx - 0.8, ly - 0.75, 0.25] },
    { t: 10.2, p: [fx - fz * 0.075, fy + fz * 0.025, fz * 1.045], l: [lx - 0.1, ly - 0.08, 0] },
    { t: 15.2, p: [fx, fy, fz], l: [lx, ly, 0] },
  ];
}

function tallKeys(pos, look) {
  const [fx, fy, fz] = pos;
  const [lx, ly] = look;
  return [
    { t: 0, p: [fx - fz * 0.2, fy + fz * 0.095, fz * 1.17], l: [lx - 0.35, ly - 2.1, 0.5] },
    { t: 5.2, p: [fx - fz * 0.1, fy + fz * 0.05, fz * 1.1], l: [lx - 0.12, ly - 0.6, 0.15] },
    { t: 10.2, p: [fx - fz * 0.025, fy + fz * 0.015, fz * 1.035], l: [lx, ly - 0.06, 0] },
    { t: 15.2, p: [fx, fy, fz], l: [lx, ly, 0] },
  ];
}

export function getFinalCameraKeys(layoutId, config) {
  const keys = layoutId === 'tall' ? tallKeys(config.position, config.lookAt) : wideKeys(config.position, config.lookAt);
  return keys[0];
}

function sampleKeys(keys, t) {
  if (t <= keys[0].t) return { p: keys[0].p, l: keys[0].l };
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t <= b.t) {
      const k = smoother((t - a.t) / (b.t - a.t));
      return {
        p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k],
        l: [a.l[0] + (b.l[0] - a.l[0]) * k, a.l[1] + (b.l[1] - a.l[1]) * k, a.l[2] + (b.l[2] - a.l[2]) * k],
      };
    }
  }
  const last = keys[keys.length - 1];
  return { p: last.p, l: last.l };
}

export default function CinematicCamera({ layoutId, live, active = true }) {
  const { camera, size } = useThree();
  const lookRef = useRef(new THREE.Vector3());
  const moodRef = useRef(0);
  const initializedRef = useRef(false);

  const aspect = size.width / Math.max(1, size.height);
  const config = useMemo(() => getCameraConfig(aspect, layoutId), [aspect, layoutId]);

  useFrame((state, delta) => {
    if (!active) return;
    const dt = Math.min(0.05, delta || 0.016);
    const t = performance.now() / 1000 - (live?.current?.timelineStart || performance.now() / 1000);
    const { position, lookAt, fov } = config;
    const keys = layoutId === 'tall' ? tallKeys(position, lookAt) : wideKeys(position, lookAt);
    const base = sampleKeys(keys, t);

    let px = base.p[0];
    let py = base.p[1];
    let pz = base.p[2];
    let lx = base.l[0];
    let ly = base.l[1];
    let lz = base.l[2];

    // A slow, almost meditative breathing after the camera has settled.
    const breath = smoother((t - 15.2) / 4.5);
    if (breath > 0) {
      const tt = t;
      const gentle = layoutId === 'tall' ? 0.55 : 1;
      px += Math.sin(tt * 0.16) * 0.11 * breath * gentle;
      py += Math.sin(tt * 0.21 + 1.1) * 0.045 * breath * gentle;
      lx += Math.sin(tt * 0.12 + 0.4) * 0.035 * breath * gentle;
      ly += Math.sin(tt * 0.18 + 2.0) * 0.025 * breath * gentle;
    }

    // Softly answer YES and NO with a pull-back, never a cut.
    const mood = live?.current?.mood || 'calm';
    const moodTarget = mood === 'yes' ? 1 : mood === 'no' ? -1 : 0;
    moodRef.current = THREE.MathUtils.damp(moodRef.current, moodTarget, 1.15, dt);
    const m = moodRef.current;
    if (m > 0) {
      py += (layoutId === 'tall' ? 0.35 : 0.55) * m;
      pz += (layoutId === 'tall' ? 1.2 : 1.8) * m;
      ly += (layoutId === 'tall' ? 0.18 : 0.28) * m;
    } else if (m < 0) {
      py += 0.16 * -m;
      pz += (layoutId === 'tall' ? 0.9 : 0.7) * -m;
      ly -= 0.07 * -m;
    }

    if (!initializedRef.current) {
      camera.position.set(px, py, pz);
      lookRef.current.set(lx, ly, lz);
      initializedRef.current = true;
    } else {
      // The keyframe curve itself is smooth. A tiny damp removes frame jitter.
      camera.position.x = THREE.MathUtils.damp(camera.position.x, px, 18, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, py, 18, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, pz, 18, dt);
      lookRef.current.x = THREE.MathUtils.damp(lookRef.current.x, lx, 18, dt);
      lookRef.current.y = THREE.MathUtils.damp(lookRef.current.y, ly, 18, dt);
      lookRef.current.z = THREE.MathUtils.damp(lookRef.current.z, lz, 18, dt);
    }

    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.lookAt(lookRef.current);
    void state;
  });

  return null;
}
