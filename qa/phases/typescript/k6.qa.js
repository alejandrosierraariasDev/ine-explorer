// Escenarios k6 del harness (propiedad del QE). F6 elige el perfil con QA_K6_PROFILE.
//   load        carga esperada (5m)             -> load_p95_ms, load_error_rate
//   stress      2× la carga esperada (7m)       -> stress_error_rate
//               subida 1/7, mantenimiento 5/7 y bajada 1/7 de la duración (1m, 5m, 1m con 7m)
//   spike       pico brusco a 10× la carga (80s) -> spike_p95_ms
//               subida 10 s, mantenimiento (duración − 20 s, mínimo 10 s) y bajada 10 s
//   soak        carga esperada (1h)             -> p95 de cada ventana de QA_SOAK_WINDOW_S s (600 por defecto;
//                                                 soak_window:<i>, ≥ 6 ventanas);
//                                                 F6 ajusta la tendencia -> soak_degradation_ratio
//   regression  misma carga contra la referencia (target:base) y la rama (target:current) a la vez
// Cada iteración es la visita de un usuario: la página y los recursos que enlaza (JS, CSS…), y 1 s de pausa.
// Entorno: QA_APP_URL, QA_BASE_APP_URL (regression), QA_K6_VUS (carga esperada en usuarios concurrentes),
//          QA_PAGES (rutas relativas separadas por comas), QA_K6_DURATION (duración del perfil; entre paréntesis,
//          la de respaldo), QA_SOAK_WINDOW_S (soak), QA_K6_SUMMARY (salida).
import http from 'k6/http';
import { sleep } from 'k6';

