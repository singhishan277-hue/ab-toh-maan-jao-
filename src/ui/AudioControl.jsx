import { useCallback, useEffect, useRef, useState } from 'react';
import AmbienceEngine from '../audio/ambience';

export default function AudioControl({ live, journeyActive }) {
  const engineRef = useRef(null);
  const mutedRef = useRef(false);
  const journeyRef = useRef(journeyActive);
  journeyRef.current = journeyActive;
  const [muted, setMuted] = useState(false);
  const [started, setStarted] = useState(false);
  const [volume, setVolume] = useState(0.7);

  const startEngine = useCallback(() => {
    if (!engineRef.current) {
      const engine = new AmbienceEngine();
      engine.setMuted(mutedRef.current);
      engine.setStage(journeyRef.current ? 'journey' : 'final');
      engine.setGetMood(() => live?.current?.mood || 'calm');
      engineRef.current = engine;
    }
    const engine = engineRef.current;
    engine
      .start()
      .then((ok) => {
        if (ok) setStarted(true);
      })
      .catch(() => {});
  }, [live]);

  useEffect(() => {
    const onGesture = (e) => {
      if (e.target?.closest?.('.audio-toggle')) return;
      startEngine();
    };
    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true });
    window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', onGesture, { capture: true });
      window.removeEventListener('keydown', onGesture, { capture: true });
      window.removeEventListener('touchstart', onGesture, { capture: true });
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [startEngine]);

  useEffect(() => {
    engineRef.current?.setStage(journeyActive ? 'journey' : 'final');
  }, [journeyActive]);

  // keep song volume in sync with the slider and mute state
  useEffect(() => {
    if (live?.current) live.current.volume = volume;
    const id = window.setInterval(() => {
      const a = live?.current?.songAudio;
      if (a) {
        a.volume = live?.current?.volume ?? volume;
        a.muted = !!live?.current?.muted;
      }
    }, 200);
    return () => window.clearInterval(id);
  }, [live, volume]);

  const toggle = () => {
    if (!engineRef.current) {
      mutedRef.current = false;
      setMuted(false);
      if (live?.current) {
        live.current.muted = false;
        live.current.volume = volume;
      }
      if (live?.current?.songAudio) {
        live.current.songAudio.muted = false;
        live.current.songAudio.volume = volume;
      }
      startEngine();
      return;
    }
    const next = !mutedRef.current;
    mutedRef.current = next;
    setMuted(next);
    engineRef.current.setMuted(next);
    if (live?.current) live.current.muted = next;
    if (live?.current?.songAudio) {
      live.current.songAudio.muted = next;
      live.current.songAudio.volume = volume;
    }
    if (!next && engineRef.current.ctx?.state === 'suspended') {
      engineRef.current.start().then((ok) => ok && setStarted(true)).catch(() => {});
    }
  };

  const onVolumeChange = (e) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    if (live?.current) live.current.volume = v;
    const a = live?.current?.songAudio;
    if (a) a.volume = v;
  };

  const label = muted ? 'Unmute ambient sound' : started ? 'Mute ambient sound' : 'Turn on ambient sound';

  return (
    <div className="audio-cluster" aria-label="Sound controls">
      <div className="volume-row">
        <svg className="volume-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 9.4h3.3L12 5.6v12.8l-4.7-3.8H4z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          {volume <= 0.001 ? (
            <path d="M15.4 9.4l4.6 5.2m0-5.2l-4.6 5.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          ) : (
            <>
              <path d="M15 9.2c1.1 1.5 1.1 4.1 0 5.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
              {volume > 0.35 && (
                <path d="M17.6 7.2c2.1 2.7 2.1 6.9 0 9.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
              )}
            </>
          )}
        </svg>
        <input
          type="range"
          className="volume-slider"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          style={{ '--vol': `${Math.round(volume * 100)}%` }}
          onChange={onVolumeChange}
          aria-label="Song volume"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(volume * 100)}
        />
      </div>
    <button
      type="button"
      className={`audio-toggle${muted ? ' is-muted' : ''}${started ? ' is-on' : ''}`}
      onClick={toggle}
      aria-label={label}
      aria-pressed={muted}
      title={label}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path
          d="M4 9.4h3.3L12 5.6v12.8l-4.7-3.8H4z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {muted ? (
          <path d="M15.4 9.4l4.6 5.2m0-5.2l-4.6 5.2" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        ) : (
          <>
            <path d="M15 9.2c1.1 1.5 1.1 4.1 0 5.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M17.6 7.2c2.1 2.7 2.1 6.9 0 9.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
          </>
        )}
      </svg>
    </button>
    </div>
  );
}
