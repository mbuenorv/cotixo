/**
 * db.js — Almacén de datos simple basado en JSON (cero dependencias).
 * Diseñado para que el proyecto corra sin instalar nada. En producción
 * se reemplaza por PostgreSQL/MySQL manteniendo las mismas "colecciones".
 * (Ver el esquema SQL equivalente en PLAN.md.)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const COLLECTIONS = ['providers', 'plans', 'users', 'leads', 'content'];

function emptyDb() {
  const db = { meta: { seeded: false, createdAt: new Date().toISOString() } };
  COLLECTIONS.forEach((c) => (db[c] = []));
  return db;
}

let cache = null;

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, JSON.stringify(emptyDb(), null, 2));
}

function load() {
  if (cache) return cache;
  ensure();
  try {
    cache = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch (e) {
    cache = emptyDb();
  }
  // garantiza que todas las colecciones existan
  COLLECTIONS.forEach((c) => { if (!Array.isArray(cache[c])) cache[c] = []; });
  if (!cache.meta) cache.meta = { seeded: false };
  return cache;
}

function save() {
  ensure();
  fs.writeFileSync(DB_FILE, JSON.stringify(cache, null, 2));
}

function uid(prefix) {
  return (prefix || 'id') + '_' + crypto.randomBytes(6).toString('hex');
}

module.exports = {
  uid,
  load,
  save,
  meta() { return load().meta; },
  setMeta(patch) { Object.assign(load().meta, patch); save(); },
  all(col) { return load()[col] || []; },
  find(col, pred) { return (load()[col] || []).find(pred); },
  filter(col, pred) { return (load()[col] || []).filter(pred); },
  insert(col, doc) {
    const db = load();
    if (!doc.id) doc.id = uid(col.slice(0, 3));
    if (!doc.createdAt) doc.createdAt = new Date().toISOString();
    db[col].push(doc);
    save();
    return doc;
  },
  update(col, id, patch) {
    const doc = (load()[col] || []).find((x) => x.id === id);
    if (doc) { Object.assign(doc, patch, { updatedAt: new Date().toISOString() }); save(); }
    return doc;
  },
  remove(col, id) {
    const db = load();
    const i = (db[col] || []).findIndex((x) => x.id === id);
    if (i >= 0) { db[col].splice(i, 1); save(); return true; }
    return false;
  },
};
