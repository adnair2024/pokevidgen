import type { MiddlewareHandler } from 'hono';

/** Host names that mean "this machine". */
export const LOOPBACK_HOSTS = ['127.0.0.1', 'localhost', '[::1]'];

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The host name of a Host header value, without the port: "127.0.0.1:3000" -> "127.0.0.1", "[::1]:3000" -> "[::1]". */
export const hostName = (host: string): string => {
  const h = host.trim().toLowerCase();
  if (h.startsWith('[')) return h.slice(0, h.indexOf(']') + 1);
  return h.split(':')[0] ?? h;
};

/**
 * The dashboard binds to loopback, but any web page open in the same browser can still send it a form POST,
 * and a DNS-rebinding page can even read its answers. Both matter here: the Data page starts commands and the
 * Video tab can send a video to TikTok. So:
 *
 * - with `allowedHosts`, a request whose Host header names another host is refused (stops DNS rebinding);
 * - a state-changing request that a browser marks as coming from another site, or whose Origin is not this
 *   server, is refused (stops cross-site form posts).
 *
 * Requests without these headers (curl, tests) are allowed: only browsers send them, and a browser always does.
 */
export const localOnly = (opts: { allowedHosts?: readonly string[] } = {}): MiddlewareHandler => {
  const allowed = opts.allowedHosts ? new Set(opts.allowedHosts.map(hostName)) : undefined;
  return async (c, next) => {
    const host = c.req.header('host') ?? new URL(c.req.url).host;
    if (allowed && !allowed.has(hostName(host))) return c.text('Forbidden: this dashboard only answers on its own address.', 403);

    if (!SAFE_METHODS.has(c.req.method)) {
      const site = c.req.header('sec-fetch-site');
      if (site !== undefined && site !== 'same-origin' && site !== 'none') return c.text('Forbidden: cross-site request.', 403);
      const origin = c.req.header('origin');
      if (origin !== undefined) {
        let originHost: string | undefined;
        try {
          originHost = new URL(origin).host;
        } catch {
          originHost = undefined; // "null" (sandboxed frames, file: pages) or garbage
        }
        if (originHost?.toLowerCase() !== host.toLowerCase()) return c.text('Forbidden: cross-site request.', 403);
      }
    }
    await next();
  };
};
