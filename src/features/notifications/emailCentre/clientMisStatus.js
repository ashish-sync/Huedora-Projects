/** Words and colours for what happened to a client MIS (pure, unit-tested). */
import { formatTime } from '../../../shared/dateFormat.js';

const STATUS = {
  preparing: { label: 'Preparing', tone: 'neutral' },
  waiting: { label: 'Waiting to send', tone: 'neutral' },
  held: { label: 'On hold', tone: 'warn' },
  sending: { label: 'Sending', tone: 'neutral' },
  sent: { label: 'Sent', tone: 'ok' },
  skipped: { label: 'No camps, skipped', tone: 'neutral' },
  partial: { label: 'Partly sent', tone: 'warn' },
  unknown: { label: 'Not certain', tone: 'warn' },
  cancelled: { label: 'Stopped', tone: 'neutral' },
  failed: { label: 'Not sent', tone: 'danger' },
  missed: { label: 'Missed', tone: 'danger' },
};

export const statusOf = (status) => STATUS[status] || { label: status, tone: 'neutral' };

const NOT_SENT = ['failed', 'unknown', 'cancelled'];

/** One row per email; a sending that never got as far as an email has one row of its own. */
export function historyRows(runs) {
  return runs.flatMap((run) => (run.emails.length
    ? run.emails.map((email) => ({
        id: `${run._id}/${email.key}`, run, email, status: email.status === 'waiting' && email.heldUntil ? 'held' : email.status, error: email.error, canSendAgain: NOT_SENT.includes(email.status),
      }))
    : [{
        id: run._id, run, email: null, status: run.status, error: run.error, canSendAgain: ['failed', 'missed'].includes(run.status),
      }]));
}

const emails = (count) => `${count} ${count === 1 ? 'email' : 'emails'}`;

export function sentMessage({ emails: count, practiceTo, periodLabel, heldUntil }) {
  if (!count) return `No camps for ${periodLabel}, so nothing was sent.`;
  return `${emails(count)} for ${periodLabel} on the way${practiceTo ? ` to you (${practiceTo}) as practice. The client gets nothing from this site` : ''}. ${heldUntil ? `Until ${formatTime(heldUntil)} you can still cancel it in Sending history` : 'Sending history shows when each one is sent'}.`;
}

/** What the admin agrees to before clients get mail. */
export function goesTo(row, { live, sender, sending }, userEmail) {
  const count = row.emails.length;
  if (!live) {
    return `This is a practice site: ${emails(count)} each time, all to you (${userEmail || 'your login email'}). Clients get nothing from here.`;
  }
  const people = [...new Set(row.emails.flatMap((email) => [...email.to, ...email.cc]))];
  const shown = people.slice(0, 8).join(', ') + (people.length > 8 ? ` and ${people.length - 8} more` : '');
  return `${emails(count)} each time, to ${shown}, with a hidden copy to ${sender.bcc}. Email Centre sends up to ${sending.dailyQuota} emails a day in all.`;
}
