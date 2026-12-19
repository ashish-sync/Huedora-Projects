import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { MoreHorizontal } from 'lucide-react';

/** Up to this many actions are shown as icons; more go into a "…" menu. */
export const MAX_ICON_ACTIONS = 2;
const GAP = 6;
const EDGE = 8;

function IconActions({ items, subject }) {
  return (
    <>
      {items.map(({ key, label, icon: Icon, danger, alert, disabled, hint, to, href, onClick }) => {
        const shared = {
          className: `row-action${danger ? ' is-danger' : ''}${alert ? ' is-alert' : ''}`,
          title: hint || label,
          'aria-label': subject ? `${label}: ${subject}` : label,
        };
        const icon = <Icon size={16} aria-hidden="true" />;
        if (href) {
          return (
            <a key={key || label} href={href} target="_blank" rel="noopener noreferrer" {...shared}>
              {icon}
            </a>
          );
        }
        return to ? (
          <Link key={key || label} to={to} {...shared}>
            {icon}
          </Link>
        ) : (
          <button key={key || label} type="button" disabled={disabled} onClick={onClick} {...shared}>
            {icon}
          </button>
        );
      })}
    </>
  );
}

function MenuActions({ items, subject }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState({ top: 0, left: 0 });
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  const place = useCallback(() => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current;
    if (!trigger || !panel) return;
    const { offsetHeight: h, offsetWidth: w } = panel;
    const below = window.innerHeight - trigger.bottom;
    const top = below < h + GAP && trigger.top > below ? trigger.top - h - GAP : trigger.bottom + GAP;
    setAt({
      top: Math.max(EDGE, Math.min(window.innerHeight - h - EDGE, top)),
      left: Math.max(EDGE, Math.min(window.innerWidth - w - EDGE, trigger.right - w)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return undefined;
    place();
    panelRef.current?.querySelector('a, button:not(:disabled)')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      if (!triggerRef.current?.contains(e.target) && !panelRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const all = [...panelRef.current.querySelectorAll('a, button:not(:disabled)')];
      const step = e.key === 'ArrowDown' ? 1 : -1;
      all[(all.indexOf(document.activeElement) + step + all.length) % all.length]?.focus();
    }
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="row-action"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={subject ? `Actions: ${subject}` : 'Actions'}
        title="More actions"
        onClick={() => setOpen((v) => !v)}
      >
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      {open
        ? createPortal(
            <div
              ref={panelRef}
              className="row-actions-menu"
              role="menu"
              tabIndex={-1}
              aria-label="Actions"
              style={at}
              onKeyDown={onKeyDown}
            >
              {items.map(({ key, label, icon: Icon, danger, alert, disabled, hint, to, href, onClick }) => {
                const shared = {
                  role: 'menuitem',
                  className: danger ? 'is-danger' : alert ? 'is-alert' : undefined,
                  title: hint,
                };
                const content = (
                  <>
                    {Icon ? <Icon size={16} aria-hidden="true" /> : null}
                    {label}
                  </>
                );
                if (href) {
                  return (
                    <a
                      key={key || label}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setOpen(false)}
                      {...shared}
                    >
                      {content}
                    </a>
                  );
                }
                return to ? (
                  <Link key={key || label} to={to} onClick={() => setOpen(false)} {...shared}>
                    {content}
                  </Link>
                ) : (
                  <button
                    key={key || label}
                    type="button"
                    disabled={disabled}
                    onClick={(e) => {
                      setOpen(false);
                      onClick?.(e);
                    }}
                    {...shared}
                  >
                    {content}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * What a person can do with one row. Every list shows these the same way: one or two as icons,
 * three or more in a "…" menu. A row's main action (`primary`) keeps its icon beside the menu.
 *
 * @param {{ key?: string, label: string, icon: object, danger?: boolean, disabled?: boolean, hint?: string,
 *   primary?: boolean, alert?: boolean, to?: string, href?: string, onClick?: Function }[]} items `to` makes the
 *   action a link and `href` opens another site; `hint` is a longer tooltip, such as why the action is off;
 *   `alert` marks one that is waiting for this person
 * @param {string} subject the row's name, read out by screen readers
 * @param {boolean} menu force the menu, so every row of one table looks alike
 */
export default function RowActions({ items: given = [], subject = '', menu: forceMenu }) {
  const items = given.filter(Boolean);
  const menu = forceMenu ?? items.length > MAX_ICON_ACTIONS;
  if (!items.length) return null;
  const inMenu = menu ? items.filter((item) => !item.primary) : [];
  const asIcons = menu ? items.filter((item) => item.primary) : items;
  return (
    <div className="row-actions-std">
      <IconActions items={asIcons} subject={subject} />
      {inMenu.length ? <MenuActions items={inMenu} subject={subject} /> : null}
    </div>
  );
}
