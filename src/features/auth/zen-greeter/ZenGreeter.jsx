import { useEffect, useRef, useState } from 'react';
import { justLoggedOut } from './goodbye.js';
import './zenGreeter.css';

const WAVE_MS = 2200;
const GOODBYE_MS = 4000;
const WRONG_MS = 1500;

/**
 * Zen looks over the sign-in card. `field` is the kind of box in use ('email', 'password' or ''), never what is typed.
 * Decoration only: when 3D is not possible it takes no space, and signing in works the same.
 */
export default function ZenGreeter({ field = '', result = '', onReady }) {
  const canvasRef = useRef(null);
  const robotRef = useRef(null);
  const [state, setState] = useState('loading');
  const [leaving] = useState(justLoggedOut);
  const [greeting, setGreeting] = useState(true);
  const [sorry, setSorry] = useState(false);

  useEffect(() => {
    let gone = false;
    let timer = 0;
    const still = Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    import('./zenRobot.js').then(({ createZenRobot }) => {
      if (gone) return;
      robotRef.current = createZenRobot(canvasRef.current, { still });
      setState('ready');
      onReady?.(true);
      timer = window.setTimeout(() => setGreeting(false), leaving ? GOODBYE_MS : WAVE_MS);
    }).catch(() => {
      if (!gone) setState('off');
    });
    return () => {
      gone = true;
      window.clearTimeout(timer);
      robotRef.current?.dispose();
      robotRef.current = null;
      onReady?.(false);
    };
  }, [onReady, leaving]);

  useEffect(() => {
    if (result !== 'wrong') return undefined;
    setSorry(true);
    const timer = window.setTimeout(() => setSorry(false), WRONG_MS);
    return () => {
      window.clearTimeout(timer);
      setSorry(false);
    };
  }, [result]);

  const mood = (result === 'right' && 'right') || (sorry && 'wrong') || field || (greeting && (leaving ? 'bye' : 'wave')) || 'idle';
  useEffect(() => {
    if (state === 'ready') robotRef.current?.setMood(mood);
  }, [mood, state]);

  useEffect(() => {
    if (state !== 'ready') return undefined;
    const follow = (event) => {
      const box = canvasRef.current?.getBoundingClientRect();
      if (!box) return;
      robotRef.current?.lookAt(
        Math.tanh((event.clientX - box.left - box.width / 2) / 320),
        Math.tanh((box.top + box.height / 2 - event.clientY) / 320),
      );
    };
    window.addEventListener('pointermove', follow, { passive: true });
    return () => window.removeEventListener('pointermove', follow);
  }, [state]);

  if (state === 'off') return null;
  return (
    <div className={`zen-greeter zen-greeter--${state}`} data-mood={mood}>
      <canvas ref={canvasRef} aria-hidden="true" />
      {leaving && greeting && state === 'ready' ? <p className="zen-greeter__bubble" role="status">See you soon!</p> : null}
    </div>
  );
}
