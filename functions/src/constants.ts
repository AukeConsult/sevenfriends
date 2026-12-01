import { CIRCLE_TYPES, CircleType } from "./models";

export const USER_ACCOUNT_COLLECTION = "user-account";

/**
 * The early-adopter window. While it is true, EVERY account counts as an early adopter: one that has no mark yet is shown with the medal at once (a friend who has
 * not signed in since the change too), and is marked for good at its next sync. Before this is set to false, mark the accounts that do not have it yet (the mark
 * is written at sync only), or they lose the medal at the moment the window closes: after that no account is marked.
 */
export const EARLY_ADOPTER_OPEN = true;
/** user-account/{uid}/friend-circle/{circleId}  – one document per circle */
export const FRIEND_CIRCLE_COLLECTION = "friend-circle";
/** user-account/{uid}/friend-circle/{circleId}/friends/{friendId} */
export const FRIENDS_SUBCOLLECTION = "friends";

export const MAX_FRIENDS = 7; // per circle
/** A signed-in app reports every minute; after this long without a report the person counts as offline. */
export const PRESENCE_STALE_MS = 150_000;

export const DEFAULT_CIRCLE_TYPE: CircleType = "friends";
export const DEFAULT_CIRCLE_ID = "default";
/** The circle a stored entry or message belongs to: the one it names, and `default` for what was stored before circles were written down. */
/** The kind of circle an id is: the first circle (`default`) is `friends`, every other id is its type. */
export const circleTypeOf = (id: string): string => (id === DEFAULT_CIRCLE_ID ? "friends" : id);

export const circleIdOf = (data: { circleId?: unknown } | undefined | null): string => (typeof data?.circleId === "string" && data.circleId ? data.circleId : DEFAULT_CIRCLE_ID);
export const DEFAULT_CIRCLE_NAME = "My friends";
/** The id of the circle of a type: `default` for friends (the first circle, made for everybody), the type itself for the others (so there is one of each). */
export const circleIdForType = (type: CircleType): string => (type === DEFAULT_CIRCLE_TYPE ? DEFAULT_CIRCLE_ID : type);
export const CIRCLE_NAMES: Record<CircleType, string> = { friends: DEFAULT_CIRCLE_NAME, buddies: "My buddies", work: "My work contacts", family: "My family" };
export const isCircleType = (value: unknown): value is CircleType => CIRCLE_TYPES.includes(value as CircleType);

/** user-account/{uid}/friend-request/{friendId} – incoming requests for that user */
export const FRIEND_REQUEST_COLLECTION = "friend-request";

/**
 * user-account/{uid}/notice/{event id}: a notification that is waiting and is not a message (a request, an answer, a removal, a reminder ...). Saved where its
 * push is sent (push.ts, `keep`), shown by the notification page (notices.ts).
 */
export const NOTICE_COLLECTION = "notice";

/** user-account/{uid}/messages/{messageId} – incoming messages for that user */
export const MESSAGE_COLLECTION = "messages";

/**
 * user-account/{uid}/incoming-signal/{connectionId}: a "ping" that somebody added this person as a
 * friend. It tells the person's frontend to run the ordinary search (the check). It holds no details.
 */
export const INCOMING_SIGNAL_COLLECTION = "incoming-signal";

export const MAX_GROUP_DESCRIPTION = 300;
export const MAX_NAME_LENGTH = 100; // display name

/** The moods (mood1.svg ... mood4.svg) and the short mood message a person can stick to their profile. */
export const MOOD_COUNT = 4;
export const MAX_MOOD_MESSAGE = 60;

/** The message a person can add to a friend request. */
export const MAX_REQUEST_MESSAGE = 500;

/**
 * Invitations to people without an account go by EMAIL only (there is no SMS provider: text messages are only used for
 * login codes, which Firebase sends itself). The backend writes `mail/{id}` in the format of the Firebase "Trigger Email"
 * extension ({ to, message: { subject, text } }), which sends it. It carries `fromUid`, so it is erased with the sender.
 */
