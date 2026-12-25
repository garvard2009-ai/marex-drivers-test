import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  updateDoc,
  serverTimestamp,
  writeBatch,
} from "firebase/firestore";
import { readFileSync } from "node:fs";
const env = await initializeTestEnvironment({
  projectId: "demo-mpoint",
  firestore: {
    host: "127.0.0.1",
    port: 8892,
    rules: readFileSync("security/firestore.rules", "utf8"),
  },
});
try {
  const user = (uid) =>
    env
      .authenticatedContext(uid, {
        email: uid + "@example.invalid",
        email_verified: true,
        firebase: { sign_in_provider: "google.com" },
      })
      .firestore();
  const o = user("o"),
    a = user("a"),
    d = user("d"),
    f = user("f"),
    v = user("v");
  const ref = (db, name) => doc(db, "marexV2" + name);
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(ref(db, "System/owner"), { uid: "o" });
    for (const [id, role, permissions] of [
      ["a", "admin", { moderate: true, users: true }],
      ["d", "contributor", {}],
      ["f", "contributor", { until: Date.now() + 60000 }],
      ["v", "viewer", {}],
    ])
      await setDoc(ref(db, "Invites/" + id + "@example.invalid"), {
        role,
        permissions,
      });
  });
  for (const db of [d, a, v])
    await assertFails(getDoc(ref(db, "System/owner")));
  await assertSucceeds(getDoc(ref(o, "System/owner")));
  await assertFails(getDoc(ref(f, "Points/test")));
  await assertSucceeds(getDoc(ref(d, "Points/test")));
  await assertFails(getDoc(ref(d, "Unlocated/test")));
  const layers = {
    entries: [{ key: "Парковки", title: "Парковки" }],
    keys: ["Парковки"],
    revision: 1,
  };
  await assertFails(setDoc(ref(a, "System/layers"), layers));
  await assertSucceeds(setDoc(ref(o, "System/layers"), layers));
  const c = {
      name: "Test",
      category: "Парковки",
      notes: "",
      lat: 42,
      lng: 12,
      facilityStatus: {},
    },
    time = serverTimestamp();
  const r = {
    after: c,
    before: null,
    authorUid: "d",
    authorEmail: "d@example.invalid",
    status: "pending",
    decision: null,
    kind: "new",
    pointId: "test",
    createdAt: time,
    baseVersion: 0,
  };
  await assertFails(
    setDoc(ref(v, "Requests/t"), {
      ...r,
      authorUid: "v",
      authorEmail: "v@example.invalid",
    }),
  );
  await assertSucceeds(setDoc(ref(d, "Requests/t"), r));
  await assertFails(setDoc(ref(d, "Points/test"), { content: c }));
  await assertFails(updateDoc(ref(d, "Requests/t"), { status: "approved" }));
  const actor = {
      actorUid: "a",
      actorEmail: "a@example.invalid",
      createdAt: time,
    },
    published = { ...c, name: "Corrected" };
  const batch = writeBatch(a);
  batch.set(ref(a, "History/evt"), {
    ...actor,
    requestId: "t",
    kind: "approve",
    pointId: "test",
    public: true,
    before: null,
    after: published,
  });
  batch.update(ref(a, "Requests/t"), {
    decision: { ...actor, eventId: "evt", published },
    status: "approved",
  });
  batch.set(ref(a, "Points/test"), {
    content: published,
    updatedAt: time,
    updatedByUid: "a",
    lastEventId: "evt",
    imported: false,
    version: 1,
    authorUid: "d",
    authorEmail: r.authorEmail,
  });
  await assertSucceeds(batch.commit());
  await assertFails(updateDoc(ref(a, "Requests/t"), { status: "rejected" }));
  console.log(
    "PASS roles, freeze, layers, submit, corrected approval, repeated decision",
  );
} finally {
  await env.cleanup();
}
