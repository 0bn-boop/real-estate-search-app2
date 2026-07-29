import { useSyncExternalStore } from 'react';

/**
 * FR-6.1 のレイアウト切り替え用。
 *
 * CSS だけで出し分けると条件パネルが DOM に2つ存在してしまい、
 * スクリーンリーダーが同じ操作を二重に読み上げる（NFR-7）。
 * そのため実際にレンダリングする側を JS 側で1つに決める。
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => {
      if (typeof window === 'undefined' || !window.matchMedia) return false;
      return window.matchMedia(query).matches;
    },
    () => false
  );
}

/** Tailwind の `md` ブレークポイント（768px）に合わせる */
export function useIsMobile(): boolean {
  return useMediaQuery('(max-width: 767px)');
}
