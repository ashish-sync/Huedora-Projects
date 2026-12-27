/** The five ratings on the client's feedback form. Keys match campFeedback.js on the server. */
export const RATINGS = [
  { key: 'punctuality', label: 'Punctuality', hint: 'Did our Health Care Worker arrive on time?' },
  { key: 'behaviour', label: 'Behaviour and grooming', hint: 'Were they polite and neatly dressed?' },
  { key: 'knowledge', label: 'Knowledge and skill', hint: 'Did they know the test and do it well?' },
  { key: 'equipment', label: 'Equipment and supplies', hint: 'Did everything work, and was there enough?' },
  { key: 'overall', label: 'Overall experience', hint: 'How was the camp as a whole?' },
];
export const STAR_WORDS = ['Very poor', 'Poor', 'Average', 'Good', 'Excellent'];
/** One or two stars: the coordinator is alerted. */
export const isLow = (stars) => stars != null && stars <= 2;
