/**
 * 5.4 フォールバック: openrouteservice アダプタ。
 * 公共交通には非対応なので `walking` のみを扱う。
 * TravelTime が使えない環境では、アプリ全体がこの「徒歩等時線モード」へ縮退する。
 */

import { ENDPOINTS } from '../../config';
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import type { IsochroneBand, IsochroneProvider, IsochroneRequest, TravelMode } from '../../types';
import { postViaProxy } from '../proxyClient';

/** ORS の徒歩 isochrone は 3600 秒（60分）が上限 */
const MAX_SECONDS = 3600;
/** ORS は 1 リクエストあたり最大 10 区間 */
const MAX_INTERVALS = 10;

interface OrsGeoJson extends FeatureCollection<Polygon | MultiPolygon> {
  features: Array<
    FeatureCollection<Polygon | MultiPolygon>['features'][number] & {
      properties: { value?: number } | null;
    }
  >;
}

export const openRouteServiceProvider: IsochroneProvider = {
  id: 'openrouteservice',

  supports(mode: TravelMode) {
    return mode === 'walking';
  },

  async fetchIsochrone(req: IsochroneRequest, signal?: AbortSignal): Promise<IsochroneBand[]> {
    const minutes = [...new Set(req.minutes)]
      .filter((m) => Number.isFinite(m) && m > 0 && m * 60 <= MAX_SECONDS)
      .sort((a, b) => a - b)
      .slice(0, MAX_INTERVALS);

    if (minutes.length === 0) return [];

    const body = {
      // 付録B-3: GeoJSON の座標順は [lng, lat]
      locations: [[req.origin.lng, req.origin.lat]],
      range: minutes.map((m) => m * 60),
      range_type: 'time',
      units: 'm',
      location_type: 'start',
      smoothing: 10,
    };

    const geojson = await postViaProxy<OrsGeoJson>(
      ENDPOINTS.travelTimeProxy,
      'openrouteservice',
      body,
      signal
    );

    return mapFeaturesToBands(geojson, minutes);
  },
};

function mapFeaturesToBands(geojson: OrsGeoJson, minutes: number[]): IsochroneBand[] {
  const features = geojson?.features ?? [];
  const bands: IsochroneBand[] = [];

  features.forEach((feature, index) => {
    const seconds = feature.properties?.value;
    const resolved = Number.isFinite(seconds)
      ? Math.round((seconds as number) / 60)
      : minutes[index];
    if (resolved === undefined || !Number.isFinite(resolved)) return;
    if (!feature.geometry) return;

    bands.push({
      minutes: resolved,
      polygon: { type: 'Feature', properties: { minutes: resolved }, geometry: feature.geometry },
    });
  });

  return bands.sort((a, b) => a.minutes - b.minutes);
}
