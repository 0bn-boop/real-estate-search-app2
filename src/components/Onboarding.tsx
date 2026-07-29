import { useState } from 'react';
import { ONBOARDING_KEY } from '../config';
import { Button } from './ui';

/** UI/UX方針: 初回訪問時のみ3ステップのオンボーディングを表示する */
const STEPS = [
  {
    title: '① 起点を決める',
    body: '職場や学校を地図クリックか住所検索で指定します。共働きなら2つまで登録できます。',
  },
  {
    title: '② 条件を足していく',
    body: '通勤時間とスーパー・病院などの徒歩圏を重ねます。条件を足すほど候補が絞られます。',
  },
  {
    title: '③ 重なりを抽出する',
    body: '「重なり抽出モード」をONにすると、すべての条件を満たす面だけがオレンジで強調されます。',
  },
] as const;

/** LocalStorage が使えない環境では表示しない（毎回出るのを避ける） */
function isFirstVisit(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) !== 'done';
  } catch {
    return false;
  }
}

export function Onboarding() {
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(isFirstVisit);

  if (!visible) return null;

  const close = () => {
    setVisible(false);
    try {
      localStorage.setItem(ONBOARDING_KEY, 'done');
    } catch {
      // 保存できなくても閉じられれば十分
    }
  };

  const current = STEPS[step];
  if (!current) return null;
  const isLast = step === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
        <p className="text-[11px] font-semibold tracking-wide text-orange-600">
          AREASCOPE ・ {step + 1} / {STEPS.length}
        </p>
        <h2 id="onboarding-title" className="mt-1 text-lg font-bold text-slate-900">
          {current.title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">{current.body}</p>

        <div className="mt-5 flex items-center justify-between">
          <Button variant="ghost" onClick={close}>
            スキップ
          </Button>
          <div className="flex gap-2">
            {step > 0 && <Button onClick={() => setStep(step - 1)}>戻る</Button>}
            <Button variant="primary" onClick={() => (isLast ? close() : setStep(step + 1))}>
              {isLast ? 'はじめる' : '次へ'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
