/**
 * NFR-4: キーを要する API はクライアントから直接叩かず、
 * Vercel Serverless Function 経由でプロキシする。
 *
 * サーバ側は「認証情報を差し込んで転送するだけ」の薄いプロキシなので、
 * 上流のリクエスト組み立てとレスポンス解釈（＝アダプタの本体）は
 * `src/providers/` 側に残せる。
 */

export class ProxyError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ProxyError';
    this.status = status;
    this.code = code;
  }
}

/** サーバ側にキーが設定されていないことを示すコード */
export const UNCONFIGURED = 'provider_unconfigured';

export async function postViaProxy<T>(
  endpoint: string,
  provider: string,
  body: unknown,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(`${endpoint}?provider=${encodeURIComponent(provider)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    ...(signal ? { signal } : {}),
  });

  if (!response.ok) {
    const detail = await safeJson(response);
    const code = typeof detail?.code === 'string' ? detail.code : undefined;
    const message =
      typeof detail?.message === 'string'
        ? detail.message
        : `${provider} へのリクエストが失敗しました (HTTP ${response.status})`;
    throw new ProxyError(message, response.status, code);
  }

  return (await response.json()) as T;
}

async function safeJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    return (await response.json()) as Record<string, unknown>;
  } catch {
    return null;
  }
}
