/** What clients said about completed camps, one row for each answer. Admins only. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import DataTable, { CellText } from '../../../components/ui/DataTable.jsx';
import { FeedbackAlerts } from '../../../components/ui/FeedbackBanner.jsx';
import { formatDate } from '../../../shared/dateFormat.js';
import { NAV } from '../../../shared/labels.js';
import { CAMP_PATH } from '../../../shared/moduleRoutes.js';
import { useCampRecoveryActions } from '../CampRecoveryActionsContext.jsx';
import { CampsFilters } from '../components/CampsFilters.jsx';
import { campApi } from '../campOpsApi.js';
import { DEFAULT_PAGE_SIZE, paginateClientRows } from '../constants/pagination.js';
import { useCampOpsAuth } from '../useCampOpsAuth.js';
import { listChips, toggled } from '../utils/listFilters.js';
import { campPager } from '../utils/pager.js';
import { EvaluateRatingDialog } from './EvaluateRatingDialog.jsx';
import { EVALUATIONS, RATINGS, canEvaluate, evaluationState, isLow } from './feedbackRatings.js';

/** Wide enough for every heading to stay on one line. */
const RATING_HEADERS = {
  punctuality: { label: 'Punctuality', width: '9%' },
  behaviour: { label: 'Behavior & Grooming', width: '13%' },
  knowledge: { label: 'Knowledge & Skill', width: '12%' },
  equipment: { label: 'Equipment & Supplies', width: '13%' },
  overall: { label: 'Overall Experience', width: '12%' },
};

/** The stars; below 4, a button to say whether they were fair, with the outcome under it. */
function Score({ row, rating, onEvaluate }) {
  const stars = row.ratings?.[rating];
  if (!canEvaluate(stars)) return <span className="client-feedback__plain">{stars ?? '-'}</span>;
  const outcome = EVALUATIONS[row.evaluations?.[rating]?.result];
  const { label } = RATING_HEADERS[rating];
  return (
    <button
      type="button"
      className="client-feedback__score"
      title={outcome ? row.evaluations[rating].note || undefined : 'Evaluate this rating'}
      aria-label={`${label} ${stars}, ${outcome || 'not evaluated'}. Evaluate rating for ${row.campId}`}
      onClick={() => onEvaluate({ id: row.id, rating })}
    >
      <span className={isLow(stars) ? 'client-feedback__low' : ''}>{stars}</span>
      {outcome ? <small>{outcome}</small> : null}
    </button>
  );
}

