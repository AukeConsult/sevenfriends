import { Component, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoDirective, provideTranslocoScope } from '@jsverse/transloco';
import { PageBar } from '../page-bar/page-bar';
import { AppDatePipe } from '../core/app-date.pipe';
import { ActiveCircleService } from '../core/active-circle.service';
import { ChatService } from '../core/chat.service';
import { ChatItem } from '../core/message-lock.service';
import { NotificationsService } from '../core/notifications.service';
import { StartupService } from '../core/startup.service';
import { noticeShown } from '../core/launch';

/**
 * ONE new message, the page a tapped notification opens (`/n?f=<friend>&m=<message>`, see core/launch.ts). It reads only that message (one call), opens it
 * on this device as the conversation does, and offers the conversation or Home. The rest of the app (Home, live updates ...) starts when it is on the screen.
 * The message stays unread until the conversation is opened.
 */
@Component({
  selector: 'app-notice-view',
  imports: [AppDatePipe, PageBar, RouterLink, TranslocoDirective],
  providers: [provideTranslocoScope('noticeView')],
  templateUrl: './notice-view.html',
})
export class NoticeView {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly chat = inject(ChatService);
  private readonly startup = inject(StartupService);
  private readonly notifications = inject(NotificationsService);
  protected readonly active = inject(ActiveCircleService);

  private readonly params = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });

  protected readonly friendId = signal('');
  protected readonly name = signal('');
  protected readonly message = signal<ChatItem | null>(null);
  /** 'gone' = the message or the friendship is not there any more; 'failed' = it could not be read now */
  protected readonly problem = signal<'gone' | 'failed' | null>(null);
  /** counts the loads: an answer for an earlier notification is dropped */
  private asked = 0;

  constructor() {
    effect(() => {
      const params = this.params();
      // a mark of another circle is still in the address: CircleSwitch changes circle (or asks) first, and this page hears of the clean address
      if (params.has('incircle') || params.has('opencircle')) return;
      untracked(() => void this.load(params.get('f') ?? '', params.get('m') ?? ''));
    });
  }

  private async load(friendId: string, messageId: string): Promise<void> {
    const asked = ++this.asked;
    if (!friendId || !messageId) {
      void this.router.navigateByUrl('/', { replaceUrl: true });
      return;
    }
    this.friendId.set(friendId);
    this.name.set('');
    this.message.set(null);
    this.problem.set(null);
    try {
      const res = await this.chat.one(friendId, messageId);
      if (asked !== this.asked) return;
      this.name.set(res.friend.name);
      this.message.set(res.message);
    } catch (err: any) {
      if (asked !== this.asked) return;
      this.problem.set(err?.status === 404 || err?.status === 403 ? 'gone' : 'failed');
    }
    noticeShown();
    this.startup.release();
    void this.notifications.openHome(); // read behind this page, so Home is ready
  }

  protected retry(): void {
    const params = this.params();
    void this.load(params.get('f') ?? '', params.get('m') ?? '');
  }
}
