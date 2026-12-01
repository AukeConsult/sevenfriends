import { Router } from "express";
import { DecodedIdToken } from "firebase-admin/auth";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { asyncHandler, requireAuth } from "./auth";
import { activeCircleOf } from "./circle-profile";
import { FRIENDS_SUBCOLLECTION, circleIdOf } from "./constants";
import { SHOWN_FIELDS, toChatMessage } from "./conversation";
import { WaitingList, WaitingMessage, WaitingNotice } from "./models";
import { messageCol, noticeCol, ownRequestCol, recoveryDoc } from "./paths";

/**
 * What is waiting for me, the ONE slim call of the notification page (`/n` in the app; docs/guide/connections.md, "Waiting notifications").
 * - Messages (a poke is one) are my unread messages: they stay until the conversation is read. A friend on my sleep list is silent, so theirs are left out.
 * - Everything else is a record saved where its push is sent (`keep` in push.ts), also when that push is switched off. One that asks something of me
 *   (`ask`: a request) stays until it is answered; the others until they have been shown (`POST /notices/seen`).
 * ONE circle in detail (the one the app is in); of every other circle only HOW MANY, never who or what.
 */
export const noticesRouter = Router();
noticesRouter.use(requireAuth);

/** More waiting messages than this are not listed (they are on Home). */
const MAX_MESSAGES = 50;

const uidOf = (res: { locals: Record<string, unknown> }) => (res.locals.token as DecodedIdToken).uid;

type Entry = { asleep?: boolean; kind?: string; name?: string; status?: string; linkedUid?: string | null };

/** Is the question of an `ask` record still open? (Answering, taking back or merging a request leaves its record behind: it is found out here.) */
async function stillAsked(uid: string, id: string, data: FirebaseFirestore.DocumentData, entries: Map<string, Entry>): Promise<boolean> {
  if (id.startsWith("own-recovery-")) return (await ownRequestCol(uid).doc(id.slice("own-recovery-".length)).get()).data()?.status === "asked";
  if (id.startsWith("recovery-")) {
    const status = (await recoveryDoc(data.connectionId as string).get()).data()?.status as string | undefined;
    return status !== undefined && status !== "declined" && status !== "done";
  }
  // a friend request: answered once I have that person as a confirmed friend in that circle
  const circle = `${circleIdOf(data)}/`;
  return !data.from || ![...entries].some(([key, e]) => key.startsWith(circle) && e.status === "confirmed" && e.linkedUid === data.from);
}

noticesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const uid = uidOf(res);
    const circleId = activeCircleOf(req);
    const [unread, records, friends] = await Promise.all([
      messageCol(uid).where("read", "==", false).select(...SHOWN_FIELDS, "connectionId", "circleId", "poke").get(),
      noticeCol(uid).get(),
      getFirestore().collectionGroup(FRIENDS_SUBCOLLECTION).where("ownerUid", "==", uid).select("asleep", "kind", "name", "status", "linkedUid").get(),
    ]);
    // my friend entries of all circles, by circle and connection
    const entries = new Map<string, Entry>(friends.docs.map((d) => [`${d.ref.path.split("/")[3]}/${d.id}`, d.data() as Entry]));
    const others = new Map<string, number>();
    const elsewhere = (circle: string) => others.set(circle, (others.get(circle) ?? 0) + 1);

    const messages: WaitingMessage[] = [];
    for (const doc of unread.docs) {
      const data = doc.data();
      const circle = circleIdOf(data);
      const entry = entries.get(`${circle}/${data.connectionId}`);
      if (!entry || entry.asleep) continue; // the friendship is gone, or the friend is on my sleep list
      if (circle !== circleId) {
        elsewhere(circle);
        continue;
      }
      const group = entry.kind === "group";
      messages.push({
        friendId: data.connectionId as string,
        name: (group ? entry.name : (data.fromName as string | undefined)) ?? "Someone",
        ...(data.poke === true ? { poke: true } : {}),
        message: toChatMessage(doc.id, data, uid, group),
      });
    }
    messages.sort((a, b) => (b.message.time ?? "").localeCompare(a.message.time ?? ""));

    const notices: WaitingNotice[] = [];
    for (const doc of records.docs) {
      const data = doc.data();
      if (data.ask === true && !(await stillAsked(uid, doc.id, data, entries))) {
        await doc.ref.delete();
        continue;
      }
      // a record of no circle (my own devices) belongs to whichever circle I am in
      const circle = (data.circleId as string | null) ?? circleId;
      if (circle !== circleId) {
        elsewhere(circle);
        continue;
      }
      notices.push({ id: doc.id, title: data.title as string, url: data.url as string, ask: data.ask === true, time: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : null });
    }
    notices.sort((a, b) => (b.time ?? "").localeCompare(a.time ?? ""));

    const list: WaitingList = { messages: messages.slice(0, MAX_MESSAGES), notices, others: [...others].map(([circle, count]) => ({ circleId: circle, count })) };
    res.json(list);
  }),
);

/** `{ ids }`: these have been shown on the page, so the ones that ask nothing of me are done with. */
noticesRouter.post(
  "/seen",
  asyncHandler(async (req, res) => {
    const uid = uidOf(res);
    const ids: unknown[] = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 100) : [];
    await Promise.all(
      ids
        .filter((id): id is string => typeof id === "string" && id.length > 0 && !id.includes("/"))
        .map(async (id) => {
          const ref = noticeCol(uid).doc(id);
          const data = (await ref.get()).data();
          if (data && data.ask !== true) await ref.delete();
        }),
    );
    res.json({ ok: true });
  }),
);
