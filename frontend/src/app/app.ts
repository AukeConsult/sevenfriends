import { Component, Injector, computed, effect, inject, runInInjectionContext, untracked } from '@angular/core';
import { NavigationEnd, NavigationError, Router, RouterOutlet } from '@angular/router';
import { UiPreferencesService } from './core/ui-preferences';
import { BottomNav } from './bottom-nav/bottom-nav';
import { CircleSwitch } from './circle-switch/circle-switch';
import { OwnKeyPrompt } from './own-key-prompt/own-key-prompt';
import { InAppNotice } from './in-app-notice/in-app-notice';
import { PokeAlarmBand } from './poke-alarm/poke-alarm';
import { BrowserRuleService } from './core/browser-rule.service';
import { AndroidChannelsService } from './core/android-channels.service';
import { AppUpdateService } from './core/app-update.service';
import { AccountWatchService } from './core/account-watch.service';
import { KeysService } from './core/keys.service';
import { ActiveCircleService } from './core/active-circle.service';
import { AuthService } from './core/auth.service';
import { FriendLinkService } from './core/friend-link.service';
import { AutoInviteService } from './core/auto-invite.service';
import { InstallService } from './core/install.service';
import { LanguageService } from './core/language.service';
import { LookSyncService } from './core/look-sync.service';
import { PresenceService } from './core/presence.service';
import { RealtimeService } from './core/realtime.service';
import { NotificationsService } from './core/notifications.service';
import { StartupService } from './core/startup.service';
import { MEDIA_RETURN_KEY, MEDIA_RETURN_MS, listenLaunch, noticeShown, startedByNotice } from './core/launch';
import { WaitingService } from './core/waiting.service';

/** The pages that are shown again at the next start: the main pages and a conversation (not forms, pickers, sign-in). */
const REMEMBERED_PAGE = /^\/(friends(\/sleeping|\/(?!add$|join$)[^/]+)?|pending|settings\/(profile|preferences|sounds|notifications))?$/;

/**
 * The send-a-photo/video/voice pages: while the phone's camera app is in front, Android may close this app to free memory, and it starts
 * again at the start page. Within MEDIA_RETURN_MS the person is taken back to the page they were on (the picture itself is lost, but they
 * do not have to find the page again). Not kept longer: an old send page is not a place to start a new day.
 */
const MEDIA_PAGE = /^\/friends\/[^/]+\/(image|video|audio)$/;

