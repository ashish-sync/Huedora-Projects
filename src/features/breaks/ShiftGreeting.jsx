import Button from '../../components/ui/Button.jsx';
import ModalShell from '../../components/ui/ModalShell.jsx';
import { istTodayIso } from '../../shared/istTime.js';
import ZenIcon from '../zen/components/ZenIcon.jsx';
import { greetingFor, quoteFor } from './greetings.js';
import './breaks.css';

/** Zen's hello on the first visit of the day. The shift has already started by itself. */
export default function ShiftGreeting({ name, shift, onDone }) {
  const firstName = String(name || '').trim().split(/\s+/)[0];
  return (
    <ModalShell onClose={onDone} closeOnOverlayClick={false} labelledBy="shift-greeting-title" panelClassName="modal-card shift-greeting">
      <span className="shift-greeting__zen"><ZenIcon size={34} /></span>
      <h2 id="shift-greeting-title">{greetingFor()}{firstName ? `, ${firstName}` : ''}!</h2>
      <p>Have a wonderful day.</p>
      <p className="shift-greeting__quote">{quoteFor(istTodayIso())}</p>
      <p>Your shift today is <strong>{shift}</strong>.</p>
      <div className="shift-greeting__actions">
        <Button onClick={onDone}>Let’s go</Button>
      </div>
    </ModalShell>
  );
}
