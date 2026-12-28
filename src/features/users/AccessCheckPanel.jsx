import { Link } from 'react-router-dom';
import { MODULE_PATH } from '../../shared/moduleRoutes.js';

const editProgram = (id) => `${MODULE_PATH.MASTER_ONE}/client-masters/${id}/edit`;

function Section({ title, why, rows, none, render }) {
  return (
    <section className="access-check__section">
      <h4>{title} {rows.length > 0 && <span className="page-tab-count">{rows.length}</span>}</h4>
      <p className="muted rp-hint">{rows.length ? why : none}</p>
      {rows.length > 0 && <ul className="access-check__list">{rows.map((row) => <li key={row.id}>{render(row)}</li>)}</ul>}
    </section>
  );
}

const Row = ({ row }) => (
  <>
    <span className="access-check__name">
      <strong>{row.name}</strong>
      {row.designation && <span className="muted">{row.designation}</span>}
    </span>
    <span className="access-check__reason">{row.reason}</span>
  </>
);

/** Missing links that leave camps and WhatsApp chats visible only to Super Admins. Each opens where it is fixed. */
export default function AccessCheckPanel({ gaps, error, onOpenPerson }) {
  if (error) return <p className="error">{error}</p>;
  if (!gaps) return <p className="muted">Checking…</p>;
  const person = (row) => <button type="button" className="access-check__row" onClick={() => onOpenPerson(row.id)}><Row row={row} /></button>;
  return (
    <div className="card rp-panel access-check">
      <div>
        <h3>Missing links</h3>
        <p className="muted rp-hint">
          {gaps.total
            ? 'People see the camps and WhatsApp chats of their own and their team’s programs. Open a row to fix it.'
            : 'Everyone has a manager, and every program has someone looking after it.'}
        </p>
      </div>
      <Section
        title="People without an active manager"
        why="No manager sees their camps and chats. If they report straight to a Super Admin, set that person."
        none="Everyone has an active manager."
        rows={gaps.noManager}
        render={person}
      />
      <Section
        title="Admins who see no camps or chats"
        why="Assign them a program, or make them the manager of someone who has one."
        none="Every Admin has programs of their own or in their team."
        rows={gaps.adminsSeeingNothing}
        render={person}
      />
      <Section
        title="Programs nobody is looking after"
        why="Only Super Admins see their camps and client chats, and get their alerts. Add an assigned user."
        none="Every program has an active assigned user."
        rows={gaps.programs}
        render={(row) => <Link className="access-check__row" to={editProgram(row.id)}><Row row={row} /></Link>}
      />
    </div>
  );
}
