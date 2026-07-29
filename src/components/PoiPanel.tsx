import { BUFFER_RADII, MIN_POI_ZOOM, POI_CATEGORIES } from '../config';
import { shapeFor } from '../map/icons';
import type { PoiCategoryId } from '../types';
import { useAppStore } from '../store/useAppStore';
import { ChipGroup, Hint, Section, Spinner, Toggle } from './ui';

const WALK_MINUTES: Record<number, string> = { 400: '徒歩5分', 800: '徒歩10分', 1200: '徒歩15分' };

/** FR-3: POI カテゴリのON/OFFとバッファ半径 */
export function PoiPanel() {
  const activeCategories = useAppStore((s) => s.activeCategories);
  const toggleCategory = useAppStore((s) => s.toggleCategory);
  const bufferRadius = useAppStore((s) => s.bufferRadius);
  const setBufferRadius = useAppStore((s) => s.setBufferRadius);
  const loading = useAppStore((s) => s.loading.poi);
  const zoomTooLow = useAppStore((s) => s.poiZoomTooLow);
  const poiCount = useAppStore((s) => s.pois.length);

  return (
    <Section
      title="生活インフラで絞る"
      step={3}
      action={loading ? <Spinner label="取得中…" /> : undefined}
    >
      <div className="space-y-3">
        <div>
          <p className="mb-1.5 text-xs text-slate-600">徒歩圏（バッファ半径）</p>
          <ChipGroup
            ariaLabel="バッファ半径"
            multiple={false}
            options={BUFFER_RADII.map((r) => ({
              value: String(r),
              label: `${r}m`,
              title: WALK_MINUTES[r] ?? `${r}m`,
            }))}
            selected={[String(bufferRadius)]}
            onToggle={(value) => setBufferRadius(Number(value))}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            {WALK_MINUTES[bufferRadius] ?? ''}相当の圏内を面として重ねます
          </p>
        </div>

        <div>
          <p className="mb-1 text-xs text-slate-600">カテゴリ</p>
          <div className="space-y-0.5">
            {POI_CATEGORIES.map((category) => (
              <Toggle
                key={category.id}
                checked={activeCategories.includes(category.id)}
                onChange={() => toggleCategory(category.id as PoiCategoryId)}
                label={
                  <span className="flex items-center gap-2">
                    <ShapeSwatch color={category.color} category={category.id} />
                    {category.label}
                  </span>
                }
              />
            ))}
          </div>
        </div>

        {/* FR-3.2: bbox が広すぎる場合の案内 */}
        {zoomTooLow && activeCategories.length > 0 && (
          <Hint tone="warn">
            表示範囲が広すぎます。ズームインしてください（ズーム {MIN_POI_ZOOM} 以上で取得します）。
          </Hint>
        )}

        {!zoomTooLow && activeCategories.length > 0 && !loading && (
          <p className="text-xs text-slate-500">表示範囲内に {poiCount} 件</p>
        )}
      </div>
    </Section>
  );
}

/** NFR-7: 凡例でも色だけでなく形で区別できるようにする */
function ShapeSwatch({ color, category }: { color: string; category: PoiCategoryId }) {
  const shape = shapeFor(category);
  const common = { fill: color, stroke: '#ffffff', strokeWidth: 1.5 };

  return (
    <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden focusable="false">
      {shape === 'square' && <rect x="4" y="4" width="12" height="12" {...common} />}
      {shape === 'circle' && <circle cx="10" cy="10" r="6.5" {...common} />}
      {shape === 'triangle' && <polygon points="10,3 17,16 3,16" {...common} />}
      {shape === 'diamond' && <polygon points="10,2 18,10 10,18 2,10" {...common} />}
      {shape === 'plus' && <polygon points={PLUS_POINTS} {...common} />}
      {shape === 'cross' && (
        <polygon points={PLUS_POINTS} {...common} transform="rotate(45 10 10)" />
      )}
    </svg>
  );
}

const PLUS_POINTS =
  '7.5,2 12.5,2 12.5,7.5 18,7.5 18,12.5 12.5,12.5 12.5,18 7.5,18 7.5,12.5 2,12.5 2,7.5 7.5,7.5';
