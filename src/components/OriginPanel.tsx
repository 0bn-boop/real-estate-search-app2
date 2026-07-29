import { MAX_ORIGINS, ORIGIN_COLORS } from '../config';
import { useAppStore } from '../store/useAppStore';
import { SearchBox } from './SearchBox';
import { Button, Hint, Section } from './ui';

/** FR-2.1: 起点（職場など）の指定。地図クリックまたは検索結果から登録する */
export function OriginPanel() {
  const origins = useAppStore((s) => s.origins);
  const removeOrigin = useAppStore((s) => s.removeOrigin);

  return (
    <Section title="起点を指定" step={1}>
      <SearchBox />

      <ul className="mt-3 space-y-1.5">
        {origins.map((origin, index) => (
          <li
            key={origin.id}
            className="flex items-center gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2"
          >
            <span
              aria-hidden
              className="h-3 w-3 shrink-0 rounded-full"
              style={{ background: ORIGIN_COLORS[index] ?? ORIGIN_COLORS[0] }}
            />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm text-slate-800" title={origin.label}>
                {origin.label}
              </span>
              <span className="block text-[11px] text-slate-500">
                {origin.lat.toFixed(4)}, {origin.lng.toFixed(4)}
              </span>
            </span>
            <Button
              variant="ghost"
              onClick={() => removeOrigin(origin.id)}
              title={`${origin.label} を削除`}
            >
              削除
            </Button>
          </li>
        ))}
      </ul>

      {origins.length === 0 && (
        <div className="mt-3">
          <Hint>地図をクリックするか、上の検索から起点を指定してください。</Hint>
        </div>
      )}

      {origins.length > 0 && origins.length < MAX_ORIGINS && (
        <p className="mt-2 text-xs text-slate-500">
          共働きなど2拠点で絞り込む場合は、もう1つ起点を追加できます（最大{MAX_ORIGINS}つ）。
        </p>
      )}

      {origins.length >= MAX_ORIGINS && (
        <p className="mt-2 text-xs text-slate-500">
          起点は最大{MAX_ORIGINS}つです。マーカーはドラッグで移動できます。
        </p>
      )}
    </Section>
  );
}
