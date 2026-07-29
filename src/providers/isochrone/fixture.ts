/**
 * Step 3: 開発時に UI を先行実装するためのフィクスチャアダプタ。
 * `VITE_USE_FIXTURES=1` のときだけ有効になる（本番で無音のダミー表示にならないように）。
 *
 * fixtures/isochrone_sample.geojson は大阪駅中心の同心円なので、
 * 要求された起点との差分だけ座標を平行移動して返す。
 */

import type { MultiPolygon, Polygon, Position } from 'geojson';
import type { IsochroneBand, IsochroneProvider, IsochroneRequest } from '../../types';
// `.geojson` は Vite の JSON 変換対象外なので raw で読み込んで自前で parse する
import sampleRaw from '../../../fixtures/isochrone_sample.geojson?raw';

interface SampleFile {
  origin: { lat: number; lng: number };
  features: Array<{
    properties: { minutes: number };
    geometry: Polygon | MultiPolygon;
  }>;
}

const file = JSON.parse(sampleRaw) as SampleFile;

export const fixtureIsochroneProvider: IsochroneProvider = {
  id: 'fixture',

  supports() {
    return true;
  },

  async fetchIsochrone(req: IsochroneRequest): Promise<IsochroneBand[]> {
    const dLat = req.origin.lat - file.origin.lat;
    const dLng = req.origin.lng - file.origin.lng;
    const wanted = new Set(req.minutes);

    // 実 API の体感に近づけるためわずかに遅延させる
    await new Promise((resolve) => setTimeout(resolve, 120));

    return file.features
      .filter((f) => wanted.has(f.properties.minutes))
      .map((f) => ({
        minutes: f.properties.minutes,
        polygon: {
          type: 'Feature' as const,
          properties: { minutes: f.properties.minutes },
          geometry: translateGeometry(f.geometry, dLng, dLat),
        },
      }))
      .sort((a, b) => a.minutes - b.minutes);
  },
};

function translateGeometry<T extends Polygon | MultiPolygon>(
  geometry: T,
  dLng: number,
  dLat: number
): T {
  const shift = (node: unknown): unknown => {
    if (!Array.isArray(node)) return node;
    if (typeof node[0] === 'number') {
      const [lng, lat] = node as Position;
      return [(lng ?? 0) + dLng, (lat ?? 0) + dLat];
    }
    return node.map(shift);
  };
  return { ...geometry, coordinates: shift(geometry.coordinates) } as T;
}
