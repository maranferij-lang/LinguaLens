// Dictionary backup and sync between devices.
//
// vault/{uid}_{0..15}: { json: '{ words: {id: word}, gone: {id: time} }' }
// vault/{uid}_meta:    { json: '{ rev, stats, activity }' }
//
// The dictionary is split into 16 documents because a Firestore document is limited to 1 MB,
// and stored as a JSON string because Firestore indexes every nested field separately.
// The app sends only what changed since the last sync and gets back what changed elsewhere.
const store = require('./store');

const BUCKETS = 16;
const OVERLAP = 60000; // two devices may sync at the same moment; re-sending a minute is harmless
const MAX_PER_CALL = 1000;

const bucketOf = (id) => {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % BUCKETS;
};
const parse = (d) => (d?.json ? JSON.parse(d.json) : null);

const okId = (id) => typeof id === 'string' && /^[\w-]{1,40}$/.test(id) && id !== '__proto__';
const s = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');
const n = (v, dflt = 0) => (Number.isFinite(v) ? v : dflt);
const points = (v, max) => (Array.isArray(v) && v.length <= max && JSON.stringify(v).length < 1000 ? v : null);

function cleanWord(w, now) {
  if (!w || !okId(w.id) || !s(w.word, 80)) return null;
  return {
    id: w.id,
    word: s(w.word, 80),
    ipa: s(w.ipa, 120),
    translation: s(w.translation, 120),
    example: s(w.example, 300),
    exampleTranslation: s(w.exampleTranslation, 300),
    lang: s(w.lang, 5) || 'en',
    nativeLang: s(w.nativeLang, 5) || 'uk',
    box: points(w.box, 4),
    outline: points(w.outline, 40),
    addedAt: n(w.addedAt, now),
    srs: {
      box: Math.max(0, Math.min(5, Math.round(n(w.srs?.box)))),
      due: n(w.srs?.due, now),
      reps: Math.max(0, n(w.srs?.reps)),
      correct: Math.max(0, n(w.srs?.correct)),
    },
    // a phone with a clock set to 2030 must not win every conflict forever
    updatedAt: Math.min(n(w.updatedAt, n(w.addedAt)), now),
  };
}

// Counters only grow, so the larger one is the more complete one
function mergeMax(a = {}, b, okKey) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b && typeof b === 'object' ? b : {})) {
    if (okKey.test(k) && Number.isFinite(v)) out[k] = Math.max(n(out[k]), v);
  }
  return Object.fromEntries(Object.entries(out).slice(-2000));
}

async function sync(uid, body) {
  const now = Date.now();
  const since = n(body?.since);
  const words = (Array.isArray(body?.words) ? body.words : []).slice(0, MAX_PER_CALL).map((w) => cleanWord(w, now)).filter(Boolean);
  const gone = Object.entries(body?.deleted && typeof body.deleted === 'object' ? body.deleted : {})
    .filter(([id, at]) => okId(id) && Number.isFinite(at))
    .slice(0, MAX_PER_CALL * 5);

  const touched = new Map(); // bucket -> { words, gone }
  const at = (id) => {
    const b = bucketOf(id);
    if (!touched.has(b)) touched.set(b, { words: [], gone: [] });
    return touched.get(b);
  };
  for (const w of words) at(w.id).words.push(w);
  for (const g of gone) at(g[0]).gone.push(g);

  await Promise.all(
    [...touched].map(([b, change]) =>
      store.mutate('vault', `${uid}_${b}`, (doc) => {
        const cur = parse(doc) || { words: {}, gone: {} };
        for (const [id, time] of change.gone) {
          const when = Math.min(time, now);
          // `seen` puts a record into the answer: a phone whose change is refused must get our version
          if (cur.words[id] && cur.words[id].updatedAt > when) {
            cur.words[id].seen = now; // edited later than deleted
            continue;
          }
          delete cur.words[id];
          cur.gone[id] = { at: Math.max(cur.gone[id]?.at || 0, when), seen: now };
        }
        for (const w of change.words) {
          const old = cur.words[w.id];
          const gone = cur.gone[w.id];
          if (gone && gone.at >= w.updatedAt) {
            gone.seen = now;
            continue;
          }
          if (old && old.updatedAt > w.updatedAt) {
            old.seen = now;
            continue;
          }
          delete cur.gone[w.id];
          cur.words[w.id] = { ...w, seen: now };
        }
        return { json: JSON.stringify(cur) };
      })
    )
  );

  let meta = parse(await store.get('vault', uid + '_meta')) || { rev: 0, stats: {}, activity: {} };
  const stats = mergeMax(meta.stats, body?.stats, /^[a-zA-Z]{1,30}$/);
  const activity = mergeMax(meta.activity, body?.activity, /^\d{4}-\d\d-\d\d$/);
  const grew = JSON.stringify([stats, activity]) !== JSON.stringify([meta.stats, meta.activity]);
  if (touched.size || grew) {
    const next = await store.mutate('vault', uid + '_meta', (doc) => {
      const m = parse(doc) || {};
      return {
        json: JSON.stringify({
          rev: Math.max(m.rev || 0, now),
          stats: mergeMax(m.stats, stats, /./),
          activity: mergeMax(m.activity, activity, /./),
        }),
      };
    });
    meta = parse(next);
  }

  // Nothing new since the last visit: the usual case, and it costs one read instead of 17
  const out = { now, words: [], deleted: [], stats: meta.stats, activity: meta.activity };
  if (since && meta.rev < since - OVERLAP) return out;
  const docs = await Promise.all(
    Array.from({ length: BUCKETS }, (_, b) => store.get('vault', `${uid}_${b}`))
  );
  for (const d of docs) {
    const cur = parse(d);
    if (!cur) continue;
    for (const { seen, ...w } of Object.values(cur.words)) if (seen >= since - OVERLAP) out.words.push(w);
    for (const [id, g] of Object.entries(cur.gone)) if ((since || g.seen === now) && g.seen >= since - OVERLAP) out.deleted.push(id);
  }
  return out;
}

async function wipe(uid) {
  await Promise.all(
    [...Array(BUCKETS).keys(), 'meta'].map((b) => store.del('vault', `${uid}_${b}`))
  );
}

module.exports = { sync, wipe };
