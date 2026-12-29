'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { PORTS, SERVICE_URLS, PUBLIC_DIR } = require('../shared/config');
const { setCorsHeaders, sendJson, sendError } = require('../shared/http');
const { serviceRequest } = require('../shared/client');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

const ROUTE_MAP = [
  { prefix: '/api/auth', target: SERVICE_URLS.auth, stripPrefix: '/api/auth' },
  { prefix: '/api/users', target: SERVICE_URLS.user, stripPrefix: '/api' },
  { prefix: '/api/vehicles', target: SERVICE_URLS.vehicle, stripPrefix: '/api' },
  { prefix: '/api/addons', target: SERVICE_URLS.booking, stripPrefix: '/api' },
  { prefix: '/api/bookings', target: SERVICE_URLS.booking, stripPrefix: '/api' },
  { prefix: '/api/payments', target: SERVICE_URLS.payment, stripPrefix: '/api' },
  { prefix: '/api/notifications', target: SERVICE_URLS.notification, stripPrefix: '/api' },
];

async function handleHealthAggregate(res) {
  const entries = Object.entries(SERVICE_URLS);
  const results = await Promise.all(
    entries.map(async ([key, baseUrl]) => {
      const start = Date.now();
      try {
        const resp = await serviceRequest(baseUrl, 'GET', '/health', { timeoutMs: 2500, internal: false });
        return {
          key,
          url: baseUrl,
          latencyMs: Date.now() - start,
          online: resp.ok,
          ...resp.data,
        };
      } catch (err) {
        return {
          key,
          service: `${key[0].toUpperCase()}${key.slice(1)}Service`,
          url: baseUrl,
          status: 'offline',
          online: false,
          latencyMs: Date.now() - start,
          error: err.message,
        };
      }
    })
  );

  const allHealthy = results.every((r) => r.online);
  sendJson(res, allHealthy ? 200 : 207, {
    gateway: {
      service: 'APIGateway',
      status: 'healthy',
      port: PORTS.gateway,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    overallStatus: allHealthy ? 'healthy' : 'degraded',
    services: results,
  });
}

function proxyRequest(req, res, targetBase, targetPath) {
  const target = new URL(targetPath, targetBase);
  const headers = { ...req.headers };
  if (req.headers.host && !headers['x-forwarded-host']) {
    headers['x-forwarded-host'] = req.headers.host;
  }
  delete headers.host;
  delete headers['x-internal-key']; // Strip any external attempt to spoof internal key

  const proxyReq = http.request(
    {
      hostname: target.hostname,
      port: target.port,
      path: `${target.pathname}${target.search}`,
      method: req.method,
      headers,
      timeout: 10000,
    },
    (proxyRes) => {
      setCorsHeaders(res);
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res, { end: true });
    }
  );

  proxyReq.on('timeout', () => {
    proxyReq.destroy();
    if (!res.headersSent) sendError(res, 504, `Upstream service timed out (${targetBase})`);
  });

  proxyReq.on('error', (err) => {
    if (!res.headersSent) sendError(res, 502, `Upstream service unavailable: ${err.message}`);
  });

  req.pipe(proxyReq, { end: true });
}

function serveStatic(req, res, pathname) {
  let relative = pathname === '/' ? '/index.html' : pathname;
  if (relative.includes('..')) {
    return sendError(res, 400, 'Invalid path');
  }
  let filePath = path.join(PUBLIC_DIR, relative);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (!path.extname(relative)) {
      filePath = path.join(PUBLIC_DIR, 'index.html');
    } else {
      return sendError(res, 404, 'Static asset not found');
    }
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsed = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const pathname = parsed.pathname;

  if (pathname === '/api/health') {
    return handleHealthAggregate(res);
  }

  if (pathname.includes('/internal/')) {
    return sendError(res, 403, 'Internal microservice endpoints are not exposed through the API Gateway.');
  }

  if (pathname.startsWith('/api/')) {
    for (const rule of ROUTE_MAP) {
      if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
        const stripped = pathname.slice(rule.stripPrefix.length) || '/';
        return proxyRequest(req, res, rule.target, `${stripped}${parsed.search}`);
      }
    }
    return sendError(res, 404, `API route not found: ${pathname}`);
  }

  return serveStatic(req, res, pathname);
});

server.listen(PORTS.gateway, '0.0.0.0', () => {
  console.log(`[APIGateway] running on http://localhost:${PORTS.gateway}`);
});
