import { useEffect, useRef, useState } from 'react';

import songUrl from '../../Anuv Jain - Tu Keh De Toh (Lyrics) [yGeSbCcadk8].mp3';
import srtRaw from '../../[Hindi (auto-generated)] Anuv Jain - Tu Keh De Toh (Lyrics) [DownSub.com].srt?raw';

function parseSrt(text) {
  const cues = [];
  const blocks = text.trim().split(/\n\s*\n/);
  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 3) continue;
    const timeLine = lines[1];
    const m = timeLine.match(/(\d{2}):(\d{2}):(\d{2})[,.](\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2})[,.](\d{3})/);
    if (!m) continue;
    const start = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / 1000;
    const end = (+m[5]) * 3600 + (+m[6]) * 60 + (+m[7]) + (+m[8]) / 1000;
    const text = lines.slice(2).join(' ').trim();
    if (!text) continue;
    const words = text.split(/\s+/).filter((w) => !/^\[.*\]$/.test(w));
    if (!words.length) continue;
    cues.push({ start, end, text, words });
  }
  return cues;
}

export default function Lyrics({ live }) {
  const audioRef = useRef(null);
  const [cues, setCues] = useState([]);
  const [current, setCurrent] = useState(null);
  const [finished, setFinished] = useState(false);
  const startedRef = useRef(false);

  useEffect(() => {
    setCues(parseSrt(srtRaw));
  }, []);

  useEffect(() => {
    if (live?.current) live.current.songAudio = audioRef.current;
    return () => {
      if (live?.current) live.current.songAudio = null;
    };
  }, [live]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      const t = audio.currentTime;
      let cue = null;
      for (let i = 0; i < cues.length; i++) {
        if (t >= cues[i].start && t < cues[i].end) {
          cue = cues[i];
          break;
        }
      }
      if (!cue) {
        setCurrent(null);
        return;
      }
      const dur = Math.max(0.001, cue.end - cue.start);
      const elapsed = t - cue.start;
      const idx = Math.min(cue.words.length - 1, Math.floor((elapsed / dur) * cue.words.length));
      setCurrent({ cue, idx });
    };
    const onEnded = () => {
      setCurrent(null);
      setFinished(true);
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
    };
  }, [cues]);

  useEffect(() => {
    const start = () => {
      if (startedRef.current) return;
      startedRef.current = true;
      const a = audioRef.current;
      if (!a) return;
      a.muted = !!live?.current?.muted;
      a.play().catch(() => {});
    };
    window.addEventListener('pointerdown', start, { capture: true, passive: true });
    window.addEventListener('keydown', start, { capture: true });
    window.addEventListener('touchstart', start, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', start, { capture: true });
      window.removeEventListener('keydown', start, { capture: true });
      window.removeEventListener('touchstart', start, { capture: true });
    };
  }, [live]);

  // keep muted in sync
  useEffect(() => {
    const id = window.setInterval(() => {
      if (audioRef.current) audioRef.current.muted = !!live?.current?.muted;
    }, 250);
    return () => window.clearInterval(id);
  }, [live]);

  const show = current && !finished;
  return (
    <>
      <audio ref={audioRef} src={songUrl} preload="auto" />
      {show && (
        <div className="lyrics-layer" aria-hidden="true">
          <p className="lyrics-line">
            {current.cue.words.map((w, i) => (
              <span key={i} className={i <= current.idx ? 'sung' : 'unsung'}>
                {w}{' '}
              </span>
            ))}
          </p>
        </div>
      )}
    </>
  );
}