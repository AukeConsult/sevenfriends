/**
 * The plain screen that is put over the page when the app is left, so that coming back never shows the old page before what is waiting is known
 * (core/waiting.service.ts). The Android app draws its own over the web view too when it sees this one (MainActivity.onStop). Taken away by `noticeShown`,
 * as the loading screen of a start is (`sf-boot`, index.html) when the app starts at the notification page.
 */
const ID = 'sf-cover';

const covered = (): boolean => document.getElementById(ID) !== null;

export function cover(): void {
  if (covered()) return;
  const screen = document.createElement('div');
  screen.id = ID;
  screen.className = 'sf-boot sf-cover'; // looks like the screen of a start (styles.scss)
  screen.innerHTML = '<div class="sf-boot-bar"><span class="sf-boot-logo">7</span></div>';
  document.body.appendChild(screen);
}

export function uncover(): void {
  document.getElementById(ID)?.remove();
  document.getElementById('sf-boot')?.remove();
}