/** Two lines of the comment, with a button that opens all of it under the row when it is longer. */
function Comment({ row, isOpen, onToggle }) {
  const cell = useRef(null);
  const [isCut, setIsCut] = useState(false);
  useLayoutEffect(() => {
    const main = cell.current.querySelector('.cell-text__main');
    const measure = () => setIsCut(main.scrollHeight > main.clientHeight + 1);
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [row.comment]);
  return (
    <div ref={cell} className="client-feedback__comment">
      <CellText sub={row.responderName || row.contactName}>{row.comment}</CellText>
      {isCut || isOpen ? (
        <button type="button" className="client-feedback__more" aria-expanded={isOpen} aria-label={`${isOpen ? 'Show less' : 'Read more'}, comment for ${row.campId}`} onClick={() => onToggle(row.id)}>
          {isOpen ? 'Show less' : 'Read more'}
        </button>
      ) : null}
    </div>
  );
}

const columnsFor = (open, onToggle, onEvaluate) => [
  {
    key: 'id', label: 'Camp ID', width: '9%', nowrap: true,
    render: (row) => <CellText code><Link to={`/camp-one/manage/${row.id}/edit`}>{row.campId || 'Open camp'}</Link></CellText>,
  },
  { key: 'hcw', label: 'Camp Reference', width: '14%', render: (row) => <CellText sub={formatDate(row.campDate)}>{row.hcwName}</CellText> },
  ...RATINGS.map(({ key }) => ({ key, label: RATING_HEADERS[key].label, width: RATING_HEADERS[key].width, align: 'center', render: (row) => <Score row={row} rating={key} onEvaluate={onEvaluate} /> })),
  { key: 'comment', label: 'Comment', width: '15%', render: (row) => <Comment row={row} isOpen={open.has(row.id)} onToggle={onToggle} /> },
];
const VIEWS = [{ value: '', label: 'All Feedbacks' }, { value: 'evaluated', label: 'Evaluated' }, { value: 'notEvaluated', label: 'Non Evaluated' }];
const EMPTY_VIEW = {
  evaluated: { title: 'No evaluated feedback', description: 'A camp appears here once all its ratings below 4 are evaluated.' },
  notEvaluated: { title: 'Nothing left to evaluate', description: 'Camps with a rating below 4 appear here until it is evaluated.' },
};
const NO_FILTERS = { search: '', dateFrom: '', dateTo: '' };

export default function ClientFeedbackPage() {
  const { canSeeClientFeedback } = useCampOpsAuth();
  const allowed = Boolean(canSeeClientFeedback?.());
  const { setRecoveryActions, clearRecoveryActions } = useCampRecoveryActions();
  const [typed, setTyped] = useState('');
  const [filters, setFilters] = useState(NO_FILTERS);
  const [view, setView] = useState('');
  const [selected, setSelected] = useState([]);
  const [open, setOpen] = useState([]);
  const [evaluating, setEvaluating] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(DEFAULT_PAGE_SIZE);

  const { dateFrom, dateTo } = filters;
  const badRange = Boolean(dateFrom && dateTo && dateFrom > dateTo);
  useEffect(() => {
    if (!allowed || badRange) return undefined;
    let active = true;
    setData(null);
    setError('');
    campApi.feedbackResults(filters)
      .then((res) => { if (active) setData(res.data.data); })
      .catch((err) => { if (active) setError(err.message || 'Could not load client feedback'); });
    return () => { active = false; };
  }, [allowed, filters, badRange]);

  const shown = useMemo(() => (data?.responses || []).filter((row) => !view || evaluationState(row) === view), [data, view]);
  const exportRows = useCallback(async () => {
    setExporting(true);
    setError('');
    try {
      const all = view ? shown.map((row) => row.id) : undefined;
      await campApi.downloadFeedback(filters, selected.length ? selected : all);
    } catch (err) {
      setError(err.message || 'Could not download the feedback');
    } finally {
      setExporting(false);
    }
  }, [filters, selected, view, shown]);

  const canExport = Boolean(view ? shown.length : data?.asked) && !badRange;
  useEffect(() => {
    if (!allowed) return undefined;
    setRecoveryActions({ selectedCount: selected.length, exporting, onExport: canExport ? exportRows : null });
    return clearRecoveryActions;
  }, [allowed, selected, exporting, canExport, exportRows, setRecoveryActions, clearRecoveryActions]);

  const goTo = (nextPage, nextLimit = limit) => { setPage(nextPage); setLimit(nextLimit); setSelected([]); setOpen([]); };
  const change = (next) => {
    if ('search' in next) setTyped(next.search);
    setFilters((prev) => ({ ...prev, ...next }));
    goTo(1);
  };

  const changeView = (next) => { setView(next); goTo(1); };

  if (!allowed) {
    return (
      <div className="card">
        <p className="muted">You do not have access to {NAV.CAMP_FEEDBACK}.</p>
        <Link to={CAMP_PATH.MANAGE} className="btn secondary">Back to {NAV.CAMP_MANAGE}</Link>
      </div>
    );
  }
  const { rows, pagination } = paginateClientRows(shown, page, limit);
  const ids = rows.map((row) => row.id);
  const openIds = new Set(open);
  const toggleOpen = (id) => setOpen((prev) => toggled(prev, id));
  const evaluated = evaluating && data?.responses.find((row) => row.id === evaluating.id);
  const saveEvaluation = ({ id, evaluations }) => {
    setData((prev) => prev && { ...prev, responses: prev.responses.map((row) => (row.id === id ? { ...row, evaluations } : row)) });
    setSelected((prev) => prev.filter((other) => other !== id));
    setEvaluating(null);
  };
  const isFiltered = Object.values(filters).some(Boolean);
  return (
    <>
      <FeedbackAlerts error={badRange ? 'The first date must be before the second.' : error} />
      <div className="card card--flush table-wrap camps-manage-card">
        <CampsFilters
          searchPlaceholder="Search client, division, doctor, HCW…"
          searchLabel="Search client feedback"
          hideTomorrow
          choice={{ label: 'Evaluation', value: view, options: VIEWS, onChange: changeView }}
          showStatusFilter={false}
          search={typed}
          onSearchChange={setTyped}
          onSearchSubmit={() => change({ search: typed.trim() })}
          dateFrom={dateFrom}
          dateTo={dateTo}
          onDateFromChange={(value) => change({ dateFrom: value })}
          onDateToChange={(value) => change({ dateTo: value })}
          onQuickSelect={change}
          onClearDates={() => change({ dateFrom: '', dateTo: '' })}
          activeChips={[...listChips(filters, change), ...(view ? [{ key: 'view', label: VIEWS.find(({ value }) => value === view).label, onRemove: () => changeView('') }] : [])]}
          onClearAll={() => { change(NO_FILTERS); changeView(''); }}
        />
        {data?.asked ? (
          <p className="client-feedback__summary">
            <strong>{data.answered}</strong> of {data.asked} feedback requests answered.
            {data.answered ? <> Average overall experience: <strong>{data.averages.overall.toFixed(1)}</strong> out of 5.</> : null}
          </p>
        ) : null}
      </div>
      <div className="client-feedback__list">
        <DataTable
          label={NAV.CAMP_FEEDBACK}
          minWidth={1235}
          columns={columnsFor(openIds, toggleOpen, setEvaluating)}
          expand={{ open: openIds, onToggle: toggleOpen, render: (row) => <p className="client-feedback__full">{row.comment}</p> }}
          rows={rows}
          rowKey={(row) => row.id}
          rowName={(row) => row.campId}
          selection={{
            selected: new Set(selected),
            onToggle: (id) => setSelected((prev) => toggled(prev, id)),
            onToggleAll: () => setSelected(selected.length === ids.length ? [] : ids),
          }}
          loading={!data && !error && !badRange}
          empty={view ? EMPTY_VIEW[view] : { title: 'No client feedback yet', description: isFiltered ? 'Try another search or other dates.' : 'Answers appear here after clients fill in the form sent when a camp is marked complete.' }}
          pagination={campPager(pagination, limit, (next) => goTo(next), (next) => goTo(1, next))}
        />
      </div>
      {evaluated ? <EvaluateRatingDialog row={evaluated} rating={evaluating.rating} onSaved={saveEvaluation} onClose={() => setEvaluating(null)} /> : null}
    </>
  );
}
