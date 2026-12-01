import type { ChatItem } from '../core/message-lock.service';
import { Friend, WaitingMessage, WaitingNotice } from './shared';

// Small types that belong to one page / form.

/** One of the 7 seats on the Friends page: taken by a friend, or empty. */
export interface FriendSlot {
  position: number;
  friend: Friend | null;
}


/** The profile form: name, phone, country and language (autosaved). */
export type ProfileDraft = { name: string; phone: string; country: string; language: string; pronoun: string; visibility: string };

/** Where the autosave of the profile page is: nothing yet / changed / being saved / saved / failed. */
export type SaveState = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

/** A message that arrived live (the Chat page shows it at once when it is for its feed). */
export interface LiveMessage {
  connectionId: string;
  messageId: string;
  /** counts up, so the Chat page can tell a new message from one it has already seen */
  seq: number;
}

/** The message shown after Confirm / Reject on Home. */
export interface Notice {
  kind: 'success' | 'warning';
  text: string;
  /** fades out and goes by itself after a few seconds (a note that only confirms what the person just did) */
  fade?: boolean;
}

/** The phone page has two steps: write the number, then the code from the SMS. */
export type PhoneStep = 'number' | 'code';

/** The login form either signs in or creates an account. */
export type AuthMode = 'signin' | 'signup';

/** A file chosen on the upload page of the safebox, and how it is going. */
export interface ChosenFile {
  file: File;
  state: 'waiting' | 'sending' | 'done' | 'failed';
  error?: string;
}

/** One card of the notification page: a message (`item` = it as shown, null while a locked one is being opened) or another notice. */
export interface WaitingEntry {
  /** the id of the event, the same as its push has */
  id: string;
  time: string | null;
  message?: WaitingMessage;
  item?: ChatItem | null;
  notice?: WaitingNotice;
}
