// Data storage. Two backends, chosen automatically:
//   firestore: FIRESTORE_PROJECT is set (Cloud Run). REST API, no npm dependencies.
//   file:      otherwise (local development), a JSON file next to the server.
//
// Interface: get, put, create, del, mutate, findBy, incr, list
const fs = require('fs');
const path = require('path');
const { FIRESTORE_PROJECT: PROJECT } = require('./env');

const MODE = PROJECT ? 'firestore' : 'file';

// ---------- FILE ----------
const FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');
let cache = null;

function db() {
  if (cache) return cache;
  let raw = null;
  try {
    raw = fs.readFileSync(FILE, 'utf8');
  } catch (_) {}
  if (raw === null) return (cache = {});
  try {
    cache = JSON.parse(raw);
  } catch (_) {
    // A broken file must not be silently overwritten with an empty database.
    const backup = FILE + '.broken-' + Date.now();
    fs.renameSync(FILE, backup);
    console.error('store: data.json is corrupt, moved to ' + backup);
    cache = {};
  }
  return cache;
}
function save() {
  // Write to a temporary file and rename: a crash midway cannot truncate the database.
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(cache));
  fs.renameSync(tmp, FILE);
}
const clone = (x) => (x === undefined || x === null ? null : JSON.parse(JSON.stringify(x)));

const file = {
  async get(coll, id) {
    return clone(db()[coll]?.[id]);
  },
  async put(coll, id, obj) {
    (db()[coll] ||= {})[id] = clone(obj);
    save();
  },
  async create(coll, id, obj) {
    if (db()[coll]?.[id]) return false;
    await file.put(coll, id, obj);
    return true;
  },
  async del(coll, id) {
    if (db()[coll]?.[id] === undefined) return;
    delete db()[coll][id];
    save();
  },
  // fn is synchronous, so in a single process this is atomic
  async mutate(coll, id, fn) {
    const next = fn(clone(db()[coll]?.[id]));
    if (next === undefined) return clone(db()[coll]?.[id]);
    await file.put(coll, id, next);
    return next;
  },
  async findBy(coll, field, value) {
    return clone(Object.values(db()[coll] || {}).find((x) => x && x[field] === value));
  },
  async incr(coll, id, fields) {
    return file.mutate(coll, id, (d) => {
      const next = d || {};
      for (const [k, n] of Object.entries(fields)) next[k] = (next[k] || 0) + n;
      return next;
    });
  },
  async *list(coll) {
    for (const [id, d] of Object.entries(db()[coll] || {})) yield { id, data: clone(d) };
  },
};

// ---------- FIRESTORE ----------
let tokenCache = { value: '', exp: 0 };

async function accessToken() {
  const now = Date.now();
  if (tokenCache.value && now < tokenCache.exp) return tokenCache.value;
  const res = await fetch(
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
    { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(5000) }
  );
  if (!res.ok) throw new Error('metadata token ' + res.status);
  const d = await res.json();
  tokenCache = { value: d.access_token, exp: now + (d.expires_in - 60) * 1000 };
  return tokenCache.value;
}

const DOCS = `projects/${PROJECT}/databases/(default)/documents`;
const API = 'https://firestore.googleapis.com/v1/';
const docName = (coll, id) => `${DOCS}/${coll}/${encodeURIComponent(id)}`;

