// Presenter shortcuts. These sit outside the phone and are not part of the design
// being evaluated. Nothing here plays the trip: the driver's own taps do.

import { useEffect } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { WED } from '../data/scenario';
import { dayName, fmtTime } from '../rules/describe';
import { ENDING_SOON_MINUTES, at } from '../rules/engine';
import { TOTAL_STAGES, parkedStatus, useSim, type Camera } from '../store/sim';
import { PREPARED, stageOf } from './story';

const CAMERAS: { id: Camera; label: string; key: string }[] = [
  { id: 'overview', label: 'Overview', key: '1' },
  { id: 'behind', label: 'Behind car', key: '2' },
  { id: 'driver', label: "Driver's view", key: '3' },
];

const SCRUB_MIN = at(WED, 12);
const SCRUB_MAX = at(WED, 21);

const RESTART = 'M12 5a7 7 0 1 1-6.6 4.7l2.1.7A4.8 4.8 0 1 0 12 7.2V10L7.5 6 12 2z';
const SKIP = 'M4 5v14l8-7zM12 5v14l8-7z';

function Glyph({ d }: { d: string }) {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

/** A few keys, so the presenter can set things up while the controls are hidden. */
export function useDirectorKeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
      const s = useSim.getState();
      const stage = stageOf(s).n;
      if (e.key === 'ArrowRight') s.jumpTo(Math.min(TOTAL_STAGES, stage + 1));
      else if (e.key === 'ArrowLeft') s.jumpTo(Math.max(1, stage - 1));
      else if (e.key === 'r' || e.key === 'R') s.setRecording(!s.recording);
      else if (e.key === 'Escape' && s.recording) s.setRecording(false);
      else if (e.key === 'f' || e.key === 'F') s.skipAhead();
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

/** The one line that stays on screen while recording: the time and the stage of the trip. */
export function Caption() {
  const stage = useSim(useShallow(stageOf));
  const fast = useSim((s) => s.fast);
  const minute = useSim((s) => Math.floor(s.clock + 1e-6));
  return (
    <div className="caption" role="status">
      <span className="caption-clock">
        {dayName(minute).slice(0, 3)} {fmtTime(minute)}
        {fast && <span className="caption-fast"> Fast-forward</span>}
      </span>
      <span className="caption-step">{stage.title}</span>
      <span className="caption-text">{stage.caption}</span>
    </div>
  );
}

export function DirectorBar({ wide }: { wide: boolean }) {
  const stage = useSim(useShallow(stageOf));
  const { camera, moving, parkedAt, canSkip } = useSim(
    useShallow((s) => {
      const p = parkedStatus(s);
      return {
        camera: s.camera,
        moving: !!s.motion || s.finding > 0,
        parkedAt: s.parked?.at ?? null,
        canSkip: !!p && p.left !== null && p.left > ENDING_SOON_MINUTES && s.motion?.kind !== 'skip',
      };
    }),
  );
  const minute = useSim((s) => Math.floor(s.clock + 1e-6));
  const a = useSim.getState();

  return (
    <div className="director" role="toolbar" aria-label="Presenter shortcuts">
      <button type="button" className="dir-toggle" onClick={a.restart} title="Start the trip over (0)">
        <Glyph d={RESTART} /> Start over
      </button>

      <ol className="dir-steps" aria-label="Stages of the trip. Select one to jump there.">
        {PREPARED.map((p, i) => {
          const current = stage.n === i + 1;
          return (
            <li key={p.title}>
              <button
                type="button"
                className={`dir-step${current ? ' dir-step--on' : ''}`}
                onClick={() => a.jumpTo(i + 1)}
                aria-current={current ? 'step' : undefined}
                aria-label={current ? `Stage ${i + 1}, ${stage.title}. You are here.` : `Jump to stage ${i + 1}: ${p.lands}`}
                title={`Jump to ${i + 1}. ${p.title}: ${p.lands}`}
              >
                <span className="dir-step-n">{i + 1}</span>
                {current && <span className="dir-step-t">{stage.title}</span>}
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
      <button
        type="button"
        className="dir-toggle"
        onClick={a.skipAhead}
        disabled={!canSkip}
        title="After parking: run the clock forward to 30 minutes before the leave-by time (F)"
      >
        <Glyph d={SKIP} /> Skip ahead
      </button>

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
        className="dir-toggle"
        onClick={() => a.setRecording(true)}
        title="Hide these controls for recording. Press R or Esc to bring them back."
      >
        <span className="dir-rec-dot" aria-hidden="true" /> Recording view
      </button>
    </div>
  );
}
