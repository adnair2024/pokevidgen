import { describe, expect, it } from 'vitest';
import { HttpError, isRetryable, throttledFetch } from './http.js';

/** A fetch that answers with the given statuses in order and counts its calls. */
const answering = (...statuses: number[]) => {
  const calls: string[] = [];
  const fn = (async (input: string | URL | Request) => {
    calls.push(String(input));
    const status = statuses[Math.min(calls.length - 1, statuses.length - 1)]!;
    return new Response(status === 200 ? '{}' : null, { status });
  }) as typeof fetch;
  return { fn, calls };
};

describe('throttledFetch', () => {
  it('retries rate limits and server errors only', () => {
    expect(isRetryable(429)).toBe(true);
    expect(isRetryable(503)).toBe(true);
    expect(isRetryable(404)).toBe(false);
    expect(isRetryable(403)).toBe(false);
  });

  it('gives up at once on a 404 instead of retrying it', async () => {
    const { fn, calls } = answering(404);
    await expect(throttledFetch('https://example.test/missing', 4, fn)).rejects.toBeInstanceOf(HttpError);
    expect(calls).toHaveLength(1);
  });

  it('tries again after a server error', async () => {
    const { fn, calls } = answering(503, 200);
    const res = await throttledFetch('https://example.test/flaky', 4, fn);
    expect(res.status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it('stops after the last try', async () => {
    const { fn, calls } = answering(500);
    await expect(throttledFetch('https://example.test/down', 2, fn)).rejects.toThrow(/gave up .* 2 tries/);
    expect(calls).toHaveLength(2);
  });
});
