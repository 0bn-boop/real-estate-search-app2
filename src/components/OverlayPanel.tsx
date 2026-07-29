import { INTERSECTION_STYLE } from '../config';
import { useAppStore } from '../store/useAppStore';
import { Hint, Section, Spinner, Toggle } from './ui';

/** FR-4: 積集合（重なり抽出）モード */
export function OverlayPanel() {
  const overlayMode = useAppStore((s) => s.overlayMode);
  const setOverlayMode = useAppStore((s) => s.setOverlayMode);
  const intersection = useAppStore((s) => s.intersection);
  const loading = useAppStore((s) => s.loading.intersect);
  const isochroneCount = useAppStore((s) => Object.keys(s.isochrones).length);
  const bufferCount = useAppStore(
    (s) => Object.values(s.poiBuffers).filter((b) => b !== null && b !== undefined).length
  );

  const activeLayers = isochroneCount + bufferCount;
  const empty = overlayMode && intersection !== null && intersection.polygon === null;

  return (
    <Section
      title="重なりを抽出"
      step={4}
      action={loading ? <Spinner label="計算中…" /> : undefined}
    >
      <Toggle
        checked={overlayMode}
        onChange={setOverlayMode}
        label="重なり抽出モード"
        description="すべての条件を満たす面だけを強調し、それ以外を減光します"
      />

      {overlayMode && activeLayers === 0 && (
        <div className="mt-2">
          <Hint tone="warn">重ねる条件がありません。等時線かPOIカテゴリを有効にしてください。</Hint>
        </div>
      )}

      {/* FR-4.3: 空集合の明示 */}
      {empty && (
        <div className="mt-2">
          <Hint tone="warn">
            条件を満たすエリアがありません。条件を緩めてください（到達時間を延ばす／カテゴリを減らす／バッファ半径を広げる）。
          </Hint>
        </div>
      )}

      {/* FR-4.5: 積集合の面積 */}
      {overlayMode && intersection?.polygon && (
        <div className="mt-3 rounded-md border border-orange-200 bg-orange-50 px-3 py-2.5">
          <div className="flex items-baseline gap-2">
            <span
              aria-hidden
              className="h-3 w-3 rounded-sm border border-white"
              style={{ background: INTERSECTION_STYLE.fill }}
            />
            <span className="text-xs text-orange-900">条件を満たすエリア</span>
          </div>
          <p className="mt-1 text-2xl font-bold tabular-nums text-orange-900">
            {formatArea(intersection.areaKm2)}
            <span className="ml-1 text-sm font-semibold">km²</span>
          </p>
          {intersection.contributors.length > 0 && (
            <p className="mt-1 text-[11px] leading-relaxed text-orange-800">
              {intersection.contributors.join(' ∩ ')}
            </p>
          )}
        </div>
      )}

      {!overlayMode && activeLayers > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          現在 {activeLayers} レイヤーが有効です。ONにすると積集合を計算します。
        </p>
      )}
    </Section>
  );
}

function formatArea(km2: number): string {
  if (km2 >= 100) return km2.toFixed(0);
  if (km2 >= 10) return km2.toFixed(1);
  return km2.toFixed(2);
}
