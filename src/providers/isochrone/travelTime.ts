/**
 * 5.4 第1候補: TravelTime API `time-map` アダプタ。
 * 公共交通＋徒歩に対応する唯一の候補なので、`transit` はこのアダプタが担う。
 *
 * リクエスト組み立てとレスポンス解釈はここ（クライアント側アダプタ）に置き、
 * 認証情報の付与だけを `/api/isochrone` の Serverless Function に任せる。
 */

import { ENDPOINTS } from '../../config';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { IsochroneBand, IsochroneProvider, IsochroneRequest, TravelMode } from '../../types';
import { nextDepartureIso } from '../departure';
import { postViaProxy } from '../proxyClient';

interface TravelTimeGeoJson extends FeatureCollection<Polygon | MultiPolygon> {
  features: Array<
    FeatureCollection<Polygon | MultiPolygon>['features'][number] & {
      properties: { search_id?: string } | null;
    }
  >;
}

const SEARCH_ID_PREFIX = 'band-';

export const travelTimeProvider: IsochroneProvider = {
  id: 'traveltime',

  supports(mode: TravelMode) {
    // TravelTime は公共交通・徒歩の双方に対応する
    return mode === 'transit' || mode === 'walking';
  },

  async fetchIsochrone(req: IsochroneRequest, signal?: AbortSignal): Promise<IsochroneBand[]> {
    const minutes = normalizeMinutes(req.minutes);
    if (minutes.length === 0) return [];

    const departureTime = nextDepartureIso();
    const transportation =
      req.mode === 'transit' ? { type: 'public_transport' } : { type: 'walking' };

    const body = {
      departure_searches: minutes.map((m) => ({
        id: `${SEARCH_ID_PREFIX}${m}`,
        coords: { lat: req.origin.lat, lng: req.origin.lng },
        departure_time: departureTime,
        travel_time: m * 60,
        transportation,
        level_of_detail: { scale_type: 'simple', level: 'medium' },
      })),
    };

    const geojson = await postViaProxy<TravelTimeGeoJson>(
      ENDPOINTS.travelTimeProxy,
      'traveltime',
      body,
      signal
    );

    return mapFeaturesToBands(geojson, minutes);
  },
};

/**
 * 応答の各 Feature をバンドへ対応づける。
 * `search_id` があればそれを優先し、無ければリクエスト順に対応させる。
 */
function mapFeaturesToBands(geojson: TravelTimeGeoJson, minutes: number[]): IsochroneBand[] {
  const features = geojson?.features ?? [];
  const bands: IsochroneBand[] = [];

  features.forEach((feature, index) => {
    const searchId = feature.properties?.search_id;
    const fromId = searchId?.startsWith(SEARCH_ID_PREFIX)
      ? Number(searchId.slice(SEARCH_ID_PREFIX.length))
      : NaN;
    const resolved = Number.isFinite(fromId) ? fromId : minutes[index];
    if (resolved === undefined || !Number.isFinite(resolved)) return;
    if (!feature.geometry) return;

    bands.push({
      minutes: resolved,
      polygon: { type: 'Feature', properties: { minutes: resolved }, geometry: feature.geometry },
    });
  });

  return bands.sort((a, b) => a.minutes - b.minutes);
}

function normalizeMinutes(minutes: readonly number[]): number[] {
  return [...new Set(minutes)].filter((m) => Number.isFinite(m) && m > 0).sort((a, b) => a - b);
}
