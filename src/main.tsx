import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { useSim, type Camera } from './store/sim';
import './styles.css';

// URL parameters make screenshots and re-takes repeatable:
//   ?step=5        open a story step
//   ?cam=driver    overview | behind | driver
//   ?rec=1         recording view (director bar hidden)
//   ?explore=1     free explore
//   ?play=1        start playing
const params = new URLSearchParams(window.location.search);
const sim = useSim.getState();
const step = Number(params.get('step'));
if (Number.isFinite(step) && step >= 1) sim.jumpTo(step);
const cam = params.get('cam');
if (cam === 'overview' || cam === 'behind' || cam === 'driver') sim.setCamera(cam as Camera);
if (params.get('rec') === '1') sim.setRecording(true);
if (params.get('explore') === '1') sim.setExplore(true);
if (params.get('play') === '1') sim.play();

// Development only: lets the simulation be stepped from the console.
if (import.meta.env.DEV) (window as unknown as { __sim: typeof useSim }).__sim = useSim;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
