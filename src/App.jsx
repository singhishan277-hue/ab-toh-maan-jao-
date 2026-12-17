import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Scene from './three/Scene';
import ChoiceButtons from './ui/ChoiceButtons';
import AudioControl from './ui/AudioControl';
import Lyrics from './ui/Lyrics';
import {
  createFormationLayout,
  createFormationSet,
  getModeForViewport,
  loadFonts,
} from './three/formations';

const TIMELINE = {
  mainAt: 300,
  questionAt: 6300,
  buttonsAt: 12100,
  readyAt: 16250,
};

function detectLowPower() {
  if (typeof navigator === 'undefined') return false;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches;
  const memory = navigator.deviceMemory || 8;
  const cores = navigator.hardwareConcurrency || 8;
  return Boolean(coarse || memory <= 4 || cores <= 4);
}

export default function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const debugStage = params.get('stage');
  const lowPower = useMemo(() => detectLowPower(), []);

  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [layoutMode, setLayoutMode] = useState(() =>
    getModeForViewport(window.innerWidth, window.innerHeight),
  );
  const layout = useMemo(() => createFormationLayout(layoutMode), [layoutMode]);

  const [formationSet, setFormationSet] = useState(null);
  const [formation, setFormation] = useState(() => {
    if (debugStage === 'final') return { name: 'buttons', id: 3 };
    if (debugStage === 'question') return { name: 'question', id: 2 };
    if (debugStage === 'main') return { name: 'main', id: 1 };
    if (debugStage === 'scatter') return { name: 'scatter', id: 0 };
    return { name: 'scatter', id: 0 };
  });
  const [ready, setReady] = useState(debugStage === 'final');
  const [journeyActive, setJourneyActive] = useState(!debugStage);
  const [answer, setAnswer] = useState(null);
  const [sceneMounted, setSceneMounted] = useState(false);
  const [hideLoader, setHideLoader] = useState(false);

  const live = useRef({
    hover: null,
    mood: 'calm',
    yesAt: 0,
    noAt: 0,
    timelineStart: performance.now() / 1000,
    journeyStart: 0,
    journeyProgress: 0,
    droneReveal: debugStage ? 1 : 0,
    muted: false,
    volume: 0.7,
    dayNight: debugStage ? 1 : 0,
    songAudio: null,
    songStarted: false,
    songFinished: false,
    lyricsActive: false,
  });
  const timersRef = useRef([]);
  const timelineStartedRef = useRef(false);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  /* Keep layout mode and viewport in sync with the real window. */
  useEffect(() => {
    const onResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      setViewport((prev) => (prev.width === w && prev.height === h ? prev : { width: w, height: h }));
      const nextMode = getModeForViewport(w, h);
      setLayoutMode((prev) => (prev === nextMode ? prev : nextMode));
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  /* Wait for the real fonts, then cut every letter from pixel masks. */
  useEffect(() => {
    let active = true;
    setFormationSet(null);
    loadFonts().then(() => {
      if (!active) return;
      const set = createFormationSet(layout);
      setFormationSet(set);
      setSceneMounted(true);
    });
    return () => {
      active = false;
    };
  }, [layout]);

  /* Start the cinematic timeline once, with fonts ready and formations built.
     Without a debug stage, the arrival of the garden journey starts it instead. */
  useEffect(() => {
    if (!formationSet || timelineStartedRef.current) return;
    if (!debugStage) return;
    timelineStartedRef.current = true;

    if (debugStage === 'scatter') {
      live.current.timelineStart = performance.now() / 1000 - 1.2;
      return;
    }
    if (debugStage === 'main') {
      live.current.timelineStart = performance.now() / 1000 - 1.8;
      return;
    }
    if (debugStage === 'question') {
      live.current.timelineStart = performance.now() / 1000 - 8.0;
      return;
    }
    if (debugStage === 'final') {
      live.current.timelineStart = performance.now() / 1000 - 30;
      return;
    }

    live.current.timelineStart = performance.now() / 1000;
    timersRef.current.push(
      window.setTimeout(() => setFormation({ name: 'main', id: 1 }), TIMELINE.mainAt),
      window.setTimeout(() => setFormation({ name: 'question', id: 2 }), TIMELINE.questionAt),
      window.setTimeout(() => setFormation({ name: 'buttons', id: 3 }), TIMELINE.buttonsAt),
      window.setTimeout(() => setReady(true), TIMELINE.readyAt),
    );
  }, [formationSet, debugStage]);

  /* Fade the small loader out after the first frames exist. */
  useEffect(() => {
    if (!sceneMounted) return undefined;
    const id = window.setTimeout(() => setHideLoader(true), debugStage === 'final' ? 350 : 600);
    return () => window.clearTimeout(id);
  }, [sceneMounted, debugStage]);

  /* Begin gliding through the garden once the loader has cleared. */
  useEffect(() => {
    if (!sceneMounted || debugStage) return;
    live.current.journeyStart = performance.now() / 1000 + 1.3;
    live.current.journeyProgress = 0;
    live.current.droneReveal = 0;
  }, [sceneMounted, debugStage]);

  /* Hand over to the untouched final scene at the exact arrival point. */
  const handleJourneyArrive = useCallback(() => {
    if (debugStage || timelineStartedRef.current) return;
    timelineStartedRef.current = true;
    clearTimers();
    live.current.journeyProgress = 1;
    live.current.droneReveal = 1;
    live.current.timelineStart = performance.now() / 1000;
    setJourneyActive(false);
    timersRef.current.push(
      window.setTimeout(() => setFormation({ name: 'main', id: 1 }), TIMELINE.mainAt),
      window.setTimeout(() => setFormation({ name: 'question', id: 2 }), TIMELINE.questionAt),
      window.setTimeout(() => setFormation({ name: 'buttons', id: 3 }), TIMELINE.buttonsAt),
      window.setTimeout(() => setReady(true), TIMELINE.readyAt),
    );
  }, [debugStage, clearTimers]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const handleYes = useCallback(() => {
    if (answer === 'yes') return;
    clearTimers();
    const now = performance.now() / 1000;
    live.current.mood = 'yes';
    live.current.yesAt = now;
    live.current.hover = null;
    setAnswer('yes');
    setReady(false);
    setFormation((prev) => ({ name: 'burst', id: prev.id + 1 }));
    timersRef.current.push(
      window.setTimeout(() => {
        setFormation((prev) => ({ name: 'celebrate', id: prev.id + 1 }));
      }, 1250),
    );
  }, [answer, clearTimers]);

  const handleNo = useCallback(() => {
    if (answer === 'yes') return;
    live.current.mood = 'no';
    live.current.noAt = performance.now() / 1000;
    setAnswer('no');
    setFormation((prev) => ({ name: 'soft', id: prev.id + 1 }));
  }, [answer]);

  const interactive = ready && answer !== 'yes';

  return (
    <main className="experience" aria-label="For You, Keshuu — a moonlit lotus pond and drone light show">
      {sceneMounted && (
        <div className="canvas-wrap">
          <Scene
            layout={layout}
            formationSet={formationSet}
            formation={formation}
            viewport={viewport}
            live={live}
            lowPower={lowPower}
            journey={{ active: journeyActive, onArrive: handleJourneyArrive }}
          />
        </div>
      )}

      <ChoiceButtons
        layout={layout}
        viewport={viewport}
        interactive={interactive}
        answer={answer}
        onYes={handleYes}
        onNo={handleNo}
        live={live}
      />

      <AudioControl live={live} journeyActive={journeyActive} />

      <Lyrics live={live} />

      <div className={`loader${hideLoader ? ' is-hidden' : ''}`} role="status" aria-live="polite">
        <div className="loader-mark" aria-hidden="true">
          <span className="loader-petal p1" />
          <span className="loader-petal p2" />
          <span className="loader-petal p3" />
          <span className="loader-petal p4" />
          <span className="loader-petal p5" />
          <span className="loader-core" />
        </div>
        <p className="loader-title">For You, Keshuu</p>
        <p className="loader-sub">Gathering the stars…</p>
      </div>

      <div className="vignette-frame" aria-hidden="true" />
    </main>
  );
}
