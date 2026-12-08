// Presenter controls. These sit outside the phone and are not part of the design
// being evaluated.

import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { WED } from '../data/scenario';
import { dayName, fmtTime } from '../rules/describe';
import { at } from '../rules/engine';
import { TOTAL_STEPS, useSim, type Camera } from '../store/sim';
import { STEPS } from './story';

const CAMERAS: { id: Camera; label: string; key: string }[] = [
  { id: 'overview', label: 'Overview', key: '1' },
  { id: 'behind', label: 'Behind car', key: '2' },
  { id: 'driver', label: "Driver's view", key: '3' },
];

const SCRUB_MIN = at(WED, 12);
const SCRUB_MAX = at(WED, 21);

function Glyph({ d, label }: { d: string; label?: string }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden={label ? undefined : true} role={label ? 'img' : undefined} aria-label={label}>
      <path d={d} />
    </svg>
  );
}

const ICON = {
  play: 'M7 4.5v15l13-7.5z',
  pause: 'M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z',
  prev: 'M6 5h2.5v14H6zM20 5v14L9.5 12z',
  next: 'M15.5 5H18v14h-2.5zM4 5v14l10.5-7z',
  restart: 'M12 5a7 7 0 1 1-6.6 4.7l2.1.7A4.8 4.8 0 1 0 12 7.2V10L7.5 6 12 2z',
};

/** Space, arrows and a few letters, so the presenter can drive while recording. */
export function useDirectorKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      const typing = el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
      const onButton = el && el.tagName === 'BUTTON';
      const s = useSim.getState();
      if (e.key === ' ' && !onButton && !typing) {
        e.preventDefault();
        if (s.playing) s.pause();
        else s.play();
      } else if (e.key === 'ArrowRight' && !typing) s.jumpTo(Math.min(TOTAL_STEPS, s.step + 1));
      else if (e.key === 'ArrowLeft' && !typing) s.jumpTo(Math.max(1, s.step - 1));
      else if (e.key === 'r' || e.key === 'R') s.setRecording(!s.recording);
      else if (e.key === 'Escape' && s.recording) s.setRecording(false);
      else if (e.key === 'e' || e.key === 'E') s.setExplore(s.mode !== 'explore');
      else if (e.key === '0') s.restart();
      else {
        const cam = CAMERAS.find((c) => c.key === e.key);
        if (cam) s.setCamera(cam.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** The one line that stays on screen while recording. */
export function Caption() {
  const { step, mode, fast } = useSim(useShallow((s) => ({ step: s.step, mode: s.mode, fast: s.fast })));
  const minute = useSim((s) => Math.floor(s.clock + 1e-6));
  const story = STEPS[step - 1];
  return (
    <div className="caption" role="status">
      <span className="caption-clock">
        {dayName(minute).slice(0, 3)} {fmtTime(minute)}
        {fast && <span className="caption-fast"> Fast-forward</span>}
      </span>
      {mode === 'story' ? (
        <>
          <span className="caption-step">
            Step {step} of {TOTAL_STEPS}
          </span>
          <span className="caption-text">{story.caption}</span>
        </>
      ) : (
        <span className="caption-text">Free explore. Tap anything in the phone.</span>
      )}
    </div>
  );
}

export function DirectorBar({ wide }: { wide: boolean }) {
  const { step, mode, playing, camera, moving, parkedAt, ended } = useSim(
    useShallow((s) => ({
      step: s.step,
      mode: s.mode,
      playing: s.playing,
      camera: s.camera,
      moving: !!s.motion || s.finding > 0,
      parkedAt: s.parked?.at ?? null,
      ended: s.ended,
    })),
  );
  const minute = useSim((s) => Math.floor(s.clock + 1e-6));
  const a = useSim.getState();
  const story = mode === 'story';

  return (
    <div className="director" role="toolbar" aria-label="Presenter controls">
      <div className="dir-group">
        <button type="button" className="dir-btn" onClick={a.restart} title="Restart (0)" aria-label="Restart the story">
          <Glyph d={ICON.restart} />
        </button>
        <button type="button" className="dir-btn" onClick={() => a.jumpTo(Math.max(1, step - 1))} title="Previous step (left arrow)" aria-label="Previous step">
          <Glyph d={ICON.prev} />
        </button>
        <button
          type="button"
          className="dir-btn dir-btn--play"
          onClick={playing ? a.pause : a.play}
          title="Play or pause (space)"
          aria-label={playing ? 'Pause the story' : ended ? 'Play the story again' : 'Play the story'}
        >
          <Glyph d={playing ? ICON.pause : ICON.play} />
        </button>
        <button type="button" className="dir-btn" onClick={() => a.jumpTo(Math.min(TOTAL_STEPS, step + 1))} title="Next step (right arrow)" aria-label="Next step">
          <Glyph d={ICON.next} />
        </button>
      </div>

      <ol className="dir-steps" aria-label="Story steps">
        {STEPS.map((st, i) => {
          const current = story && step === i + 1;
          return (
            <li key={st.title}>
              <button
                type="button"
                className={`dir-step${current ? ' dir-step--on' : ''}`}
                onClick={() => a.jumpTo(i + 1)}
                aria-current={current ? 'step' : undefined}
                title={`${i + 1}. ${st.title}: ${st.caption}`}
              >
                <span className="dir-step-n">{i + 1}</span>
                {current && <span className="dir-step-t">{st.title}</span>}
              </button>
            </li>
          );
        })}
      </ol>

      <label className="dir-scrub" title={moving ? 'Wait for the car to stop to change the time' : 'Change the time of day'}>
        <span className="dir-clock">{fmtTime(minute)}</span>
        <input
          type="range"
          min={Math.max(SCRUB_MIN, parkedAt ?? SCRUB_MIN)}
          max={SCRUB_MAX}
          step={1}
          value={Math.min(SCRUB_MAX, Math.max(SCRUB_MIN, minute))}
          disabled={moving}
          onChange={(e) => a.setClock(Number(e.target.value))}
          aria-label="Time of day"
          aria-valuetext={fmtTime(minute)}
        />
      </label>

      {wide && (
        <div className="dir-seg" role="group" aria-label="Camera">
          {CAMERAS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`dir-seg-btn${camera === c.id ? ' dir-seg-btn--on' : ''}`}
              aria-pressed={camera === c.id}
              onClick={() => a.setCamera(c.id)}
              title={`${c.label} (${c.key})`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        className={`dir-toggle${!story ? ' dir-toggle--on' : ''}`}
        aria-pressed={!story}
        onClick={() => a.setExplore(story)}
        title="Story off, every tap in the phone works on its own (E)"
      >
        Free explore
      </button>
      <button
        type="button"
        className="dir-toggle"
        onClick={() => a.setRecording(true)}
        title="Hide these controls for recording. Press R or Esc to bring them back."
      >
        <span className="dir-rec-dot" aria-hidden="true" /> Recording view
      </button>
    </div>
  );
}
