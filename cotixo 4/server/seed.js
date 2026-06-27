/**
 * seed.js — Carga inicial de datos (aseguradoras, admin, contenido y leads demo).
 * Idempotente: solo siembra una vez. Usa `npm run reset` para reconstruir.
 */
const db = require('./db');
const { hashPassword } = require('./auth');

const PROVIDERS = [
  { name: 'Quálitas',     short: 'Q',    color: '#0a3aa6', rating: 4.6, mult: 0.92, ramos: ['auto'] },
  { name: 'GNP Seguros',  short: 'GNP',  color: '#e10600', rating: 4.7, mult: 1.07, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'AXA',          short: 'AXA',  color: '#00008f', rating: 4.5, mult: 1.03, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'Chubb',        short: 'CB',   color: '#1b2a4a', rating: 4.4, mult: 1.10, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'HDI Seguros',  short: 'HDI',  color: '#0b8a3d', rating: 4.3, mult: 0.96, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'Zurich',       short: 'Z',    color: '#0049a8', rating: 4.4, mult: 1.05, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'Mapfre',       short: 'MAP',  color: '#d52b1e', rating: 4.2, mult: 0.95, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'Seguros Sura', short: 'SURA', color: '#0033a1', rating: 4.3, mult: 0.99, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'Inbursa',      short: 'INB',  color: '#15569b', rating: 4.0, mult: 0.90, ramos: ['auto', 'hogar', 'vida', 'gmm'] },
  { name: 'Banorte',      short: 'BN',   color: '#eb0029', rating: 4.1, mult: 0.97, ramos: ['auto', 'vida', 'gmm'] },
  { name: 'BBVA',         short: 'BBVA', color: '#004481', rating: 4.2, mult: 1.02, ramos: ['hogar', 'vida', 'gmm'] },
  { name: 'Banamex',      short: 'BMX',  color: '#0a4ea2', rating: 4.0, mult: 0.98, ramos: ['vida', 'gmm'] },
  { name: 'Primero',      short: 'PS',   color: '#e87722', rating: 3.9, mult: 0.85, ramos: ['auto', 'hogar', 'vida'] },
];

const CONTENT = [
  { slug: 'home-hero', title: 'Hero principal', body: 'Olvida todo lo que sabías sobre contratar un seguro.', status: 'publicado' },
  { slug: 'faq-cotizar', title: '¿Cómo cotizo?', body: 'Responde unas preguntas y compara en segundos.', status: 'publicado' },
  { slug: 'aviso-privacidad', title: 'Aviso de privacidad', body: 'cotixo trata tus datos conforme a la LFPDPPP...', status: 'borrador' },
];

function seed({ reset = false } = {}) {
  const meta = db.meta();
  if (meta.seeded && !reset) {
    console.log('· La base ya estaba sembrada. Usa "npm run reset" para reconstruir.');
    return;
  }
  if (reset) {
    const data = db.load();
    ['providers', 'plans', 'users', 'leads', 'content'].forEach((c) => (data[c].length = 0));
  }

  // Solo GNP activa al inicio. Activa las demás desde el panel admin
  // (sección Aseguradoras → interruptor) conforme consigas la clave de agente.
  const ACTIVAS_AL_INICIO = ['GNP Seguros'];
  PROVIDERS.forEach((p) => db.insert('providers', { ...p, active: ACTIVAS_AL_INICIO.includes(p.name) }));

  const admin = db.insert('users', {
    name: 'Administrador cotixo',
    email: 'admin@cotixo.mx',
    role: 'superadmin',
    password: hashPassword('cotixo123'),
  });

  CONTENT.forEach((c) => db.insert('content', c));

  // Un par de leads de ejemplo para que el panel no se vea vacío
  const demoLeads = [
    { ramo: 'auto', provider: 'Quálitas', plan: 'Cobertura Amplia', coverage: 'Amplia', monthly: 1115, annual: 13380, status: 'nuevo', applicant: { nombre: 'Mariana', apellido: 'Ríos', email: 'mariana@example.com', estado: 'CDMX' } },
    { ramo: 'hogar', provider: 'GNP Seguros', plan: 'Hogar Protegido', coverage: 'Inmueble + contenidos', monthly: 350, annual: 4200, status: 'contactado', applicant: { nombre: 'Jorge', apellido: 'López', email: 'jorge@example.com', estado: 'NL' } },
    { ramo: 'gmm', provider: 'AXA', plan: 'GMM Intermedio', coverage: 'Nivel Intermedio', monthly: 2080, annual: 24960, status: 'vendido', applicant: { nombre: 'Ana', apellido: 'Vega', email: 'ana@example.com', estado: 'JAL' }, purchasedAt: new Date().toISOString() },
  ];
  demoLeads.forEach((l, i) => db.insert('leads', { folio: 'COTIXO-' + (100100 + i), ...l }));

  db.setMeta({ seeded: true, seededAt: new Date().toISOString() });
  console.log('✓ Sembrado: %d aseguradoras, 1 admin (admin@cotixo.mx / cotixo123), %d leads demo.', PROVIDERS.length, demoLeads.length);
}

if (require.main === module) {
  seed({ reset: process.argv.includes('--reset') });
}

module.exports = { seed, PROVIDERS };
