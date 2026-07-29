import { PRICE_BREAKS, PRICE_COLORS, PRICE_GREY, PRICE_SLIDER } from '../config';
import { useAppStore } from '../store/useAppStore';
import { Hint, Section, Slider, Spinner, Toggle } from './ui';

/** FR-5: 地価レイヤーと閾値スライダー */
export function PricePanel() {
  const visible = useAppStore((s) => s.priceLayerVisible);
  const setVisible = useAppStore((s) => s.setPriceLayerVisible);
  const threshold = useAppStore((s) => s.priceThreshold);
  const setThreshold = useAppStore((s) => s.setPriceThreshold);
  const loading = useAppStore((s) => s.loading.price);
  const points = useAppStore((s) => s.pricePoints);
  const isSample = useAppStore((s) => s.priceIsSample);

  const over = points.filter((p) => p.pricePerSqm / 10_000 > threshold).length;

  return (
    <Section
      title="予算で絞る（地価）"
      step={5}
      action={loading ? <Spinner label="取得中…" /> : undefined}
    >
      <Toggle
        checked={visible}
        onChange={setVisible}
        label="地価公示ポイントを表示"
        description="㎡単価を5段階で色分けします"
      />

      {visible && (
        <div className="mt-3 space-y-3">
          <Slider
            label="予算の上限"
            value={threshold}
            min={PRICE_SLIDER.min}
            max={PRICE_SLIDER.max}
            step={PRICE_SLIDER.step}
            onChange={setThreshold}
            valueLabel={
              threshold >= PRICE_SLIDER.max ? '上限なし' : `${threshold} 万円/㎡ 以下`
            }
          />

          <ul className="flex flex-wrap gap-x-3 gap-y-1" aria-label="地価の凡例">
            {PRICE_COLORS.map((color, index) => (
              <li key={color} className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <span
                  aria-hidden
                  className="h-3 w-3 rounded-full border border-slate-400"
                  style={{ background: color }}
                />
                {legendLabel(index)}
              </li>
            ))}
            <li className="flex items-center gap-1.5 text-[11px] text-slate-600">
              <span
                aria-hidden
                className="h-3 w-3 rounded-full border border-slate-400"
                style={{ background: PRICE_GREY }}
              />
              予算超過
            </li>
          </ul>

          {!loading && (
            <p className="text-xs text-slate-500">
              表示範囲内に {points.length} 地点
              {threshold < PRICE_SLIDER.max && `（うち予算超過 ${over} 地点）`}
            </p>
          )}

          {isSample && (
            <Hint tone="warn">
              不動産情報ライブラリの API キーが未設定のため、サンプルデータを表示しています。
              実データを使うには <code>REINFOLIB_API_KEY</code> を設定してください。
            </Hint>
          )}

          <Hint>
            MVP ではポイントの色分けのみで、エリア補間は行いません。周辺の相場感の目安としてご利用ください。
          </Hint>
        </div>
      )}
    </Section>
  );
}

function legendLabel(index: number): string {
  const lower = index === 0 ? 0 : PRICE_BREAKS[index - 1];
  const upper = PRICE_BREAKS[index];
  if (upper === undefined) return `${lower}万円〜`;
  return `〜${upper}万円`;
}
