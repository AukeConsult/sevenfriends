import { Injectable, signal } from '@angular/core';
import { startedByNotice } from './launch';

/** A start from a notification that never shows it (no network): the rest of the app starts anyway after this long. */
const LATEST_MS = 8000;

/**
 * What the app starts in the background (live updates, presence, the check for a new version ...) waits while a notification is being fetched, so it is not
 * slowed down. Any other start is released at once. `App` starts the rest when `released` turns true.
 */
@Injectable({ providedIn: 'root' })
export class StartupService {
  private readonly open = signal(!startedByNotice());
  readonly released = this.open.asReadonly();
  private finish: () => void = () => undefined;
  /** resolves when released: for one call that waits */
  readonly done = new Promise<void>((resolve) => (this.finish = resolve));

  constructor() {
    if (this.open()) this.finish();
    else setTimeout(() => this.release(), LATEST_MS);
  }

  release(): void {
    this.open.set(true);
    this.finish();
  }
}