export const MAIL_COLLECTION = "mail";
export const MAX_INVITES_PER_DAY = 20;

/**
 * user-account/{uid}/push-device/{id}: one document per phone / browser that wants push notifications
 * ({ token, createdAt, updatedAt }). The id is a hash of the token. Erased with the account.
 */
export const PUSH_DEVICE_COLLECTION = "push-device";

/**
 * user-account/{uid}/profile-picture/current: the picture the person uploaded ({ image: a data URL, updatedAt }). It is
 * kept in its own document so the (many) reads of the account document do not carry the image. Erased with the account.
 */
export const PROFILE_PICTURE_COLLECTION = "profile-picture";
export const PROFILE_PICTURE_DOC = "current";
/** The biggest picture kept (the app sends about 256 x 256 pixels, a JPEG of 15-50 KB). */
export const MAX_PICTURE_BYTES = 70 * 1024;

/**
 * The media cache: every uploaded file (message images, video, audio, profile pictures, icons) lives in Google Storage as
 * sf-cache/<userid>/<objectid> (the folder of the person who uploaded it). Only the backend reads and writes it
 * (the bucket is closed to clients, see storage.rules); the app gets files from /api/sf-cache/<userid>/<objectid>.
 */
export const CACHE_ROOT = "sf-cache";

/**
 * The safebox: files only two friends share. The files are stored in the media cache under the owner name `box-<connectionId>`
 * (the shared id of the friendship), the list of them in `safebox/{connectionId}/items/{objectId}`. Both go when the friendship ends.
 */
/** users/{uid}/keys/{keyId}: the public keys of a person's devices; users/{uid}/key-backup/current: the scrambled backup of the private key (docs/design/safebox-encryption.md) */
export const KEY_COLLECTION = "keys";
export const KEY_LIST_COLLECTION = "key-list";
export const KEY_BACKUP_COLLECTION = "key-backup";
/** the backup made before there was one per key: kept for people who have it, no longer written */
export const KEY_BACKUP_DOC = "current";
/** recovery-request/{connectionId}: a person with a new key asks their friend to unlock the old messages and files for it (docs/design/message-encryption.md, "Recovery") */
export const RECOVERY_COLLECTION = "recovery-request";
export const SAFEBOX_COLLECTION = "safebox";
export const GROUP_COLLECTION = "friend-group"; // a group: { name, createdBy, members: { uid: circleId } }; each member has a friend entry with the id of the group
export const MAX_GROUP_MEMBERS = 7; // the same as the seven of a circle: a group is as big as the people you keep close
export const SAFEBOX_ITEMS = "items";
/** safebox-reminders/{connectionId}_{itemId}: a reminder that waits to be pushed (the moment, who gets it); the document goes when it was sent, or the item goes */
export const SAFEBOX_REMINDERS = "safebox-reminders";
/** own-recovery-reminders/{uid}_{keyId}: { uid, keyId, at }: one more push for a device that still waits for approval, 24 hours after its request; the document goes when it was looked at */
export const OWN_REQUEST_REMINDERS = "own-recovery-reminders";
export const SAFEBOX_MAX_BYTES = 200 * 1024 * 1024;
export const SAFEBOX_MAX_ITEMS = 500;
/** The owner name of a safebox in the media cache: `box-<connectionId>` (the app reads its files through `/api/sf-cache/box-<id>/<itemId>` like any media file). */
export const BOX_PREFIX = "box-";
export const boxOwner = (connectionId: string) => `${BOX_PREFIX}${connectionId}`;
/** One upload in a single request: Cloud Functions accepts at most 32 MB. Anything bigger is sent in pieces. */
export const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
/** The biggest piece of a chunked upload, and the most pieces (Google Storage joins at most 32 files in one go). */
export const CHUNK_BYTES = 8 * 1024 * 1024;
export const MAX_CHUNKS = 32;

/** user-account/{uid}/donation/{paymentIntentId}: one donation (Stripe payment) of this person: amount, currency, status, when */
export const DONATION_COLLECTION = "donation";
