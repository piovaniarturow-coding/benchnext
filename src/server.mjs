import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { AppError, validateBatch, importCsv, makeSample } from './model.mjs';
import { analyze } from './engine.mjs';
import { licenseStatus, readLicense, termsVersion } from './license.mjs';
import { openStore, compare, passwordHash, verifyPassword } from './store.mjs';
import { askAssistant } from './ai.mjs';
import { collectHardware, validateHardware } from './hardware.mjs';
import { mobileDiagnostics } from './mobile.mjs';

const asset = (path, type) => [readFileSync(new URL(path, import.meta.url)), type];
const assets = new Map([
  ['/', asset('../public/index.html', 'text/html; charset=utf-8')],
  ['/theme.js', asset('../public/theme.js', 'text/javascript; charset=utf-8')],
  ['/app.js', asset('../public/app.js', 'text/javascript; charset=utf-8')],
  ['/i18n.js', asset('../public/i18n.js', 'text/javascript; charset=utf-8')],
  ['/styles.css', asset('../public/styles.css', 'text/css; charset=utf-8')],
  ['/mobile-check.html', asset('../public/mobile-check.html', 'text/html; charset=utf-8')],
  ['/mobile-check.js', asset('../public/mobile-check.js', 'text/javascript; charset=utf-8')],
  ['/mobile-check.css', asset('../public/mobile-check.css', 'text/css; charset=utf-8')],
  ['/benchnext-hardware.mjs', asset('./hardware.mjs', 'text/javascript; charset=utf-8')],
  ['/icon.svg', asset('../public/icon.svg', 'image/svg+xml')],
  ['/LICENSE.txt', asset('../LICENSE.txt', 'text/plain; charset=utf-8')],
  ['/TERMINI.txt', asset('../docs/TERMINI.txt', 'text/plain; charset=utf-8')]
]);
const defaultSettings = { hourly: 35, testBudget: 35, currency: 'EUR', aiProvider: 'off', aiModel: '', ollamaPort: 11434 };
const csp = "default-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'; frame-ancestors 'none'";
const bindLocal = new Set(['127.0.0.1', '::1', 'localhost']);
const currencyList = ['EUR', 'USD', 'GBP', 'CAD', 'AUD', 'CHF', 'JPY'];

function respond(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type });
  res.end(type.startsWith('application/json') ? JSON.stringify(data) : data);
}
async function body(req) {
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') throw new AppError('invalid_request', 415);
  if (Number(req.headers['content-length']) > 1_000_000) throw new AppError('too_large', 413);
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 1_000_000) {
      req.resume();
      throw new AppError('too_large', 413);
    }
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString());
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch { throw new AppError('invalid_request'); }
}
const passwordOK = value => typeof value === 'string' && value.length >= 12 && value.length <= 128;
const newPassword = value => {
  if (!passwordOK(value)) throw new AppError('password_length');
  return passwordHash(value);
};

function cleanSettings(input) {
  if (!Number.isFinite(input.hourly) || input.hourly < 0 || input.hourly > 10000 ||
      !Number.isFinite(input.testBudget) || input.testBudget < 0 || input.testBudget > 2880 ||
      !currencyList.includes(input.currency) || !Number.isInteger(input.ollamaPort) || input.ollamaPort < 1 || input.ollamaPort > 65535 || !['off', 'openai', 'ollama'].includes(input.aiProvider) ||
      typeof input.aiModel !== 'string' || input.aiModel.length > 150 ||
      (input.aiProvider !== 'off' && !/^[A-Za-z0-9_./:-]+$/.test(input.aiModel.trim()))) {
    throw new AppError('invalid_settings');
  }
  return { hourly: input.hourly, testBudget: input.testBudget, currency: input.currency,
    aiProvider: input.aiProvider, aiModel: input.aiModel.trim(), ollamaPort: input.ollamaPort };
}

