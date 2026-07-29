/**
 * FR-5.1 / 5.6: 国土交通省「不動産情報ライブラリ」の地価公示ポイント API アダプタ。
 *
 * この API はタイル (z/x/y) 単位で GeoJSON を返し、z は 13〜15 に限られる。
 * そのため bbox を z=13 のタイル集合に分解して取得し、結果を結合する。
 * 認証ヘッダの付与は `/api/price-points` の Serverless Function が行う（NFR-4）。
 *
 * ⚠️ プロパティ名は API 仕様の変更を受けやすいため、
 * 「価格らしきキーを候補から探す」寛容なパースにしてある（付録B-1）。
 */

import type { FeatureCollection, Point } from 'geojson';
import { ENDPOINTS } from '../../config';
import type { BBox, PricePoint, PricePointProvider } from '../../types';
import { postViaProxy } from '../proxyClient';

const TILE_ZOOM = 13;
/** 1回の描画で取得するタイル数の上限（無料 API への配慮） */
const MAX_TILES = 12;

type PriceFeatureCollection = FeatureCollection<Point, Record<string, unknown>>;

/** 円/㎡ が入っている可能性のあるプロパティ名の候補 */
const PRICE_KEYS = [
  'u_current_years_price_ja',
  'current_years_price',
  'u_current_years_price',
  'price',
];

const ADDRESS_KEYS = ['standard_lot_number_ja', 'address', 'u_address', 'location'];
const YEAR_KEYS = ['target_year_name_ja', 'year', 'price_year'];

export const reinfolibProvider: PricePointProvider = {
  id: 'reinfolib',

  async fetchPricePoints(bbox: BBox, signal?: AbortSignal): Promise<PricePoint[]> {
    const tiles = tilesForBBox(bbox, TILE_ZOOM).slice(0, MAX_TILES);
    if (tiles.length === 0) return [];

    const collections = await Promise.all(
      tiles.map((tile) =>
        postViaProxy<PriceFeatureCollection>(
          ENDPOINTS.reinfolibProxy,
          'reinfolib',
          { z: TILE_ZOOM, x: tile.x, y: tile.y },
          signal
        )
      )
    );

    const seen = new Set<string>();
    const points: PricePoint[] = [];

    for (const collection of collections) {
      for (const feature of collection?.features ?? []) {
        const parsed = toPricePoint(feature);
        if (!parsed || seen.has(parsed.id)) continue;
        seen.add(parsed.id);
        points.push(parsed);
      }
    }

    return points;
  },
};

function toPricePoint(feature: PriceFeatureCollection['features'][number]): PricePoint | null {
  const coords = feature.geometry?.coordinates;
  const lng = coords?.[0];
  const lat = coords?.[1];
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;

  const props = feature.properties ?? {};
  const pricePerSqm = firstNumber(props, PRICE_KEYS);
  if (pricePerSqm === null || pricePerSqm <= 0) return null;

  const year = firstNumber(props, YEAR_KEYS);

  return {
    id: String(props['point_id'] ?? feature.id ?? `${lat},${lng}`),
    lat,
    lng,
    pricePerSqm,
    address: firstString(props, ADDRESS_KEYS) ?? '(住所不明)',
    ...(year !== null ? { year } : {}),
  };
}

function firstNumber(props: Record<string, unknown>, keys: readonly string[]): number | null {
  for (const key of keys) {
    const parsed = toNumber(props[key]);
    if (parsed !== null) return parsed;
  }
  return null;
}

function firstString(props: Record<string, unknown>, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = props[key];
    if (typeof value === 'string' && value.length > 0) return value;
  }
  return null;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  // "1,234,000" や "令和8年" のような表記が混ざるため数字だけ取り出す
  const digits = value.replace(/[^\d.]/g, '');
  if (digits.length === 0) return null;
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : null;
}

interface Tile {
  x: number;
  y: number;
}

/** Web メルカトルの bbox → タイル座標範囲 */
export function tilesForBBox(bbox: BBox, zoom: number): Tile[] {
  const n = 2 ** zoom;
  const xMin = clamp(Math.floor(lngToTileX(bbox.west, n)), 0, n - 1);
  const xMax = clamp(Math.floor(lngToTileX(bbox.east, n)), 0, n - 1);
  // 緯度は北が小さい Y になるので north/south が入れ替わる
  const yMin = clamp(Math.floor(latToTileY(bbox.north, n)), 0, n - 1);
  const yMax = clamp(Math.floor(latToTileY(bbox.south, n)), 0, n - 1);

  const tiles: Tile[] = [];
  for (let x = xMin; x <= xMax; x++) {
    for (let y = yMin; y <= yMax; y++) {
      tiles.push({ x, y });
    }
  }
  return tiles;
}

function lngToTileX(lng: number, n: number): number {
  return ((lng + 180) / 360) * n;
}

function latToTileY(lat: number, n: number): number {
  const rad = (clamp(lat, -85.05112878, 85.05112878) * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n;
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}
