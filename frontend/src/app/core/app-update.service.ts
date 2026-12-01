import { Injectable } from '@angular/core';
import { busy } from './busy';

/** True while the app reloads itself for a new version (the "close the app?" question of an installed app must not come then). */
export const appIsUpdating = { value: false };

/** Looking again when the app comes to the front is not needed more often than this. */
const CHECK_EVERY_MS = 20 * 1000;
/** A window that stays open (an installed browser app, a tab) looks at least this often. */
const HOURLY_MS = 60 * 60 * 1000;
/** The same new version is loaded again at the earliest after this long: a page that still looks old after a reload (a cache that has not caught up) must not reload at every start. */
const NO_REPEAT_MS = 10 * 60 * 1000;
const TRIED_KEY = 'sf-update-tried';

/**
 * The Android app and the installed browser app show the live website, so a new version only needs to be loaded: when the app opens or
 * comes back to the front, and at least once an hour while it stays open, index.html is read again (never from the cache) and, when it
 * names another main script than the one running, the new version is loaded. **Never under the person's eyes**: at once when the app is
 * hidden, otherwise the next time it is put away. Not while the person is busy (`busy`).
 */
@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private lastCheck = 0;
  private checking = false;
  /** a newer version (its main script) exists and is not loaded yet */
  private waiting: string | null = null;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.check();
      else this.leaving();
    });
    window.addEventListener('sf-pause', () => this.leaving()); // the Android app goes to the background
    window.addEventListener('sf-resume', () => void this.check()); // the Android app tells the page that it is back (the WebView may not send visibilitychange)
    window.addEventListener('pageshow', () => void this.check());
    void this.check();
    setInterval(() => void this.check(true), HOURLY_MS);
  }

  /** The app is put away: a new version that waited for that is loaded now, as a plain start, so that what waits comes first. */
  private leaving(): void {
    if (this.waiting && this.safeToReload()) this.reload(this.waiting, '/');
  }

  private running(): string | null {
    const script = document.querySelector<HTMLScriptElement>('script[src*="main-"]');
    return script ? (script.getAttribute('src') ?? '').split('/').pop() ?? null : null;
  }

  private async check(force = false): Promise<void> {
    const now = Date.now();
    if (this.checking || (!force && now - this.lastCheck < CHECK_EVERY_MS)) return;
    this.checking = true;
    this.lastCheck = now;
    try {
      const mine = this.running();
      if (!mine) return;
      const res = await fetch(`/index.html?check=${now}`, { cache: 'no-store' });
      if (!res.ok) return;
      const latest = /<script[^>]+src="([^"]*main-[^"]+\.js)"/.exec(await res.text())?.[1]?.split('/').pop();
      if (latest && latest !== mine && !this.triedRecently(latest)) {
        if (document.visibilityState === 'hidden' && this.safeToReload()) this.reload(latest, '/');
        else this.waiting = latest;
      }
    } catch {
      /* offline or the server is busy: the next time the app comes forward */
    } finally {
      this.checking = false;
    }
  }

  /** This version was loaded for a moment ago already (and the page still shows the old one): not again now. */
  private triedRecently(latest: string): boolean {
    try {
      const [name, time] = (sessionStorage.getItem(TRIED_KEY) ?? '').split('|');
      return name === latest && Date.now() - Number(time) < NO_REPEAT_MS;
    } catch {
      return false;
    }
  }

  private reload(latest: string, to: string): void {
    try {
      sessionStorage.setItem(TRIED_KEY, `${latest}|${Date.now()}`);
    } catch {
      /* no storage: the reload still happens */
    }
    appIsUpdating.value = true;
    location.replace(to);
  }

  private safeToReload(): boolean {
    return !busy();
  }
}
