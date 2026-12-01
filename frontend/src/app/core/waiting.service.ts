import { Injectable, Injector, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { WaitingList } from '../models';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { busy } from './busy';
import { cover } from './cover';
import { noticeShown } from './launch';
import { RealtimeService } from './realtime.service';

/** A return to the app right after a tap on a notification is that tap: the page is on its way already. */
const AFTER_TAP_MS = 3000;
/** The longest the cover stays over the page after a return, and the longest the list is waited for. */
const COVER_MS = 6000;
const LOAD_MS = 5000;
const RETRY_MS = 1500;

export const waitingCount = (list: WaitingList): number => list.messages.length + list.notices.length + list.others.reduce((n, o) => n + o.count, 0);

/**
 * What waits for me (`GET /notices`, one slim call), and the rule for coming BACK to the app: when something waits, the notification page comes first. The
 * page is covered when the app is left (core/cover.ts), so the old page never shows first. Not while the person is busy with something (see `busy`). The
 * start of the app and a tapped notification are in core/launch.ts.
 *
 * **Any return counts, and the page shows whenever something waits**, also what was shown before. Away is: hidden, minimized, in the tray, the phone
 * elsewhere (`visibilitychange`, `sf-pause` / `sf-resume`) or only behind another window (`blur`, the Windows app's `sf-behind` / `sf-front`; no cover
 * then, it may be read from the side). An app around the page that never says when it leaves (an older Android app) is believed when it says it is back.
 */
@Injectable({ providedIn: 'root' })
export class WaitingService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  /** the live updates are looked up when needed: making them here would start them before the notification page is shown */
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);

  /** counts the returns to the app while the notification page is shown: it reads the list again */
  readonly again = signal(0);
  private hidden = false;
  private behind = false;
  /** the app around the page says when it is put away */
  private saysWhenLeaving = false;
  private returning = false;
  private tappedAt = 0;
  private watching = false;

  /** the list read at a return, for the page that is opened with it */
  private list: WaitingList | null = null;

  handed(): WaitingList | null {
    const list = this.list;
    this.list = null;
    return list;
  }

  /** The waiting list; asked a second time when the first fails (the network is often not there at once when a phone or computer wakes). */
  async load(): Promise<WaitingList> {
    try {
      return await this.api.request<WaitingList>('/notices');
    } catch {
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      return this.api.request<WaitingList>('/notices');
    }
  }

  /** These were shown: the ones that ask nothing are done with. */
  seen(ids: string[]): void {
    if (ids.length) void this.api.request<unknown>('/notices/seen', { method: 'POST', body: JSON.stringify({ ids }) }).catch(() => undefined); // shown again next time
  }

  /** A notification was tapped while the app runs. */
  tapped(): void {
    this.tappedAt = Date.now();
    this.hidden = false;
  }

  /** Starts looking for returns to the app (once). */
  watch(): void {
    if (this.watching) return;
    this.watching = true;
    this.hidden = document.visibilityState === 'hidden'; // loaded while the app was away (a new version): the return is looked at too
    const away = () => {
      if (this.hidden) return;
      this.hidden = true;
      clearTimeout(this.uncoverTimer);
      if (this.auth.user() && !this.onPage() && !busy()) cover();
    };
    const back = () => {
      if (!this.hidden) return; // it was not away (a question of the system over the app, for example)
      this.hidden = false;
      this.behind = false;
      this.uncoverTimer = setTimeout(noticeShown, COVER_MS); // never in the way for long
      void this.returned();
    };
    const front = () => {
      if (this.hidden) return back();
      if (!this.behind) return;
      this.behind = false;
      void this.returned();
    };
    document.addEventListener('visibilitychange', () => (document.visibilityState === 'visible' ? back() : away()));
    window.addEventListener('sf-pause', () => {
      this.saysWhenLeaving = true;
      away();
    });
    window.addEventListener('sf-resume', () => {
      if (this.hidden || this.saysWhenLeaving) back();
      else void this.returned();
    });
    // a window behind other windows (a computer): no cover, it may be read from the side
    window.addEventListener('blur', () => setTimeout(() => { if (!document.hasFocus()) this.behind = true; })); // a frame inside the page keeps the focus
    window.addEventListener('focus', front);
    window.addEventListener('sf-behind', () => (this.behind = true));
    window.addEventListener('sf-front', front);
  }

  private uncoverTimer: ReturnType<typeof setTimeout> | undefined;

  private onPage(): boolean {
    return this.router.url.split('?')[0] === '/n';
  }

  private justTapped(): boolean {
    return Date.now() - this.tappedAt < AFTER_TAP_MS;
  }

  /** Back in the app. Whatever ends here without the notification page takes the cover away; that page does it itself. */
  private async returned(): Promise<void> {
    if (this.justTapped() || this.returning) return; // the page of the tap is on its way, or this return is being looked at
    if (this.onPage()) {
      this.again.update((n) => n + 1);
      return;
    }
    const from = this.router.url;
    if (!this.auth.user() || busy()) return noticeShown();
    this.returning = true;
    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), LOAD_MS));
    const list = await Promise.race([this.load().catch(() => null), late]);
    this.returning = false;
    if (this.justTapped() || this.router.url !== from) {
      if (!this.onPage() && !this.justTapped()) noticeShown();
      return;
    }
    if (!list || busy()) return noticeShown();
    // what is for the conversation on the screen is shown there
    const open = this.injector.get(RealtimeService).openFeed();
    const elsewhere = { ...list, messages: list.messages.filter((m) => m.friendId !== open) };
    if (!waitingCount(elsewhere)) return noticeShown();
    this.list = list;
    void this.router.navigate(['/n'], { queryParams: { open: 1, next: from } });
  }
}
