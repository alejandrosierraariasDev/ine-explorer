// Escenarios k6 del harness (propiedad del QE). F6 elige el perfil con QA_K6_PROFILE.
//   load        carga esperada, 5m              -> load_p95_ms, load_error_rate
//   stress      2× la carga esperada            -> stress_error_rate
//   spike       pico brusco a 10× la carga      -> spike_p95_ms
//   soak        carga esperada ≥ 1h             -> p95 de cada ventana de 10 min (soak_window_NN) para
//                                                  soak_degradation_ratio (tendencia por mínimos cuadrados en F6)
//   regression  misma carga contra la referencia (target:base) y la rama (target:current) a la vez
// Cada iteración es la visita de un usuario: la página y los recursos que enlaza (JS, CSS…), y 1 s de pausa.
// Entorno: QA_APP_URL, QA_BASE_APP_URL (regression), QA_K6_VUS (carga esperada en usuarios concurrentes),
//          QA_PAGES (rutas relativas separadas por comas), QA_K6_DURATION (load/soak), QA_K6_SUMMARY (salida).
import http from 'k6/http';
import { sleep } from 'k6';
import { Trend } from 'k6/metrics';

const PROFILE = __ENV.QA_K6_PROFILE || 'load';
const VUS = parseInt(__ENV.QA_K6_VUS || '20', 10);
const APP = __ENV.QA_APP_URL;
const BASE_APP = __ENV.QA_BASE_APP_URL;
const PAGES = (__ENV.QA_PAGES || '').split(',').map((p) => p.trim().replace(/^\//, ''));
const SOAK_WINDOW_MS = 10 * 60 * 1000;

// Resistencia: una Trend por ventana de 10 min (soak_window_00, soak_window_01…) desde el inicio de la prueba.
const SOAK_WINDOWS = PROFILE === 'soak'
  ? Math.max(1, Math.ceil(parseDurationMs(__ENV.QA_K6_DURATION || '1h') / SOAK_WINDOW_MS)) : 0;
const soakWindowNames = Array.from({ length: SOAK_WINDOWS }, (_, i) => `soak_window_${String(i).padStart(2, '0')}`);
const soakWindows = soakWindowNames.map((name) => new Trend(name, true));

function scenarioFor(profile) {
  switch (profile) {
    case 'load':
      return { executor: 'constant-vus', vus: VUS, duration: __ENV.QA_K6_DURATION || '5m' };
    case 'stress':
      return {
        executor: 'ramping-vus', startVUs: 0,
        stages: [{ duration: '1m', target: 2 * VUS }, { duration: '5m', target: 2 * VUS }, { duration: '1m', target: 0 }],
      };
    case 'spike':
      return {
        executor: 'ramping-vus', startVUs: VUS,
        stages: [{ duration: '10s', target: 10 * VUS }, { duration: '1m', target: 10 * VUS }, { duration: '10s', target: VUS }],
      };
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
  if (PROFILE === 'soak') {
    for (const name of soakWindowNames) thresholds[name] = ['p(95)>=0'];
  }
  return { scenarios, thresholds, summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'] };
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
    const responses = [http.get(page, { tags: { name: page } })];
    if (assets.length) responses.push(...http.batch(assets.map((u) => ['GET', u, null, { tags: { name: u } }])));
    if (PROFILE === 'soak') {
      // Lo que termina durante la parada final (gracefulStop) cuenta en la última ventana.
      const w = Math.min(SOAK_WINDOWS - 1, Math.floor((Date.now() - data.start) / SOAK_WINDOW_MS));
      for (const r of responses) soakWindows[w].add(r.timings.duration);
    }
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
