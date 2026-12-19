import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, RotateCw } from 'lucide-react';
import Button from '../ui/Button.jsx';
import ModalShell from '../ui/ModalShell.jsx';
import { NO_EDIT, applyEdits, dragCrop, isCropped, isEditableFile, isEdited, isPdf, turnEdit } from './fileEdits.js';
import { openSource } from './fileSource.js';
import './uploadEditor.css';

const GRIPS = [
  ['nw', 'top left corner'],
  ['n', 'top edge'],
  ['ne', 'top right corner'],
  ['e', 'right edge'],
  ['se', 'bottom right corner'],
  ['s', 'bottom edge'],
  ['sw', 'bottom left corner'],
  ['w', 'left edge'],
];
const ARROWS = { ArrowLeft: [-0.01, 0], ArrowRight: [0.01, 0], ArrowUp: [0, -0.01], ArrowDown: [0, 0.01] };
const pct = (v) => `${v * 100}%`;

function CropFrame({ crop: saved, onChange }) {
  const frameRef = useRef(null);
  const drag = useRef(null);
  // While dragging only this frame is redrawn; the rest of the window hears about it at the end
  const [draft, setDraft] = useState(null);
  const crop = draft || saved;
  const start = (grip) => (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.nativeEvent.stopPropagation();
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const box = frameRef.current.parentElement.getBoundingClientRect();
    drag.current = { grip, x: e.clientX, y: e.clientY, crop, box };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    d.next = dragCrop(d.crop, d.grip, (e.clientX - d.x) / d.box.width, (e.clientY - d.y) / d.box.height);
    setDraft(d.next);
  };
  const stop = () => {
    const next = drag.current?.next;
    drag.current = null;
    setDraft(null);
    if (next) onChange(next);
  };
  const keys = (grip) => (e) => {
    if (!ARROWS[e.key]) return;
    e.preventDefault();
    e.stopPropagation();
    onChange(dragCrop(crop, grip, ...ARROWS[e.key]));
  };
  const on = (grip) => ({
    onPointerDown: start(grip),
    onPointerMove: move,
    onPointerUp: stop,
    onPointerCancel: stop,
    onKeyDown: keys(grip),
  });
  return (
    <div
      ref={frameRef}
      className={`upload-editor__crop${isCropped(crop) ? ' is-cropped' : ''}`}
      style={{ left: pct(crop.x), top: pct(crop.y), width: pct(crop.w), height: pct(crop.h) }}
      role="group"
      aria-label="Area to keep"
      tabIndex={-1}
      {...on('move')}
    >
      {GRIPS.map(([grip, name]) => (
        <button
          key={grip}
          type="button"
          className={`upload-editor__grip is-${grip}`}
          aria-label={`Move ${name}`}
          {...on(grip)}
        />
      ))}
    </div>
  );
}

