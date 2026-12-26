'use strict';

const http = require('node:http');
const { URL } = require('node:url');
const { INTERNAL_KEY } = require('./config');

function serviceRequest(baseUrl, method, path, { body, headers = {}, timeoutMs = 5000, internal = true } = {}) {
  return new Promise((resolve, reject) => {
    const target = new URL(path, baseUrl);
    const payload = body !== undefined ? JSON.stringify(body) : null;
    const reqHeaders = {
      Accept: 'application/json',
      ...headers,
    };
    if (internal) {
      reqHeaders['X-Internal-Key'] = INTERNAL_KEY;
    }
    if (payload !== null) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: `${target.pathname}${target.search}`,
        method,
        headers: reqHeaders,
        timeout: timeoutMs,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          let data = null;
          try {
            data = raw ? JSON.parse(raw) : null;
          } catch {
            data = raw;
          }
          resolve({ status: res.statusCode, ok: res.statusCode >= 200 && res.statusCode < 300, data });
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Timeout calling ${baseUrl}${path}`));
    });
    req.on('error', reject);
    if (payload !== null) req.write(payload);
    req.end();
  });
}

module.exports = { serviceRequest };
