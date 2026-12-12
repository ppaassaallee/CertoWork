/**
 * Minimal Firestore Admin REST helpers for Cloudflare Workers.
 * Uses FIREBASE_SERVICE_ACCOUNT JSON when present.
 */

import { createTokenCache, digestCostKey } from "./costControls.js";

const FIREBASE_PROJECT_ID = "gen-lang-client-0277783597";
const cachedAccessToken = createTokenCache();
const FIRESTORE_DATABASE_ID = "ai-studio-0db18e51-58a2-4763-a4d7-3fced116347d";
const FIREBASE_WEB_API_KEY = "AIzaSyDa-1rva5k-ky_f6L4A6lenqz8cBUP6Hn4";
export const FIRESTORE_FETCH = Symbol("Firestore fetch");
const fetchFor = (env) => env[FIRESTORE_FETCH] || fetch;

function parseServiceAccount(env = {}) {
  const raw = String(env.FIREBASE_SERVICE_ACCOUNT || env.GOOGLE_SERVICE_ACCOUNT_JSON || "").trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function projectId(env = {}) {
  return env.FIREBASE_PROJECT_ID || FIREBASE_PROJECT_ID;
}

function databaseId(env = {}) {
  return env.FIRESTORE_DATABASE_ID || FIRESTORE_DATABASE_ID;
}

function base64Url(bytes) {
  let binary = "";
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < view.length; i += 1) binary += String.fromCharCode(view[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeJwtPart(value) {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function pemToArrayBuffer(pem) {
  const cleaned = String(pem || "")
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function googleAccessToken(serviceAccount, fetcher = fetch) {
  const identityKey = await digestCostKey(`${serviceAccount.client_email}|${serviceAccount.private_key}`);
  return cachedAccessToken(identityKey, async () => {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "RS256", typ: "JWT" };
  const claim = {
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/datastore",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${encodeJwtPart(header)}.${encodeJwtPart(claim)}`;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(serviceAccount.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const jwt = `${unsigned}.${base64Url(signature)}`;
  const response = await fetcher("https://oauth2.googleapis.com/token", {
    method: "POST",
    signal: AbortSignal.timeout(5000),
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    throw Object.assign(new Error("Could not mint Firestore access token."), { upstreamStatus: response.status });
  }
  const lifetime = Math.min(3600, Math.max(0, Number(payload.expires_in) || 3600));
  return { token: String(payload.access_token), expiresAt: Date.now() + Math.max(0, lifetime - 60) * 1000 };
  });
}

function encodeFirestoreValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    if (Number.isInteger(value)) return { integerValue: String(value) };
    return { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof value === "object") {
    if (value.__timestamp === true || value instanceof Date) {
      const date = value instanceof Date ? value : new Date();
      return { timestampValue: date.toISOString() };
    }
    const fields = {};
    for (const [key, item] of Object.entries(value)) {
      if (item === undefined) continue;
      fields[key] = encodeFirestoreValue(item);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

function encodeFirestoreDocument(data) {
  const fields = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (value === undefined) continue;
    fields[key] = encodeFirestoreValue(value);
  }
  return { fields };
}

function decodeFirestoreValue(value) {
  if (!value || typeof value !== "object") return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return Number(value.doubleValue);
  if ("timestampValue" in value) return value.timestampValue;
  if ("nullValue" in value) return null;
  if ("arrayValue" in value) {
    return (value.arrayValue?.values || []).map((item) => decodeFirestoreValue(item));
  }
  if ("mapValue" in value) return decodeFirestoreDocument(value.mapValue?.fields || {});
  return null;
}

export function decodeFirestoreDocument(fields = {}) {
  const out = {};
  for (const [key, value] of Object.entries(fields)) {
    out[key] = decodeFirestoreValue(value);
  }
  return out;
}

export async function firestoreGetDocument(env, collection, docId, signal) {
  const project = projectId(env);
  const database = databaseId(env);
  const path = `projects/${project}/databases/${encodeURIComponent(database)}/documents/${collection}/${encodeURIComponent(docId)}`;
  const serviceAccount = parseServiceAccount(env);
  if (serviceAccount) {
    const token = await googleAccessToken(serviceAccount, fetchFor(env));
    const response = await fetchFor(env)(`https://firestore.googleapis.com/v1/${path}`, {
      headers: { authorization: `Bearer ${token}` },
      signal,
    });
    if (response.status === 404) return null;
    if (!response.ok) throw Object.assign(new Error("Firestore read failed."), { upstreamStatus: response.status });
    const payload = await response.json();
    return { ...decodeFirestoreDocument(payload.fields || {}), id: docId };
  }
  const apiKey = env.FIREBASE_WEB_API_KEY || FIREBASE_WEB_API_KEY;
  const response = await fetch(`https://firestore.googleapis.com/v1/${path}?key=${apiKey}`);
  if (response.status === 404) return null;
  if (!response.ok) return null;
  const payload = await response.json();
  return { ...decodeFirestoreDocument(payload.fields || {}), id: docId };
}

export async function firestoreCreateDocument(env, collection, data, docId = "") {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount) {
    return { ok: false, reason: "FIREBASE_SERVICE_ACCOUNT not configured" };
  }
  const token = await googleAccessToken(serviceAccount);
  const project = projectId(env);
  const database = databaseId(env);
  const parent = `projects/${project}/databases/${encodeURIComponent(database)}/documents`;
  const url = docId
    ? `https://firestore.googleapis.com/v1/${parent}/${collection}?documentId=${encodeURIComponent(docId)}`
    : `https://firestore.googleapis.com/v1/${parent}/${collection}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(encodeFirestoreDocument(data)),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      reason: payload?.error?.message || `Firestore create failed (${response.status})`,
    };
  }
  const name = String(payload.name || "");
  const id = name.split("/").pop() || docId;
  return { ok: true, id };
}

export async function firestorePatchDocument(env, collection, docId, data) {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount) {
    return { ok: false, reason: "FIREBASE_SERVICE_ACCOUNT not configured" };
  }
  const token = await googleAccessToken(serviceAccount, fetchFor(env));
  const project = projectId(env);
  const database = databaseId(env);
  const fieldPaths = Object.keys(data || {}).filter((key) => data[key] !== undefined);
  if (!fieldPaths.length) return { ok: true, id: docId };
  const params = new URLSearchParams();
  for (const path of fieldPaths) params.append("updateMask.fieldPaths", path);
  const path = `projects/${project}/databases/${encodeURIComponent(database)}/documents/${collection}/${encodeURIComponent(docId)}`;
  const response = await fetchFor(env)(`https://firestore.googleapis.com/v1/${path}?${params}`, {
    method: "PATCH",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(encodeFirestoreDocument(data)),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    return {
      ok: false,
      reason: payload?.error?.message || `Firestore patch failed (${response.status})`,
    };
  }
  return { ok: true, id: docId };
}

/** Create or merge fields (PATCH creates the doc when missing). */
export async function firestoreUpsertDocument(env, collection, docId, data) {
  return firestorePatchDocument(env, collection, docId, data);
}

/** Fetch only the named documents, in one request. Missing documents are normal. */
export async function firestoreBatchGetDocuments(env, collection, ids, signal) {
  const account = parseServiceAccount(env);
  if (!account) throw new Error("Firestore Admin is not configured.");
  const token = await googleAccessToken(account, fetchFor(env));
  const root = `projects/${projectId(env)}/databases/${encodeURIComponent(databaseId(env))}/documents`;
  const names = new Map(ids.map(id => [`${root}/${collection}/${id}`, id]));
  const response = await fetchFor(env)(`https://firestore.googleapis.com/v1/${root}:batchGet`, {
    method: "POST", redirect: "manual", signal,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ documents: [...names.keys()] }),
  });
  if (!response.ok) throw Object.assign(new Error("Firestore batch read failed."), { upstreamStatus: response.status });
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error("Unexpected Firestore batch response.");
  const found = [];
  const seen = new Set();
  for (const row of rows) {
    const id = names.get(row.found?.name || row.missing);
    if (!id || seen.has(id)) throw new Error("Unexpected Firestore batch document.");
    seen.add(id);
    if (row.found) {
      if (!row.found.updateTime) throw new Error("Firestore did not return a document version.");
      found.push({ item: { ...decodeFirestoreDocument(row.found.fields), id }, updateTime: row.found.updateTime });
    }
  }
  if (seen.size !== ids.length) throw new Error("Incomplete Firestore batch response.");
  return found;
}

/** One atomic merge for a validated bulk write, including its audit records. */
export async function firestoreCommitDocuments(env, entries) {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount) return { ok: false };
  const token = await googleAccessToken(serviceAccount, fetchFor(env));
  const root = `projects/${projectId(env)}/databases/${encodeURIComponent(databaseId(env))}/documents`;
  const writes = entries.map(({ collection, id, data, mustExist, updateTime, createOnly }) => {
    const document = encodeFirestoreDocument(data);
    return {
      update: { name: `${root}/${collection}/${id}`, ...document },
      updateMask: { fieldPaths: Object.keys(document.fields) },
      ...(updateTime ? { currentDocument: { updateTime } }
        : (mustExist || createOnly) ? { currentDocument: { exists: !createOnly } } : {}),
    };
  });
  const body = JSON.stringify({ writes });
  // Refuse oversized payloads before an atomic attempt. Never split a commit.
  if (new TextEncoder().encode(body).byteLength > 9_500_000) return { ok: false, tooLarge: true };
  const response = await fetchFor(env)(`https://firestore.googleapis.com/v1/${root}:commit`, {
    method: "POST", redirect: "manual",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body,
  });
  const payload = response.ok ? null : await response.json().catch(() => null);
  return { ok: response.ok, upstreamStatus: response.status, upstreamCode: payload?.error?.status };
}

export async function firestoreDeleteDocument(env, collection, docId) {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount) {
    return { ok: false, reason: "FIREBASE_SERVICE_ACCOUNT not configured" };
  }
  const token = await googleAccessToken(serviceAccount);
  const project = projectId(env);
  const database = databaseId(env);
  const path = `projects/${project}/databases/${encodeURIComponent(database)}/documents/${collection}/${encodeURIComponent(docId)}`;
  const response = await fetch(`https://firestore.googleapis.com/v1/${path}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });
  if (response.status === 404) return { ok: true, id: docId, missing: true };
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    return {
      ok: false,
      reason: payload?.error?.message || `Firestore delete failed (${response.status})`,
    };
  }
  return { ok: true, id: docId };
}

export function firestoreAdminConfigured(env = {}) {
  return Boolean(parseServiceAccount(env));
}

/** Serializable Run mutation: complete workspace read + item + audit commit.
 * No partial-list cap decisions, no split item/audit writes. Conflicts retry. */
export async function firestoreRunTransaction(env, workspaceId, build, options = {}) {
  const account = parseServiceAccount(env);
  if (!account) throw new Error("Firestore Admin is not configured.");
  const token = await googleAccessToken(account);
  const root = `projects/${projectId(env)}/databases/${encodeURIComponent(databaseId(env))}/documents`;
  const headers = {authorization:`Bearer ${token}`,"content-type":"application/json"};
  for (let attempt=0;attempt<3;attempt++) {
    const begin = await fetch(`https://firestore.googleapis.com/v1/${root}:beginTransaction`,{method:"POST",headers,body:JSON.stringify({options:{readWrite:{}}})});
    const started = await begin.json();
    if (!begin.ok) throw new Error(started.error?.message || "Cannot start Run transaction.");
    const transaction=started.transaction;
    let finished=false;
    try {
      let rows=[];
      const creationFields = new Map();
      if(options.readItems!==false) {
        const filters={workspaceId,...(options.ownerId&&options.world?{userId:options.ownerId,runWorld:options.world}:{}),...(options.projectId?{projectId:options.projectId}:{})};
        const read=async(fields,limit)=>{
          const conditions=Object.entries(fields).map(([fieldPath,value])=>({fieldFilter:{field:{fieldPath},op:"EQUAL",value:{stringValue:value}}}));
          const where=conditions.length===1?conditions[0]:{compositeFilter:{op:"AND",filters:conditions}};
          const response=await fetch(`https://firestore.googleapis.com/v1/${root}:runQuery`,{method:"POST",headers,body:JSON.stringify({transaction,structuredQuery:{from:[{collectionId:"tasks"}],where,limit}})});
          const payload=await response.json();
          if (!response.ok) throw new Error(payload.error?.message || "Cannot read Run transaction.");
          return payload.filter((entry)=>entry.document).map(({document})=>{
            const id = document.name.split("/").pop();
            if (document.fields?.createdAt) creationFields.set(id, document.fields.createdAt);
            return {...decodeFirestoreDocument(document.fields), id};
          });
        };
        rows=await read(filters,2001);
        if(options.legacyExternalId&&options.ownerId) {
          const matches=await read({workspaceId,userId:options.ownerId,externalId:options.legacyExternalId},3);
          rows=[...new Map([...rows,...matches].map(row=>[row.id,row])).values()];
        }
      }
      if(rows.length>2000) throw Object.assign(new Error("Workspace snapshot exceeds safe limit."),{status:409,code:"incomplete_snapshot"});
      let control=null;
      if(options.controlId || options.projectId) {
        const target = options.projectId ? `projects/${encodeURIComponent(options.projectId)}` : `run_agent_state/${options.controlId}`;
        const response=await fetch(`https://firestore.googleapis.com/v1/${root}:batchGet`,{method:"POST",headers,body:JSON.stringify({transaction,documents:[`${root}/${target}`]})});
        const payload=await response.json();
        if(!response.ok) throw new Error(payload.error?.message||"Cannot read Run control state.");
        const found=payload.find(entry=>entry.found)?.found;
        if(found) control=decodeFirestoreDocument(found.fields);
      }
      const result=await build(rows,control);
      if(!result.writes?.length) return result.value;
      const writes = result.writes.map(({collection,id,data,merge}) => {
        const item = collection === "tasks" ? {...data} : data;
        if (collection === "tasks") {
          for (const field of ["createdAt", "updatedAt"]) {
            if (typeof item[field] === "string" && Number.isFinite(Date.parse(item[field]))) {
              item[field] = new Date(item[field]);
            }
          }
        }
        const document = encodeFirestoreDocument(item);
        // Keep the original Firestore type and precision for immutable fields.
        if (collection === "tasks" && creationFields.has(id)) document.fields.createdAt = creationFields.get(id);
        return {update:{name:`${root}/${collection}/${encodeURIComponent(id)}`,...document},
          ...(merge ? { updateMask: { fieldPaths: Object.keys(document.fields) } } : {})};
      });
      const commit=await fetch(`https://firestore.googleapis.com/v1/${root}:commit`,{method:"POST",headers,body:JSON.stringify({transaction,writes})});
      const committed=await commit.json();
      if (commit.ok) { finished=true; return result.value; }
      if (committed.error?.status!=="ABORTED" || attempt===2) throw new Error(committed.error?.message||"Run commit failed.");
    } finally {
      if(!finished) await fetch(`https://firestore.googleapis.com/v1/${root}:rollback`,{method:"POST",headers,body:JSON.stringify({transaction})}).catch(()=>{});
    }
  }
  throw new Error("Run transaction could not commit.");
}

/** Structured query against a collection. Returns decoded docs. */
export async function firestoreRunQuery(env, structuredQuery, signal) {
  const serviceAccount = parseServiceAccount(env);
  if (!serviceAccount) {
    return { ok: false, reason: "FIREBASE_SERVICE_ACCOUNT not configured", documents: [] };
  }
  const token = await googleAccessToken(serviceAccount, fetchFor(env));
  const project = projectId(env);
  const database = databaseId(env);
  const parent = `projects/${project}/databases/${encodeURIComponent(database)}/documents`;
  const response = await fetchFor(env)(`https://firestore.googleapis.com/v1/${parent}:runQuery`, {
    method: "POST",
    signal,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ structuredQuery }),
  });
  const payload = await response.json().catch(() => ([]));
  if (!response.ok) {
    return {
      ok: false,
      upstreamStatus: response.status,
      reason: payload?.error?.message || `Firestore query failed (${response.status})`,
      documents: [],
    };
  }
  const rows = Array.isArray(payload) ? payload : [];
  const documents = rows
    .filter((row) => row.document)
    .map((row) => {
      const name = String(row.document.name || "");
      const id = name.split("/").pop() || "";
      return { ...decodeFirestoreDocument(row.document.fields || {}), id };
    });
  return { ok: true, documents };
}
