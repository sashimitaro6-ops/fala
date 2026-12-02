// 自己評価ボタン（ステップ4の「今日の10分」で使う）。記号＋文字で、色が見分けにくくても区別できる。
export type Rating = 'good' | 'unsure' | 'bad';

const RATES: { id: Rating; mark: string; label: string }[] = [
  { id: 'bad', mark: '✕', label: '言えなかった' },
  { id: 'unsure', mark: '△', label: 'あやしい' },
  { id: 'good', mark: '✓', label: '言えた' },
];

export function RateButtons({ onRate }: { onRate: (r: Rating) => void }) {
  return (
    <div class="rate-row">
      {RATES.map((r) => (
        <button key={r.id} class={`rate ${r.id}`} onClick={() => onRate(r.id)}>
          <span class="mark" aria-hidden="true">{r.mark}</span>
          {r.label}
        </button>
      ))}
    </div>
  );
}
