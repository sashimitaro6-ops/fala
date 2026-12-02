// ポルトガル語の表示。動詞カードの {答え} は強調して見せる（フレーズ帳では答えも表示する）
export function PtText({ text }: { text: string }) {
  const parts = text.split(/(\{[^}]+\})/);
  return (
    <>
      {parts.map((part, i) =>
        part.startsWith('{') && part.endsWith('}') ? (
          <mark key={i} class="ans">
            {part.slice(1, -1)}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** 読み上げ用：{ } を外した文 */
export function speakable(text: string): string {
  return text.replace(/[{}]/g, '');
}
