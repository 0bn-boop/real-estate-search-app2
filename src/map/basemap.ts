import type { StyleSpecification } from 'maplibre-gl';
import { ATTRIBUTIONS, ENDPOINTS } from '../config';

/**
 * FR-1.3: 地理院淡色地図をベースマップにする。
 * 出典表記はスタイル側の `attribution` に持たせ、AttributionControl から常時表示する（NFR-9）。
 *
 * 条件レイヤーを目立たせるため、ベースは彩度を落として敷く（UI/UX方針）。
 */
export const baseStyle: StyleSpecification = {
  version: 8,
  sources: {
    gsi: {
      type: 'raster',
      tiles: [ENDPOINTS.gsiPaleTiles],
      tileSize: 256,
      minzoom: 2,
      maxzoom: 18,
      attribution: ATTRIBUTIONS.basemap,
    },
  },
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': '#eef1f5' },
    },
    {
      id: 'gsi-pale',
      type: 'raster',
      source: 'gsi',
      paint: {
        'raster-opacity': 1,
        'raster-saturation': -0.25,
        'raster-contrast': -0.05,
      },
    },
  ],
};
