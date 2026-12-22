// Dictionary changes and their exchange with the server. Pure functions, no storage.
//
// A word that the server has not seen yet carries `dirty: true`.
// A deleted word leaves its id and time in `deleted`, otherwise it would come back
// from another device.

// Fields that make sense only on this device. `guest`: saved on a signed-out phone among somebody's words
const toServer = ({ dirty, photo, ratio, guest, ...w }) => w;

// Always later than the previous change, even if the clock of this phone is behind:
// otherwise the server would take the new version for an old one
const after = (w, now) => Math.max(now, (w.updatedAt || 0) + 1);

export const touch = (w, now = Date.now()) => ({ ...w, updatedAt: after(w, now), dirty: true });

// { id: time } for the words that are being deleted
export const tombstones = (words, now = Date.now()) => Object.fromEntries(words.map((w) => [w.id, after(w, now)]));

export function makePayload(words, sync, stats, activity, max = 1000) {
  return {
    words: words.filter((w) => w.dirty).slice(0, max).map(toServer),
    deleted: sync.deleted || {},
    stats,
    activity,
    since: sync.since || 0,
  };
}

// The photo never leaves the phone, and the outline describes this very photo
const withPhoto = (w, from) =>
  from?.photo ? { ...w, photo: from.photo, ratio: from.ratio, box: from.box, outline: from.outline } : w;

const spelling = (w) => (w.lang || 'en') + ':' + String(w.word || '').trim().toLowerCase();

// The same word saved on two phones, or by a guest who already had it in the account, is one card.
// Which copy stays depends only on what never changes, so every phone makes the same choice.
export function dedupe(words, now = Date.now()) {
  const kept = new Map();
  const extra = [];
  let same = false;
  for (const w of words) {
    const other = kept.get(spelling(w));
    if (!other) {
      kept.set(spelling(w), w);
      continue;
    }
    // One card twice is not a duplicate: a tombstone would delete it everywhere
    if (w.id === other.id) {
      const [newer, older] = (w.updatedAt || 0) > (other.updatedAt || 0) ? [w, other] : [other, w];
      kept.set(spelling(w), newer.photo ? newer : withPhoto(newer, older));
      same = true;
      continue;
    }
    const first = (w.addedAt || 0) - (other.addedAt || 0) || (w.id < other.id ? -1 : 1);
    const [stays, goes] = first < 0 ? [w, other] : [other, w];
    const better = (goes.srs?.reps || 0) > (stays.srs?.reps || 0) ? touch({ ...stays, srs: goes.srs }, now) : stays;
    kept.set(spelling(w), better.photo ? better : withPhoto(better, goes));
    extra.push(goes);
  }
  return { words: extra.length || same ? [...kept.values()] : words, deleted: tombstones(extra, now) };
}

// The state may have changed while the request was in flight: `words` and `sync` are current,
// `sent` is what went out.
export function applyResponse(words, sync, sent, res, now = Date.now()) {
  const sentAt = new Map(sent.words.map((w) => [w.id, w.updatedAt]));
  const remote = new Map((res.words || []).map((w) => [w.id, w]));
  const gone = new Set(res.deleted || []);

  let next = [];
  let changed = false;
  const removed = new Map();
  for (const w of words) {
    const delivered = w.dirty && sentAt.get(w.id) === w.updatedAt;
    const mine = w.dirty && !delivered; // edited after sending: the local version is newer
    const r = remote.get(w.id);
    remote.delete(w.id);
    if (mine) {
      next.push(w);
    } else if (gone.has(w.id)) {
      changed = true;
      removed.set(spelling(w), w);
    } else if (r) {
      // Also for what was just delivered: the server may have corrected the time or refused the change
      changed = true;
      next.push(withPhoto(r, w));
    } else if (delivered) {
      changed = true;
      const { dirty, ...clean } = w;
      next.push(clean);
    } else next.push(w);
  }

  const deleted = Object.fromEntries(
    Object.entries(sync.deleted || {}).filter(([id, at]) => sent.deleted[id] !== at)
  );
  let extra = {};
  // A word deleted here after sending: the server will learn next time. If the deletion was sent
  // and the word is here all the same, it was changed on another phone later, so it stays.
  // If another phone has already merged two copies, the one that stays inherits the photo from here.
  const fresh = [...remote.values()].filter((r) => !deleted[r.id]).map((r) => withPhoto(r, removed.get(spelling(r))));
  if (fresh.length) {
    changed = true;
    ({ words: next, deleted: extra } = dedupe([...next, ...fresh], now));
  }
  return { words: changed ? next : words, sync: { ...sync, since: res.now, deleted: { ...deleted, ...extra } } };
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
  const k = spelling({ word, lang });
  return words.some((w) => spelling(w) === k);
}
