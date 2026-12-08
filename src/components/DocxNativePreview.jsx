import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../shared/api.js';

const FONT_STACK =
  "Calibri, Carlito, 'Segoe UI', Arial, 'Helvetica Neue', Helvetica, sans-serif";
const LIGHT_FONT_STACK =
  "'Calibri Light', Calibri, Carlito, 'Segoe UI', Arial, 'Helvetica Neue', Helvetica, sans-serif";

const RENDER_OPTIONS = {
  className: 'tylo-docx',
  inWrapper: true,
  ignoreWidth: false,
  ignoreHeight: false,
  ignoreFonts: false,
  breakPages: true,
  ignoreLastRenderedPageBreak: false,
  experimental: true,
  useBase64URL: true,
  renderHeaders: true,
  renderFooters: true,
  renderFootnotes: true,
  renderEndnotes: true,
};

/**
 * docx-preview often misses OOXML `w:cstheme` / theme fonts and falls back to
 * Times New Roman (serif), which also reflows letterhead lines. Normalize to the
 * Word theme stack (Calibri) so upload preview matches the desktop file.
 */
function normalizeDocxPreviewFonts(styleRoot, bodyRoot) {
  const roots = [styleRoot, bodyRoot].filter(Boolean);

  for (const root of roots) {
    root.querySelectorAll('style').forEach((styleEl) => {
      let css = styleEl.textContent || '';
      css = css
        .replace(/Times New Roman/gi, FONT_STACK)
        .replace(
          /(--docx-minorHAnsi-font\s*:\s*)([^;]+)/gi,
          `$1${FONT_STACK}`
        )
        .replace(
          /(--docx-majorHAnsi-font\s*:\s*)([^;]+)/gi,
          `$1${LIGHT_FONT_STACK}`
        )
        .replace(
          /(--docx-minorEastAsia-font\s*:\s*)([^;]+)/gi,
          `$1${FONT_STACK}`
        );
      styleEl.textContent = css;
    });

    root.querySelectorAll('[style]').forEach((el) => {
      const ff = el.style?.fontFamily || '';
      if (!ff) return;
      if (/Times New Roman|serif/i.test(ff) && !/sans-serif/i.test(ff)) {
        el.style.fontFamily = FONT_STACK;
      } else if (/^['"]?Calibri Light['"]?$/i.test(ff.trim())) {
        el.style.fontFamily = LIGHT_FONT_STACK;
      } else if (/^['"]?Calibri['"]?$/i.test(ff.trim())) {
        el.style.fontFamily = FONT_STACK;
      }
    });
  }

  if (styleRoot) {
    let patch = styleRoot.querySelector('style[data-tylo-docx-font-fix]');
    if (!patch) {
      patch = document.createElement('style');
      patch.setAttribute('data-tylo-docx-font-fix', '1');
      styleRoot.appendChild(patch);
    }
    patch.textContent = `
      .tylo-docx {
        --docx-minorHAnsi-font: ${FONT_STACK};
        --docx-majorHAnsi-font: ${LIGHT_FONT_STACK};
        font-family: ${FONT_STACK};
      }
      /* Full-page certificate art often lands as a header/body float. Keep it
         behind content instead of a giant empty box pushing text down. */
      .tylo-docx section.docx {
        position: relative;
        overflow: hidden;
      }
      .tylo-docx .docx-header,
      .tylo-docx header {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 0;
      }
      .tylo-docx .docx-header img,
      .tylo-docx header img {
        max-width: none !important;
      }
      .tylo-docx .docx-body,
      .tylo-docx article {
        position: relative;
        z-index: 1;
      }
    `;
  }
}

/**
 * Native Word (.docx) preview that preserves pages, bold, tables, and images.
 * Pass either a local File/Blob (`file`) or a template id (`templateId`) to fetch the stored Word file.
 */
export default function DocxNativePreview({ file, templateId, className = '' }) {
  const bodyRef = useRef(null);
  const styleRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      if (!bodyRef.current) return;
      bodyRef.current.innerHTML = '';
      if (styleRef.current) styleRef.current.innerHTML = '';
      setError('');

      if (!file && !templateId) return;

      setBusy(true);
      try {
        let data = file;
        if (!data && templateId) {
          const res = await apiFetch(`/templates/${templateId}/file`);
          if (!res.ok) throw new Error('Could not load Word file for preview');
          data = await res.blob();
        }
        if (cancelled || !bodyRef.current) return;
        const { renderAsync } = await import('docx-preview');
        if (cancelled || !bodyRef.current) return;
        await renderAsync(data, bodyRef.current, styleRef.current || bodyRef.current, RENDER_OPTIONS);
        if (cancelled) return;
        normalizeDocxPreviewFonts(styleRef.current, bodyRef.current);
      } catch (err) {
        if (!cancelled) setError(err.message || 'Could not render Word preview');
      } finally {
        if (!cancelled) setBusy(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [file, templateId]);

  if (!file && !templateId) {
    return (
      <p className="muted" style={{ margin: 0 }}>
        Choose a Word file to preview it here before you upload.
      </p>
    );
  }

  return (
    <div className={`docx-native-preview ${className}`.trim()}>
      {busy && <p className="muted docx-native-status">Rendering Word document…</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div ref={styleRef} className="docx-native-styles" hidden aria-hidden="true" />
      <div ref={bodyRef} className="docx-native-body" />
    </div>
  );
}
