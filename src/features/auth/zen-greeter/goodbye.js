/** Lets the login page know it opened because someone logged out, not because a session ran out. */
const FRESH_MS = 10000;
let leftAt = -Infinity;

export const markLogout = () => { leftAt = performance.now(); };
export const justLoggedOut = () => performance.now() - leftAt < FRESH_MS;
