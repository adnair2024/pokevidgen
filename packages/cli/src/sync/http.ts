const THROTTLE_MS = 150;
let last = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** An answer that retrying won't change (404, 403, ...): thrown at once instead of being retried. */
export class HttpError extends Error {
  constructor(readonly status: number, readonly url: string) {
    super(`${status} ${url}`);
    this.name = 'HttpError';
  }
}

/** Only rate limiting and server errors are worth another try. */
export const isRetryable = (status: number): boolean => status === 429 || status >= 500;

/** Throttled fetch with a few retries; every network call in `data:sync` goes through here. */
export const throttledFetch = async (url: string, tries = 4, fetchFn: typeof fetch = fetch): Promise<Response> => {
  for (let attempt = 1; ; attempt++) {
    const wait = last + THROTTLE_MS - Date.now();
    if (wait > 0) await sleep(wait);
    last = Date.now();
    let res: Response;
    try {
      res = await fetchFn(url, { redirect: 'follow' });
    } catch (err) {
      // Network failure (DNS, reset, timeout): retry.
      if (attempt >= tries) throw err;
      await sleep(500 * attempt);
      continue;
    }
    if (res.ok) return res;
    if (!isRetryable(res.status)) throw new HttpError(res.status, url);
    if (attempt >= tries) throw new Error(`gave up on ${url} after ${tries} tries (last answer ${res.status})`);
    await sleep(500 * attempt);
  }
};

export const fetchJson = async (url: string): Promise<unknown> => (await throttledFetch(url)).json();
