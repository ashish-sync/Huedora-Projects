/** The five ratings on the client's feedback form. Keys match campFeedback.js on the server. */
export const RATINGS = [
  { key: 'punctuality', label: 'Punctuality', hint: 'Did our Health Care Worker arrive on time?' },
  { key: 'behaviour', label: 'Behaviour and grooming', hint: 'Were they polite and neatly dressed?' },
  { key: 'knowledge', label: 'Knowledge and skill', hint: 'Did they know the test and do it well?' },
  { key: 'equipment', label: 'Equipment and supplies', hint: 'Did everything work, and was there enough?' },
  { key: 'overall', label: 'Overall experience', hint: 'How was the camp as a whole?' },
];
export const STAR_WORDS = ['Very poor', 'Poor', 'Average', 'Good', 'Excellent'];
/** Admins can say whether these were fair. */
export const canEvaluate = (stars) => stars != null && stars < 4;
/** 'evaluated' once every rating below 4 is evaluated, 'notEvaluated' until then; '' when none is below 4. */
export function evaluationState({ ratings, evaluations }) {
  const low = RATINGS.filter(({ key }) => canEvaluate(ratings?.[key]));
  if (!low.length) return '';
  return low.every(({ key }) => evaluations?.[key]) ? 'evaluated' : 'notEvaluated';
}
export const EVALUATIONS = { valid: 'Valid', notValid: 'Not valid' };
/** One or two stars: the coordinator is alerted. */
export const isLow = (stars) => stars != null && stars <= 2;
