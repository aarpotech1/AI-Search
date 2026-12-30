import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchWeb } from './src/search.mjs';
import { extractPage } from './src/extract.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 8080;
const STARTED = new Date().toISOString();

const indexHtml = readFile(path.join(ROOT, 'public', 'index.html'), 'utf8');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function sendJson(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...CORS });
  res.end(JSON.stringify(data, null, 2));
}

function readBody(req, limit = 10000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'OPTIONS') {
      res.writeHead(204, CORS);
      res.end();
      return;
    }

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(await indexHtml);
      return;
    }

    if (url.pathname === '/health') {
      sendJson(res, 200, { ok: true, service: 'ai-search', startedAt: STARTED });
      return;
    }

    if (url.pathname === '/search') {
      let q = null;
      let count = null;
      if (req.method === 'GET') {
        q = url.searchParams.get('q');
        count = url.searchParams.get('count');
      } else if (req.method === 'POST') {
        let body = {};
        try {
          body = JSON.parse((await readBody(req)) || '{}');
        } catch {
          sendJson(res, 400, { error: 'Request body must be JSON' });
          return;
        }
        q = body.query ?? body.q ?? null;
        count = body.count ?? null;
      } else {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }

      if (!q || !String(q).trim()) {
        sendJson(res, 400, { error: 'Missing query. Use GET /search?q=... or POST /search with {"query": "..."}' });
        return;
      }
      const n = Math.min(Math.max(parseInt(count, 10) || 8, 1), 20);
      const query = String(q).trim();
      const results = await searchWeb(query, n);
      sendJson(res, 200, { query, count: results.length, results });
      return;
    }

    if (url.pathname === '/fetch') {
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'Method not allowed' });
        return;
      }
      const target = url.searchParams.get('url');
      if (!target) {
        sendJson(res, 400, { error: 'Missing url. Use GET /fetch?url=https://...' });
        return;
      }
      const maxChars = Math.min(Math.max(parseInt(url.searchParams.get('maxChars'), 10) || 8000, 200), 30000);
      const page = await extractPage(target, maxChars);
      sendJson(res, 200, page);
      return;
    }

    sendJson(res, 404, {
      error: 'Not found',
      endpoints: ['/search?q=...&count=8', '/fetch?url=https://...&maxChars=8000', '/health'],
    });
  } catch (err) {
    sendJson(res, 500, { error: err && err.message ? err.message : 'Internal error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`AI Search listening on 0.0.0.0:${PORT}`);
});
