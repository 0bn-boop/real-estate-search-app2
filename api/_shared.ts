import type { VercelRequest, VercelResponse } from '@vercel/node';

/** サーバ側にキーが無いことをクライアントへ伝えるコード（縮退の判断に使う） */
export const UNCONFIGURED = 'provider_unconfigured';

export function methodNotAllowed(res: VercelResponse): void {
  res.setHeader('Allow', 'POST');
  res.status(405).json({ code: 'method_not_allowed', message: 'POST のみ受け付けます' });
}

export function unconfigured(res: VercelResponse, envNames: string[]): void {
  res.status(503).json({
    code: UNCONFIGURED,
    message: `サーバに ${envNames.join(' / ')} が設定されていません`,
  });
}

/** Vercel は JSON をパース済みで渡すが、raw string で来る場合にも備える */
export function readJsonBody(req: VercelRequest): Record<string, unknown> {
  const body = req.body;
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (body && typeof body === 'object') return body as Record<string, unknown>;
  return {};
}

/**
 * 上流のレスポンスをそのままクライアントへ返す。
 * 上流のエラーメッセージは秘匿情報を含みうるので、本文は返さずステータスだけ伝える。
 */
export async function relay(res: VercelResponse, upstream: Response, label: string): Promise<void> {
  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => '');
    console.error(`[${label}] upstream ${upstream.status}: ${detail.slice(0, 500)}`);
    res.status(upstream.status).json({
      code: 'upstream_error',
      message: `${label} がエラーを返しました (HTTP ${upstream.status})`,
    });
    return;
  }

  const json = await upstream.json();
  // 上流は同一パラメータなら同じ結果を返すので、CDN 側でも短時間キャッシュさせる
  res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=3600');
  res.status(200).json(json);
}

export function badRequest(res: VercelResponse, message: string): void {
  res.status(400).json({ code: 'bad_request', message });
}
