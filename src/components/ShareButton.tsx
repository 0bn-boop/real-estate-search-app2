import { useState } from 'react';
import { selectConditions, useAppStore } from '../store/useAppStore';
import { encodeConditions } from '../utils/urlState';
import { Button } from './ui';

/** FR-6.3: 現在の条件を URL クエリにエンコードして共有する */
export function ShareButton() {
  const pushToast = useAppStore((s) => s.pushToast);
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const query = encodeConditions(selectConditions(useAppStore.getState()));
    const url = `${window.location.origin}${window.location.pathname}?${query}`;

    // アドレスバーも同じ状態にしておく（リロードしても条件が残る）
    window.history.replaceState(null, '', `?${query}`);

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      pushToast('success', '共有リンクをコピーしました');
    } catch {
      // クリップボードが使えない環境（非 HTTPS 等）ではURLだけ更新して案内する
      pushToast('info', 'アドレスバーのURLが現在の条件に更新されました');
    }
  };

  return (
    <Button onClick={() => void share()} title="現在の条件をURLとしてコピー">
      {copied ? 'コピー済み' : '共有'}
    </Button>
  );
}