function mediaReturn(url: string | null): string | null {
  try {
    if (url) {
      localStorage.setItem(MEDIA_RETURN_KEY, JSON.stringify({ url, at: Date.now() }));
      return null;
    }
    const saved = JSON.parse(localStorage.getItem(MEDIA_RETURN_KEY) ?? 'null') as { url?: string; at?: number } | null;
    localStorage.removeItem(MEDIA_RETURN_KEY);
    return saved?.url && MEDIA_PAGE.test(saved.url) && Date.now() - (saved.at ?? 0) < MEDIA_RETURN_MS ? saved.url : null;
  } catch {
    return null; // storage not available: nothing to go back to
  }
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, BottomNav, CircleSwitch, OwnKeyPrompt, InAppNotice, PokeAlarmBand],
  templateUrl: './app.html'
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly prefs = inject(UiPreferencesService);
  private readonly friendLink = inject(FriendLinkService);
  private readonly injector = inject(Injector);
  /** what runs in the background waits while a tapped notification is fetched (see StartupService) */
  protected readonly startup = inject(StartupService);
  private readonly browserRule = inject(BrowserRuleService);
  /** this is not the browser that is right for the device and nobody is signed in: the app shows only the page that says which browser to use (see InAppNotice) */
  protected readonly wrongBrowser = computed(() => this.browserRule.blocking() && !this.auth.user());
  protected readonly active = inject(ActiveCircleService);

  private backgroundStarted = false;

  /** The services that work in the background: made once, when `StartupService` says so. */
  private startBackground(): void {
    if (this.backgroundStarted) return;
    this.backgroundStarted = true;
    runInInjectionContext(this.injector, () => {
      inject(RealtimeService); // starts listening for live updates (friend requests, messages) once somebody is signed in
      inject(LookSyncService); // the theme and the text size are kept on the account, so every device shows them
      // (KeysService looks at the key of this device when somebody signs in, and keeps its name (kind and device) up to date)
      const keys = inject(KeysService);
      inject(PresenceService); // tells the system when the person is active, away or offline (the dot on their friends)
      inject(AndroidChannelsService); // Android's notification channels follow the sounds chosen here
      inject(AccountWatchService); // finds out when an account this device holds was deleted elsewhere, and wipes it from this device
      inject(AppUpdateService); // a new version of the web app is loaded when the app comes to the front, and at least once an hour
      const autoInvite = inject(AutoInviteService);
      const notifications = inject(NotificationsService);
      inject(WaitingService).watch(); // back in the app: what waits comes first

      // the keys became ready while a friend link waits: it is answered now
      effect(() => {
        if (!keys.inviteReady() || !this.auth.user() || !this.friendLink.pending()) return;
        untracked(() => autoInvite.answer(this.router.url.split('?')[0].split('#')[0], this.toJoinPage));
      });

      // Home is read now, whatever page is shown, so it is there when the person goes to it
      void this.auth.ready.then(() => {
        if (this.auth.user()) void notifications.openHome();
      });
    });
  }

  private readonly toJoinPage = () => void this.router.navigateByUrl('/friends/join', { replaceUrl: true });

  constructor() {
    this.active.watchHistory(); // the back button never opens a page of another circle
    inject(LanguageService); // the texts follow the language of the account (or the country, or the browser)
    inject(InstallService); // catches the browser's install offer early (it can arrive soon after the page opens)

    // everything that runs in the background starts at once, except after a tap on a notification: then when the notification is on the screen
    if (this.startup.released()) this.startBackground();
    else {
      const wait = effect(() => {
        if (!this.startup.released()) return;
        untracked(() => this.startBackground());
        wait.destroy();
      });
    }

    // the Android app: a tapped notification changes page here (nothing is loaded again)
    listenLaunch((path) => {
      if (this.startup.released()) {
        this.injector.get(WaitingService).tapped();
      }
      // already on that page, or a page that is not the notification page (nothing there takes the cover away): it is shown
      void this.router.navigateByUrl(path).then((done) => { if (done === null || !path.startsWith('/n?')) noticeShown(); });
    });

    setTimeout(() => document.getElementById('sf-boot')?.remove(), 10_000); // a list that never comes: the loading screen does not stay for ever

    // The page that was open last is remembered (UiPreferences.lastPage) and shown again when the app is opened at its start page.
    let first = true;
    this.router.events.subscribe((event) => {
      // the first page is here. The notification page takes the loading screen away itself, when its list is there (noticeShown): one change, not two
      if (event instanceof NavigationError || (event instanceof NavigationEnd && !event.urlAfterRedirects.startsWith('/n?'))) document.getElementById('sf-boot')?.remove();
      if (!(event instanceof NavigationEnd)) return;
      const url = event.urlAfterRedirects.split('?')[0].split('#')[0];
      if (/^\/(login|welcome)/.test(url)) noticeShown(); // signed out: nothing of the notification can be shown
      if (url === '/n') return; // the page of a notification: nothing else yet, and it is not remembered
      this.startup.release();
      // somebody opened a friend link and is signed in with their keys ready: answer it first (signed out, the login page shows what it is about; until the keys are
      // ready the link waits, see AutoInviteService)
      if (this.injector.get(AutoInviteService).answer(url, this.toJoinPage)) return;
      const opening = first && !startedByNotice(); // after a tapped notification, the notification decides the page
      first = false;
      if (opening) {
        const back = url === '/' ? mediaReturn(null) : null;
        if (back) {
          void this.router.navigateByUrl(back, { replaceUrl: true });
          return;
        }
        const last = this.prefs.get('lastPage');
        if (url === '/' && last && last !== '/') {
          void this.router.navigateByUrl(last, { replaceUrl: true });
          return;
        }
      }
      if (MEDIA_PAGE.test(url)) mediaReturn(url);
      else {
        try { localStorage.removeItem(MEDIA_RETURN_KEY); } catch { /* storage not available */ }
        if (REMEMBERED_PAGE.test(url)) this.prefs.set('lastPage', url);
      }
    });
    // signed out: the next person starts at the start page
    let wasSignedIn = false;
    effect(() => {
      const signedIn = Boolean(this.auth.user());
      untracked(() => {
        if (wasSignedIn && !signedIn) {
          this.prefs.set('lastPage', null);
          this.prefs.set('setup', 'new'); // the next person is offered the setup
        }
        wasSignedIn = signedIn;
      });
    });
  }
}
