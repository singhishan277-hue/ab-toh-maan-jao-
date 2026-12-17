import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { clamp } from '../formations';
import {
  JOURNEY_DURATION,
  getJourneyRoute,
  journeyEase,
  sampleJourney,
} from './journeyPath';

export default function JourneyCamera({ layoutId, live, onArrive }) {
  const { camera, size } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const route = useMemo(() => getJourneyRoute(layoutId, aspect), [layoutId, aspect]);
  const posRef = useRef(new THREE.Vector3());
  const lookRef = useRef(new THREE.Vector3());
  const arrivedRef = useRef(false);
  const onArriveRef = useRef(onArrive);
  onArriveRef.current = onArrive;

  useFrame((state) => {
    const now = performance.now() / 1000;
    const start = live?.current?.journeyStart || 0;
    const raw = start > 0 ? clamp((now - start) / JOURNEY_DURATION, 0, 1) : 0;
    if (live?.current) {
      live.current.journeyProgress = raw;
      const n = raw * raw * (3 - 2 * raw);
      live.current.dayNight = n;
    }

    sampleJourney(route, raw, posRef.current, lookRef.current);

    // A light drone float that melts away before the handover so the final
    // camera keyframe is matched exactly.
    const float = 1 - journeyEase((raw - 0.86) / 0.14);
    if (float > 0.0001) {
      const t = state.clock.elapsedTime;
      posRef.current.x += Math.sin(t * 0.33) * 0.075 * float;
      posRef.current.y += Math.sin(t * 0.27 + 1.1) * 0.05 * float;
      posRef.current.z += Math.sin(t * 0.23 + 0.5) * 0.05 * float;
      lookRef.current.x += Math.sin(t * 0.21 + 0.4) * 0.22 * float;
      lookRef.current.y += Math.sin(t * 0.17 + 1.7) * 0.1 * float;
    }

    camera.position.copy(posRef.current);
    camera.lookAt(lookRef.current);

    // Ease from a wider establishing lens into the existing final lens.
    const fovK = journeyEase(clamp((raw - 0.55) / 0.45, 0, 1));
    const fov = 44 + (route.cfg.fov - 44) * fovK;
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    void start;

    if (raw >= 1 && !arrivedRef.current) {
      arrivedRef.current = true;
      onArriveRef.current?.();
    }
  });

  return null;
}
