/**
 * Starting from a notification in the Android app. Android draws the notification itself at once and keeps the page it is about; the web app ASKS for it,
 * so the app is loaded only once (docs/notifications.md, "A tap in the Android app").
 *
 * The bridge (`window.SfLaunch`, MainActivity.java): `take()` gives the tapped notification once (JSON, "" = none), `ready()` says the page can be told where
 * to go, `shown()` says what was tapped is on the screen, so Android takes its own screen away. The page gives Android `window.sfLaunch` (see `listenLaunch`).
 */
import { Launch } from '../models';

type LaunchHost = {
  SfLaunch?: { take(): string; ready(): void; shown(): void };
  sfLaunch?: { open(json: string): boolean; go(path: string): void };
};

const host = (): LaunchHost => window as unknown as LaunchHost;

let started = false;

/** A path of this app only, never another site. */
const ownPath = (url: unknown): string => (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/');

function parse(json: string): Launch | null {
  try {
    const value = JSON.parse(json) as { url?: unknown; id?: unknown } | null;
    return value && typeof value.url === 'string' ? { url: ownPath(value.url), id: typeof value.id === 'string' ? value.id : '' } : null;
  } catch {
    return null;
  }
}

/**
 * Where the app goes for a tapped notification. A new message opens the page that shows just that message (`/n`, only one call to the server); the circle marks of
 * the address are kept. Everything else opens the page of the push.
 */
export function launchPath(launch: Launch): string {
  const url = ownPath(launch.url);
  const [path, query = ''] = url.split('?');
  const friend = /^\/friends\/([A-Za-z0-9_-]+)$/.exec(path)?.[1];
  const message = /^message-([A-Za-z0-9_]+)$/.exec(launch.id)?.[1];
  return friend && message ? `/n?f=${friend}&m=${message}${query ? `&${query}` : ''}` : url;
}

/** Before the app starts (main.ts): a tapped notification becomes the address the router starts at. */
export function takeLaunch(): void {
  const launch = parse(host().SfLaunch?.take() ?? '');
  if (!launch) return;
  started = true;
  history.replaceState(history.state, '', launchPath(launch));
}

/** The app was started by a tap on a notification. */
export const startedByNotice = (): boolean => started;

/** What was tapped is on the screen: Android takes its own screen away. */
export function noticeShown(): void {
  host().SfLaunch?.shown();
}

/**
 * The running app tells Android how to reach it: `open` is a tap on a notification while the app runs (it changes page, nothing is loaded again), `go` is a
 * button on Android's own screen. `tapped` hears of a tap; `show` goes to a path.
 */
export function listenLaunch(show: (path: string) => void, tapped: () => void): void {
  host().sfLaunch = {
    open: (json) => {
      const launch = parse(json);
      if (!launch) return false;
      tapped();
      show(launchPath(launch));
      return true;
    },
    go: (path) => show(ownPath(path)),
  };
  host().SfLaunch?.ready();
}
