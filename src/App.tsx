import { useEffect, useState } from 'react';
import { MapView } from './map/MapView';
import { Onboarding } from './components/Onboarding';
import { SidePanel } from './components/SidePanel';
import { Toasts } from './components/Toasts';
import { hydrateStore } from './hydrate';
import { useDataEffects } from './store/effects';
import { useIsMobile } from './components/useMediaQuery';
import { useAppStore } from './store/useAppStore';

/**
 * FR-6.1: 左サイドパネル（条件設定）＋ 右メイン地図。
 * モバイル（<768px）ではサイドパネルをボトムシート化する。
 */
export default function App() {
  const hydrated = useAppStore((s) => s.hydrated);

  useEffect(() => {
    if (!useAppStore.getState().hydrated) hydrateStore();
  }, []);

  useDataEffects();

  const isMobile = useIsMobile();

  return (
    <div className="flex h-full flex-col md:flex-row">
      {!isMobile && (
        <aside className="w-[360px] shrink-0 border-r border-slate-200 bg-white">
          <SidePanel />
        </aside>
      )}

      <main className="relative min-h-0 flex-1">
        <MapView />
        {isMobile && hydrated && <BottomSheet />}
      </main>

      <Toasts />
      <Onboarding />
    </div>
  );
}

/** モバイル用のボトムシート。ハンドルをタップで開閉する */
function BottomSheet() {
  const [open, setOpen] = useState(false);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0">
      <div
        className={[
          'bottom-sheet pointer-events-auto flex flex-col rounded-t-2xl bg-white transition-[height] duration-200',
          open ? 'h-[62vh]' : 'h-14',
        ].join(' ')}
      >
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-conditions"
          className="flex h-14 shrink-0 items-center justify-center gap-2 rounded-t-2xl text-sm font-semibold text-slate-700"
        >
          <span aria-hidden className="h-1 w-9 rounded-full bg-slate-300" />
          <span>{open ? '条件を閉じる' : '条件を設定'}</span>
        </button>

        <div
          id="mobile-conditions"
          hidden={!open}
          className="min-h-0 flex-1 overflow-y-auto border-t border-slate-200"
        >
          <SidePanel />
        </div>
      </div>
    </div>
  );
}
