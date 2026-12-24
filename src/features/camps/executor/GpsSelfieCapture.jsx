import { useRef } from 'react';
import { Camera, X } from 'lucide-react';
import useFocusTrap from '../../../components/ui/useFocusTrap.js';
import { useSelfieCamera } from './useSelfieCamera.js';

/**
 * Live camera-only GPS selfie capture (no gallery / file upload).
 */
export function GpsSelfieCapture({ open, busy = false, onCapture, onCancel }) {
  const panelRef = useRef(null);
  useFocusTrap(panelRef, Boolean(open), { preferField: false });
  const { videoRef, starting, snapping, camError, snap } = useSelfieCamera(open);

  if (!open) return null;

  const blocked = busy || starting || snapping;

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      className="camp-execute__camera"
      role="dialog"
      aria-modal="true"
      aria-label="Capture GPS Selfie"
    >
      <div className="camp-execute__camera-head">
        <strong>Live GPS Selfie</strong>
        <button
          type="button"
          className="camp-execute__icon-btn"
          aria-label="Close camera"
          disabled={busy || snapping}
          onClick={() => onCancel?.()}
        >
          <X size={20} />
        </button>
      </div>
      <p className="camp-execute__camera-hint">
        Real-time capture only — photos from gallery or files cannot be used.
      </p>
      <div className="camp-execute__camera-frame">
        {camError ? (
          <p className="camp-execute__camera-error">{camError}</p>
        ) : (
          <video
            ref={videoRef}
            className="camp-execute__camera-video"
            playsInline
            muted
            autoPlay
          />
        )}
        {starting && !camError ? (
          <p className="camp-execute__camera-loading">Starting camera…</p>
        ) : null}
      </div>
      <div className="camp-execute__camera-actions">
        <button
          type="button"
          className="camp-execute__text-btn"
          disabled={busy || snapping}
          onClick={() => onCancel?.()}
        >
          Cancel
        </button>
        <button
          type="button"
          className="camp-execute__upload-btn"
          disabled={blocked || Boolean(camError)}
          onClick={() => snap(onCapture)}
        >
          <Camera size={18} aria-hidden="true" />
          {snapping ? 'Capturing…' : 'Capture now'}
        </button>
      </div>
    </div>
  );
}
