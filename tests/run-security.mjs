// Run only against a local Firestore emulator loaded with firestore.rules.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const host = process.env.FIRESTORE_EMULATOR_HOST;
assert.equal(host, "127.0.0.1:8098");
const project = "demo-certo-run";
const base = `http://${host}/v1/projects/${project}/databases/(default)/documents`;
const verifiedEmail = readFileSync(new URL("../src/run/access.ts", import.meta.url), "utf8")
  .match(/=== "([^"]+)"/)?.[1];
assert.ok(verifiedEmail);
const owner = "run-owner";
const workspace = "run-work";
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(uid, email, verified = true) {
  const now = Math.floor(Date.now() / 1000);
  return `${encode({ alg: "none", typ: "JWT" })}.${encode({
    sub: uid, email, email_verified: verified, aud: project,
    iss: `https://securetoken.google.com/${project}`, iat: now, exp: now + 3600,
    firebase: { sign_in_provider: "password" },
  })}.`;
}
const str = (stringValue) => ({ stringValue });
async function patch(path, auth, fields, expected, masked = true) {
  const query = masked ? "?" + Object.keys(fields).map(key => `updateMask.fieldPaths=${key}`).join("&") : "";
  const response = await fetch(`${base}/${path}${query}`, {
    method: "PATCH",
    headers: { authorization: `Bearer ${auth}`, "content-type": "application/json" },
    body: JSON.stringify({ fields }),
  });
  const result = await response.json();
  assert.equal(response.status, expected, path + ": " + JSON.stringify(result.error || {}));
  return result.fields;
}
const verified = token(owner, verifiedEmail);
const unverified = token(owner, verifiedEmail, false);
const peer = token("run-peer", "peer@example.invalid");
const iso = "2026-11-06T12:00:00.123456Z";
const seed = (path, fields) => patch(path, "owner", fields, 200, false);
await seed(`workspaces/${workspace}`, {
  ownerId: str(owner), name: str("Run test"),
  members: { arrayValue: { values: [str("peer@example.invalid")] } },
});
const core = { userId: str(owner), workspaceId: str(workspace), title: str("Run test"), status: str("todo") };
const legacy = { ...core, runWorld: str("Boldr AI"), createdAt: str(iso) };
await seed("tasks/legacy", legacy);
await seed("tasks/native", { ...legacy, createdAt: { timestampValue: iso } });
await seed("tasks/normal", { ...core, createdAt: str(iso) });
await seed("tasks/malformed", { ...legacy, createdAt: str("not-a-date") });
const done = {
  status: str("done"),
  runOutcome: { mapValue: { fields: { kind: str("done"), at: str(iso) } } },
};
await patch("tasks/legacy", unverified, done, 403);
await patch("tasks/legacy", peer, done, 403);
await patch("tasks/legacy", verified, { ...done, runWorld: str("Pure AI") }, 403);
await patch("tasks/legacy", verified, { ...done, userId: str("run-peer") }, 403);
await patch("tasks/legacy", verified, { ...done, createdAt: { timestampValue: iso } }, 403);
await patch("tasks/normal", verified, done, 403);
await patch("tasks/malformed", verified, done, 403);
await patch("tasks/new-legacy", verified, legacy, 403, false);
assert.deepEqual((await patch("tasks/native", verified, done, 200)).createdAt, { timestampValue: iso });
const saved = await patch("tasks/legacy", verified, done, 200);
assert.deepEqual(saved.createdAt, legacy.createdAt);
assert.deepEqual(saved.runOutcome, done.runOutcome);
assert.deepEqual(saved.status, done.status);
console.log("Certo Run rules: verified owner can complete native and legacy work items; unrelated access and malformed writes remain denied.");

const focusPath = `dayPlanSettings/${owner}/focus/${workspace}`;
const priorities = (...ids) => ({ date: str("2026-12-12"), ids: { arrayValue: { values: ids.map(str) } } });
await patch(focusPath, verified, priorities("epic-a", "feature-b", "pbi-c"), 200, false);
await patch(focusPath, verified, priorities("epic-a", "feature-b", "pbi-c", "subtask-d"), 403, false);
await patch(focusPath, verified, priorities("epic-a", "epic-a"), 403, false);
await patch(focusPath, verified, { ...priorities("epic-a"), title: str("Do not store titles here") }, 403, false);
await patch(focusPath, unverified, priorities("epic-a"), 403, false);
await patch(focusPath, peer, priorities("epic-a"), 403, false);
await patch(`dayPlanSettings/${owner}/focus/other-workspace`, verified, priorities("epic-a"), 403, false);
const getFocus = (auth) => fetch(`${base}/${focusPath}`, { headers: { authorization: `Bearer ${auth}` } });
assert.equal((await getFocus(peer)).status, 403);
assert.equal((await getFocus(verified)).status, 200);
console.log("My Work Focus rules: owner only, workspace isolation, and at most three unique IDs.");