export function createApp({
  directory, origin, setupToken = '', licenseKey = '', openAiKey = '',
  ollamaOrigin, now = Date.now, fetcher, scanHardware = collectHardware, mobile = mobileDiagnostics(), local = true
}) {
  if (ollamaOrigin) {
    const parsed = new URL(ollamaOrigin);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.origin !== ollamaOrigin) {
      throw new Error('BENCH_OLLAMA_ORIGIN must be an HTTP(S) origin without a trailing slash');
    }
  }
  const store = openStore(directory);
  const rate = new Map(), plans = new Map();
  let aiRunning = false, hardwareRunning = false;
  const localDiagnostics = local && !origin;
  const clock = () => Math.max(now(), store.workspace()?.lastTime ?? 0);
  const status = w => licenseStatus(w, licenseKey, clock());
  const publicWorkspace = w => ({
    id: w.id, name: w.name, mode: w.mode, settings: w.settings,
    hasApiKey: Boolean(w.aiSecret || openAiKey), license: status(w),
    issuerConfigured: Boolean(licenseKey), managedOllama: Boolean(ollamaOrigin), localDiagnostics
  });
  const lastClock = w => {
    const time = clock();
    if (time - w.lastTime >= 60000) { w.lastTime = time; store.saveWorkspace(w); }
  };
  const getAnalysis = (b, w) => {
    const remaining = Math.max(0, w.settings.testBudget - b.history.reduce((total, h) => total + h.minutes, 0));
    const cacheKey = JSON.stringify([b.id, b.revision, w.settings.hourly, remaining]);
    if (!plans.has(cacheKey)) {
      if (plans.size >= 12) plans.delete(plans.keys().next().value);
      plans.set(cacheKey, { ...analyze(b, { hourly: w.settings.hourly, testBudget: remaining }), remaining });
    }
    return plans.get(cacheKey);
  };
  function throttle(ip) {
    const current = now();
    for (const [key, entry] of rate) if (entry.until <= current) rate.delete(key);
    const entry = rate.get(ip) ?? { count: 0, until: current + 900000 };
    if (++entry.count > 12 || (!rate.has(ip) && rate.size >= 1024)) throw new AppError('rate_limit', 429);
    rate.set(ip, entry);
  }
  function session(res, token) {
    res.setHeader('Set-Cookie', 'bench_session=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      (token ? '43200' : '0') + (origin?.startsWith('https:') ? '; Secure' : ''));
  }

  const server = createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (origin?.startsWith('https:')) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    try {
      const method = req.method;
      const path = new URL(req.url, 'http://benchnext').pathname;
      const ip = req.socket.remoteAddress;
      const expectedOrigin = origin ?? ('http://' + req.headers.host);
      if (!origin && (!local || !/^((127\.0\.0\.1|localhost)|\[::1\])(?::\d+)?$/.test(req.headers.host ?? ''))) {
        throw new AppError('origin', 403);
      }
      if (method === 'GET' && assets.has(path)) {
        if (path === '/mobile-check.html') res.setHeader('Content-Security-Policy', csp + "; connect-src 'none'");
        const [bytes, type] = assets.get(path);
        return respond(res, 200, bytes, type);
      }
      if (method === 'GET' && path === '/healthz') return respond(res, 200, { ok: true });
      if (!path.startsWith('/api/')) throw new AppError('not_found', 404);
      if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) throw new AppError('not_found', 404);
      if (method !== 'GET' && req.headers.origin !== expectedOrigin) throw new AppError('origin', 403);
      const token = req.headers.cookie?.match(/(?:^|;\s*)bench_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1] ?? '';
      const w = store.workspace();
      const auth = w && store.authenticated(token);

      if (method === 'GET' && path === '/api/session') {
        return respond(res, 200, { setup: !w, remoteSetup: Boolean(setupToken), workspace: auth ? publicWorkspace(w) : null });
      }
      if (method === 'POST' && (path === '/api/setup' || path === '/api/login')) {
        throttle(ip);
        const input = await body(req);
        if (path === '/api/setup') {
          if (w) throw new AppError('already_setup', 409);
          if (setupToken && (typeof input.token !== 'string' || !compare(setupToken, input.token))) throw new AppError('setup_token', 403);
          if (!['personal', 'business'].includes(input.mode) || typeof input.name !== 'string' ||
              !input.name.trim() || input.name.length > 100 || input.terms !== true) throw new AppError('setup_fields');
          const time = now();
          const record = { name: input.name.trim(), id: randomUUID(), mode: input.mode, started: time, lastTime: time,
            termsVersion, settings: defaultSettings, password: newPassword(input.password) };
          if (!store.setup(record)) throw new AppError('already_setup', 409);
          session(res, store.session());
          rate.delete(ip);
          return respond(res, 201, publicWorkspace(record));
        }
        if (!w || !passwordOK(input.password) || !verifyPassword(input.password, w.password)) {
          throw new AppError('bad_password', 401);
        }
        session(res, store.session());
        rate.delete(ip);
        return respond(res, 200, publicWorkspace(w));
      }
      if (!auth) throw new AppError('sign_in', 401);
      lastClock(w);
      if (method === 'POST' && path === '/api/logout') {
        store.signOut(token); session(res, '');
        return respond(res, 200, { ok: true });
      }
      if (method === 'POST' && path === '/api/license') {
        const input = await body(req);
        const current = store.workspace();
        if (current.mode !== 'business') throw new AppError('license_invalid');
        readLicense(input.token, current, licenseKey, clock());
        current.license = input.token.trim();
        store.saveWorkspace(current);
        return respond(res, 200, publicWorkspace(current));
      }
      if (method === 'POST' && path === '/api/password') {
        const input = await body(req);
        const current = store.workspace();
        if (!passwordOK(input.current) || !verifyPassword(input.current, current.password)) throw new AppError('bad_password', 400);
        current.password = newPassword(input.password);
        store.saveWorkspace(current);
        store.clearOtherSessions(token);
        return respond(res, 200, { ok: true });
      }
      if (method !== 'GET' && !status(w).write) throw new AppError('license_expired', 403);

      if (method === 'POST' && path === '/api/hardware/scan') {
        if (!localDiagnostics) throw new AppError('hardware_local_only', 403);
        const input = await body(req);
        if (typeof input.quick !== 'boolean') throw new AppError('invalid_request');
        if (hardwareRunning) throw new AppError('hardware_busy', 429);
        if (!status(store.workspace()).write) throw new AppError('license_expired', 403);
        hardwareRunning = true;
        try {
          const report = validateHardware(await scanHardware({ quick: input.quick }));
          return respond(res, 200, report);
        } catch {
          throw new AppError('hardware_unavailable', 503);
        } finally { hardwareRunning = false; }
      }
      if (method === 'POST' && ['/api/hardware/mobile/list', '/api/hardware/mobile/scan'].includes(path)) {
        if (!localDiagnostics) throw new AppError('hardware_local_only', 403);
        const input = await body(req);
        if (hardwareRunning) throw new AppError('hardware_busy', 429);
        if (!status(store.workspace()).write) throw new AppError('license_expired', 403);
        hardwareRunning = true;
        try {
          if (path.endsWith('/list')) return respond(res, 200, await mobile.devices());
          const result = await mobile.scan(input.handle);
          if (result.error) throw new AppError(result.error, 400);
          return respond(res, 200, result.report);
        } catch (error) {
          if (error instanceof AppError) throw error;
          throw new AppError('hardware_unavailable', 503);
        } finally { hardwareRunning = false; }
      }
      const batchRoute = path.match(/^\/api\/batches\/([0-9a-f-]{36})(?:\/(analysis|observe|assistant|hardware))?$/);
      if (method === 'GET' && path === '/api/batches') {
        return respond(res, 200, store.list().map(b => ({
          id: b.id, name: b.name, devices: b.devices.length, parts: b.parts.length,
          unknown: [...b.devices, ...b.parts].filter(x => x.state === 'unknown').length, updated: b.updated
        })));
      }
      if (method === 'POST' && path === '/api/batches') {
        const input = await body(req);
        if (!status(store.workspace()).write) throw new AppError('license_expired', 403);
        if (store.list().length >= 200) throw new AppError('batch_limit', 409);
        const seed = input.kind === 'sample' ? makeSample() : input.kind === 'csv' ? importCsv(input.csv, input.name) :
          input.kind === 'json' ? validateBatch(input.batch) : validateBatch({ name: input.name, devices: [], parts: [], catalog: [] });
        // Imports start a new work order with a fresh revision and inspection budget.
        const batch = { ...seed, id: randomUUID(), history: [], hardwareReports: [] };
        store.create(batch);
        return respond(res, 201, store.batch(batch.id));
      }
      if (method === 'PUT' && path === '/api/settings') {
        const input = await body(req);
        const current = store.workspace();
        if (!status(current).write) throw new AppError('license_expired', 403);
        current.settings = cleanSettings(input);
        if (input.clearKey === true) delete current.aiSecret;
        if (input.apiKey) {
          if (typeof input.apiKey !== 'string' || !/^[!-~]{8,400}$/.test(input.apiKey)) throw new AppError('ai_key_invalid');
          current.aiSecret = store.encrypt(input.apiKey);
        }
        store.saveWorkspace(current);
        return respond(res, 200, publicWorkspace(current));
      }
      if (!batchRoute) throw new AppError('not_found', 404);
      const [, id, extra] = batchRoute;
      const batch = store.batch(id);
      if (!batch) throw new AppError('not_found', 404);
      if (method === 'GET' && !extra) return respond(res, 200, batch);
      if (method === 'GET' && extra === 'analysis') {
        if (!status(w).write) throw new AppError('license_expired', 403);
        return respond(res, 200, getAnalysis(batch, w));
      }
      if (method === 'POST' && extra === 'assistant') {
        if (aiRunning) throw new AppError('ai_busy', 429);
        const input = await body(req);
        if (aiRunning) throw new AppError('ai_busy', 429);
        if (input.consent !== true || typeof input.question !== 'string' || !input.question.trim() || input.question.length > 1200) {
          throw new AppError('ai_consent');
        }
        if (!status(store.workspace()).write) throw new AppError('license_expired', 403);
        aiRunning = true;
        try {
          const result = await askAssistant({ batch, analysis: getAnalysis(batch, w), settings: w.settings,
            question: input.question.trim(), language: input.language, apiKey: w.aiSecret ? store.decrypt(w.aiSecret) : openAiKey,
            ollamaOrigin: ollamaOrigin || ('http://127.0.0.1:' + (w.settings.ollamaPort ?? 11434)), fetcher });
          return respond(res, 200, { result });
        } finally { aiRunning = false; }
      }
      const input = await body(req);
      if (!status(store.workspace()).write) throw new AppError('license_expired', 403);
      if (input.revision !== batch.revision) throw new AppError('conflict', 409);
      if (method === 'DELETE' && !extra) {
        if (!store.remove(id, input.revision)) throw new AppError('conflict', 409);
        return respond(res, 200, { ok: true });
      }
      let next;
      if (method === 'PUT' && !extra) {
        next = { ...validateBatch({ ...input.batch, id }), history: batch.history, hardwareReports: batch.hardwareReports ?? [] };
        const originalIds = new Set(batch.devices.map(device => device.id));
        const nextIds = new Set(next.devices.map(device => device.id));
        if (originalIds.size && [...originalIds].some(oldId => !nextIds.has(oldId))) {
          // Retain a readable evidence snapshot without linking it to a future device that reuses the ID.
          next.hardwareReports = next.hardwareReports.map(entry =>
            entry.device && !nextIds.has(entry.device) ? { ...entry, device: null } : entry);
        }
      } else if (method === 'POST' && extra === 'hardware') {
        const reports = batch.hardwareReports ?? [];
        if (reports.length >= 20) throw new AppError('hardware_limit', 409);
        const device = input.device == null ? null : batch.devices.find(device => device.id === input.device);
        if (input.device != null && !device) throw new AppError('invalid_data', 400, 'device');
        let report;
        try { report = validateHardware(input.report); }
        catch { throw new AppError('hardware_invalid'); }
        next = { ...batch, hardwareReports: [...reports, {
          id: randomUUID(), report, device: device?.id ?? null, label: device ? device.id + ' · ' + device.name : '',
          added: now()
        }] };
      } else if (method === 'DELETE' && extra === 'hardware') {
        const reports = batch.hardwareReports ?? [];
        if (!reports.some(entry => entry.id === input.reportId)) throw new AppError('not_found', 404);
        if (batch.history.some(h => h.hardwareReport === input.reportId)) throw new AppError('hardware_linked', 409);
        next = { ...batch, hardwareReports: reports.filter(entry => entry.id !== input.reportId) };
      } else if (method === 'POST' && extra === 'observe') {
        if (!['devices', 'parts'].includes(input.field) || !['good', 'failed'].includes(input.outcome)) throw new AppError('invalid_request');
        const item = batch[input.field].find(item => item.id === input.item && item.state === 'unknown');
        if (!item) throw new AppError('conflict', 409);
        const minutes = input.minutes ?? item.test;
        if (!Number.isFinite(minutes) || minutes < .1 || minutes > 480) throw new AppError('invalid_data', 400, 'minutes');
        if (input.reportId !== undefined && (input.field !== 'devices' ||
            !batch.hardwareReports?.some(entry => entry.id === input.reportId && entry.device === item.id))) {
          throw new AppError('hardware_invalid');
        }
        if (batch.history.length >= 1000) throw new AppError('history_limit', 409);
        next = { ...batch, [input.field]: batch[input.field].map(x => x.id === item.id ? { ...x, state: input.outcome } : x),
          history: [...batch.history, { item: item.id, field: input.field, outcome: input.outcome, minutes, at: now(), ...(input.reportId !== undefined ? { hardwareReport: input.reportId } : {}) }] };
      } else throw new AppError('not_found', 404);
      if (!store.update(next, input.revision)) throw new AppError('conflict', 409);
      return respond(res, 200, store.batch(id));
    } catch (error) {
      if (!res.headersSent && !res.destroyed) {
        if (error.status === 401) await delay(180);
        if (!(error instanceof AppError)) console.error('BenchNext request failed:', error.code ?? error.name);
        respond(res, error.status || 500, { error: error instanceof AppError ? error.message : 'server_error', detail: error.detail ?? '' });
      }
    }
  });
  server.requestTimeout = 50000;
  server.headersTimeout = 12000;
  server.on('close', () => store.close());
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const host = process.env.BENCH_HOST || '127.0.0.1';
  const port = Number(process.env.BENCH_PORT || 3210);
  const origin = process.env.BENCH_ORIGIN;
  const local = bindLocal.has(host);
  const setupToken = process.env.BENCH_SETUP_TOKEN || '';
  if (origin && new URL(origin).origin !== origin) throw new Error('BENCH_ORIGIN must be an origin without a trailing slash');
  if (!local && (!origin?.startsWith('https://') || setupToken.length < 24)) {
    throw new Error('Hosted mode requires an HTTPS BENCH_ORIGIN and a BENCH_SETUP_TOKEN of at least 24 characters.');
  }
  const licenseKey = process.env.BENCH_LICENSE_PUBLIC_KEY_FILE ? readFileSync(process.env.BENCH_LICENSE_PUBLIC_KEY_FILE) : '';
  const data = resolve(process.env.BENCH_DATA_DIR || 'data');
  const app = createApp({ directory: data, origin, setupToken, licenseKey, openAiKey: process.env.OPENAI_API_KEY,
    ollamaOrigin: process.env.BENCH_OLLAMA_ORIGIN, local });
  app.listen(port, host, () => {
    const url = origin || ('http://' + (host === '::1' ? '[::1]' : host) + ':' + app.address().port);
    console.log('BenchNext is ready at ' + url);
    if (process.argv.includes('--open')) {
      const [command, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
        : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
      const browser = spawn(command, args, { stdio: 'ignore', detached: true });
      browser.on('error', () => console.log('Open the address above in your browser.'));
      browser.unref();
    }
  });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.close());
}
