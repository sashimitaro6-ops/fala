// pt-BR の声がないときの案内（SPEC「実機で確認すること」）
export function VoiceNotice() {
  return (
    <div class="card notice" role="status">
      <p class="notice-title">ブラジル・ポルトガル語の声が見つかりません</p>
      <p>
        iPhoneの「設定」→「アクセシビリティ」→「読み上げコンテンツ」→「声」→「ポルトガル語」で、
        <b>ポルトガル語（ブラジル）</b>の声をダウンロードしてください。終わったらアプリを開き直します。
      </p>
    </div>
  );
}
