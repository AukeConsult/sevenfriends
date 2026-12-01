import { ActiveCircleService } from './active-circle.service';
import { Injectable, inject } from '@angular/core';
import { ChatMessage, Conversation, SingleMessage, MessageDeleteCriteria, MessageDeleteResult, MessageEncMedia, MessageLink, NewMedia, ReactionId } from '../models';
import { ApiError, ApiService } from './api.service';
import { FriendsService } from './friends.service';
import { ChatItem, MessageLockService, SealedText, TextStamp, newMessageId } from './message-lock.service';
import { MessagesService } from './messages.service';

/** The message feed of one connection (the friend id is the connection id). */
@Injectable({ providedIn: 'root' })
export class ChatService {
  private readonly active = inject(ActiveCircleService);
  private readonly api = inject(ApiService);
  private readonly friends = inject(FriendsService);
  private readonly unread = inject(MessagesService);
  private readonly lock = inject(MessageLockService);

  private base(friendId: string): string {
    // the circle is known once the friend list has been loaded; the default circle otherwise
    return `/circles/${this.friends.circle()?.id ?? this.active.id}/friends/${friendId}/messages`;
  }

  /** The feed; a message that was sent locked comes with its real text when this device can open it (see ChatItem). */
  async load(friendId: string): Promise<Omit<Conversation, 'messages'> & { messages: ChatItem[] }> {
    const conversation = await this.api.request<Conversation>(this.base(friendId));
    return { ...conversation, messages: await this.lock.openAll(friendId, conversation.messages) };
  }

  /** ONE message (the page of a notification), opened on this device like the ones of the feed. */
  async one(friendId: string, messageId: string): Promise<Omit<SingleMessage, 'message'> & { message: ChatItem }> {
    const res = await this.api.request<SingleMessage>(`${this.base(friendId)}/${encodeURIComponent(messageId)}`);
    return { friend: res.friend, message: await this.lock.open(friendId, res.message) };
  }

  /**
   * Sends a text or a change of one: locked on this device when both of us have a key and locking is on (the server then never sees the text), plain otherwise.
   * If a key was added or retired while it was being locked the server says so (409) and it is locked again with the new list of keys, once.
   */
  private async lockedRequest(friendId: string, text: string, force: boolean, stamp: TextStamp, send: (body: { text: string; enc?: SealedText['enc'] }) => Promise<ChatMessage>): Promise<ChatItem> {
    for (let attempt = 0; ; attempt++) {
      const sealed = await this.lock.seal(friendId, text, stamp, force, attempt > 0); // the second try (after a 409: the keys changed) reads them again
      try {
        return await this.lock.open(friendId, await send(sealed ?? { text }));
      } catch (err) {
        if (!(sealed && attempt === 0 && err instanceof ApiError && err.status === 409)) throw err;
      }
    }
  }

  /** Sends a text message, locked on this device when both of us have a key and locking is on, plain otherwise. */
  send(friendId: string, text: string, poke = false, notice = false): Promise<ChatItem> {
    const stamp = { id: newMessageId(), version: 1 }; // the same id for every try: a try that reached the server is not sent twice (409)
    return this.lockedRequest(friendId, text, false, stamp, (body) => this.api.request<ChatMessage>(this.base(friendId), { method: 'POST', body: JSON.stringify({ ...body, id: stamp.id, ...(poke ? { poke } : {}), ...(notice ? { notice } : {}) }) }));
  }

  /**
   * Sends a message with a file that was uploaded (the text is its caption, and may be empty). A file that was uploaded locked (`locked`) goes with its caption
   * locked by the same message key, and the copies of the key are made now for the keys in use now (once more if they changed meanwhile); a plain file goes with a plain caption.
   */
  async sendMedia(friendId: string, text: string, media: NewMedia, locked?: { key: CryptoKey; media: MessageEncMedia }): Promise<ChatItem> {
    const post = (body: object) => this.api.request<ChatMessage>(this.base(friendId), { method: 'POST', body: JSON.stringify({ ...body, media }) });
    if (!locked) return this.lock.open(friendId, await post({ text }));
    const stamp = { id: media.objectId, version: 1 }; // a message with a file has the id of the file
    for (let attempt = 0; ; attempt++) {
      const sealed = await this.lock.sealWith(friendId, locked.key, text, locked.media, stamp);
      try {
        return await this.lock.open(friendId, await post(sealed));
      } catch (err) {
        if (!(attempt === 0 && err instanceof ApiError && err.status === 409)) throw err;
      }
    }
  }

  /**
   * Changes the text of my message. A message that is locked stays locked with the SAME key it has: the new text is locked with it again (a new iv)
   * and only the text and the iv are sent, so the copies of the key do not change. A plain message is changed as it is sent: locked if both of us have a key.
   */
  async edit(friendId: string, messageId: string, text: string, existing?: ChatItem): Promise<ChatItem> {
    const url = `${this.base(friendId)}/${messageId}`;
    if (existing?.enc) {
      const again = await this.lock.reseal(friendId, existing, text);
      return this.lock.open(friendId, await this.api.request<ChatMessage>(url, { method: 'PUT', body: JSON.stringify(again) }));
    }
    const stamp = { id: messageId, version: (existing?.version ?? 1) + 1 };
    return this.lockedRequest(friendId, text, false, stamp, (body) => this.api.request<ChatMessage>(url, { method: 'PUT', body: JSON.stringify({ ...body, version: stamp.version }) }));
  }

  /** Hides / shows a picture or video in my feed (kept on my copy of the message, so every device of mine shows it the same). */
  async setHidden(friendId: string, messageId: string, hidden: boolean): Promise<void> {
    await this.api.request<unknown>(`${this.base(friendId)}/${messageId}/hidden`, { method: 'PUT', body: JSON.stringify({ hidden }) });
  }

  /** Sets my reaction to a message (null = take it back); it is kept on every copy of the message, so both people see it. */
  async setReaction(friendId: string, messageId: string, reaction: ReactionId | null): Promise<void> {
    await this.api.request<unknown>(`${this.base(friendId)}/${messageId}/reaction`, { method: 'PUT', body: JSON.stringify({ reaction }) });
  }

  /** The link of a text and whether its page can be shown in a frame (the same check the server makes when the message is sent). */
  async previewLink(text: string): Promise<MessageLink | null> {
    const { link } = await this.api.request<{ link: MessageLink | null }>('/link-preview', { method: 'POST', body: JSON.stringify({ text }) });
    return link;
  }

  remove(friendId: string, messageId: string): Promise<void> {
    return this.api.request<void>(`${this.base(friendId)}/${messageId}`, { method: 'DELETE' });
  }

  /** Takes a message out of MY feed only (whoever sent it): the other people keep their copies. */
  removeMine(friendId: string, messageId: string): Promise<void> {
    return this.api.request<void>(`${this.base(friendId)}/${messageId}/mine`, { method: 'DELETE' });
  }

  /** Deletes (or, with `dryRun`, only counts) several of my messages at once. */
  deleteMatching(friendId: string, criteria: MessageDeleteCriteria): Promise<MessageDeleteResult> {
    return this.api.request<MessageDeleteResult>(`${this.base(friendId)}/delete`, { method: 'POST', body: JSON.stringify(criteria) });
  }

  /** Opening the feed marks the other person's messages as read. */
  async markRead(friendId: string): Promise<{ ok: boolean; marked: number }> {
    const result = await this.api.request<{ ok: boolean; marked: number }>(`${this.base(friendId)}/read`, { method: 'POST' });
    this.unread.removeConnection(friendId); // they are read: off the Home list
    return result;
  }
}
