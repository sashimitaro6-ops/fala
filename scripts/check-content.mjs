// 教材JSONの整合性チェック（`npm run check:content`、CIでも実行）
import { readFileSync } from 'node:fs';

const phrases = JSON.parse(readFileSync('public/data/phrases.json', 'utf8'));
const dialogues = JSON.parse(readFileSync('public/data/dialogues.json', 'utf8'));
const errors = [];
const err = (id, msg) => errors.push(`${id}: ${msg}`);

const CATS = ['scene', 'aizuchi', 'family', 'verb', 'number'];
const ids = new Set();
const counts = {};
for (const p of phrases) {
  if (ids.has(p.id)) err(p.id, 'id が重複');
  ids.add(p.id);
  if (!CATS.includes(p.category)) err(p.id, `不明な category ${p.category}`);
  for (const k of ['topic', 'ja', 'pt']) if (!p[k]?.trim()) err(p.id, `${k} が空`);
  if (p.ptSpoken === p.pt) err(p.id, 'ptSpoken が pt と同じ（違うときだけ付ける）');
  counts[p.category] = (counts[p.category] ?? 0) + 1;

  if (p.category === 'verb') {
    const ans = (s) => /\{([^}]+)\}/.exec(s ?? '')?.[1];
    const a = ans(p.pt);
    if (!a) err(p.id, 'pt に {答え} がない');
    if (p.ptSpoken && !ans(p.ptSpoken)) err(p.id, 'ptSpoken に {答え} がない');
    if (!Array.isArray(p.choices) || p.choices.length !== 4) err(p.id, 'choices は4つ');
    else {
      if (new Set(p.choices).size !== 4) err(p.id, 'choices が重複');
      if (a && !p.choices.includes(a)) err(p.id, `choices に答え ${a} がない`);
      const s = ans(p.ptSpoken);
      if (s && !p.choices.includes(s)) err(p.id, `choices に話し言葉の答え ${s} がない`);
    }
    if (!p.verb || !p.tense || !p.person) err(p.id, 'verb / tense / person が必要');
  } else if (/[{}]/.test(p.pt + (p.ptSpoken ?? ''))) {
    err(p.id, '動詞以外に {} がある');
  }
}

const dids = new Set();
for (const d of dialogues) {
  if (dids.has(d.id)) err(d.id, 'id が重複');
  dids.add(d.id);
  // 1本4〜6往復 ＝ セリフ8〜12個
  if (d.turns.length < 8 || d.turns.length > 12) err(d.id, `セリフ数 ${d.turns.length}（8〜12）`);
  if (d.turns.filter((t) => t.speaker === 'eu' && t.blank).length < 3) err(d.id, '自分の穴埋めは3つ以上');
  if (!d.turns.some((t) => t.speaker === 'eu')) err(d.id, '自分（eu）の発言がない');
  d.turns.forEach((t, i) => {
    if (!t.pt?.trim() || !t.ja?.trim()) err(`${d.id}[${i}]`, 'pt / ja が空');
    if (t.blank && !t.pt.includes(t.blank)) err(`${d.id}[${i}]`, `blank「${t.blank}」が pt にない`);
  });
}

console.log('phrases:', counts, '合計', phrases.length, '/ dialogues:', dialogues.length);
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log('OK');
