/**
 * The person is looking at the app right now: the tab is in view AND its window is in front. On a phone the page is in view only while it is in front, and
 * iPhone Safari does not report the focus reliably (a visible page can say it has none), so there the view alone counts.
 */
export function appInView(): boolean {
  if (document.visibilityState !== 'visible') return false;
  return document.hasFocus() || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
}

let away = typeof document !== 'undefined' && document.visibilityState === 'hidden';
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => (away = document.visibilityState === 'hidden'));
  window.addEventListener('sf-pause', () => (away = true)); // the Android and Windows apps say when they are put away (a web view may not send visibilitychange)
  window.addEventListener('sf-resume', () => (away = false));
}

/**
 * The page is in view: the tab is shown and the app around it (Android, Windows) is not put away. What arrives while it is not is NOT seen: it stays unread
 * (no feed marks it read) until the person is back in the app.
 */
export function tabVisible(): boolean {
  return !away && document.visibilityState === 'visible';
}
