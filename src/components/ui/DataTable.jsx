import { Fragment } from 'react';
import { ChevronRight } from 'lucide-react';
import { EmptyState } from './PageShell.jsx';
import PaginationBar from './PaginationBar.jsx';
import RowActions, { MAX_ICON_ACTIONS } from './RowActions.jsx';
import Skeleton from './Skeleton.jsx';

const SKELETON_ROWS = 5;
/** Shown when a screen gives no empty message of its own. */
const DEFAULT_EMPTY = { title: 'No records to show' };

/**
 * Text in a table cell: a main line and, if given, a smaller grey line under it.
 * @param {boolean} strong for the column that names the row
 * @param {boolean} code for numbers and IDs (serial no., agreement no.); applies to `sub` when there is one
 */
export function CellText({ children, sub, strong = false, code = false }) {
  const main = children || '-';
  return (
    <div className="cell-text">
      <span
        className={`cell-text__main${strong ? ' is-strong' : ''}${code && !sub ? ' is-code' : ''}`}
        title={typeof main === 'string' ? main : undefined}
      >
        {main}
      </span>
      {sub ? (
        <span className={`cell-text__sub${code ? ' is-code' : ''}`} title={typeof sub === 'string' ? sub : undefined}>
          {sub}
        </span>
      ) : null}
    </div>
  );
}

/** Status in a table cell. Tones: ok, warn, danger, info, neutral. */
export function CellStatus({ tone = 'neutral', title, children }) {
  return (
    <span className={`badge tone-${tone}`} title={title}>
      {children}
    </span>
  );
}

/** Active or Inactive, the status most master records have. */
export function CellActive({ active }) {
  return <CellStatus tone={active ? 'ok' : 'neutral'}>{active ? 'Active' : 'Inactive'}</CellStatus>;
}

function ToggleButton({ open, label, onClick }) {
  return (
    <button type="button" className="list-table__toggle" aria-expanded={open} aria-label={label} onClick={onClick}>
      <ChevronRight size={16} aria-hidden="true" />
    </button>
  );
}

/**
 * The standard list table. Screens describe their columns; sizes, spacing, alignment, loading,
 * empty message, row actions and page controls are the same everywhere.
 *
 * @param {string} label what the list holds, for screen readers
 * @param {{ key: string, label: string, width?: string, align?: 'right'|'center', nowrap?: boolean,
 *   render: (row) => any }[]} columns `width` is a share of the table, e.g. '28%'
 * @param {(row, index) => string} rowKey
 * @param {(row) => object[]} [actions] see RowActions; leave out when nobody can act on rows
 * @param {boolean} [actionsMenu] always use the "…" menu, even for one or two actions
 * @param {(row) => string} [rowName] the row's name, read out with its actions
 * @param {(row) => void} [onRowClick]
 * @param {(row) => boolean} [isCurrent] marks the row being edited or previewed
 * @param {(row) => 'danger'|'warn'|'info'|undefined} [rowTone] colours rows that need attention
 * @param {{ selected: Set<string>, onToggle: (key) => void, onToggleAll?: () => void,
 *   onToggleMany?: (keys: string[], checked: boolean) => void, blocked?: (row) => string|false }} [selection]
 *   adds a tick box to every row, for actions on many rows at once. `blocked` says why a row can't be
 *   ticked; `onToggleMany` is for the tick box of a group
 * @param {{ key: string, label: string, meta?: any, action?: any, rows: object[], open: boolean,
 *   onToggle: () => void }[]} [groups] shows the rows under headings that open and close, instead of `rows`
 * @param {{ open: Set<string>, onToggle: (key) => void, label: (row, isOpen) => string, render: (row) => any }} [expand]
 *   lets a row open to show more under it; a click anywhere on the row does it. Without `label`, the row has
 *   no arrow and no click of its own: a button in one of the cells opens it
 * @param {boolean} [embedded] for a table inside a card, a dialog or another table: no border of its own
 * @param {boolean} [autoWidth] columns take the width their text needs, for lists whose columns change
 * @param {boolean} [stickyHeader] on wide screens the headings stay in view while the page scrolls; nothing
 *   around the table may scroll or have `overflow: hidden`
 * @param {boolean} [cards] false keeps a table on phones, scrolled sideways, instead of one card per row
 * @param {number} [minWidth] for lists with many columns: below this width the table scrolls sideways
 * @param {{ title: string, description?: string, action?: any }} [empty] message for no rows; "No records to show" if left out
 * @param {object} [pagination] props of PaginationBar
 */
