import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Caption, DirectorBar, useDirectorKeys } from './director/DirectorBar';
import { PhoneApp } from './phone/PhoneApp';
import { useSim } from './store/sim';

const Scene = lazy(() => import('./scene/Scene'));

const FRAME_W = 418;
const FRAME_H = 872;

/** One loop moves the simulation. It measures frame time only to pace the animation. */
function useTicker() {
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (time: number) => {
      const dt = Math.min(0.1, (time - last) / 1000);
      last = time;
      useSim.getState().tick(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);
}

function useWide(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

/** The phone at full size when there is room, scaled down to fit when there is not. */
function PhoneFrame({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () =>
      setScale(Math.max(0.4, Math.min(1, (el.clientHeight - 4) / FRAME_H, (window.innerWidth - 16) / FRAME_W)));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    measure();
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  return (
    <div className="phone-fit" ref={ref}>
      <div style={{ width: FRAME_W * scale, height: FRAME_H * scale }}>
        <div className="phone-frame" style={{ transform: `scale(${scale})` }}>
          <div className="phone-island" aria-hidden="true" />
          <div className="phone-glass">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function App() {
  useTicker();
  useDirectorKeys();
  const recording = useSim((s) => s.recording);
  const wide = useWide('(min-width: 1100px)');
  return (
    <div className={`app${recording ? ' app--rec' : ''}`}>
      <main className="stage">
        {wide && (
          <div className="scene-wrap">
            <Suspense fallback={<div className="scene-loading">Loading the scene</div>}>
              <Scene />
            </Suspense>
          </div>
        )}
        <aside className="phone-col" aria-label="Phone app">
          <PhoneFrame>
            <PhoneApp />
          </PhoneFrame>
          <p className="concept">Class concept prototype. Sample data.</p>
        </aside>
      </main>
      <Caption />
      {!recording && <DirectorBar wide={wide} />}
    </div>
  );
}
