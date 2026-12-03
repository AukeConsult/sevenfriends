import { Component, DestroyRef, ElementRef, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { debounceTime } from 'rxjs';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective, provideTranslocoScope } from '@jsverse/transloco';
import { AppDatePipe } from '../core/app-date.pipe';
import { ActiveCircleService, circleLabel } from '../core/active-circle.service';
import { NotificationsService } from '../core/notifications.service';
import { StartupService } from '../core/startup.service';
import { UiPreferencesService } from '../core/ui-preferences';
import { WaitingService, waitingCount } from '../core/waiting.service';
import { noticeShown } from '../core/launch';
import { LiveChanges } from '../core/live-changes';
import { WaitingEntry, WaitingList } from '../models';

/** While the page is shown it is read again this often: for what no live listener tells of (a safebox reminder). */
const REFRESH_MS = 30_000;
/** Changes that come together are read once. */
const TOGETHER_MS = 800;

/**
 * The notification page: **what the app opens first**, whenever it is opened and something waits (see core/launch.ts). It reads the waiting list with one
 * slim call: this circle in detail (messages and pokes, requests, answers ...), of the other circles only how many. Everything else of the app (Home, keys,
 * live updates ...) starts when the list is on the screen; locked messages are opened on this device after that. With nothing waiting, or when it cannot be
 * read, the person goes where they were going (`next`). It has no header.
 * Once it is shown it is only UPDATED: a new read changes the cards that changed, and an opened message stays opened. It is read again while it is shown,
 * when something changes (live) and every half minute.
 */
@Component({
  selector: 'app-notice-view',
  imports: [AppDatePipe, RouterLink, TranslocoDirective],
  providers: [provideTranslocoScope('noticeView')],
  templateUrl: './notice-view.html',
})
export class NoticeView {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly waiting = inject(WaitingService);
  private readonly startup = inject(StartupService);
  private readonly notifications = inject(NotificationsService);
  private readonly prefs = inject(UiPreferencesService);
  protected readonly active = inject(ActiveCircleService);
  protected readonly circleLabel = circleLabel;

  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  /** null while it is read */
  protected readonly entries = signal<WaitingEntry[] | null>(null);
  protected readonly others = signal<WaitingList['others']>([]);
  /** the list, once it is drawn (the texts of the page are loaded first) */
  private readonly drawn = viewChild<ElementRef<HTMLElement>>('drawn');
  /** counts the loads: an answer for an earlier one is dropped */
  private asked = 0;

  constructor() {
    // the loading screen (or the cover) goes only when the list is on the screen, so nothing blank is seen in between
    let scrolled = false;
    effect(() => {
      if (!this.drawn()) return;
      noticeShown();
      if (!scrolled) {
        scrolled = true;
        setTimeout(() => window.scrollTo({ top: document.documentElement.scrollHeight })); // the list starts at the bottom: a long one is shown from its first rows
      }
    });
    effect(() => {
      const params = this.params();
      this.waiting.again(); // back in the app: read again
      // a mark of another circle is still in the address: CircleSwitch changes circle (or asks) first, and this page hears of the clean address
      if (params.has('incircle') || params.has('opencircle')) return;
      untracked(() => void this.load());
    });

    // what changes while the page is looked at shows up on it
    const refresh = () => {
      if (this.entries() !== null && document.visibilityState === 'visible') void this.load();
    };
    inject(LiveChanges).on('waiting').pipe(debounceTime(TOGETHER_MS), takeUntilDestroyed()).subscribe(refresh);
    const timer = setInterval(refresh, REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** The page to go to when there is nothing to show: where the person was, else (a plain start) the page that was open last. */
  private next(): string {
    const params = this.params();
    const asked = params.get('next');
    const last = params.has('tap') ? null : this.prefs.get('lastPage');
    const to = asked ?? last ?? '/';
    return to.startsWith('/') && !to.startsWith('//') && !to.startsWith('/n?') && to !== '/n' ? to : '/';
  }

  private leave(): void {
    noticeShown();
    void this.router.navigateByUrl(this.next(), { replaceUrl: true });
  }

  private async load(): Promise<void> {
    const asked = ++this.asked;
    const tap = this.params().get('tap');
    const shown = this.entries();
    const list = this.waiting.handed() ?? (await this.waiting.load().catch(() => null));
    if (asked !== this.asked) return;
    // the first time: nothing to show means the person goes on. Already on the page: it stays, and what could not be read is left as it is
    if (shown === null && (!list || !waitingCount(list))) {
      this.leave();
      return;
    }
    if (!list) {
      noticeShown();
      return;
    }
    const before = new Map((this.entries() ?? []).map((e) => [e.id, e]));
    const entries: WaitingEntry[] = [
      ...list.messages.map((m): WaitingEntry => {
        const id = `message-${m.message.id}`;
        const old = before.get(id);
        const same = !!old?.message && JSON.stringify(old.message) === JSON.stringify(m);
        return same ? old! : { id, time: m.message.time, message: m };
      }),
      ...list.notices.map((n): WaitingEntry => {
        const old = before.get(n.id);
        return old?.notice && JSON.stringify(old.notice) === JSON.stringify(n) ? old : { id: n.id, time: n.time, notice: n };
      }),
      // information that was seen on this page is done with on the server, but stays on the page
      ...[...before.values()].filter((e) => e.notice && !e.notice.ask && !list.notices.some((n) => n.id === e.id)),
    ];
    // the one that was tapped on top, then the newest first
    entries.sort((a, b) => Number(b.id === tap) - Number(a.id === tap) || (b.time ?? '').localeCompare(a.time ?? ''));
    if (entries.length !== before.size || entries.some((e, i) => this.entries()?.[i] !== e)) this.entries.set(entries);
    if (JSON.stringify(this.others()) !== JSON.stringify(list.others)) this.others.set(list.others);

    if (this.drawn()) noticeShown(); // already on the page (the first time, the list takes the screens away when it is drawn)
    this.startup.release(); // the rest of the app starts behind this page
    if (shown === null) void this.notifications.openHome();
    this.waiting.seen(list.notices.filter((n) => !n.ask).map((n) => n.id));
  }

  protected open(url: string): void {
    void this.router.navigateByUrl(url);
  }

  /** the other circle, at its own notification page */
  protected change(circleId: string): void {
    this.active.choose(circleId, '/n?open=1');
  }
}
