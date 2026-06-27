/**
 * api.js — Definición de todas las rutas de la API REST de cotixo.
 * Exporta un arreglo `routes`. El router vive en index.js.
 */
const db = require('./db');
const { computeQuotes } = require('./quoteEngine');
const { hashPassword, verifyPassword, sign } = require('./auth');
const { notifyNewLead } = require('./notify');

const RAMOS = [
  { key: 'auto', label: 'Auto' },
  { key: 'hogar', label: 'Hogar' },
  { key: 'vida', label: 'Vida' },
  { key: 'gmm', label: 'Gastos médicos' },
];
const LEAD_STATUSES = ['nuevo', 'contactado', 'cotizado', 'vendido', 'perdido'];

function publicUser(u) {
  if (!u) return null;
  const { password, ...rest } = u;
  return rest;
}
function requireRole(ctx, roles) {
  if (!ctx.user) { ctx.send(401, { error: 'No autorizado. Inicia sesión.' }); return false; }
  if (roles && !roles.includes(ctx.user.role)) { ctx.send(403, { error: 'Permiso insuficiente.' }); return false; }
  return true;
}
function folio() { return 'COTIXO-' + Math.floor(100000 + Math.random() * 900000); }

const routes = [
  // ---------- salud / catálogo ----------
  { method: 'GET', path: '/api/health', handler: (ctx) => ctx.send(200, { ok: true, service: 'cotixo', time: new Date().toISOString() }) },

  { method: 'GET', path: '/api/catalog', handler: (ctx) => {
    const providers = db.all('providers').map((p) => ({ id: p.id, name: p.name, short: p.short, color: p.color, rating: p.rating, ramos: p.ramos, active: p.active }));
    ctx.send(200, { ramos: RAMOS, providers });
  }},

  // ---------- cotizaciones ----------
  // body: { ramos:["auto","hogar"], answers:{ auto:{...}, hogar:{...} } }  ó  { ramo:"auto", answers:{...} }
  { method: 'POST', path: '/api/quotes', handler: (ctx) => {
    const b = ctx.body || {};
    let ramos = b.ramos;
    let answers = b.answers || {};
    if (!ramos && b.ramo) { ramos = [b.ramo]; answers = { [b.ramo]: b.answers || {} }; }
    if (!Array.isArray(ramos) || ramos.length === 0) return ctx.send(400, { error: 'Indica al menos un ramo.' });
    const bundle = ramos.length > 1;
    const results = {};
    ramos.forEach((r) => { results[r] = computeQuotes(r, answers[r] || {}, { bundle }); });
    ctx.send(200, { bundle, bundleDiscount: bundle ? 0.15 : 0, results });
  }},

  // ---------- leads ----------
  { method: 'POST', path: '/api/leads', handler: (ctx) => {
    const b = ctx.body || {};
    if (!b.ramo) return ctx.send(400, { error: 'Falta el ramo.' });
    const provider = db.find('providers', (p) => p.id === b.providerId) || db.find('providers', (p) => p.name === (b.providerId || b.provider));
    const lead = db.insert('leads', {
      folio: folio(),
      ramo: b.ramo,
      providerId: provider ? provider.id : null,
      provider: provider ? provider.name : (b.provider || b.providerId || 'N/D'),
      plan: b.plan || '', coverage: b.coverage || '', deducible: b.deducible || '',
      monthly: Number(b.monthly) || 0, annual: Number(b.annual) || 0, rating: Number(b.rating) || null,
      bundle: !!b.bundle,
      applicant: b.applicant || {},
      userId: ctx.user ? ctx.user.id : null,
      status: 'nuevo',
      source: 'web',
    });
    // Avisa al agente por correo/webhook si están configurados (no bloquea la respuesta)
    notifyNewLead(lead);
    ctx.send(201, { id: lead.id, folio: lead.folio, status: lead.status, message: 'Un asesor te contactará muy pronto.' });
  }},

  { method: 'POST', path: '/api/leads/:id/purchase', handler: (ctx) => {
    const lead = db.find('leads', (l) => l.id === ctx.params.id);
    if (!lead) return ctx.send(404, { error: 'Lead no encontrado.' });
    db.update('leads', lead.id, { status: 'vendido', purchasedAt: new Date().toISOString() });
    ctx.send(200, { ok: true, folio: lead.folio, status: 'vendido' });
  }},

  // ---------- auth clientes ----------
  { method: 'POST', path: '/api/auth/register', handler: (ctx) => {
    const { name, email, password } = ctx.body || {};
    if (!email || !password) return ctx.send(400, { error: 'Email y contraseña son obligatorios.' });
    if (db.find('users', (u) => u.email.toLowerCase() === String(email).toLowerCase())) return ctx.send(409, { error: 'Ese correo ya está registrado.' });
    const user = db.insert('users', { name: name || '', email, role: 'customer', password: hashPassword(password) });
    ctx.send(201, { token: sign({ id: user.id, role: user.role, email: user.email }), user: publicUser(user) });
  }},

  { method: 'POST', path: '/api/auth/login', handler: (ctx) => {
    const { email, password } = ctx.body || {};
    const user = db.find('users', (u) => u.email.toLowerCase() === String(email || '').toLowerCase());
    if (!user || !verifyPassword(password, user.password)) return ctx.send(401, { error: 'Correo o contraseña incorrectos.' });
    ctx.send(200, { token: sign({ id: user.id, role: user.role, email: user.email }), user: publicUser(user) });
  }},

  { method: 'GET', path: '/api/auth/me', handler: (ctx) => {
    if (!requireRole(ctx)) return;
    const user = db.find('users', (u) => u.id === ctx.user.id);
    if (!user) return ctx.send(404, { error: 'Usuario no encontrado.' });
    const leads = db.filter('leads', (l) => l.userId === user.id);
    ctx.send(200, { user: publicUser(user), leads });
  }},

  // ---------- admin ----------
  { method: 'GET', path: '/api/admin/stats', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    const leads = db.all('leads');
    const byStatus = {}; LEAD_STATUSES.forEach((s) => (byStatus[s] = 0));
    const byRamo = {}; RAMOS.forEach((r) => (byRamo[r.key] = 0));
    let pipelineAnual = 0, primaVendida = 0;
    leads.forEach((l) => {
      byStatus[l.status] = (byStatus[l.status] || 0) + 1;
      byRamo[l.ramo] = (byRamo[l.ramo] || 0) + 1;
      pipelineAnual += l.annual || 0;
      if (l.status === 'vendido') primaVendida += l.annual || 0;
    });
    const customers = db.filter('users', (u) => u.role === 'customer').length;
    const vendidos = byStatus['vendido'] || 0;
    ctx.send(200, {
      totalLeads: leads.length, nuevos: byStatus['nuevo'] || 0, vendidos, customers,
      conversion: leads.length ? Math.round((vendidos / leads.length) * 100) : 0,
      pipelineAnual, primaVendidaAnual: primaVendida,
      byStatus, byRamo, aseguradoras: db.all('providers').length,
    });
  }},

  { method: 'GET', path: '/api/admin/leads', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    let leads = db.all('leads').slice().reverse();
    const { status, ramo, q } = ctx.query;
    if (status) leads = leads.filter((l) => l.status === status);
    if (ramo) leads = leads.filter((l) => l.ramo === ramo);
    if (q) {
      const s = q.toLowerCase();
      leads = leads.filter((l) => JSON.stringify(l.applicant || {}).toLowerCase().includes(s) || (l.folio || '').toLowerCase().includes(s) || (l.provider || '').toLowerCase().includes(s));
    }
    ctx.send(200, { leads, statuses: LEAD_STATUSES });
  }},

  { method: 'PATCH', path: '/api/admin/leads/:id', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    const { status, notes } = ctx.body || {};
    if (status && !LEAD_STATUSES.includes(status)) return ctx.send(400, { error: 'Estatus inválido.' });
    const patch = {};
    if (status) patch.status = status;
    if (status === 'vendido') patch.purchasedAt = new Date().toISOString();
    if (notes !== undefined) patch.notes = notes;
    const lead = db.update('leads', ctx.params.id, patch);
    if (!lead) return ctx.send(404, { error: 'Lead no encontrado.' });
    ctx.send(200, { lead });
  }},

  { method: 'GET', path: '/api/admin/customers', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    const customers = db.filter('users', (u) => u.role === 'customer').map((u) => ({
      ...publicUser(u), leads: db.filter('leads', (l) => l.userId === u.id).length,
    }));
    // incluye también "leads" sin cuenta (anónimos) como contactos
    ctx.send(200, { customers });
  }},

  { method: 'GET', path: '/api/admin/providers', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    ctx.send(200, { providers: db.all('providers') });
  }},

  { method: 'PATCH', path: '/api/admin/providers/:id', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    const { active, mult, rating } = ctx.body || {};
    const patch = {};
    if (active !== undefined) patch.active = !!active;
    if (mult !== undefined) patch.mult = Number(mult);
    if (rating !== undefined) patch.rating = Number(rating);
    const p = db.update('providers', ctx.params.id, patch);
    if (!p) return ctx.send(404, { error: 'Aseguradora no encontrada.' });
    ctx.send(200, { provider: p });
  }},

  { method: 'GET', path: '/api/admin/content', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    ctx.send(200, { content: db.all('content') });
  }},

  { method: 'POST', path: '/api/admin/content', handler: (ctx) => {
    if (!requireRole(ctx, ['admin', 'superadmin'])) return;
    const { id, slug, title, body, status } = ctx.body || {};
    let page;
    if (id) page = db.update('content', id, { slug, title, body, status });
    else page = db.insert('content', { slug: slug || 'pagina', title: title || 'Sin título', body: body || '', status: status || 'borrador' });
    ctx.send(200, { page });
  }},
];

module.exports = { routes, RAMOS, LEAD_STATUSES };
