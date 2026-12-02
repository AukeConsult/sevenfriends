import { KeyChangedBand } from '../key-changed-band/key-changed-band';
import { LockChainBand } from '../lock-chain-band/lock-chain-band';
import { LockedBand } from '../locked-band/locked-band';
import { TranslocoDirective, provideTranslocoScope } from '@jsverse/transloco';
import { computed, Component, DestroyRef, ElementRef, HostListener, effect, inject, untracked, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { moodIcon, moodLabel } from '../core/moods';
import { MyAvatarService } from '../core/my-avatar.service';
import { ApiService } from '../core/api.service';
import { UiPreferencesService } from '../core/ui-preferences';
import { profileColorHex, profileColorInk, profileColorSoft } from '../models';
import { presenceLabel } from '../core/presence';
import { possessive } from '../core/pronoun';
import { RealtimeService } from '../core/realtime.service';
import { FriendAvatar } from '../friend-avatar/friend-avatar';
import { FriendSend } from '../friend-send/friend-send';
import { PokeFrame } from './poke-frame';
import { FeedHelp } from '../friend-help/friend-help';
import { FriendContext } from './friend-context';

/**
 * The page of one friend: /friends/:id. The header stays (the friend, the padlock, the menu, the profile and the lock frame); what is under it changes with the
 * two icons in the header: the messages (the feed), or the safebox with this friend. Everything the header and the pages share is in `FriendContext`.
 */
@Component({
  selector: 'app-friend-page',
  imports: [FeedHelp, FriendSend, PokeFrame, KeyChangedBand, LockChainBand, LockedBand, FriendAvatar, RouterLink, RouterLinkActive, RouterOutlet, TranslocoDirective],
  providers: [provideTranslocoScope('friendPage'), FriendContext],
  templateUrl: './friend-page.html',
  // every page under the header has the look of the conversation: a light tint of the friend's colour, and my own colour for what is mine
  host: {
    class: 'sf-friend-page',
    '[class.sf-feed-tinted]': '!!feedBackground()',
    '[class.sf-friend-feed]': 'fixedScreen()',
    '[style.--sf-feed-bg]': 'feedBackground()',
    '[style.--sf-friend]': 'ctx.friendColor()',
    '[style.--sf-friend-ink]': 'ctx.friendInk()',
    '[style.--sf-my]': 'myColor()',
    '[style.--sf-my-ink]': 'myInk()',
  }, // the header sticks to the top of this block
})
export class FriendPage {
  protected readonly ctx = inject(FriendContext);
  private readonly realtime = inject(RealtimeService);
  private readonly myAvatar = inject(MyAvatarService);
  private readonly prefs = inject(UiPreferencesService);
  protected readonly feedBackground = computed(() => profileColorSoft(this.ctx.friend()?.color));
  protected readonly myColor = computed(() => profileColorHex(this.myAvatar.color()));
  protected readonly myInk = computed(() => profileColorInk(this.myAvatar.color()));
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** the feed is oldest first (newest at the bottom): the Send form is at the bottom too, otherwise under the header */
  protected readonly sendAtBottom = computed(() => this.onFeed() && !this.ctx.feed()?.sortDesc());
  private readonly bar = viewChild<ElementRef<HTMLElement>>('bar');
  private lastLive = this.realtime.latestMessage()?.seq ?? 0; // live messages before this page opened are not news

  protected readonly presenceLabel = presenceLabel;
  protected readonly moodIcon = moodIcon;
  protected readonly possessive = possessive;
  protected readonly moodLabel = moodLabel;

  /** the address now: the feed is `/friends/<id>`, anything longer (the safebox) is another page */
  private readonly url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map(() => this.router.url.split(/[?#]/)[0])), { initialValue: this.router.url.split(/[?#]/)[0] });
  /** the menu has no item for the page you are already on */
  protected readonly onSafebox = computed(() => this.url().startsWith(`/friends/${this.ctx.friendId}/safebox`));
  protected readonly onFeed = computed(() => this.url().replace(/\/$/, '') === `/friends/${this.ctx.friendId}`);
  /** the safebox list (not one item of it) */
  private readonly onBoxList = computed(() => this.url().replace(/\/$/, '') === `/friends/${this.ctx.friendId}/safebox`);
  /** the conversation and the safebox list are ONE fixed screen: header, bottom and menu stay, only the page between them scrolls (see `.sf-friend-feed`) */
  protected readonly fixedScreen = computed(() => this.onFeed() || this.onBoxList());
  protected readonly onSend = computed(() => this.url().startsWith(`/friends/${this.ctx.friendId}/send`));
  protected readonly onProfile = computed(() => this.url().startsWith(`/friends/${this.ctx.friendId}/profile`));
  protected readonly onRecovery = computed(() => this.url().startsWith(`/friends/${this.ctx.friendId}/recovery`));
  protected readonly onLock = computed(() => this.url().startsWith(`/friends/${this.ctx.friendId}/lock`));

  constructor() {
    void inject(ApiService).request('/health').catch(() => undefined); // wakes the server when a friend is opened: the first message is not slow
    // new messages from this friend come to this page (the feed, or the dot while the safebox is open), not to the Home list
    this.realtime.openFeed.set(this.ctx.friendId);
    if (this.prefs.get('feedIcons')) void this.myAvatar.load(); // my colour, for what is mine on every page under the header
    inject(DestroyRef).onDestroy(() => {
      if (this.realtime.openFeed() === this.ctx.friendId) this.realtime.openFeed.set(null);
    });

    // a message arrived while the safebox is open: a dot on the Messages icon until the feed is opened
    effect(() => {
      const onFeed = this.onFeed();
      const live = this.realtime.latestMessage();
      untracked(() => {
        if (onFeed) {
          this.ctx.messageDot.set(false);
          if (live) this.lastLive = live.seq;
        } else if (live && live.seq > this.lastLive) {
          this.lastLive = live.seq;
          if (live.connectionId === this.ctx.friendId) this.ctx.messageDot.set(true);
        }
      });
    });

    // another page of the friend (the safebox, the profile ...) opens at its top: the window keeps the place it had in the feed, which would leave the page scrolled down
    effect(() => {
      const onFeed = this.onFeed();
      untracked(() => {
        if (!onFeed) window.scrollTo({ top: 0 });
      });
    });

    // moving to another page of the friend closes the help (the Send form is independent of the pages: it stays as it is)
    effect(() => {
      this.url();
      untracked(() => {
        this.ctx.helpOpen.set(false);
      });
    });

    // the address /send (an old link) goes to the feed, where the Send form always is
    effect(() => {
      if (!this.onSend()) return;
      untracked(() => {
        void this.router.navigate(['/friends', this.ctx.friendId], { replaceUrl: true });
      });
    });

    // the conversation is ONE screen (header, feed, Send form, bottom menu) that never scrolls itself; only the feed does. On iPhone the on-screen keyboard
    // covers the page instead of shrinking it, so the screen is made as high as what is left (`visualViewport`) and kept at its top: the header never leaves
    effect((onCleanup) => {
      const view = window.visualViewport;
      if (!this.fixedScreen() || !view) return;
      const root = document.documentElement;
      root.classList.add('sf-locked'); // the page behind never scrolls (a class, not `:has`: older Safari)
      const fit = () => {
        if (view.scale > 1.01) return; // pinched in: the screen is left as it was
        root.style.setProperty('--sf-vv-top', `${view.offsetTop}px`);
        root.style.setProperty('--sf-vv-height', `${view.height}px`);
        root.classList.toggle('sf-keyboard', window.innerHeight - view.height > 150); // the keyboard is open: it covers the bottom menu
      };
      fit();
      view.addEventListener('resize', fit);
      view.addEventListener('scroll', fit);
      onCleanup(() => {
        view.removeEventListener('resize', fit);
        view.removeEventListener('scroll', fit);
        root.style.removeProperty('--sf-vv-top');
        root.style.removeProperty('--sf-vv-height');
        root.classList.remove('sf-keyboard', 'sf-locked');
      });
    });

    // the feed scrolls over the full height of the screen, behind the header and the Send form: its padding is exactly what they cover (they change height: a longer text in the field,
    // the help, a band), and a feed that was at its end stays at its end when that happens
    effect((onCleanup) => {
      if (!this.fixedScreen()) return;
      const host = this.host.nativeElement;
      const sizes = new ResizeObserver(() => measure());
      const measure = () => {
        const outlet = host.querySelector<HTMLElement>(':scope > router-outlet');
        const chat = outlet?.nextElementSibling as HTMLElement | null | undefined; // the page the router shows (the feed, the safebox list)
        if (!chat || !outlet) return;
        const send = host.querySelector<HTMLElement>(':scope > .sf-send-bottom');
        const top = outlet.offsetTop;
        const bottom = send ? host.clientHeight - send.offsetTop : parseFloat(getComputedStyle(host).paddingBottom) || 0;
        if (host.style.getPropertyValue('--sf-feed-top') === `${top}px` && host.style.getPropertyValue('--sf-feed-bottom') === `${bottom}px`) return;
        const atEnd = chat.scrollHeight - chat.scrollTop - chat.clientHeight < 40;
        host.style.setProperty('--sf-feed-top', `${top}px`);
        host.style.setProperty('--sf-feed-bottom', `${bottom}px`);
        if (atEnd) chat.scrollTop = chat.scrollHeight;
      };
      const watch = () => {
        sizes.disconnect();
        sizes.observe(host);
        for (const child of Array.from(host.children)) if (child !== host.querySelector(':scope > router-outlet')?.nextElementSibling) sizes.observe(child);
        measure();
      };
      const changes = new MutationObserver(watch);
      changes.observe(host, { childList: true });
      watch();
      onCleanup(() => {
        sizes.disconnect();
        changes.disconnect();
      });
    });

    // the header's height (it changes with the notch and the font size)
    effect((onCleanup) => {
      const header = this.bar()?.nativeElement;
      if (!header) return;
      const watch = new ResizeObserver(() => {
        this.ctx.barHeight.set(header.offsetHeight);
        document.documentElement.style.setProperty('--sf-bar-h', `${header.offsetHeight}px`); // pages under this header (the safebox tools) stick right under it
      });
      watch.observe(header);
      onCleanup(() => {
        watch.disconnect();
        document.documentElement.style.removeProperty('--sf-bar-h');
      });
    });
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: Event): void {
    const target = event.target as Element | null;
    if (this.ctx.moreOpen() && !target?.closest('.sf-more')) this.ctx.moreOpen.set(false);
    if (this.ctx.helpOpen() && !target?.closest('.sf-help, [aria-controls="feed-help"]')) this.ctx.helpOpen.set(false); // a click anywhere else closes the help
  }
}
