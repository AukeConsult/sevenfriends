import { getFirestore } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it } from "vitest";
import { MAX_FRIENDS } from "../src/constants";
import { User, assertConsistent, connect, contactOf, fillCircle, seedPool, server } from "./helpers";

/** What waits on the notification page (`GET /notices`; docs/guide/connections.md, "Waiting notifications"). */
let pool: User[];
let u: (n: number) => User;

beforeEach(async () => {
  pool = await seedPool();
  u = (n) => pool[n];
});

const waiting = async (who: User, circle = "default") => (await who.raw("get", "/notices").set("X-Circle", circle).expect(200)).body;
const ids = async (who: User) => (await waiting(who)).notices.map((n: { id: string }) => n.id);
/** every stored record of everybody */
const records = async () => (await getFirestore().collectionGroup("notice").get()).docs.map((d) => ({ owner: d.ref.path.split("/")[1], id: d.id, ...d.data() }) as { owner: string; id: string; from: string | null; connectionId: string | null; title: string });
const seen = (who: User, list: string[]) => who.raw("post", "/notices/seen", { ids: list }).expect(200);

describe("friend requests", () => {
  it("wait at once for the one who is asked, before their app has looked for them, until they answer", async () => {
    const entry = await u(0).add(u(1).p);
    const list = await waiting(u(1));
    expect(list.notices).toHaveLength(1);
    expect(list.notices[0]).toMatchObject({ id: `request-${entry.id}`, ask: true, url: "/" });
    expect(list.notices[0].title).toContain(u(0).p.name);
    expect(list.messages).toEqual([]);

    await seen(u(1), [`request-${entry.id}`]); // having seen it does not answer it
    expect(await ids(u(1))).toEqual([`request-${entry.id}`]);

    await u(1).check();
    await u(1).confirm(entry.id).expect(200);
    expect(await ids(u(1))).toEqual([]);
  });

  it("are saved also when the person has switched that notification off", async () => {
    await u(1).raw("put", "/preferences/notices", { message: false, request: false, answer: false, removed: false, hideText: true }).expect(200);
    const entry = await u(0).add(u(1).p);
    expect(await ids(u(1))).toEqual([`request-${entry.id}`]);
  });

  it("the answer waits for the one who asked until it has been shown", async () => {
    const yes = await u(0).add(u(1).p);
    await u(1).check();
    await u(1).confirm(yes.id).expect(200);
    const no = await u(0).add(u(2).p);
    await u(2).check();
    await u(2).reject(no.id).expect(200);

    expect(await ids(u(2))).toEqual([]); // rejected: nothing waits for the one who said no
    const answers = await ids(u(0));
    expect(answers.sort()).toEqual([`answer-${yes.id}-confirmed`, `answer-${no.id}-rejected`].sort());
    await seen(u(0), answers);
    expect(await ids(u(0))).toEqual([]);
    await assertConsistent();
  });

  it("a request that is taken back before it was looked at is gone", async () => {
    const entry = await u(0).add(u(1).p);
    await u(0).remove(entry.id).expect(204);
    expect(await ids(u(1))).toEqual([]);
    expect(await records()).toEqual([]);
  });
});

describe("messages", () => {
  it("an unread message waits with who it is from, a poke says so, until the conversation is read", async () => {
    const id = await connect(u(0), u(1));
    await u(0).send(id, "are you coming?");
    await u(0).raw("post", `/circles/default/friends/${id}/messages`, { text: "🔔", poke: true }).expect(201);

    const list = await waiting(u(1));
    expect(list.messages).toHaveLength(2);
    expect(list.messages.map((m: { message: { text: string } }) => m.message.text).sort()).toEqual(["are you coming?", "🔔"].sort());
    expect(list.messages.find((m: { message: { text: string } }) => m.message.text === "🔔")).toMatchObject({ friendId: id, name: u(0).p.name, poke: true });
    expect(list.messages.find((m: { message: { text: string } }) => m.message.text === "are you coming?")).not.toHaveProperty("poke");
    expect((await waiting(u(0))).messages).toEqual([]); // my own are never waiting

    await u(1).markFeedRead(id);
    expect((await waiting(u(1))).messages).toEqual([]);
  });

  it("nothing from a friend on my sleep list", async () => {
    const id = await connect(u(0), u(1));
    await u(1).raw("post", `/circles/default/friends/${id}/sleep`, { asleep: true }).expect(200);
    await u(0).send(id, "psst");
    expect((await waiting(u(1))).messages).toEqual([]);
  });
});

describe("circles", () => {
  it("of another circle only how many is told, never who or what", async () => {
    await u(0).raw("post", "/circles", { type: "work" }).expect(201);
    const entry = (await u(0).raw("post", "/circles/work/friends", contactOf(u(1).p, "email")).set("X-Circle", "work").expect(201)).body;

    const elsewhere = await waiting(u(1)); // in the first circle
    expect(elsewhere).toEqual({ messages: [], notices: [], others: [{ circleId: "work", count: 1 }] });
    expect(JSON.stringify(elsewhere)).not.toContain(u(0).p.name);
    expect((await waiting(u(1), "work")).notices.map((n: { id: string }) => n.id)).toEqual([`request-${entry.id}`]);
  });
});

describe("deleting", () => {
  it("ending a friendship takes everything that waited about it, and leaves only the notice that it ended", async () => {
    const id = await connect(u(0), u(1)); // u(0) has "accepted" waiting
    await u(1).send(id, "hi");
    await u(1).remove(id).expect(204);

    expect(await ids(u(0))).toEqual([`removed-${id}`]);
    expect((await waiting(u(0))).messages).toEqual([]);
    expect(await ids(u(1))).toEqual([]);
    await seen(u(0), [`removed-${id}`]);
    expect(await records()).toEqual([]);
  });

  it("deleting an account leaves nothing that names the person, anywhere", async () => {
    const kept = await connect(u(2), u(1));
    const id = await connect(u(0), u(1));
    await u(1).remove(id).expect(204); // u(0) is told by name
    await u(1).add(u(3).p); // u(3) has a request from u(1)
    await fillCircle(u(4), MAX_FRIENDS - 1);
    expect((await records()).some((r) => r.from === u(1).p.uid)).toBe(true);

    await u(1).raw("delete", "/users/me", { confirm: "DELETE" }).expect(204);

    const left = await records();
    expect(left.filter((r) => r.from === u(1).p.uid || r.owner === u(1).p.uid || r.title.includes(u(1).p.name))).toEqual([]);
    expect(left.filter((r) => r.connectionId === kept || r.connectionId === id)).toEqual([]);
  });
});

describe("who may ask", () => {
  it("only a signed-in person, for their own", async () => {
    const request = (await import("supertest")).default;
    expect((await request(server()).get("/api/notices")).status).toBe(401);
    const entry = await u(0).add(u(1).p);
    await seen(u(2), [`request-${entry.id}`]); // not theirs: nothing happens
    expect(await ids(u(1))).toEqual([`request-${entry.id}`]);
  });
});