export default function UploadEditor({ files, onDone }) {
  const editable = useMemo(() => files.map((_, i) => i).filter((i) => isEditableFile(files[i])), [files]);
  const [fileIndex, setFileIndex] = useState(editable[0]);
  const [page, setPage] = useState(0);
  const [sources, setSources] = useState({}); // file index → source, or { error: true }
  const [edits, setEdits] = useState({}); // "file:page" → edit
  const [allPages, setAllPages] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [room, setRoom] = useState(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const doneRef = useRef(null);

  const file = files[fileIndex];
  const source = sources[fileIndex];
  const edit = edits[`${fileIndex}:${page}`] || NO_EDIT;
  const canEdit = Boolean(source?.draw) && !source.locked;
  const pages = source?.pageCount || 1;

  // Only the file on screen is kept open, so many large photos don't fill a phone's memory
  useEffect(() => {
    let gone = false;
    const opening = openSource(files[fileIndex]).catch(() => ({ error: true, pageCount: 1 }));
    opening.then((s) => {
      if (!gone) setSources({ [fileIndex]: s });
    });
    return () => {
      gone = true;
      opening.then((s) => s.close?.());
    };
  }, [fileIndex, files]);

  useEffect(() => {
    const el = stageRef.current;
    const measure = () => {
      const gap = el.clientWidth < 480 ? 16 : 32;
      const w = Math.max(120, el.clientWidth - gap);
      const h = Math.max(80, el.clientHeight - gap);
      setRoom((was) => (was?.w === w && was.h === h ? was : { w, h }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    // Also notices a turned phone and the space other controls take
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!source?.draw || !room) return undefined;
    let stale = false;
    source.draw(canvasRef.current, page, edit.rotate, room.w, room.h, () => stale).catch((err) => {
      if (!stale && err?.name !== 'RenderingCancelledException') setProblem('This page can’t be shown.');
    });
    return () => {
      stale = true;
    };
  }, [source, page, edit.rotate, room]);

  const change = useCallback(
    (update) => {
      setProblem('');
      setEdits((all) => {
        const next = { ...all };
        const targets = allPages ? Array.from({ length: pages }, (_, i) => i) : [page];
        for (const p of targets) {
          const key = `${fileIndex}:${p}`;
          next[key] = update(next[key] || NO_EDIT);
        }
        return next;
      });
    },
    [allPages, fileIndex, page, pages],
  );

  /** Edits of one file, by page number. Pages never touched are simply missing. */
  const editsFor = (i) => {
    const list = [];
    for (const [key, value] of Object.entries(edits)) {
      const [f, p] = key.split(':').map(Number);
      if (f === i) list[p] = value;
    }
    return list;
  };
  const anyEdited = Object.values(edits).some(isEdited);

  async function finish() {
    setBusy(true);
    setProblem('');
    try {
      const out = [];
      // One at a time, again for memory
      for (let i = 0; i < files.length; i += 1) {
        // eslint-disable-next-line no-await-in-loop
        out.push(await applyEdits(files[i], editsFor(i)));
      }
      onDone(out);
    } catch {
      setBusy(false);
      setProblem('The changes could not be saved. Reset them to use the file as it is.');
    }
  }

  const showFile = (i) => {
    setFileIndex(i);
    setPage(0);
    setAllPages(false);
    setProblem('');
  };
  const cancel = () => {
    if (!busy) onDone(null);
  };
  // Menus and drawers behind this window close on outside clicks and Escape; neither is meant for them
  const keepInside = (e) => e.nativeEvent.stopPropagation();

  return (
    <ModalShell
      onClose={cancel}
      title="Crop or Rotate"
      closeOnOverlayClick={false}
      overlayClassName="modal-overlay upload-editor-overlay"
      panelClassName="modal-card upload-editor"
      initialFocusRef={doneRef}
    >
      <div
        className="upload-editor__body"
        role="presentation"
        onMouseDown={keepInside}
        onPointerDown={keepInside}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return;
          e.nativeEvent.stopPropagation();
          cancel();
        }}
      >
        {editable.length > 1 ? (
          <div className="upload-editor__files" role="group" aria-label="Files">
            {editable.map((i) => (
              <button
                key={i}
                type="button"
                className="upload-editor__file"
                aria-pressed={i === fileIndex}
                disabled={busy}
                onClick={() => showFile(i)}
              >
                <span>{files[i].name}</span>
                {editsFor(i).some(isEdited) ? <em>Edited</em> : null}
              </button>
            ))}
          </div>
        ) : (
          <p className="upload-editor__name" title={file.name}>
            {file.name}
          </p>
        )}

        <div className="upload-editor__stage" ref={stageRef}>
          {source?.draw ? (
            <div className="upload-editor__page">
              <canvas ref={canvasRef} role="img" aria-label={isPdf(file) ? `Page ${page + 1} of ${pages}` : 'Picked image'} />
              {canEdit ? <CropFrame crop={edit.crop} onChange={(crop) => change((e) => ({ ...e, crop }))} /> : null}
            </div>
          ) : (
            <p className="upload-editor__note" role="status">
              {source ? source.locked || 'This file can’t be previewed. You can still use it as it is.' : 'Opening file…'}
            </p>
          )}
        </div>

        {source?.draw && source.locked ? (
          <p className="upload-editor__note" role="status">
            {source.locked}
          </p>
        ) : null}
        {problem ? (
          <p className="upload-editor__problem" role="alert">
            {problem}
          </p>
        ) : null}

        <div className="upload-editor__tools">
          <Button
            variant="secondary"
            size="compact"
            disabled={!canEdit || busy}
            icon={<RotateCcw size={15} aria-hidden="true" />}
            onClick={() => change((e) => turnEdit(e, -90))}
          >
            Rotate Left
          </Button>
          <Button
            variant="secondary"
            size="compact"
            disabled={!canEdit || busy}
            icon={<RotateCw size={15} aria-hidden="true" />}
            onClick={() => change((e) => turnEdit(e, 90))}
          >
            Rotate Right
          </Button>
          <Button variant="ghost" size="compact" disabled={!isEdited(edit) || busy} onClick={() => change(() => NO_EDIT)}>
            Reset
          </Button>
          {pages > 1 ? (
            <div className="upload-editor__pages">
              {canEdit ? (
                <label>
                  <input
                    type="checkbox"
                    checked={allPages}
                    disabled={busy}
                    onChange={(e) => setAllPages(e.target.checked)}
                  />
                  Change all pages
                </label>
              ) : null}
              <button type="button" aria-label="Previous page" disabled={page === 0 || busy} onClick={() => setPage(page - 1)}>
                <ChevronLeft size={16} aria-hidden="true" />
              </button>
              <span>
                Page {page + 1} of {pages}
              </span>
              <button type="button" aria-label="Next page" disabled={page >= pages - 1 || busy} onClick={() => setPage(page + 1)}>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>
          ) : null}
        </div>

        <div className="modal-actions">
          <Button variant="secondary" disabled={busy} onClick={cancel}>
            Cancel
          </Button>
          <Button ref={doneRef} loading={busy} loadingText="Saving…" onClick={finish}>
            {anyEdited ? 'Save and Use' : 'Use as It Is'}
          </Button>
        </div>
      </div>
    </ModalShell>
  );
}
