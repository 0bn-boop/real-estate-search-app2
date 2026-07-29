/**
 * 5.4 実装方針: 等時線取得部を `IsochroneProvider` で抽象化し、
 * TravelTime / openrouteservice をアダプタとして差し替え可能にする。
 *
 * この層の責務は「どのアダプタを使うか」と「縮退」の判断のみ:
 *
 *   transit を要求 → TravelTime
 *     └ 未設定 / 枠超過 (402,429) / 5xx → openrouteservice の徒歩へ自動縮退
 *   walking を要求 → openrouteservice（無ければ TravelTime）
 *
 * 縮退が起きたことは `degraded` として呼び出し側へ伝え、UI で明示する（NFR-8）。
 */

import { CACHE_TTL_MS } from '../../config';
import { TtlCache, isochroneCacheKey } from '../../utils/cache';
import { ProxyError, UNCONFIGURED } from '../proxyClient';
import type { IsochroneBand, IsochroneProvider, IsochroneRequest, TravelMode } from '../../types';
import { fixtureIsochroneProvider } from './fixture';
import { openRouteServiceProvider } from './openRouteService';
import { travelTimeProvider } from './travelTime';

export interface IsochroneFetchResult {
  bands: IsochroneBand[];
  providerId: IsochroneProvider['id'];
  /** 要求どおりのモードで取れなかった場合の説明（UI 表示用） */
  degradedTo?: TravelMode;
  degradedReason?: string;
}

const useFixtures = import.meta.env['VITE_USE_FIXTURES'] === '1';

const cache = new TtlCache<IsochroneFetchResult>(CACHE_TTL_MS.isochrone);

/** テストから差し替えられるようにしておく */
export function listProviders(): IsochroneProvider[] {
  if (useFixtures) return [fixtureIsochroneProvider];
  return [travelTimeProvider, openRouteServiceProvider];
}

/**
 * FR-2.6: 同一パラメータでの再リクエストを抑止する。
 * キーは 起点座標＋モード＋時間の組。
 */
export async function fetchIsochrone(
  req: IsochroneRequest,
  signal?: AbortSignal
): Promise<IsochroneFetchResult> {
  const key = isochroneCacheKey(req.origin, req.mode, req.minutes, 'auto');
  return cache.getOrCreate(key, () => resolve(req, signal));
}

export function isIsochroneCached(req: IsochroneRequest): boolean {
  return cache.has(isochroneCacheKey(req.origin, req.mode, req.minutes, 'auto'));
}

export function clearIsochroneCache(): void {
  cache.clear();
}

async function resolve(
  req: IsochroneRequest,
  signal?: AbortSignal
): Promise<IsochroneFetchResult> {
  const providers = listProviders();
  const primary = providers.find((p) => p.supports(req.mode));

  if (primary) {
    try {
      const bands = await primary.fetchIsochrone(req, signal);
      if (bands.length > 0) return { bands, providerId: primary.id };
      throw new Error('等時線が空でした');
    } catch (err) {
      if (isAbort(err)) throw err;
      if (req.mode !== 'transit' || !shouldDegrade(err)) throw err;

      // transit が取れないときだけ徒歩へ縮退する
      const walker = providers.find((p) => p.id !== primary.id && p.supports('walking'));
      if (!walker) throw err;

      const bands = await walker.fetchIsochrone({ ...req, mode: 'walking' }, signal);
      return {
        bands,
        providerId: walker.id,
        degradedTo: 'walking',
        degradedReason: describe(err),
      };
    }
  }

  // 要求モードを直接扱えるアダプタが無い（= transit 用のキーが無い構成）
  const walker = providers.find((p) => p.supports('walking'));
  if (!walker) throw new Error('利用可能な等時線プロバイダがありません');

  const bands = await walker.fetchIsochrone({ ...req, mode: 'walking' }, signal);
  return {
    bands,
    providerId: walker.id,
    ...(req.mode === 'transit'
      ? {
          degradedTo: 'walking' as const,
          degradedReason: '公共交通の等時線プロバイダが未設定です',
        }
      : {}),
  };
}

/** 縮退してよい失敗か（設定漏れ・無料枠超過・上流障害）を判定する */
function shouldDegrade(err: unknown): boolean {
  if (err instanceof ProxyError) {
    if (err.code === UNCONFIGURED) return true;
    // 402/429 = 無料枠・レート超過、5xx = 上流障害
    return err.status === 402 || err.status === 429 || err.status >= 500;
  }
  // ネットワーク断なども縮退を試す価値がある
  return err instanceof TypeError;
}

function describe(err: unknown): string {
  if (err instanceof ProxyError && err.code === UNCONFIGURED) {
    return '公共交通の等時線プロバイダが未設定です';
  }
  if (err instanceof ProxyError && (err.status === 402 || err.status === 429)) {
    return '公共交通の等時線が無料枠の上限に達しました';
  }
  return err instanceof Error ? err.message : '公共交通の等時線を取得できませんでした';
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}
