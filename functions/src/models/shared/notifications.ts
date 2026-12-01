import { Circle } from "./circle";
import { Friend, FriendRequest } from "./friend";
import { MyKeys } from "./keys";
import { ChatMessage, Message } from "./message";
import { ProfileDetails } from "./profile";

/** What the Home check returns: invitations that reached me and my unread messages. */
export interface CheckResult {
  requests: FriendRequest[];
  messages: Message[];
}

/**
 * What Home shows after the check (`POST /home/circle`): the app calls `POST /notifications/check` first, so requests and messages are on the screen at once,
 * and then this for the rest.
 */
export type HomeCircleResult = Omit<HomeResult, keyof CheckResult>;

/** Everything Home shows, in ONE answer (`POST /home`), so the page is complete when it first draws and does not change while it loads. */
export interface HomeResult extends CheckResult {
  /** the circle the app is in (made when it did not exist yet) */
  circle: Circle;
  /** the friends of that circle, as the Friends page lists them */
  friends: Friend[];
  /** my own details (Home warns when none of my email or phone is verified) */
  profile: ProfileDetails;
  /** my published device keys and backups, as `GET /keys` answers (Home warns when the privacy lock is off) */
  keys: MyKeys;
}

/** An unread message that waits on the notification page (`GET /notices`). */
export interface WaitingMessage {
  friendId: string;
  /** the friend's name; for a group the group's (`message.fromName` says who wrote) */
  name: string;
  /** it reached me as a poke */
  poke?: boolean;
  message: ChatMessage;
}

/** A waiting notification that is not a message (a request, an answer, a removal, a reminder ...). */
export interface WaitingNotice {
  /** the id of the event, the same as its push has */
  id: string;
  title: string;
  /** the page it is about */
  url: string;
  time: string | null;
  /** it asks something of me and stays until answered; the others are done with once shown */
  ask: boolean;
}

/** Everything that waits for me: the circle the app is in, in detail; of the other circles only how many. */
export interface WaitingList {
  messages: WaitingMessage[];
  notices: WaitingNotice[];
  others: { circleId: string; count: number }[];
}
