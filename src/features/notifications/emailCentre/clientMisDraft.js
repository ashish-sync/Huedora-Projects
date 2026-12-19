/** Client MIS form values (pure, unit-tested). The server checks everything again. */
import { emailListError, parseEmailList } from '../../../shared/validation.js';

const DRAFT_KEYS = [
  'clientId', 'programIds', 'frequency', 'weekdays', 'dayOfMonth', 'sendTime',
  'fromName', 'replyTo', 'useSpocEmails', 'extraTo', 'cc', 'subject', 'message',
  'includeSummary', 'attachExcel', 'columns', 'whenEmpty',
];

export function scheduleToDraft(row = {}) {
  return Object.fromEntries(DRAFT_KEYS.map((key) => [key, row[key]]));
}

/** Email lists are typed as text and saved as lists. */
export const emailsToText = (emails) => (emails || []).join(', ');

export function toggle(list, item) {
  return list.includes(item) ? list.filter((other) => other !== item) : [...list, item];
}

/** Programmes this MIS covers, and who their SPOCs are. */
export function coveredProgrammes(draft, client) {
  const programmes = client?.programmes || [];
  return draft.programIds.length
    ? programmes.filter((p) => draft.programIds.includes(p._id))
    : programmes.filter((p) => p.isActive);
}

/** The first thing to fix, or ''. `toText` and `ccText` are the email boxes as typed. */
export function draftError(draft, { toText = '', ccText = '' } = {}) {
  if (!draft.clientId) return 'Choose a client.';
  if (draft.frequency === 'weekdays' && !draft.weekdays.length) return 'Choose at least one day.';
  if (draft.frequency === 'weekly' && draft.weekdays.length !== 1) return 'Choose the day of the week.';
  if (!draft.sendTime) return 'Choose a time.';
  const emailError = emailListError(toText, 'To') || emailListError(ccText, 'CC') || emailListError(draft.replyTo, 'Reply-to');
  if (emailError) return emailError;
  if (parseEmailList(draft.replyTo).length > 1) return 'Reply-to can be only one address.';
  if (!draft.subject.trim()) return 'Enter a subject.';
  if (!draft.includeSummary && !draft.attachExcel) return 'Include the summary, the Excel file or both.';
  if (draft.attachExcel && !draft.columns.length) return 'Choose at least one Excel column.';
  return '';
}

export function draftBody(draft, { toText = '', ccText = '' } = {}) {
  return { ...draft, extraTo: parseEmailList(toText), cc: parseEmailList(ccText) };
}
