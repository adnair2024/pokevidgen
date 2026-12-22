import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { LOOPBACK_HOSTS, hostName, localOnly } from './guard.js';

const appWith = (opts: Parameters<typeof localOnly>[0] = {}) => {
  const app = new Hono();
  app.use('*', localOnly(opts));
  app.get('/', (c) => c.text('page'));
  app.post('/run', (c) => c.text('ran'));
  return app;
};

const post = (headers: Record<string, string>) => ({ method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: 'a=1' });

describe('hostName', () => {
  it('drops the port', () => {
    expect(hostName('127.0.0.1:3000')).toBe('127.0.0.1');
    expect(hostName('LocalHost')).toBe('localhost');
    expect(hostName('[::1]:3000')).toBe('[::1]');
  });
});

describe('localOnly', () => {
  it('lets the dashboard post to itself', async () => {
    const app = appWith({ allowedHosts: LOOPBACK_HOSTS });
    const res = await app.request('http://127.0.0.1:3000/run', post({ Host: '127.0.0.1:3000', Origin: 'http://127.0.0.1:3000', 'Sec-Fetch-Site': 'same-origin' }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('ran');
  });

  it('allows requests that carry no browser headers (curl, tests)', async () => {
    expect((await appWith().request('/run', post({}))).status).toBe(200);
  });

  it('refuses a form posted from another site', async () => {
    const app = appWith({ allowedHosts: LOOPBACK_HOSTS });
    const bySite = await app.request('http://127.0.0.1:3000/run', post({ Host: '127.0.0.1:3000', 'Sec-Fetch-Site': 'cross-site' }));
    expect(bySite.status).toBe(403);
    const byOrigin = await app.request('http://127.0.0.1:3000/run', post({ Host: '127.0.0.1:3000', Origin: 'https://evil.example' }));
    expect(byOrigin.status).toBe(403);
    const nullOrigin = await app.request('http://127.0.0.1:3000/run', post({ Host: '127.0.0.1:3000', Origin: 'null' }));
    expect(nullOrigin.status).toBe(403);
  });

  it('still serves pages linked from other sites', async () => {
    const app = appWith({ allowedHosts: LOOPBACK_HOSTS });
    const res = await app.request('http://127.0.0.1:3000/', { headers: { Host: '127.0.0.1:3000', 'Sec-Fetch-Site': 'cross-site' } });
    expect(res.status).toBe(200);
  });

  it('refuses another Host name when bound to loopback (DNS rebinding)', async () => {
    const app = appWith({ allowedHosts: LOOPBACK_HOSTS });
    expect((await app.request('http://rebind.example:3000/', { headers: { Host: 'rebind.example:3000' } })).status).toBe(403);
    expect((await app.request('http://localhost:3000/', { headers: { Host: 'localhost:3000' } })).status).toBe(200);
  });

  it('skips the Host check when no hosts are given', async () => {
    expect((await appWith().request('http://192.168.1.5:3000/', { headers: { Host: '192.168.1.5:3000' } })).status).toBe(200);
  });
});
