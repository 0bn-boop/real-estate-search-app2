/**
 * NFR-4 / FR-5.1: 不動産情報ライブラリ（地価公示ポイント）のキープロキシ。
 *
 * 上流はタイル (z/x/y) 単位の GeoJSON を返し、z は 13〜15 のみ対応。
 * 地価公示は毎年3月公表なので、当年のデータがまだ無い時期は前年へ遡って再試行する。
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { badRequest, methodNotAllowed, readJsonBody, unconfigured } from './_shared';

const UPSTREAM = 'https://www.reinfolib.mlit.go.jp/ex-api/external/XPT001';
const MIN_ZOOM = 13;
const MAX_ZOOM = 15;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') return methodNotAllowed(res);

  const apiKey = process.env['REINFOLIB_API_KEY'];
  if (!apiKey) return unconfigured(res, ['REINFOLIB_API_KEY']);

  const body = readJsonBody(req);
  const z = toInt(body['z']);
  const x = toInt(body['x']);
  const y = toInt(body['y']);

  if (z === null || x === null || y === null) return badRequest(res, 'z / x / y が必要です');
  if (z < MIN_ZOOM || z > MAX_ZOOM) {
    return badRequest(res, `z は ${MIN_ZOOM}〜${MAX_ZOOM} の範囲で指定してください`);
  }

  const thisYear = new Date().getFullYear();

  for (const year of [thisYear, thisYear - 1]) {
    const url =
      `${UPSTREAM}?response_format=geojson&z=${z}&x=${x}&y=${y}` +
      `&year=${year}&priceClassification=0`;

    const upstream = await fetch(url, {
      headers: { 'Ocp-Apim-Subscription-Key': apiKey },
    });

    if (!upstream.ok) {
      const detail = await upstream.text().catch(() => '');
      console.error(`[reinfolib] upstream ${upstream.status}: ${detail.slice(0, 500)}`);
      // 当年分が未公表なら前年で再試行する
      if (upstream.status === 404 && year === thisYear) continue;
      res.status(upstream.status).json({
        code: 'upstream_error',
        message: `不動産情報ライブラリ API がエラーを返しました (HTTP ${upstream.status})`,
      });
      return;
    }

    const json = (await upstream.json()) as { features?: unknown[] };
    const isEmpty = Array.isArray(json.features) && json.features.length === 0;
    if (isEmpty && year === thisYear) continue;

    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    res.status(200).json(json);
    return;
  }

  // 当年・前年とも取得できなかった場合は「データ無し」として空を返す
  res.setHeader('Cache-Control', 's-maxage=3600');
  res.status(200).json({ type: 'FeatureCollection', features: [] });
}

function toInt(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}