async function call(url, { method = 'GET', body } = {}) {
  const token = await accessToken();
  return fetch(API + url, {
    method,
    headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
}

// Conversion JS <-> Firestore Value
function toFs(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'number')
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
  return { mapValue: { fields: fieldsOf(v) } };
}
const fieldsOf = (obj) => Object.fromEntries(Object.entries(obj).map(([k, x]) => [k, toFs(x)]));
function fromFs(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
  if ('mapValue' in v) return objOf(v.mapValue.fields);
  return null;
}
const objOf = (fields) => Object.fromEntries(Object.entries(fields || {}).map(([k, v]) => [k, fromFs(v)]));

async function fail(what, res) {
  throw new Error(`firestore ${what} ${res.status} ${(await res.text().catch(() => '')).slice(0, 200)}`);
}

async function fsRead(coll, id) {
  const res = await call(docName(coll, id));
  if (res.status === 404) return { data: null, updateTime: null };
  if (!res.ok) await fail('get', res);
  const doc = await res.json();
  return { data: objOf(doc.fields), updateTime: doc.updateTime };
}

// precondition: '' | 'currentDocument.exists=false' | 'currentDocument.updateTime=...'
// Returns false when the precondition did not hold.
async function fsWrite(coll, id, obj, precondition = '') {
  const res = await call(docName(coll, id) + (precondition ? '?' + precondition : ''), {
    method: 'PATCH',
    body: { fields: fieldsOf(obj) },
  });
  if (res.ok) return true;
  if (precondition) {
    const text = await res.text().catch(() => '');
    if (/ALREADY_EXISTS|FAILED_PRECONDITION|ABORTED|NOT_FOUND/.test(text)) return false;
    throw new Error(`firestore put ${res.status} ${text.slice(0, 200)}`);
  }
  return fail('put', res);
}

const firestore = {
  async get(coll, id) {
    return (await fsRead(coll, id)).data;
  },
  async put(coll, id, obj) {
    await fsWrite(coll, id, obj);
  },
  async create(coll, id, obj) {
    return fsWrite(coll, id, obj, 'currentDocument.exists=false');
  },
  async del(coll, id) {
    const res = await call(docName(coll, id), { method: 'DELETE' });
    if (!res.ok && res.status !== 404) await fail('delete', res);
  },
  // Optimistic lock: re-read and retry if someone wrote in between
  async mutate(coll, id, fn) {
    for (let i = 0; i < 6; i++) {
      const { data, updateTime } = await fsRead(coll, id);
      const next = fn(data);
      if (next === undefined) return data;
      const pre = updateTime
        ? 'currentDocument.updateTime=' + encodeURIComponent(updateTime)
        : 'currentDocument.exists=false';
      if (await fsWrite(coll, id, next, pre)) return next;
      await new Promise((r) => setTimeout(r, 40 * 2 ** i + Math.random() * 40));
    }
    throw new Error('firestore mutate: too much contention');
  },
  async findBy(coll, field, value) {
    const res = await call(DOCS + ':runQuery', {
      method: 'POST',
      body: {
        structuredQuery: {
          from: [{ collectionId: coll }],
          where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: toFs(value) } },
          limit: 1,
        },
      },
    });
    if (!res.ok) await fail('query', res);
    const row = (await res.json()).find((r) => r.document);
    return row ? objOf(row.document.fields) : null;
  },
  // Atomic counters. Returns the new values.
  async incr(coll, id, fields) {
    const keys = Object.keys(fields);
    const res = await call(DOCS + ':commit', {
      method: 'POST',
      body: {
        writes: [
          {
            update: { name: `${DOCS}/${coll}/${id}`, fields: {} },
            updateMask: { fieldPaths: [] },
            updateTransforms: keys.map((k) => ({ fieldPath: k, increment: toFs(fields[k]) })),
          },
        ],
      },
    });
    if (!res.ok) await fail('incr', res);
    const out = (await res.json()).writeResults?.[0]?.transformResults || [];
    return Object.fromEntries(keys.map((k, i) => [k, fromFs(out[i]) || 0]));
  },
  async *list(coll) {
    let page = '';
    do {
      const res = await call(`${DOCS}/${coll}?pageSize=300` + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
      if (!res.ok) await fail('list', res);
      const d = await res.json();
      for (const doc of d.documents || []) yield { id: doc.name.split('/').pop(), data: objOf(doc.fields) };
      page = d.nextPageToken || '';
    } while (page);
  },
};

module.exports = { ...(MODE === 'firestore' ? firestore : file), MODE };
