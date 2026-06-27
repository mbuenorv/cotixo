/**
 * auth.js — Autenticación con crypto nativo (sin dependencias).
 * Hash de contraseña con scrypt + token firmado con HMAC-SHA256.
 * En producción puedes migrar a bcrypt + JWT estándar sin cambiar la API.
 */
const crypto = require('crypto');

const SECRET = process.env.COTIXO_SECRET || 'cotixo-dev-secret-cambia-esto-en-produccion';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 días

function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pw, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(String(pw), salt, 32).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(test, 'hex'));
  } catch (e) {
    return false;
  }
}

function sign(payload) {
  const body = Buffer.from(JSON.stringify({ ...payload, iat: Date.now() })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verify(token) {
  if (!token || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const expected = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  let data;
  try { data = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch (e) { return null; }
  if (!data.iat || Date.now() - data.iat > TOKEN_TTL_MS) return null;
  return data;
}

/** Extrae el usuario del header Authorization: Bearer <token> */
function userFromReq(req) {
  const h = req.headers['authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  return verify(token);
}

module.exports = { hashPassword, verifyPassword, sign, verify, userFromReq };
