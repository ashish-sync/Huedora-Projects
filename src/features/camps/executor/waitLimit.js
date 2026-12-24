/**
 * The six-step form can keep and resend what did not go through, so it stops waiting on a dead
 * connection. The older Activity Form waits as long as the browser does.
 */
let limited = false;
export const setWaitLimit = (on) => { limited = on; };
export const isWaitLimited = () => limited;
