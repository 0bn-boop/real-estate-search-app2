/**
 * FR-6.2 / 6.3: 起動時の条件復元。
 *
 * 優先順位は URL > LocalStorage > デフォルト。
 * 共有リンクを開いたときに、その端末の前回条件で上書きされないようにするため。
 */

import { STORAGE_KEY } from './config';
import { useAppStore } from './store/useAppStore';
import { DEFAULT_CONDITIONS, decodeConditions, type Conditions } from './utils/urlState';

export function loadInitialConditions(search: string = window.location.search): Conditions {
  if (search && search.length > 1) {
    return decodeConditions(search);
  }

  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return decodeConditions(stored);
  } catch {
    // LocalStorage が読めない環境ではデフォルトで起動する
  }

  return { ...DEFAULT_CONDITIONS, view: { ...DEFAULT_CONDITIONS.view } };
}

export function hydrateStore(): void {
  useAppStore.getState().hydrate(loadInitialConditions());
}
