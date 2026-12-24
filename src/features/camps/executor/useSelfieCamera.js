/** Live front camera for GPS selfies: starts while `open`, stops when closed, `snap()` returns a photo file. */
import { useEffect, useRef, useState } from 'react';
import { encodeCanvasAsJpegBlob, gpsSelfieFileName } from '../utils/prepareGpsSelfieForUpload.js';

async function openCameraStream() {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This device does not support live camera capture');
  }
  const attempts = [
    { audio: false, video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
    { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } },
    { audio: false, video: true },
  ];
  let lastError = null;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('Allow camera access to capture the GPS selfie');
}

function stopStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try { track.stop(); } catch { /* ignore */ }
  });
}

async function snapshotToFile(video) {
  const width = video?.videoWidth || 0;
  const height = video?.videoHeight || 0;
  if (!width || !height) {
    throw new Error('Camera is not ready yet — wait a moment and try again');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not capture from camera');
  ctx.drawImage(video, 0, 0, width, height);
  const blob = await encodeCanvasAsJpegBlob(canvas);
  if (!blob || blob.size <= 0) {
    throw new Error('Could not capture photo from camera');
  }
  const mime = String(blob.type || '').toLowerCase().startsWith('image/')
    ? blob.type
    : 'image/jpeg';
  return new File([blob], gpsSelfieFileName(`gps-selfie-${Date.now()}`, mime), {
    type: mime,
    lastModified: Date.now(),
  });
}

export function useSelfieCamera(open) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [starting, setStarting] = useState(false);
  const [snapping, setSnapping] = useState(false);
  const [camError, setCamError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    const videoElement = videoRef.current;

    async function start() {
      setCamError('');
      setStarting(true);
      stopStream(streamRef.current);
      streamRef.current = null;
      try {
        const stream = await openCameraStream();
        if (cancelled) {
          stopStream(stream);
          return;
        }
        streamRef.current = stream;
        if (videoElement) {
          videoElement.srcObject = stream;
          await videoElement.play().catch(() => {});
        }
      } catch (err) {
        if (!cancelled) {
          setCamError(
            err?.message
              || 'Allow camera access to capture the GPS selfie. Gallery upload is not allowed.',
          );
        }
      } finally {
        if (!cancelled) setStarting(false);
      }
    }

    start();
    return () => {
      cancelled = true;
      stopStream(streamRef.current);
      streamRef.current = null;
      if (videoElement) videoElement.srcObject = null;
    };
  }, [open, attempt]);

  async function snap(onCapture) {
    if (snapping || starting || camError) return;
    setSnapping(true);
    setCamError('');
    try {
      const file = await snapshotToFile(videoRef.current);
      stopStream(streamRef.current);
      streamRef.current = null;
      if (videoRef.current) videoRef.current.srcObject = null;
      await onCapture?.(file);
    } catch (err) {
      setCamError(err?.message || 'Could not capture GPS selfie');
    } finally {
      setSnapping(false);
    }
  }

  return { videoRef, starting, snapping, camError, snap, retry: () => setAttempt((n) => n + 1) };
}
