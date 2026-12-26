'use strict';

const { URL } = require('node:url');

function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Internal-Key');
}

function sendJson(res, statusCode, payload) {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function sendError(res, statusCode, message, details) {
  const body = { error: message };
  if (details !== undefined) body.details = details;
  sendJson(res, statusCode, body);
}

function readJsonBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function parseRequestUrl(req) {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const query = {};
  for (const [k, v] of url.searchParams.entries()) {
    query[k] = v;
  }
  return { pathname: url.pathname, query, search: url.search };
}

function matchRoute(pattern, pathname) {
  const patternParts = pattern.split('/').filter(Boolean);
  const pathParts = pathname.split('/').filter(Boolean);
  if (patternParts.length !== pathParts.length) return null;
  const params = {};
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) {
      params[patternParts[i].slice(1)] = decodeURIComponent(pathParts[i]);
    } else if (patternParts[i] !== pathParts[i]) {
      return null;
    }
  }
  return params;
}

class Router {
  constructor() {
    this.routes = [];
  }

  add(method, pattern, handler) {
    this.routes.push({ method: method.toUpperCase(), pattern, handler });
  }

  get(pattern, handler) { this.add('GET', pattern, handler); }
  post(pattern, handler) { this.add('POST', pattern, handler); }
  put(pattern, handler) { this.add('PUT', pattern, handler); }
  patch(pattern, handler) { this.add('PATCH', pattern, handler); }
  delete(pattern, handler) { this.add('DELETE', pattern, handler); }

  async handle(req, res) {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const { pathname, query } = parseRequestUrl(req);
    req.pathname = pathname;
    req.query = query;

    for (const route of this.routes) {
      if (route.method !== req.method) continue;
      const params = matchRoute(route.pattern, pathname);
      if (params) {
        req.params = params;
        try {
          if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
            req.body = await readJsonBody(req);
          } else {
            req.body = {};
          }
          await route.handler(req, res);
        } catch (err) {
          const code = err.statusCode || 500;
          console.error(`[${req.method} ${pathname}]`, err.message);
          if (!res.headersSent) {
            sendError(res, code, err.message || 'Internal server error');
          }
        }
        return;
      }
    }

    sendError(res, 404, `Route not found: ${req.method} ${pathname}`);
  }
}

function createHealthPayload(serviceName, port, extra = {}) {
  return {
    service: serviceName,
    status: 'healthy',
    port,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    ...extra,
  };
}

module.exports = {
  setCorsHeaders,
  sendJson,
  sendError,
  readJsonBody,
  parseRequestUrl,
  Router,
  createHealthPayload,
};
