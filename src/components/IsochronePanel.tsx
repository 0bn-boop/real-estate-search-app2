import { BAND_FALLBACK_STYLE, BAND_STYLES, TIME_BANDS, TRAVEL_MODES } from '../config';
import { departureLabel } from '../providers/departure';
import type { TravelMode } from '../types';
import { useAppStore } from '../store/useAppStore';
import { ChipGroup, Hint, Section, Spinner } from './ui';

/** FR-2.2〜2.5: 移動モードと到達時間バンドの設定 */
export function IsochronePanel() {
  const travelMode = useAppStore((s) => s.travelMode);
  const setTravelMode = useAppStore((s) => s.setTravelMode);
  const bands = useAppStore((s) => s.bands);
  const toggleBand = useAppStore((s) => s.toggleBand);
  const loading = useAppStore((s) => s.loading.isochrone);
  const degradedNotice = useAppStore((s) => s.degradedNotice);
  const origins = useAppStore((s) => s.origins);

  return (
    <Section
      title="通勤時間で絞る"
      step={2}
      action={loading ? <Spinner label="計算中…" /> : undefined}
    >
      <div className="space-y-3">
        <div>
          <p className="mb-1.5 text-xs text-slate-600">移動モード</p>
          <ChipGroup
            ariaLabel="移動モード"
            multiple={false}
            options={TRAVEL_MODES.map((m) => ({ value: m.id, label: m.label, title: m.hint }))}
            selected={[travelMode]}
            onToggle={(value) => setTravelMode(value as TravelMode)}
          />
          <p className="mt-1 text-[11px] text-slate-500">{departureLabel()}で計算します</p>
        </div>

        <div>
          <p className="mb-1.5 text-xs text-slate-600">到達時間（複数選択可）</p>
          <ChipGroup
            ariaLabel="到達時間バンド"
            options={TIME_BANDS.map((m) => ({ value: String(m), label: `${m}分` }))}
            selected={bands.map(String)}
            onToggle={(value) => toggleBand(Number(value))}
          />
        </div>

        {bands.length > 0 && (
          <ul className="space-y-1" aria-label="等時線の凡例">
            {[...bands]
              .sort((a, b) => a - b)
              .map((minutes) => {
                const style = BAND_STYLES[minutes] ?? BAND_FALLBACK_STYLE;
                return (
                  <li key={minutes} className="flex items-center gap-2 text-xs text-slate-600">
                    <span
                      aria-hidden
                      className="h-3 w-6 rounded-sm border"
                      style={{
                        background: style.fill,
                        opacity: 0.35 + style.opacity,
                        borderColor: style.line,
                        borderStyle: style.dash.length > 1 ? 'dashed' : 'solid',
                      }}
                    />
                    {minutes}分以内
                  </li>
                );
              })}
          </ul>
        )}

        {bands.length === 0 && <Hint tone="warn">到達時間を1つ以上選んでください。</Hint>}

        {degradedNotice && (
          <Hint tone="warn">
            {degradedNotice}。徒歩のみの等時線を表示しています（公共交通の到達圏ではありません）。
          </Hint>
        )}

        {origins.length === 0 && <Hint>起点を指定すると等時線が描画されます。</Hint>}
      </div>
    </Section>
  );
}
