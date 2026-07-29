/**
 * 5.6: 不動産情報ライブラリの API キー申請には日数がかかりうるため、
 * サンプル GeoJSON で先に実装を進められるようにする。
 */

import type { FeatureCollection, Point } from 'geojson';
import type { BBox, PricePoint, PricePointProvider } from '../../types';
import sampleRaw from '../../../fixtures/price_points_sample.geojson?raw';

interface SampleProps {
  id: string;
  pricePerSqm: number;
  address: string;
  year?: number;
}

const file = JSON.parse(sampleRaw) as FeatureCollection<Point, SampleProps>;

const ALL: PricePoint[] = file.features.flatMap((feature) => {
  const [lng, lat] = feature.geometry.coordinates;
  if (typeof lat !== 'number' || typeof lng !== 'number') return [];
  return [
    {
      id: feature.properties.id,
      lat,
      lng,
      pricePerSqm: feature.properties.pricePerSqm,
      address: feature.properties.address,
      ...(feature.properties.year !== undefined ? { year: feature.properties.year } : {}),
    },
  ];
});

export const fixturePriceProvider: PricePointProvider = {
  id: 'fixture',

  async fetchPricePoints(bbox: BBox): Promise<PricePoint[]> {
    return ALL.filter(
      (p) => p.lat >= bbox.south && p.lat <= bbox.north && p.lng >= bbox.west && p.lng <= bbox.east
    );
  },
};
