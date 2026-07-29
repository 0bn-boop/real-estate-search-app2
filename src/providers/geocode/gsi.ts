/**
 * FR-1.4 / 5.7: 国土地理院 住所検索 API によるジオコーディング。
 * 無料・キー不要。CORS 許可済みなのでクライアントから直接叩ける。
 */

import { ENDPOINTS } from '../../config';
import type { GeocodeResult } from '../../types';

interface GsiFeature {
  // 付録B-3: 地理院 API のレスポンスも [lng, lat] 順（要確認事項だったが GeoJSON 準拠）
  geometry?: { coordinates?: [number, number] };
  properties?: { title?: string };
}

export async function geocode(query: string, signal?: AbortSignal): Promise<GeocodeResult[]> {
  const trimmed = query.trim();
  if (trimmed.length === 0) return [];

  const url = `${ENDPOINTS.gsiAddressSearch}?q=${encodeURIComponent(trimmed)}`;
  const response = await fetch(url, signal ? { signal } : {});
  if (!response.ok) {
    throw new Error(`住所検索に失敗しました (HTTP ${response.status})`);
  }

  const json: unknown = await response.json();
  if (!Array.isArray(json)) return [];

  return (json as GsiFeature[])
    .map(toResult)
    .filter((r): r is GeocodeResult => r !== null)
    .slice(0, 10);
}

function toResult(feature: GsiFeature): GeocodeResult | null {
  const coords = feature.geometry?.coordinates;
  const lng = coords?.[0];
  const lat = coords?.[1];
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  return {
    title: feature.properties?.title ?? '(名称不明)',
    lat,
    lng,
  };
}
