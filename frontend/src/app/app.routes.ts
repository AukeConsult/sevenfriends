import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';
import { Chat } from './chat/chat';
import { FriendPage } from './friend-page/friend-page';
import { Notifications } from './notifications/notifications';
import { NoticeView } from './notice-view/notice-view';

// Only what a person lands on (Home, a conversation) is loaded at startup; every other page is loaded when it is opened.
export const routes: Routes = [
  { path: '', component: Notifications, canActivate: [authGuard], title: 'Notifications – Seven Friends' },
  { path: 'n', component: NoticeView, canActivate: [authGuard], title: 'Notification – Seven Friends' }, // one new message, from a tapped notification: ?f=<friend>&m=<message>
  { path: 'friends', pathMatch: 'full', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'friends' }, title: 'Seven Friends' }, // into the Friends circle (Home when signed in); the old list address, so old links and notifications land on Home
  { path: 'share', loadComponent: () => import('./share/share').then((m) => m.Share), canActivate: [authGuard], title: 'Share – Seven Friends' },
  { path: 'share-in', loadComponent: () => import('./share-in/share-in').then((m) => m.ShareIn), canActivate: [authGuard], title: 'Share with a friend – Seven Friends' }, // something shared from another app (Android, iPhone, Windows share dialog) lands here
  { path: 'friends/sleeping', loadComponent: () => import('./sleeping/sleeping').then((m) => m.Sleeping), canActivate: [authGuard], title: 'Sleep list – Seven Friends' },
  { path: 'friends/join', loadComponent: () => import('./friend-join/friend-join').then((m) => m.FriendJoin), canActivate: [authGuard], title: 'Friend request – Seven Friends' },
  { path: 'friends/add', loadComponent: () => import('./add-friend/add-friend').then((m) => m.AddFriend), canActivate: [authGuard], title: 'Add a friend – Seven Friends' },
  { path: 'friends/add/invite', loadComponent: () => import('./invite-friend/invite-friend').then((m) => m.InviteFriend), canActivate: [authGuard], title: 'Invite – Seven Friends' },
  { path: 'friends/:id/image', loadComponent: () => import('./add-media/add-media').then((m) => m.AddMedia), data: { kind: 'image' }, canActivate: [authGuard], title: 'Send an image – Seven Friends' },
  { path: 'friends/:id/audio', loadComponent: () => import('./add-media/add-media').then((m) => m.AddMedia), data: { kind: 'audio' }, canActivate: [authGuard], title: 'Send a voice message – Seven Friends' },
  { path: 'friends/:id/video', loadComponent: () => import('./add-media/add-media').then((m) => m.AddMedia), data: { kind: 'video' }, canActivate: [authGuard], title: 'Send a video – Seven Friends' },
  // the page of one friend: the header stays, the messages or the safebox change under it
  {
    path: 'friends/:id',
    component: FriendPage,
    canActivate: [authGuard],
    children: [
      { path: '', component: Chat, title: 'Conversation – Seven Friends' },
      { path: 'profile', loadComponent: () => import('./friend-profile/friend-profile').then((m) => m.FriendProfile), title: 'Profile – Seven Friends' },
      { path: 'send', loadComponent: () => import('./friend-send/friend-send').then((m) => m.FriendSend), title: 'Send a message – Seven Friends' },
      { path: 'recovery', loadComponent: () => import('./friend-recovery/friend-recovery').then((m) => m.FriendRecovery), title: 'Recovery – Seven Friends' },
      { path: 'lock', loadComponent: () => import('./friend-lock/friend-lock').then((m) => m.FriendLock), title: 'Locking – Seven Friends' },
      { path: 'safebox/new/file', loadComponent: () => import('./safebox/safebox-upload/safebox-upload').then((m) => m.SafeboxUpload), title: 'New file – Seven Friends' },
      { path: 'safebox/new/:type', loadComponent: () => import('./safebox/safebox-object/safebox-object').then((m) => m.SafeboxObject), title: 'New – Seven Friends' },
      { path: 'safebox/object/:itemId/pictures', loadComponent: () => import('./safebox/safebox-album/safebox-album').then((m) => m.SafeboxAlbum), title: 'Album – Seven Friends' },
      { path: 'safebox/object/:itemId', loadComponent: () => import('./safebox/safebox-object/safebox-object').then((m) => m.SafeboxObject), title: 'Safebox – Seven Friends' },
      { path: 'safebox/note/:itemId', loadComponent: () => import('./safebox/safebox-note/safebox-note').then((m) => m.SafeboxNote), title: 'Note – Seven Friends' },
      { path: 'safebox/note', loadComponent: () => import('./safebox/safebox-note/safebox-note').then((m) => m.SafeboxNote), title: 'New note – Seven Friends' },
      { path: 'safebox/link/:itemId/new', loadComponent: () => import('./safebox/safebox-link-new/safebox-link-new').then((m) => m.SafeboxLinkNew), title: 'New linked item – Seven Friends' },
      { path: 'safebox/link/:itemId', loadComponent: () => import('./safebox/safebox-link/safebox-link').then((m) => m.SafeboxLink), title: 'Link – Seven Friends' },
      { path: 'safebox/:itemId', loadComponent: () => import('./safebox/safebox-view/safebox-view').then((m) => m.SafeboxView), title: 'Safebox – Seven Friends' },
      { path: 'safebox', loadComponent: () => import('./safebox/safebox').then((m) => m.Safebox), title: 'Safebox – Seven Friends' },
    ],
  },
  { path: 'media/:ownerId/:objectId', loadComponent: () => import('./media-viewer/media-viewer').then((m) => m.MediaViewer), canActivate: [authGuard], title: 'Image – Seven Friends' },
  { path: 'setup', loadComponent: () => import('./setup/setup').then((m) => m.Setup), canActivate: [authGuard], title: 'Set up – Seven Friends' },
  { path: 'pending', loadComponent: () => import('./pending/pending').then((m) => m.Pending), canActivate: [authGuard], title: 'Waiting – Seven Friends' },
  // the profile is the first tab of Settings; the earlier address leads there
  { path: 'profile', redirectTo: 'settings/profile', pathMatch: 'full' },
  { path: 'profile/picture', loadComponent: () => import('./profile-picture/profile-picture').then((m) => m.ProfilePicturePage), canActivate: [authGuard], title: 'Your picture – Seven Friends' },
  // Settings: ONE page with a tab for each part (the tab is the child route)
  {
    path: 'settings',
    loadComponent: () => import('./settings-shell/settings-shell').then((m) => m.SettingsShell),
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', loadComponent: () => import('./settings-home/settings-home').then((m) => m.SettingsHome), title: 'Settings – Seven Friends' }, // the front page: one row for each part
      { path: 'profile', loadComponent: () => import('./profile/profile').then((m) => m.Profile), title: 'Profile – Seven Friends' },
      { path: 'friends', loadComponent: () => import('./settings/settings').then((m) => m.Settings), data: { section: 'friends' }, title: 'Friends – Seven Friends' },
      { path: 'preferences', loadComponent: () => import('./settings/settings').then((m) => m.Settings), data: { section: 'preferences' }, title: 'Preferences – Seven Friends' },
      { path: 'sounds', redirectTo: 'notifications', pathMatch: 'full' },
      { path: 'sounds/:event', loadComponent: () => import('./sound-picker/sound-picker').then((m) => m.SoundPicker), title: 'Choose a sound – Seven Friends' },
      { path: 'notifications', loadComponent: () => import('./settings/settings').then((m) => m.Settings), data: { section: 'notifications' }, title: 'Notifications – Seven Friends' },
      { path: 'encryption', loadComponent: () => import('./encryption/encryption').then((m) => m.Encryption), data: { view: 'home' }, title: 'Privacy lock – Seven Friends' },
      { path: 'encryption/devices', loadComponent: () => import('./encryption/encryption').then((m) => m.Encryption), data: { view: 'devices' }, title: 'Privacy lock – Seven Friends' },
      { path: 'encryption/recover', loadComponent: () => import('./encryption/encryption').then((m) => m.Encryption), data: { view: 'recover' }, title: 'Privacy lock – Seven Friends' },
      { path: 'encryption/replace', loadComponent: () => import('./encryption/encryption').then((m) => m.Encryption), data: { view: 'replace' }, title: 'Privacy lock – Seven Friends' },
      { path: 'locking', loadComponent: () => import('./locking/locking').then((m) => m.Locking), title: 'Locking – Seven Friends' },
      { path: 'install', loadComponent: () => import('./install-app/install-app').then((m) => m.InstallApp), title: 'Install the app – Seven Friends' },
      { path: 'support', loadComponent: () => import('./support/support').then((m) => m.Support), title: 'Support – Seven Friends' },
      // the same three pages without the tabs, for someone who is not signed in (the sign-in page links to them)
  { path: 'privacy', loadComponent: () => import('./privacy/privacy').then((m) => m.Privacy), title: 'Your data and privacy – Seven Friends' },
      { path: 'terms', loadComponent: () => import('./terms/terms').then((m) => m.Terms), title: 'Terms of use – Seven Friends' },
      { path: 'about', loadComponent: () => import('./about/about').then((m) => m.About), title: 'About – Seven Friends' },
    ],
  },
  // the earlier address of the settings page (a saved link, a notification that was shown before)
  { path: 'sound-and-notifications', redirectTo: 'settings/sounds' },
  { path: 'sound-and-notifications/:event', redirectTo: 'settings/sounds/:event' },
  { path: 'privacy', loadComponent: () => import('./privacy/privacy').then((m) => m.Privacy), title: 'Your data and privacy – Seven Friends' },
  { path: 'terms', loadComponent: () => import('./terms/terms').then((m) => m.Terms), title: 'Terms of use – Seven Friends' },
  { path: 'about', loadComponent: () => import('./about/about').then((m) => m.About), title: 'About – Seven Friends' },
  { path: 'locking', loadComponent: () => import('./locking/locking').then((m) => m.Locking), title: 'Locking – Seven Friends' },
  // one install page for each kind of device (public: the welcome page links here)
  { path: 'install/android', loadComponent: () => import('./install-device/install-device').then((m) => m.InstallDevice), data: { device: 'android' }, title: 'Get the Android app – Seven Friends' },
  { path: 'install/iphone', loadComponent: () => import('./install-device/install-device').then((m) => m.InstallDevice), data: { device: 'iphone' }, title: 'Add to your home screen – Seven Friends' },
  { path: 'install/windows', loadComponent: () => import('./install-device/install-device').then((m) => m.InstallDevice), data: { device: 'windows' }, title: 'Install the app – Seven Friends' },
  { path: 'install-app', loadComponent: () => import('./install-app/install-app').then((m) => m.InstallApp), title: 'Install the app – Seven Friends' },
  { path: 'viewwelcome', loadComponent: () => import('./view-welcome/view-welcome').then((m) => m.ViewWelcome), title: 'Welcome pages – Seven Friends' },
  { path: 'family1', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'family', variant: 1 }, title: 'Seven Family' },
  { path: 'family2', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'family', variant: 2 }, title: 'Seven Family' },
  { path: 'family3', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'family', variant: 3 }, title: 'Seven Family' },
  { path: 'work1', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'work', variant: 1 }, title: 'Seven Work' },
  { path: 'work2', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'work', variant: 2 }, title: 'Seven Work' },
  { path: 'work3', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'work', variant: 3 }, title: 'Seven Work' },
  // the old addresses of the Buddies welcome pages
  { path: 'young1', redirectTo: 'buddy1' },
  { path: 'young2', redirectTo: 'buddy2' },
  { path: 'young3', redirectTo: 'buddy3' },
  { path: 'buddy1', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'buddies', variant: 1 }, title: 'Seven Buddies' },
  { path: 'buddy2', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'buddies', variant: 2 }, title: 'Seven Buddies' },
  { path: 'buddy3', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { circle: 'buddies', variant: 3 }, title: 'Seven Buddies' },
  { path: 'buddy', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'buddies' }, title: 'Seven Buddies' },
  { path: 'work', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'work' }, title: 'Seven Work' },
  { path: 'family', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'family' }, title: 'Seven Family' },
  { path: 'welcome/friends', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'friends', welcome: true }, title: 'Welcome – Seven Friends' },
  { path: 'welcome/buddy', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'buddies', welcome: true }, title: 'Seven Buddies' },
  { path: 'welcome/work', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'work', welcome: true }, title: 'Seven Work' },
  { path: 'welcome/family', loadComponent: () => import('./circle-entry/circle-entry').then((m) => m.CircleEntry), data: { circle: 'family', welcome: true }, title: 'Seven Family' },
  { path: 'friends1', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { variant: 1 }, title: 'Seven Friends' },
  { path: 'friends2', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { variant: 2 }, title: 'Seven Friends' },
  { path: 'friends3', loadComponent: () => import('./friends-welcome/friends-welcome').then((m) => m.FriendsWelcome), data: { variant: 3 }, title: 'Seven Friends' },
  { path: 'welcome/explain', loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome), data: { explain: true }, title: 'How does it work? – Seven Friends' },
  { path: 'welcome', loadComponent: () => import('./welcome/welcome').then((m) => m.Welcome), title: 'Welcome – Seven Friends' },
  { path: 'login', loadComponent: () => import('./login/login').then((m) => m.Login), canActivate: [guestGuard], title: 'Sign in – Seven Friends' },
  { path: 'login/email', loadComponent: () => import('./login-email/login-email').then((m) => m.LoginEmail), canActivate: [guestGuard], title: 'Email link – Seven Friends' },
  { path: 'auth/action', loadComponent: () => import('./auth-action/auth-action').then((m) => m.AuthAction), title: 'Confirming your email – Seven Friends' },
  { path: 'login/link', loadComponent: () => import('./login-link/login-link').then((m) => m.LoginLink), title: 'Signing in – Seven Friends' },
  { path: 'delete-account', loadComponent: () => import('./delete-account/delete-account').then((m) => m.DeleteAccount), canActivate: [authGuard], title: 'Delete my account – Seven Friends' },
  { path: '**', redirectTo: '' },
];
