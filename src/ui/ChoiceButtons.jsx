import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { getCameraConfig, virtualToWorld } from '../three/formations';

function projectBox(layout, layoutId, viewport, item) {
  const aspect = viewport.width / Math.max(1, viewport.height);
  const cfg = getCameraConfig(aspect, layoutId);
  const camera = new THREE.PerspectiveCamera(cfg.fov, aspect, 0.1, 650);
  camera.position.set(...cfg.position);
  camera.lookAt(new THREE.Vector3(...cfg.lookAt));
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();

  const pad = Math.max(7, Math.min(14, viewport.width * 0.01));
  const corners = [
    [item.x - item.w / 2, item.y - item.h / 2],
    [item.x + item.w / 2, item.y - item.h / 2],
    [item.x - item.w / 2, item.y + item.h / 2],
    [item.x + item.w / 2, item.y + item.h / 2],
  ].map(([px, py]) => {
    const world = virtualToWorld(layout, px, py, 0);
    const v = new THREE.Vector3(...world).project(camera);
    return { x: (v.x * 0.5 + 0.5) * viewport.width, y: (-v.y * 0.5 + 0.5) * viewport.height };
  });
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const left = Math.min(...xs) - pad;
  const top = Math.min(...ys) - pad * 0.85;
  const width = Math.max(...xs) - Math.min(...xs) + pad * 2;
  const height = Math.max(...ys) - Math.min(...ys) + pad * 1.7;
  return {
    left: `${(left / viewport.width) * 100}%`,
    top: `${(top / viewport.height) * 100}%`,
    width: `${(width / viewport.width) * 100}%`,
    height: `${(height / viewport.height) * 100}%`,
  };
}

export default function ChoiceButtons({ layout, viewport, interactive, answer, onYes, onNo, live }) {
  const [hover, setHover] = useState(null);
  const boxes = useMemo(() => {
    if (!viewport.width || !viewport.height) return null;
    return {
      yes: projectBox(layout, layout.id, viewport, layout.specs.yes[0]),
      no: projectBox(layout, layout.id, viewport, layout.specs.no[0]),
    };
  }, [layout, viewport]);

  if (!interactive || !boxes) return null;

  const setHoverState = (which) => {
    setHover(which);
    if (live?.current) live.current.hover = which;
  };
  const clearHover = (which) => {
    setHover((prev) => (prev === which ? null : prev));
    if (live?.current && live.current.hover === which) live.current.hover = null;
  };

  const makeHandlers = (which) => ({
    onPointerEnter: (e) => {
      if (e.pointerType !== 'touch') setHoverState(which);
    },
    onPointerLeave: () => clearHover(which),
    onPointerCancel: () => clearHover(which),
    onFocus: () => setHoverState(which),
    onBlur: () => clearHover(which),
  });

  return (
    <div className="choice-layer" aria-label="Your answer">
      <button
        type="button"
        className={`choice choice-yes${hover === 'yes' ? ' is-hovered' : ''}`}
        style={boxes.yes}
        aria-label="YES ❤️"
        data-choice="yes"
        {...makeHandlers('yes')}
        onClick={() => {
          clearHover('yes');
          onYes?.();
        }}
      >
        <span className="sr-only">YES ❤️</span>
      </button>
      <button
        type="button"
        className={`choice choice-no${hover === 'no' ? ' is-hovered' : ''}`}
        style={boxes.no}
        aria-label="NO"
        data-choice="no"
        {...makeHandlers('no')}
        onClick={() => {
          clearHover('no');
          onNo?.();
        }}
      >
        <span className="sr-only">NO</span>
      </button>
      <span className="sr-only" aria-live="polite">
        {answer === 'no' ? "Take your time. I'm here." : ''}
      </span>
    </div>
  );
}
