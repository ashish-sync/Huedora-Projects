/** Zen's morning words. A ready-made list: nothing here is written by AI or sent anywhere. */
export const QUOTES = [
  'Small steps every day lead to big results.',
  'A good day starts with one good decision.',
  'Progress matters more than perfection.',
  'Do the next right thing, then the one after that.',
  'Kindness makes every job easier.',
  'Today is a fresh page. Write something good on it.',
  'Your effort today makes someone’s tomorrow better.',
  'Calm focus gets more done than hurry.',
  'Every expert began by showing up.',
  'Good teams are built one helpful act at a time.',
  'Care in the little things shows in the big ones.',
  'A smile is a good way to begin anything.',
  'One task at a time is still moving forward.',
  'Be proud of the work nobody sees.',
  'Learning one new thing today is a win.',
  'Steady hands and a steady mind go far.',
  'Ask for help early; offer help often.',
  'Energy follows a clear goal.',
  'Yesterday taught you. Today is yours.',
  'Good work speaks quietly and lasts long.',
  'Patience is progress you cannot see yet.',
  'Make it simple, then make it better.',
  'The best time to start well is now.',
  'You have handled hard days before. You can handle this one.',
  'Finish something small and let it lift you.',
  'People remember how you helped them.',
  'Bring your best, and let it be enough.',
];

/** One quote a day, the same for everyone. */
export function quoteFor(isoDate) {
  const day = Math.floor(Date.parse(`${isoDate}T00:00:00Z`) / 86_400_000);
  return QUOTES[day % QUOTES.length];
}

export function greetingFor(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }).format(now));
  if (hour < 12) return 'Good morning';
  return hour < 17 ? 'Good afternoon' : 'Good evening';
}
