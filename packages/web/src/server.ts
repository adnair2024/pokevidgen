import { serve } from '@hono/node-server';
import { loadEnv } from '@pokevidgen/core';
import { createApp } from './app.js';
import { createDeps } from './deps.js';
import { LOOPBACK_HOSTS, hostName } from './guard.js';

await loadEnv();
const port = Number(process.env['PORT'] ?? 3000);
// Local tool: bind to loopback only, since the Data page can run commands.
const hostname = process.env['HOST'] ?? '127.0.0.1';

// On loopback, answer only to loopback names, so a DNS-rebinding page can't reach the dashboard.
// Bound to another address on purpose (HOST=0.0.0.0, a LAN address), the Host check is left off.
const loopback = LOOPBACK_HOSTS.includes(hostName(hostname.includes(':') && !hostname.startsWith('[') ? `[${hostname}]` : hostname));
const app = createApp(createDeps(), loopback ? { allowedHosts: LOOPBACK_HOSTS } : {});

serve({ fetch: app.fetch, port, hostname }, (info) => {
  console.log(`pokevidgen dashboard: http://${hostname}:${info.port}`);
});
