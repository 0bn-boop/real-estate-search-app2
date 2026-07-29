/**
 * NFR-4: 等時線 API のキープロキシ。
 *
 * クライアント側のアダプタ（src/providers/isochrone/*）が上流の
 * リクエストボディを組み立て、この関数は認証情報を差し込んで転送するだけ。
 * 転送先は下の allowlist に固定してあり、任意 URL へは中継しない。
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import { badRequest, methodNotAllowed, readJsonBody, relay, unconfigured } from './_shared';

const UPSTREAM = {
  traveltime: 'https://api.traveltimeapp.com/v4/time-map',
  openrouteservice: 'https://api.openrouteservice.org/v2/isochrones/foot-walking',
} as const;

type ProviderId = keyof typeof UPSTREAM;

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') return methodNotAllowed(res);

  const provider = String(req.query['provider'] ?? '');
  if (!isProvider(provider)) {
    return badRequest(res, '不明な provider です');
  }

  const body = readJsonBody(req);

  if (provider === 'traveltime') {
    const appId = process.env['TRAVELTIME_APP_ID'];
    const apiKey = process.env['TRAVELTIME_API_KEY'];
    if (!appId || !apiKey) {
      return unconfigured(res, ['TRAVELTIME_APP_ID', 'TRAVELTIME_API_KEY']);
    }
    const upstream = await fetch(UPSTREAM.traveltime, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // GeoJSON で受け取る（アダプタ側がそれ前提でパースする）
        Accept: 'application/geo+json',
        'X-Application-Id': appId,
        'X-Api-Key': apiKey,
      },
      body: JSON.stringify(body),
    });
    return relay(res, upstream, 'TravelTime API');
  }

  const orsKey = process.env['ORS_API_KEY'];
  if (!orsKey) return unconfigured(res, ['ORS_API_KEY']);

  const upstream = await fetch(UPSTREAM.openrouteservice, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/geo+json, application/json',
      Authorization: orsKey,
    },
    body: JSON.stringify(body),
  });
  return relay(res, upstream, 'openrouteservice');
}

function isProvider(value: string): value is ProviderId {
  return Object.prototype.hasOwnProperty.call(UPSTREAM, value);
}
