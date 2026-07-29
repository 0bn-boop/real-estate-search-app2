/**
 * FR-1.4: 住所・施設名のジオコーディング検索ボックス。
 * 候補を選ぶと地図が移動し、起点として登録される（FR-2.1）。
 */

import { useEffect, useId, useRef, useState } from 'react';
import { MAX_ORIGINS } from '../config';
import { geocode } from '../providers/geocode/gsi';
import type { GeocodeResult } from '../types';
import { canAddOrigin, useAppStore } from '../store/useAppStore';
import { Button, Spinner } from './ui';

export function SearchBox() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const listId = useId();
  const controllerRef = useRef<AbortController | null>(null);

  const setView = useAppStore((s) => s.setView);
  const addOrigin = useAppStore((s) => s.addOrigin);
  const pushToast = useAppStore((s) => s.pushToast);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const search = async () => {
    const trimmed = query.trim();
    if (trimmed.length === 0) return;

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoading(true);
    setSearched(true);
    try {
      const found = await geocode(trimmed, controller.signal);
      if (controller.signal.aborted) return;
      setResults(found);
      if (found.length === 0) pushToast('info', '該当する住所・施設が見つかりませんでした');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      // NFR-8: 検索が落ちても地図は操作可能なまま
      pushToast('error', '住所検索に失敗しました。ネットワークをご確認ください');
      setResults([]);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const select = (result: GeocodeResult) => {
    setView({ lat: result.lat, lng: result.lng, zoom: 14 });

    if (!canAddOrigin(useAppStore.getState())) {
      pushToast('info', `起点は最大${MAX_ORIGINS}つです。地図を移動しました`);
      setResults([]);
      return;
    }
    addOrigin({ label: result.title, lat: result.lat, lng: result.lng });
    setResults([]);
    setQuery('');
  };

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="flex gap-2"
        role="search"
      >
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="住所・駅名・施設名で検索"
          aria-label="住所・施設名で検索"
          aria-controls={listId}
          className="min-w-0 flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-sm outline-none focus:border-blue-500"
        />
        <Button type="submit" variant="primary" disabled={loading || query.trim().length === 0}>
          検索
        </Button>
      </form>

      {loading && (
        <div className="mt-2">
          <Spinner label="検索中…" />
        </div>
      )}

      {results.length > 0 && (
        <ul
          id={listId}
          className="mt-2 max-h-56 overflow-y-auto rounded-md border border-slate-200 bg-white"
        >
          {results.map((result) => (
            <li key={`${result.title}-${result.lat}-${result.lng}`}>
              <button
                type="button"
                onClick={() => select(result)}
                className="w-full px-2.5 py-2 text-left text-sm hover:bg-slate-50"
              >
                {result.title}
                <span className="block text-[11px] text-slate-500">
                  {result.lat.toFixed(4)}, {result.lng.toFixed(4)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {searched && !loading && results.length === 0 && (
        <p className="mt-2 text-xs text-slate-500">候補はありません</p>
      )}
    </div>
  );
}