const PROFILE = __ENV.QA_K6_PROFILE || 'load';
const VUS = parseInt(__ENV.QA_K6_VUS || '20', 10);
const APP = __ENV.QA_APP_URL;
const BASE_APP = __ENV.QA_BASE_APP_URL;
const PAGES = (__ENV.QA_PAGES || '').split(',').map((p) => p.trim().replace(/^\//, ''));
const SOAK_WINDOW_MS = parseFloat(__ENV.QA_SOAK_WINDOW_S || '600') * 1000;
if (!(SOAK_WINDOW_MS > 0)) throw new Error(`QA_SOAK_WINDOW_S no válida: ${__ENV.QA_SOAK_WINDOW_S}`);

// Resistencia: cada petición lleva la etiqueta soak_window con su ventana desde el inicio de la prueba.
const SOAK_WINDOWS = Math.max(1, Math.floor(parseDurationMs(__ENV.QA_K6_DURATION || '1h') / SOAK_WINDOW_MS));

function scenarioFor(profile) {
  switch (profile) {
    case 'load':
      return { executor: 'constant-vus', vus: VUS, duration: __ENV.QA_K6_DURATION || '5m' };
    case 'stress': {
      const total = parseDurationMs(__ENV.QA_K6_DURATION || '7m');
      const ramp = `${Math.round(total / 7)}ms`;
      return {
        executor: 'ramping-vus', startVUs: 0,
        stages: [
          { duration: ramp, target: 2 * VUS },
          { duration: `${Math.round((5 * total) / 7)}ms`, target: 2 * VUS },
          { duration: ramp, target: 0 },
        ],
      };
    }
    case 'spike': {
      const hold = Math.max(10000, parseDurationMs(__ENV.QA_K6_DURATION || '80s') - 20000);
      return {
        executor: 'ramping-vus', startVUs: VUS,
        stages: [
          { duration: '10s', target: 10 * VUS },
          { duration: `${hold}ms`, target: 10 * VUS },
          { duration: '10s', target: VUS },
        ],
      };
    }
    case 'soak':
      return { executor: 'constant-vus', vus: VUS, duration: __ENV.QA_K6_DURATION || '1h' };
    case 'regression':
      return { executor: 'constant-vus', vus: VUS, duration: __ENV.QA_K6_DURATION || '3m' };
    default:
      throw new Error(`perfil k6 desconocido: ${profile}`);
  }
}

function buildOptions() {
  const thresholds = {};
  const scenarios = {};
  if (PROFILE === 'regression') {
    // 30 s de calentamiento de ambos servidores (etiqueta warmup: no entra en la comparación).
    const warmup = { executor: 'constant-vus', vus: VUS, duration: '30s', tags: { target: 'warmup' } };
    scenarios.warmup_current = { ...warmup, env: { QA_TARGET: 'current' } };
    scenarios.warmup_base = { ...warmup, env: { QA_TARGET: 'base' } };
    const measured = { ...scenarioFor('regression'), startTime: '30s' };
    scenarios.current = { ...measured, env: { QA_TARGET: 'current' }, tags: { target: 'current' } };
    scenarios.base = { ...measured, env: { QA_TARGET: 'base' }, tags: { target: 'base' } };
    // Submétricas por destino (los umbrales siempre se cumplen: solo hacen que k6 las calcule).
    thresholds['http_req_duration{target:current}'] = ['p(95)>=0'];
    thresholds['http_req_duration{target:base}'] = ['p(95)>=0'];
  } else {
    scenarios[PROFILE] = scenarioFor(PROFILE);
  }
  if (PROFILE === 'load') {
    thresholds.http_req_failed = ['rate<0.01'];
    thresholds.http_req_duration = ['p(95)<2000'];
  }
  if (PROFILE === 'stress') thresholds.http_req_failed = ['rate<0.01'];
  if (PROFILE === 'spike') thresholds.http_req_duration = ['p(95)<2000'];
  const trendStats = ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'];
  if (PROFILE === 'soak') {
    // Submétricas por ventana (los umbrales siempre se cumplen: solo hacen que k6 las calcule).
    for (let i = 0; i < SOAK_WINDOWS; i++) thresholds[`http_req_duration{soak_window:${i}}`] = ['p(95)>=0'];
    trendStats.push('count');
  }
  return { scenarios, thresholds, summaryTrendStats: trendStats };
}

export const options = buildOptions();

function assetsOf(pageUrl) {
  const res = http.get(pageUrl, { tags: { name: 'setup' }, responseType: 'text' });
  if (res.status !== 200) throw new Error(`${pageUrl} responde ${res.status}`);
  const origin = pageUrl.match(/^https?:\/\/[^/]+/)[0];
  const urls = new Set();
  const rx = /<(?:script|link)\b[^>]*?(?:src|href)\s*=\s*["']([^"'#]+)["']/gi;
  let m;
  while ((m = rx.exec(res.body)) !== null) {
    const ref = m[1];
    if (/^(data:|mailto:)/.test(ref)) continue;
    let abs;
    if (/^https?:\/\//.test(ref)) abs = ref;
    else if (ref.startsWith('//')) continue;
    else if (ref.startsWith('/')) abs = origin + ref;
    else abs = pageUrl.replace(/[^/]*$/, '') + ref;
    if (abs.startsWith(origin)) urls.add(abs);
  }
  return [...urls];
}

function planFor(app) {
  if (!app) return null;
  const root = app.endsWith('/') ? app : `${app}/`;
  return PAGES.map((p) => ({ page: root + p, assets: assetsOf(root + p) }));
}

export function setup() {
  if (!APP) throw new Error('falta QA_APP_URL');
  if (PROFILE === 'regression' && !BASE_APP) throw new Error('falta QA_BASE_APP_URL');
  return { start: Date.now(), current: planFor(APP), base: PROFILE === 'regression' ? planFor(BASE_APP) : null };
}

export default function (data) {
  const plan = __ENV.QA_TARGET === 'base' ? data.base : data.current;
  for (const { page, assets } of plan) {
    const extra = {};
    if (PROFILE === 'soak') {
      // Lo que se alarga tras el final (parada ordenada) cuenta en la última ventana.
      extra.soak_window = String(Math.min(SOAK_WINDOWS - 1, Math.floor((Date.now() - data.start) / SOAK_WINDOW_MS)));
    }
    http.get(page, { tags: { name: page, ...extra } });
    if (assets.length) http.batch(assets.map((u) => ['GET', u, null, { tags: { name: u, ...extra } }]));
  }
  sleep(1);
}

function parseDurationMs(text) {
  let ms = 0;
  const rx = /(\d+(?:\.\d+)?)(ms|s|m|h)/g;
  let m;
  while ((m = rx.exec(text)) !== null) {
    ms += parseFloat(m[1]) * { ms: 1, s: 1000, m: 60000, h: 3600000 }[m[2]];
  }
  return ms;
}

export function handleSummary(data) {
  const out = {};
  if (__ENV.QA_K6_SUMMARY) out[__ENV.QA_K6_SUMMARY] = JSON.stringify(data, null, 2);
  return out;
}
