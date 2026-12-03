/** True when the thread scroller is close enough to the latest message to auto-follow. */
export function isChatThreadNearBottom(el, threshold = 96) {
  if (!el) return true;
  return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
}
