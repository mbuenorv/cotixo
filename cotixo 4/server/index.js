/**
 * index.js — Servidor HTTP de cotixo (cero dependencias, solo Node nativo).
 * - Sirve el sitio público (public/) y el panel admin (admin/).
 * - Expone la API REST definida en api.js.
 * Arranca con: npm start   (o: node server/index.js)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const db = require('./db');
const { seed } = require('./seed');
const { userFromReq } = require('./auth');
const { routes } = require('./api');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const ADMIN_DIR = path.join(__dirname, '..', 'admin');

// Siembra automática la primera vez
if (!db.meta().seeded) seed();

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(body);
}

function matchRoute(method, pathname) {
  for (const r of routes) {
    if (r.method !== method) continue;
    const rp = r.path.split('/').filter(Boolean);
    const pp = pathname.split('/').filter(Boolean);
    if (rp.length !== pp.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < rp.length; i++) {
      if (rp[i].startsWith(':')) params[rp[i].slice(1)] = decodeURIComponent(pp[i]);
      else if (rp[i] !== pp[i]) { ok = false; break; }
    }
    if (ok) return { route: r, params };
  }
  return null;
}

function safeJoin(base, target) {
  const p = path.normalize(path.join(base, target));
  if (!p.startsWith(base)) return null; // evita path traversal
  return p;
}

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, buf) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('404 Not Found'); }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(buf);
  });
}

function serveStatic(req, res, pathname) {
  // Panel admin
  if (pathname === '/admin' || pathname === '/admin/') return serveFile(res, path.join(ADMIN_DIR, 'index.html'));
  if (pathname.startsWith('/admin/')) {
    const f = safeJoin(ADMIN_DIR, pathname.replace('/admin/', ''));
    if (f && fs.existsSync(f)) return serveFile(res, f);
  }
  // Sitio público
  let rel = pathname === '/' ? 'index.html' : pathname.replace(/^\//, '');
  const f = safeJoin(PUBLIC_DIR, rel);
  if (f && fs.existsSync(f) && fs.statSync(f).isFile()) return serveFile(res, f);
  // fallback
  return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;

  if (pathname.startsWith('/api/')) {
    const match = matchRoute(req.method, pathname);
    if (!match) return send(res, 404, { error: 'Ruta no encontrada: ' + pathname });
    const body = (req.method === 'POST' || req.method === 'PATCH' || req.method === 'PUT') ? await readBody(req) : {};
    const ctx = {
      req, res, params: match.params, query: parsed.query, body,
      user: userFromReq(req),
      send: (status, obj) => send(res, status, obj),
    };
    try {
      return match.route.handler(ctx);
    } catch (e) {
      console.error('API error:', e);
      return send(res, 500, { error: 'Error interno del servidor.' });
    }
  }

  if (req.method === 'GET') return serveStatic(req, res, pathname);
  res.writeHead(405, { 'Content-Type': 'text/plain' });
  res.end('405 Method Not Allowed');
});

server.listen(PORT, () => {
  console.log('\n  cotixo corriendo ✨');
  console.log('  ─────────────────────────────────');
  console.log('  Sitio:  http://localhost:%s', PORT);
  console.log('  Admin:  http://localhost:%s/admin  (admin@cotixo.mx / cotixo123)', PORT);
  console.log('  API:    http://localhost:%s/api/health\n', PORT);
});
