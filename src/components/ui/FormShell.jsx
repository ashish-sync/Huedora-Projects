import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import ModalShell from './ModalShell.jsx';
import { isTopOverlay, popOverlay, pushOverlay } from './overlayStack.js';

/**
 * Four enterprise form presentations:
 *   compact-drawer | wide-drawer | modal | page
 *
 * Drawers keep Contact Directory chrome (.cd-drawer*) for compatibility.
 * Business logic / fields stay in the caller — this is presentation only.
 */

export const FORM_SHELL_VARIANTS = Object.freeze({
  COMPACT_DRAWER: 'compact-drawer',
  WIDE_DRAWER: 'wide-drawer',
  MODAL: 'modal',
  PAGE: 'page',
});

function DrawerChrome({
  open,
  onClose,
  title,
  kicker,
  editing = false,
  closeDisabled = false,
  closeOnOverlayClick = true,
  variant = 'wide-drawer',
  labelledBy,
  children,
  footer,
  asForm = false,
  formProps = {},
  bodyClassName = '',
  className = '',
}) {
  const reactId = useId();
  const titleId = labelledBy || `tylo-form-title-${reactId}`;
  const panelRef = useRef(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return undefined;
    const overlayId = pushOverlay({
      kind: 'drawer',
      onEscape: () => {
        if (!closeDisabled) onCloseRef.current?.();
      },
    });

    function onKey(event) {
      if (event.key !== 'Escape') return;
      if (!isTopOverlay(overlayId)) return;
      if (closeDisabled) return;
      event.stopPropagation();
      onCloseRef.current?.();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      popOverlay(overlayId);
    };
  }, [open, closeDisabled]);

  if (!open) return null;

  const widthClass =
    variant === 'compact-drawer'
      ? 'tylo-form-shell--compact-drawer'
      : 'tylo-form-shell--wide-drawer cd-drawer--wide';

  const body = (
    <>
      <header className="cd-drawer-header tylo-form-shell__header">
        <div className="cd-drawer-header-copy tylo-form-shell__header-copy">
          {kicker ? <span className="cd-drawer-kicker tylo-form-shell__kicker">{kicker}</span> : null}
          <h3 id={titleId} className="cd-drawer-title tylo-form-shell__title">
            {title}
          </h3>
        </div>
        <button
          type="button"
          className="cd-drawer-close-btn tylo-form-shell__close"
          onClick={() => !closeDisabled && onClose?.()}
          aria-label="Close"
          title="Close"
          disabled={closeDisabled}
        >
          ×
        </button>
      </header>
      <div className={`cd-drawer-scroll tylo-form-shell__body ${bodyClassName}`.trim()}>
        {children}
      </div>
      {footer ? (
        <div className="cd-drawer-footer tylo-form-shell__footer">{footer}</div>
      ) : null}
    </>
  );

  const panel = (
    <aside
      ref={panelRef}
      className={`cd-drawer tylo-form-shell--drawer ${widthClass}${editing ? ' cd-drawer--editing' : ''} ${className}`.trim()}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {asForm ? (
        <form
          {...formProps}
          className={`cd-drawer-form tylo-form-shell__form ${formProps.className || ''}`.trim()}
        >
          {body}
        </form>
      ) : (
        <div className="cd-drawer-form tylo-form-shell__form">{body}</div>
      )}
    </aside>
  );

  return createPortal(
    <>
      <div
        className="cd-drawer-backdrop tylo-form-shell-backdrop"
        onClick={() => {
          if (closeOnOverlayClick && !closeDisabled) onClose?.();
        }}
        aria-hidden="true"
      />
      {panel}
    </>,
    document.body,
  );
}

export default function FormShell({
  variant = FORM_SHELL_VARIANTS.WIDE_DRAWER,
  open = true,
  onClose,
  title,
  kicker,
  editing = false,
  closeDisabled = false,
  closeOnOverlayClick = true,
  labelledBy,
  children,
  footer,
  asForm = false,
  formProps = {},
  bodyClassName = '',
  className = '',
  panelClassName = '',
}) {
  if (variant === FORM_SHELL_VARIANTS.PAGE) {
    return (
      <div className={`tylo-form-shell--page ${className}`.trim()}>
        {(title || kicker) && (
          <header className="tylo-form-shell__header-copy">
            {kicker ? <span className="tylo-form-shell__kicker">{kicker}</span> : null}
            {title ? <h2 className="tylo-form-shell__title">{title}</h2> : null}
          </header>
        )}
        <div className="tylo-form-shell__surface">
          {asForm ? (
            <form {...formProps}>
              {children}
              {footer ? <div className="tylo-form-shell__footer form-actions">{footer}</div> : null}
            </form>
          ) : (
            <>
              {children}
              {footer ? <div className="tylo-form-shell__footer form-actions">{footer}</div> : null}
            </>
          )}
        </div>
      </div>
    );
  }

  if (variant === FORM_SHELL_VARIANTS.MODAL) {
    return (
      <ModalShell
        open={open}
        onClose={closeDisabled ? undefined : onClose}
        title={undefined}
        closeOnOverlayClick={closeOnOverlayClick && !closeDisabled}
        panelClassName={`modal-card tylo-form-shell--modal ${panelClassName || 'modal-card--md'} ${className}`.trim()}
      >
        <header className="tylo-form-shell__header">
          <div className="tylo-form-shell__header-copy">
            {kicker ? <span className="tylo-form-shell__kicker">{kicker}</span> : null}
            <h2 className="tylo-form-shell__title">{title}</h2>
          </div>
          <button
            type="button"
            className="tylo-form-shell__close cd-drawer-close-btn"
            onClick={() => !closeDisabled && onClose?.()}
            aria-label="Close"
            disabled={closeDisabled}
          >
            ×
          </button>
        </header>
        {asForm ? (
          <form
            {...formProps}
            className={`tylo-form-shell__form ${formProps.className || ''}`.trim()}
            style={{
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              flex: 1,
              ...(formProps.style || {}),
            }}
          >
            <div className={`tylo-form-shell__body ${bodyClassName}`.trim()}>{children}</div>
            {footer ? <div className="tylo-form-shell__footer">{footer}</div> : null}
          </form>
        ) : (
          <>
            <div className={`tylo-form-shell__body ${bodyClassName}`.trim()}>{children}</div>
            {footer ? <div className="tylo-form-shell__footer">{footer}</div> : null}
          </>
        )}
      </ModalShell>
    );
  }

  return (
    <DrawerChrome
      open={open}
      onClose={onClose}
      title={title}
      kicker={kicker}
      editing={editing}
      closeDisabled={closeDisabled}
      closeOnOverlayClick={closeOnOverlayClick}
      labelledBy={labelledBy}
      variant={variant}
      children={children}
      footer={footer}
      asForm={asForm}
      formProps={formProps}
      bodyClassName={bodyClassName}
      className={className}
    />
  );
}
