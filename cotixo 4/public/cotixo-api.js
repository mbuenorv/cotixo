/**
 * cotixo-api.js — Puente entre el sitio (prototipo) y el backend real.
 *
 * 1) Carga las aseguradoras ACTIVAS (las que el agente encendió en el panel)
 *    y limita la comparación a esas. Si no hay backend, muestra todas (modo demo).
 * 2) Guarda los leads reales al elegir una cotización y al contratar, para que
 *    aparezcan en el panel /admin.
 */
(function () {
  // --- 1) Aseguradoras activas (controladas desde el panel de administración) ---
  fetch('/api/catalog')
    .then(function (r) { return r.json(); })
    .then(function (d) {
      if (d && Array.isArray(d.providers)) {
        var active = d.providers.filter(function (p) { return p.active !== false; }).map(function (p) { return p.name; });
        if (active.length) {
          window.__activeProviders = {};
          active.forEach(function (n) { window.__activeProviders[n] = true; });
          window.__activeProviders.has = function (n) { return !!this[n]; };
        }
      }
    })
    .catch(function () { /* sin backend: modo demo, se muestran todas */ });

  if (typeof window.selectQuote !== 'function') return;

  function post(path, payload) {
    return fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined,
    }).then(function (r) { return r.json().catch(function () { return {}; }); });
  }

  // --- 2a) Al ELEGIR una cotización -> crea el lead en el backend ---
  var origSelect = window.selectQuote;
  window.selectQuote = function (ramo, idx) {
    origSelect(ramo, idx);
    try {
      var q = state.selected.quote;
      var payload = {
        ramo: ramo,
        provider: q.insurer.name,
        plan: q.plan, coverage: q.coverage, deducible: q.deducible,
        monthly: q.monthly, annual: q.annual, rating: q.insurer.rating,
        bundle: state.ramos.length > 1,
        applicant: state.personal || {},
      };
      post('/api/leads', payload).then(function (d) {
        if (d && d.id) { window.__cotixoLeadId = d.id; window.__cotixoFolio = d.folio; }
      }).catch(function () {});
    } catch (e) { /* modo demo */ }
  };

  // --- 2b) Al CONTRATAR -> marca el lead como vendido ---
  var origContratar = window.contratar;
  window.contratar = function () {
    if (window.__cotixoLeadId) {
      post('/api/leads/' + window.__cotixoLeadId + '/purchase').catch(function () {});
    }
    origContratar();
  };

  console.log('%ccotixo', 'color:#F2604F;font-weight:bold', '· backend conectado · los leads se guardan en /admin');
})();
