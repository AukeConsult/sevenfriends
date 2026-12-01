import { Router } from "express";
import { DecodedIdToken } from "firebase-admin/auth";
import { asyncHandler, requireAuth } from "./auth";
import { activeCircleOf } from "./circle-profile";
import { circleJson, ensureCircle, moveOldSettings } from "./circles";
import { friendColOf, listFriends } from "./friends";
import { myKeysOf } from "./keys";
import { HomeCircleResult, HomeResult } from "./models";
import { runCheck } from "./notifications";
import { circleCol, userDoc } from "./paths";
import { detailsIn } from "./profile";

export const homeRouter = Router();
homeRouter.use(requireAuth);

/** The circle the app is in (made when it is not there yet; old settings move into it), then the circle and my details, which read it. */
const circleChain = async (uid: string, circleId: string) => {
  await ensureCircle(uid, circleId);
  await moveOldSettings(uid);
  const [circleDoc, account] = await Promise.all([circleCol(uid).doc(circleId).get(), userDoc(uid).get()]);
  const accountData = account.data() ?? {};
  return { circle: circleJson(circleDoc, accountData), profile: await detailsIn(uid, circleId, accountData) };
};

const friendsOf = (uid: string, circleId: string) => listFriends(friendColOf(uid, circleId), uid);

/**
 * Opens Home in ONE call: the check (invitations, unread messages), the circle the app is in, its friends and my own details. Kept for a copy of the app
 * that is still running; the app now calls `/notifications/check` and then `/home/circle`.
 *
 * My published keys (what `GET /keys` answers) come too: Home warns when the privacy lock is off.
 * Three chains run at the same time, nothing waits for what it does not need:
 *  - the circle and my details;
 *  - the check, then the friends (the check may put a waiting request in a free seat, so the friends are read after it).
 */
homeRouter.post(
  "/",
  asyncHandler(async (req, res) => {
    const token = res.locals.token as DecodedIdToken;
    const uid = token.uid;
    const circleId = activeCircleOf(req);

    const friendsChain = async () => {
      const check = await runCheck(token, circleId);
      return { ...check, friends: await friendsOf(uid, circleId) };
    };

    const [mine, theirs, keys] = await Promise.all([circleChain(uid, circleId), friendsChain(), myKeysOf(uid)]);
    const result: HomeResult = { ...theirs, ...mine, keys };
    res.json(result);
  }),
);

/** The rest of Home, after the check: the circle, its friends, my details and my keys. Call it AFTER `/notifications/check` (see above). */
homeRouter.post(
  "/circle",
  asyncHandler(async (req, res) => {
    const uid = (res.locals.token as DecodedIdToken).uid;
    const circleId = activeCircleOf(req);
    const [mine, friends, keys] = await Promise.all([circleChain(uid, circleId), friendsOf(uid, circleId), myKeysOf(uid)]);
    const result: HomeCircleResult = { ...mine, friends, keys };
    res.json(result);
  }),
);
