// Quiz questions: a word and four different translations
const Q_COUNT = 10;
const OPTIONS = 4;

const norm = (s) => String(s || '').trim().toLowerCase();
const groupOf = (w) => w.nativeLang || '';

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The wrong answers must be in the same language as the right one, otherwise they give it away
function pools(words) {
  const byLang = new Map();
  for (const w of words) {
    if (!norm(w.translation)) continue;
    const g = byLang.get(groupOf(w)) || new Map();
    if (!g.has(norm(w.translation))) g.set(norm(w.translation), w.translation.trim());
    byLang.set(groupOf(w), g);
  }
  return byLang;
}

function askable(words, byLang = pools(words)) {
  return words.filter((w) => norm(w.translation) && byLang.get(groupOf(w)).size >= OPTIONS);
}

export function quizReady(words) {
  return askable(words).length > 0;
}

export function buildQuestions(words) {
  const byLang = pools(words);
  return shuffle(askable(words, byLang))
    .slice(0, Q_COUNT)
    .map((w) => {
      const answer = w.translation.trim();
      const others = [...byLang.get(groupOf(w))].filter(([k]) => k !== norm(answer)).map(([, v]) => v);
      return { word: w, answer, options: shuffle([answer, ...shuffle(others).slice(0, OPTIONS - 1)]) };
    });
}