export default function DataTable({
  label,
  columns,
  rows,
  rowKey = (row) => row._id,
  actions,
  actionsMenu = false,
  rowName = () => '',
  onRowClick,
  isCurrent,
  rowTone,
  selection,
  groups,
  expand,
  embedded = false,
  autoWidth = false,
  stickyHeader = false,
  cards = true,
  minWidth,
  loading = false,
  empty = DEFAULT_EMPTY,
  pagination,
}) {
  const shown = groups ? groups.flatMap((group) => group.rows) : rows;
  const rowItems = new Map(actions ? shown.map((row) => [row, actions(row).filter(Boolean)]) : []);
  const asMenu = actionsMenu || [...rowItems.values()].some((items) => items.length > MAX_ICON_ACTIONS);
  const span = columns.length + [actions, selection, expand?.label].filter(Boolean).length;
  const onRow = onRowClick || (expand?.label ? (row) => expand.onToggle(rowKey(row)) : undefined);
  const rowClass = (row, key) =>
    [
      onRow && 'is-clickable',
      rowTone?.(row) && `is-tone-${rowTone(row)}`,
      (selection?.selected.has(key) || isCurrent?.(row)) && 'is-current',
    ]
      .filter(Boolean)
      .join(' ') || undefined;
  const alignClass = (column) => (column.align ? `is-${column.align}` : column.nowrap ? 'is-nowrap' : undefined);

  const renderRow = (row, i) => {
    const key = rowKey(row, i);
    const isOpen = Boolean(expand?.open.has(key));
    const blocked = selection?.blocked?.(row) || undefined;
    return (
      <Fragment key={key}>
        <tr className={rowClass(row, key)} onClick={onRow ? () => onRow(row) : undefined}>
          {expand?.label ? (
            <td className="list-table__check" onClick={(e) => e.stopPropagation()}>
              <ToggleButton open={isOpen} label={expand.label(row, isOpen)} onClick={() => expand.onToggle(key)} />
            </td>
          ) : null}
          {selection ? (
            <td className="list-table__check" onClick={(e) => e.stopPropagation()}>
              <input
                type="checkbox"
                aria-label={`Select ${rowName(row) || 'row'}`}
                checked={selection.selected.has(key)}
                disabled={Boolean(blocked)}
                title={blocked}
                onChange={() => selection.onToggle(key)}
              />
            </td>
          ) : null}
          {columns.map((c) => (
            <td key={c.key} className={alignClass(c)}>
              {c.render(row)}
            </td>
          ))}
          {actions ? (
            <td className="list-table__actions" onClick={(e) => e.stopPropagation()}>
              <RowActions items={rowItems.get(row)} subject={rowName(row)} menu={asMenu} />
            </td>
          ) : null}
        </tr>
        {isOpen ? (
          <tr className="list-table__detail">
            <td colSpan={span}>{expand.render(row)}</td>
          </tr>
        ) : null}
      </Fragment>
    );
  };

  const renderGroup = (group) => {
    const keys = selection ? group.rows.filter((row) => !selection.blocked?.(row)).map(rowKey) : [];
    const ticked = keys.filter((key) => selection.selected.has(key)).length;
    const all = keys.length > 0 && ticked === keys.length;
    return (
      <Fragment key={group.key}>
        <tr className="list-table__group">
          {selection ? (
            <td className="list-table__check">
              <input
                type="checkbox"
                aria-label={`Select group ${group.label}`}
                checked={all}
                ref={(el) => {
                  if (el) el.indeterminate = ticked > 0 && !all;
                }}
                disabled={!keys.length}
                onChange={(e) => selection.onToggleMany(keys, e.target.checked)}
              />
            </td>
          ) : null}
          <td colSpan={span - (selection ? 1 : 0)}>
            <div className="list-table__group-head">
              <ToggleButton
                open={group.open}
                label={`${group.open ? 'Collapse' : 'Expand'} group ${group.label}`}
                onClick={group.onToggle}
              />
              <CellText strong sub={group.meta}>{group.label}</CellText>
              {group.action}
            </div>
          </td>
        </tr>
        {group.open ? group.rows.map(renderRow) : null}
      </Fragment>
    );
  };

  const className = [
    !embedded && 'card card--flush',
    'list-table',
    embedded && 'is-embedded',
    autoWidth && 'is-auto-width',
    stickyHeader && 'has-sticky-header',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      className={className}
      aria-label={label}
      aria-busy={loading || undefined}
      data-no-mobile-cards={cards ? undefined : ''}
    >
      <div className="list-table__scroll">
        <table style={minWidth ? { minWidth } : undefined}>
          <thead>
            <tr>
              {expand?.label ? <th scope="col" className="list-table__check" aria-label="Expand" /> : null}
              {selection && !selection.onToggleAll ? (
                <th scope="col" className="list-table__check" aria-label="Select" />
              ) : null}
              {selection?.onToggleAll ? (
                <th scope="col" className="list-table__check">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={shown.length > 0 && shown.every((row, i) => selection.selected.has(rowKey(row, i)))}
                    onChange={selection.onToggleAll}
                  />
                </th>
              ) : null}
              {columns.map((c) => (
                <th key={c.key} scope="col" className={alignClass(c)} style={c.width ? { width: c.width } : undefined}>
                  {c.label}
                </th>
              ))}
              {actions ? (
                <th scope="col" className="list-table__actions">
                  Actions
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {groups ? groups.map(renderGroup) : rows.map(renderRow)}
            {!shown.length && loading
              ? Array.from({ length: SKELETON_ROWS }, (_, r) => (
                  <tr key={`loading-${r}`}>
                    {Array.from({ length: span }, (__, c) => (
                      <td key={c}>
                        <Skeleton width={c === 0 ? '80%' : '60%'} height="16px" />
                      </td>
                    ))}
                  </tr>
                ))
              : null}
            {!shown.length && !loading && empty ? (
              <tr className="list-table__empty">
                <td colSpan={span}>
                  <EmptyState variant="inline" {...empty} />
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {pagination ? <PaginationBar loading={loading} {...pagination} /> : null}
    </section>
  );
}
