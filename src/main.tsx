import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { useSim, type Camera } from './store/sim';
import './styles.css';

// URL parameters make screenshots and re-takes repeatable:
//   ?step=5        open the prepared trip at a stage (1 to 8)
//   ?cam=driver    overview | behind | driver
//   ?rec=1         recording view (presenter shortcuts hidden)
const params = new URLSearchParams(window.location.search);
const sim = useSim.getState();
const step = Number(params.get('step'));
if (Number.isFinite(step) && step >= 1) sim.jumpTo(step);
const cam = params.get('cam');
if (cam === 'overview' || cam === 'behind' || cam === 'driver') sim.setCamera(cam as Camera);
if (params.get('rec') === '1') sim.setRecording(true);

// Development only: lets the simulation be stepped from the console.
if (import.meta.env.DEV) (window as unknown as { __sim: typeof useSim }).__sim = useSim;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
