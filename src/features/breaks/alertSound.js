/** A clear three-note alarm for break alerts. One audio context is kept while the page is open. */
let ctx = null;

export const isSoundOn = () => ctx?.state === 'running';

/** Browsers allow sound only after a click, so this may stay off until the admin presses the button. */
export async function turnSoundOn() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return false;
  ctx ||= new AudioCtx();
  // Without a click, resume() may never settle, so do not wait long for it.
  await Promise.race([ctx.resume().catch(() => {}), new Promise((done) => { window.setTimeout(done, 300); })]);
  return isSoundOn();
}

export function playAlarm() {
  if (!isSoundOn()) return;
  [988, 784, 988].forEach((frequency, i) => {
    const at = ctx.currentTime + i * 0.28;
    const tone = ctx.createOscillator();
    const volume = ctx.createGain();
    tone.type = 'triangle';
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, at);
    volume.gain.exponentialRampToValueAtTime(0.5, at + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
    tone.connect(volume).connect(ctx.destination);
    tone.start(at);
    tone.stop(at + 0.27);
  });
}

export function turnSoundOff() {
  ctx?.close?.().catch(() => {});
  ctx = null;
}
