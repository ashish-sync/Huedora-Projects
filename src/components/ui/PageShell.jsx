import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Inbox } from 'lucide-react';

const APP_NAME = 'TYLO One';

/** Names the browser tab after the page, such as "Master One · TYLO One". */
export function usePageTitle(title) {
  useEffect(() => {
    if (typeof title !== 'string' || !title.trim()) return undefined;
    const previous = document.title;
    document.title = `${title.trim()} · ${APP_NAME}`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}

export function Breadcrumbs({ items = [] }) {
  if (!items.length) return null;
  return (
    <p className="eyebrow">
      {items.map((item, i) => (
        <span key={`${item.label}-${i}`}>
          {i > 0 && (
            <span className="crumb-sep" aria-hidden="true">
              /
            </span>
          )}
          {item.to ? <Link to={item.to}>{item.label}</Link> : <span>{item.label}</span>}
        </span>
      ))}
    </p>
  );
}

export function KpiGrid({ items = [] }) {
  if (!items.length) return null;
  return (
    <div
      className="module-dash-kpis"
      data-count={items.length}
      role="group"
      aria-label="Summary"
    >
      {items.map((item) => {
        const Comp = item.onClick ? 'button' : 'div';
        return (
          <Comp
            key={item.key || item.label}
            type={item.onClick ? 'button' : undefined}
            className={`module-kpi${item.active ? ' is-active' : ''}${item.onClick ? ' is-clickable' : ''}`}
            onClick={item.onClick}
          >
            <strong>{item.value ?? '-'}</strong>
            <span title={item.label}>{item.label}</span>
          </Comp>
        );
      })}
    </div>
  );
}

export function QuickActions({ items = [] }) {
  if (!items.length) return null;
  return (
    <div className="toolbar toolbar--page">
      {items.map((item) =>
        item.to ? (
          <Link key={item.label} to={item.to} className="btn secondary btn-compact">
            {item.label}
          </Link>
        ) : (
          <button key={item.label} type="button" className="btn secondary btn-compact" onClick={item.onClick}>
            {item.label}
          </button>
        )
      )}
    </div>
  );
}

/**
 * The one empty message: an icon, a short title, an optional line and an optional action.
 * Pass icon={null} to leave the icon out.
 */
export function EmptyState({ title, description, action, variant = 'card', icon: Icon = Inbox }) {
  return (
    <div className={`empty-state ${variant === 'inline' ? 'empty-state--inline' : 'card'}`}>
      {Icon ? <Icon className="empty-state-icon" size={24} strokeWidth={1.6} aria-hidden="true" /> : null}
      <h3 className="empty-state-title">{title}</h3>
      {description && <p className="muted empty-state-desc">{description}</p>}
      {action ? <div className="empty-state-action">{action}</div> : null}
    </div>
  );
}

export { default as FeedbackBanner, PageAlerts, FeedbackAlerts } from './FeedbackBanner.jsx';

export default function PageShell({
  breadcrumbs = [],
  title,
  description,
  actions,
  kpis,
  quickActions,
  toolbar,
  stackMetrics = false,
  children,
  className = '',
  hideChrome = false,
  /** When true, skip the outer module-shell (parent layout already provides it). */
  bare = false,
}) {
  usePageTitle(hideChrome ? null : title);
  const showTopbar = !hideChrome && (title || breadcrumbs.length > 0 || description || actions);
  const body = (
    <div className={`page-shell${className ? ` ${className}` : ''}`}>
      {showTopbar ? (
        <div className="topbar">
          <div className="topbar-copy">
            {breadcrumbs.length > 0 && <Breadcrumbs items={breadcrumbs} />}
            {title ? <h1 className="topbar-title">{title}</h1> : null}
            {description && (
              <p className="muted topbar-desc">{description}</p>
            )}
          </div>
          {actions && <div className="page-actions">{actions}</div>}
        </div>
      ) : null}

      {quickActions?.length > 0 && <QuickActions items={quickActions} />}
      {(kpis?.length > 0 || toolbar) && (
        <div
          className={`page-metrics${
            kpis?.length && toolbar
              ? stackMetrics
                ? ' page-metrics--stacked'
                : ' page-metrics--split'
              : ''
          }`}
        >
          {kpis?.length > 0 && <KpiGrid items={kpis} />}
          {toolbar && <div className="toolbar toolbar--page page-metrics-toolbar">{toolbar}</div>}
        </div>
      )}
      {children}
    </div>
  );

  if (bare) return body;

  return <div className="module-shell logistics-shell">{body}</div>;
}
