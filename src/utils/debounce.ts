/** NFR-3: 条件変更のたびに API を叩かないためのデバウンス */
export function debounce<A extends unknown[]>(
  fn: (...args: A) => void,
  waitMs: number
): ((...args: A) => void) & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const wrapped = (...args: A) => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      fn(...args);
    }, waitMs);
  };

  wrapped.cancel = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  return wrapped;
}

/** 付録B-2: 指数バックオフ付きリトライ */
export async function retryWithBackoff<T>(
  fn: (attempt: number) => Promise<T>,
  {
    attempts = 3,
    baseDelayMs = 500,
    signal,
  }: { attempts?: number; baseDelayMs?: number; signal?: AbortSignal } = {}
): Promise<T> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return await fn(i);
    } catch (err) {
      // 中断は失敗ではないので即座に伝播させる
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      lastError = err;
      if (i < attempts - 1) {
        await sleep(baseDelayMs * 2 ** i, signal);
      }
    }
  }
  throw lastError;
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true }
    );
  });
}
