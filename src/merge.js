// Dictionary changes and their exchange with the server. Pure functions, no storage.
//
// A word that the server has not seen yet carries `dirty: true`.
// A deleted word leaves its id and time in `deleted`, otherwise it would come back
// from another device.

// Fields that make sense only on this device
const toServer = ({ dirty, photo, ratio, ...w }) => w;

export const touch = (w, now = Date.now()) => ({ ...w, updatedAt: now, dirty: true });

export function makePayload(words, sync, stats, activity, max = 1000) {
  return {
    words: words.filter((w) => w.dirty).slice(0, max).map(toServer),
    deleted: sync.deleted || {},
    stats,
    activity,
    since: sync.since || 0,
  };
}

// The state may have changed while the request was in flight: `words` and `sync` are current,
// `sent` is what went out.
export function applyResponse(words, sync, sent, res) {
  const sentAt = new Map(sent.words.map((w) => [w.id, w.updatedAt]));
  const remote = new Map((res.words || []).map((w) => [w.id, w]));
  const gone = new Set(res.deleted || []);

  const next = [];
  let changed = false;
  for (const w of words) {
    const delivered = w.dirty && sentAt.get(w.id) === w.updatedAt;
    const mine = w.dirty && !delivered; // edited after sending: the local version is newer
    const r = remote.get(w.id);
    remote.delete(w.id);
    if (gone.has(w.id) && !mine) {
      changed = true;
      continue;
    }
    if (mine) {
      next.push(w);
    } else if (r && r.updatedAt > (w.updatedAt || 0)) {
      changed = true;
      next.push({ ...r, photo: w.photo, ratio: w.ratio });
    } else if (delivered) {
      changed = true;
      const { dirty, ...clean } = w;
      next.push(clean);
    } else next.push(w);
  }
  for (const r of remote.values()) {
    if (sync.deleted?.[r.id]) continue; // deleted here just now, the server will learn next time
    changed = true;
    next.push(r);
  }

  const deleted = Object.fromEntries(
    Object.entries(sync.deleted || {}).filter(([id, at]) => sent.deleted[id] !== at)
  );
  return { words: changed ? next : words, sync: { ...sync, since: res.now, deleted } };
}

// Counters only grow: the larger one is the more complete one
export function mergeMax(a = {}, b = {}) {
  let out = a;
  for (const [k, v] of Object.entries(b || {})) {
    if (Number.isFinite(v) && v > (out[k] || 0)) {
      if (out === a) out = { ...a };
      out[k] = v;
    }
  }
  return out;
}

// A new word with the same spelling in the same language is a duplicate
export function hasWord(words, word, lang) {
  const k = String(word || '').trim().toLowerCase();
  return words.some((w) => (w.lang || 'en') === lang && String(w.word).trim().toLowerCase() === k);
}
