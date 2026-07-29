import { ATTRIBUTIONS } from '../config';
import { IsochronePanel } from './IsochronePanel';
import { OriginPanel } from './OriginPanel';
import { OverlayPanel } from './OverlayPanel';
import { PoiPanel } from './PoiPanel';
import { PricePanel } from './PricePanel';
import { ShareButton } from './ShareButton';

/** FR-6.1: 条件設定のサイドパネル（モバイルではボトムシートの中身になる） */
export function SidePanel() {
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div>
          <h1 className="text-base font-bold tracking-tight text-slate-900">AreaScope</h1>
          <p className="text-[11px] text-slate-500">条件の重なりから住むエリアを探す</p>
        </div>
        <ShareButton />
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <OriginPanel />
        <IsochronePanel />
        <PoiPanel />
        <OverlayPanel />
        <PricePanel />
        <Footer />
      </div>
    </div>
  );
}

/** NFR-9: ライセンス・出典表記 */
function Footer() {
  return (
    <footer className="border-t border-slate-200 px-4 py-3 text-[10px] leading-relaxed text-slate-500">
      <p>
        地図: <span dangerouslySetInnerHTML={{ __html: ATTRIBUTIONS.basemap }} /> ／ POI:{' '}
        <span dangerouslySetInnerHTML={{ __html: ATTRIBUTIONS.poi }} />
      </p>
      <p className="mt-1">
        地価: 国土交通省 不動産情報ライブラリ ／ 住所検索: 国土地理院 住所検索API
      </p>
      <p className="mt-1">
        等時線は経路探索サービスの推定値です。実際の所要時間とは異なる場合があります。
      </p>
    </footer>
  );
}
