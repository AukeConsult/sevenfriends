/**
 * Opening the app. The rule: **whenever it is opened, the notification page comes first** (`/n`, everything that waits), when there is something waiting.
 * - A plain start (the icon): the router starts at `/n?open=1` (`takeLaunch`).
 * - A tapped notification: `/n?tap=<event>`, with that one on top (`launchPath`).
 * - A return to the app: core/waiting.service.ts.
 * A link or something shared into the app opens what it is about.
 *
 * In the Android app, Android draws a tapped notification itself at once and keeps what it was about; the web app ASKS for it, so the app is loaded only once
 * (docs/notifications.md, "Opening the app"). The bridge (`window.SfLaunch`, MainActivity.java): `take()` gives the tapped notification once (JSON, "" =
 * none), `shown()` says the page shows it, so Android takes its own screen away. The page gives
 * Android `window.sfLaunch` (see `listenLaunch`).
 */
import { Launch } from '../models';
import { uncover } from './cover';

type LaunchHost = {
  SfLaunch?: { take(): string; shown(): void };
  sfLaunch?: { open(json: string): boolean };
};

const host = (): LaunchHost => window as unknown as LaunchHost;

/** The send-a-photo/video/voice page the app was closed on (a phone may close it while the camera is in front): see app.ts. */
export const MEDIA_RETURN_KEY = 'sf-media-return';
export const MEDIA_RETURN_MS = 3 * 60 * 1000;

let started = false;

/** A path of this app only, never another site. */
const ownPath = (url: unknown): string => (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : '/');

function parse(json: string): Launch | null {
  try {
    const value = JSON.parse(json) as { url?: unknown; id?: unknown; title?: unknown } | null;
    const text = (v: unknown): string => (typeof v === 'string' ? v : '');
    return value && typeof value.url === 'string' ? { url: ownPath(value.url), id: text(value.id), title: text(value.title) } : null;
  } catch {
    return null;
  }
}

/**
 * Where a tapped notification leads: the notification page with that one on top, the circle marks of the address kept. Without an event (a link of the
 * website, or the Open of a poke while the app was in front) the address itself is opened.
 */
export function launchPath(launch: Launch): string {
  const url = ownPath(launch.url);
  const [path, query = ''] = url.split('?');
  const message = /^\/friends\/[A-Za-z0-9_-]+$/.test(path) && /^message-/.test(launch.id);
  return launch.id && (launch.title || message) ? `/n?tap=${encodeURIComponent(launch.id)}${query ? `&${query}` : ''}` : url;
}

/** Was the app closed on a send-a-picture page a moment ago? Then it goes back there. */
function midPicture(): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem(MEDIA_RETURN_KEY) ?? 'null') as { at?: number } | null;
    return !!saved && Date.now() - (saved.at ?? 0) < MEDIA_RETURN_MS;
  } catch {
    return false;
  }
}

/**
 * The address a start is changed to, or null to leave it. The start page, and the address of a push (it carries a circle mark; an Android app from before
 * this opens it itself), start at the notification page. A link or something shared into the app keeps its address.
 */
export function startPath(pathname: string, search: string, hash: string): string | null {
  const marks = new URLSearchParams(search);
  const fromPush = marks.has('incircle') || marks.has('opencircle');
  if (hash || [...marks.keys()].some((key) => key !== 'incircle' && key !== 'opencircle')) return null;
  const page = pathname === '/' || (fromPush && /^\/friends\/[A-Za-z0-9_-]+$/.test(pathname));
  const rest = marks.toString();
  return page ? `/n?open=1${rest ? `&${rest}` : ''}` : null;
}

/** Before the app starts (main.ts): the address the router starts at. */
export function takeLaunch(): void {
  const launch = parse(host().SfLaunch?.take() ?? '');
  const plain = launch || midPicture() ? null : startPath(location.pathname, location.search, location.hash);
  const to = launch ? launchPath(launch) : plain;
  started = to !== null || location.pathname === '/n';
  if (to) history.replaceState(history.state, '', to);
}

/** The app starts at the notification page: the rest of it waits until that is on the screen. */
export const startedByNotice = (): boolean => started;
/** The page to be seen is there: the cover goes, and Android takes its own screen away. */
export function noticeShown(): void {
  uncover();
  host().SfLaunch?.shown();
}

/** The running app tells Android how to reach it: `open` is a tap on a notification while the app runs (it changes page, nothing is loaded again). */
export function listenLaunch(show: (path: string) => void): void {
  host().sfLaunch = {
    open: (json) => {
      const launch = parse(json);
      if (!launch) return false;
      show(launchPath(launch));
      return true;
    },
  };
}
