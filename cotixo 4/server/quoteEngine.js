/**
 * quoteEngine.js — Motor de cotización (lado servidor).
 *
 * IMPORTANTE: por ahora genera primas DE DEMOSTRACIÓN de forma determinista
 * a partir de los datos del usuario y del catálogo de aseguradoras en la BD.
 * En producción, cada `provider` tendría una estrategia de cotización real
 * (API en tiempo real, MGA/agregador, o tabla de tarifas). La firma de
 * `computeQuotes` no cambia: solo se sustituye el cálculo interno por la
 * llamada al conector correspondiente. Ver PLAN.md › "Integración con aseguradoras".
 */
const db = require('./db');

const BASE = { auto: 12000, hogar: 3800, vida: 7200, gmm: 24000 };

function hashStr(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function num(v, d) { const n = parseInt(v, 10); return isNaN(n) ? d : n; }

function computeForProvider(provider, ramo, a) {
  let p = BASE[ramo] * (provider.mult || 1);
  let coverage = '', deducible = '—', plan = '', features = [];

  if (ramo === 'auto') {
    const cov = a.cobertura || 'Amplia';
    const cm = cov === 'Amplia' ? 1 : cov === 'Limitada' ? 0.62 : 0.34;
    const yr = num(a.anio, 2022);
    const yf = Math.min(1.35, Math.max(0.7, 0.7 + (yr - 2010) * 0.04));
    const uso = a.uso === 'Comercial' ? 1.25 : 1;
    p *= cm * yf * uso;
    coverage = cov === 'Amplia' ? 'Amplia' : cov === 'Limitada' ? 'Limitada' : 'Resp. Civil';
    deducible = cov === 'RC' ? 'No aplica' : (cov === 'Amplia' ? '5% daños · 10% robo' : '10% daños');
    plan = cov === 'Amplia' ? 'Cobertura Amplia' : cov === 'Limitada' ? 'Cobertura Limitada' : 'Responsabilidad Civil';
    features = cov === 'RC' ? ['Daños a terceros', 'Gastos médicos', 'Asistencia vial']
      : cov === 'Limitada' ? ['Robo total', 'RC', 'Gastos médicos', 'Asistencia']
        : ['Daños materiales', 'Robo total', 'RC', 'Gastos médicos', 'Asistencia 24/7', 'Auto sustituto'];
  } else if (ramo === 'hogar') {
    const valor = num(a.valor, 1500000);
    const tipo = a.tipo === 'Casa' ? 1.1 : 1;
    const occ = a.ocupacion === 'Inquilino' ? 0.7 : 1;
    p *= (valor / 1500000) * tipo * occ;
    coverage = a.ocupacion === 'Inquilino' ? 'Contenidos' : 'Inmueble + contenidos';
    deducible = '2% del valor';
    plan = 'Hogar Protegido';
    features = ['Incendio', 'Robo', 'Daños por agua', 'RC familiar', 'Sismo (opc.)', 'Asistencia hogar'];
  } else if (ramo === 'vida') {
    const suma = num(a.suma, 1000000);
    const edad = num(a.edad, 35);
    const af = Math.min(3, Math.max(0.5, 0.6 + (edad - 25) * 0.03));
    const sf = a.fuma === 'Sí' ? 1.4 : 1;
    p *= (suma / 1000000) * af * sf;
    coverage = '$' + suma.toLocaleString('es-MX');
    plan = 'Vida Término 20';
    features = ['Fallecimiento', 'Invalidez total', 'Doble por accidente', 'Vigencia 20 años'];
  } else { // gmm
    const edad = num(a.edad, 35);
    const af = Math.min(3, Math.max(0.6, 0.7 + (edad - 25) * 0.03));
    const sf = a.fuma === 'Sí' ? 1.3 : 1;
    const nivel = a.nivel || 'Intermedio';
    const nm = nivel === 'Básico' ? 0.8 : nivel === 'Alto' ? 1.3 : 1;
    const ded = num(a.deducible, 25000);
    const dm = ded <= 10000 ? 1.1 : ded >= 50000 ? 0.85 : 1;
    p *= af * sf * nm * dm;
    coverage = 'Nivel ' + nivel;
    deducible = '$' + ded.toLocaleString('es-MX');
    plan = 'GMM ' + nivel;
    features = ['Hospitalización', 'Cirugías', 'Honorarios médicos', 'Medicamentos', 'Emergencias', 'Red de hospitales'];
  }

  const j = 0.92 + (hashStr(provider.name + ramo) % 16) / 100;
  p *= j;
  return { p, coverage, deducible, plan, features };
}

/**
 * computeQuotes(ramo, answers, { bundle })
 * Devuelve un arreglo de cotizaciones para todas las aseguradoras activas del ramo.
 */
function computeQuotes(ramo, answers = {}, opts = {}) {
  const providers = db.filter('providers', (p) => p.active !== false && Array.isArray(p.ramos) && p.ramos.includes(ramo));
  const out = providers.map((provider) => {
    const r = computeForProvider(provider, ramo, answers);
    let p = r.p;
    if (opts.bundle) p *= 0.85; // descuento por paquete
    const annual = Math.round(p / 50) * 50;
    const monthly = Math.round(annual / 12 / 5) * 5;
    return {
      providerId: provider.id,
      provider: provider.name,
      short: provider.short,
      color: provider.color,
      rating: provider.rating,
      ramo,
      plan: r.plan,
      coverage: r.coverage,
      deducible: r.deducible,
      features: r.features,
      annual,
      monthly,
      bundle: !!opts.bundle,
    };
  });
  out.sort((x, y) => x.annual - y.annual);
  return out;
}

module.exports = { computeQuotes, BASE };
