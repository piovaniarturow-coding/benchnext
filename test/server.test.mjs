import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { createApp } from '../src/server.mjs';
import { trialDuration } from '../src/license.mjs';

const password = 'unique-test-passphrase';
const setup = mode => ({ name: 'Example company', password, mode, terms: true });
const settings = { hourly: 35, testBudget: 35, currency: 'EUR', aiProvider: 'openai', aiModel: 'example-model', ollamaPort: 11434 };

async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), 'benchnext-test-'));
  const server = createApp({ directory, ...options });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  });
  const origin = 'http://127.0.0.1:' + server.address().port;
  let cookie;
  return async (path, method = 'GET', body, headers = {}) => {
    const response = await fetch(origin + '/api' + path, {
      method, headers: { Origin: origin, ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0];
    return { status: response.status, data: await response.json() };
  };
}

const grant = (key, data) => {
  const payload = Buffer.from(JSON.stringify(data)).toString('base64url');
  return payload + '.' + sign(null, Buffer.from(payload), key).toString('base64url');
};

test('a commercial trial expires at 30 days and a signed, bound grant restores write access', async t => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const started = Date.now();
  let now = started;
  const request = await fixture(t, { licenseKey: publicKey, now: () => now, setupToken: 'setup-test-code' });
  assert.equal((await request('/batches')).status, 401);
  assert.equal((await request('/setup', 'POST', setup('business'))).status, 403);
  const { status, data: workspace } = await request('/setup', 'POST', { ...setup('business'), token: 'setup-test-code' });
  assert.equal(status, 201);
  assert.equal(workspace.license.expires, started + trialDuration);
  assert.equal(workspace.license.state, 'trial');
  const { data: batch } = await request('/batches', 'POST', { kind: 'sample' });
  now = started + trialDuration - 1;
  assert.equal((await request('/batches/' + batch.id + '/analysis')).status, 200);
  now++;
  assert.equal((await request('/session')).data.workspace.license.state, 'expired');
  assert.equal((await request('/batches/' + batch.id)).status, 200);
  assert.equal((await request('/settings', 'PUT', settings)).data.error, 'license_expired');
  assert.equal((await request('/batches/' + batch.id + '/analysis')).status, 403);
  assert.equal((await request('/batches', 'POST', { kind: 'sample' })).status, 403);
  const payload = { product: 'benchnext', version: 1, workspace: workspace.id, organization: workspace.name, issued: now, expires: now + 86400000 };
  assert.equal((await request('/license', 'POST', { token: grant(privateKey, { ...payload, workspace: 'other' }) })).status, 400);
  assert.equal((await request('/license', 'POST', { token: grant(privateKey, { ...payload, organization: 'other' }) })).status, 400);
  const token = grant(privateKey, payload);
  const tampered = token.replace(/\.(.)/, (_, c) => '.' + (c === 'a' ? 'b' : 'a'));
  assert.equal((await request('/license', 'POST', { token: tampered })).status, 400);
  assert.equal((await request('/license', 'POST', { token })).data.license.state, 'licensed');
  assert.equal((await request('/batches/' + batch.id + '/analysis')).status, 200);
  now = payload.expires;
  assert.equal((await request('/session')).data.workspace.license.state, 'expired');
});

test('personal workspaces remain active and observations update the budget, evidence and revision', async t => {
  let now = Date.now();
  const request = await fixture(t, { now: () => now });
  assert.equal((await request('/setup', 'POST', setup('personal'))).data.license.state, 'personal');
  now += trialDuration * 12;
  const create = { kind: 'sample' };
  assert.equal((await request('/batches', 'POST', create, { Origin: 'https://other.example' })).data.error, 'origin');
  const { data: batch } = await request('/batches', 'POST', create);
  const analysis = '/batches/' + batch.id + '/analysis';
  const record = '/batches/' + batch.id + '/observe';
  assert.equal((await request(analysis)).data.plan.orders[0].quantity, 2);
  const observation = { field: 'parts', item: 'LCD-03', outcome: 'good', minutes: 5.5, revision: batch.revision };
  const { data: updated } = await request(record, 'POST', observation);
  assert.equal(updated.revision, 2);
  assert.equal(updated.history[0].minutes, 5.5);
  assert.equal((await request(record, 'POST', observation)).status, 409);
  assert.equal((await request(analysis)).data.plan.orders[0].quantity, 1);
  assert.equal((await request(analysis)).data.remaining, 29.5);
  assert.equal((await request('/logout', 'POST', {})).status, 200);
  assert.equal((await request(analysis)).status, 401);
  assert.equal((await request('/login', 'POST', { password })).status, 200);
  assert.equal((await request(analysis)).status, 200);
});

test('OpenAI and Ollama calls honor consent and send limited planning context', async t => {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
    return { ok: true, json: async () => String(url).startsWith('https:')
      ? { output: [{ content: [{ type: 'output_text', text: 'Synthetic explanation.' }] }] }
      : { message: { content: 'Risposta di prova.' } } };
  };
  const request = await fixture(t, { fetcher });
  await request('/setup', 'POST', setup('personal'));
  const { data: b } = await request('/batches', 'POST', { kind: 'sample' });
  const { data: workspace } = await request('/settings', 'PUT', { ...settings, apiKey: 'test-api-key' });
  assert.ok(workspace.hasApiKey);
  assert.doesNotMatch(JSON.stringify(workspace), /test-api-key|aiSecret/);
  const route = '/batches/' + b.id + '/assistant';
  const question = { question: 'Explain the plan', consent: false };
  assert.equal((await request(route, 'POST', question)).data.error, 'ai_consent');
  assert.equal(calls.length, 0);
  assert.equal((await request(route, 'POST', { ...question, consent: true })).data.result, 'Synthetic explanation.');
  assert.equal(calls[0].body.store, false);
  assert.equal(calls[0].headers.Authorization, 'Bearer test-api-key');
  assert.doesNotMatch(calls[0].body.input, /T480|Example company|LCD-03/);
  await request('/settings', 'PUT', { ...settings, aiProvider: 'ollama', ollamaPort: 12345, clearKey: true });
  assert.equal((await request(route, 'POST', { ...question, consent: true, language: 'it' })).data.result, 'Risposta di prova.');
  assert.equal(calls[1].url, 'http://127.0.0.1:12345/api/chat');
  assert.match(calls[1].body.messages[0].content, /Italian/);
});

test('hardware reports are kept as evidence and only a recorded device outcome changes the plan', async t => {
  const report = {
    format: 'benchnext-hardware', version: 1, platform: 'linux', collected: '2026-11-30T09:00:00.000Z', quick: true,
    checks: [{ kind: 'cpu', status: 'pass', reason: 'cpuQuick', name: 'Example CPU', metrics: [{ key: 'logicalCpus', value: 8 }] }]
  };
  const request = await fixture(t, { scanHardware: async ({ quick }) => ({ ...report, quick }) });
  assert.equal((await request('/hardware/scan', 'POST', { quick: true })).status, 401);
  const { data: workspace } = await request('/setup', 'POST', setup('personal'));
  assert.equal(workspace.localDiagnostics, true);
  assert.deepEqual((await request('/hardware/scan', 'POST', { quick: true })).data, report);
  const { data: batch } = await request('/batches', 'POST', { kind: 'sample' });
  const route = '/batches/' + batch.id, revision = batch.revision;
  const base = (await request(route + '/analysis')).data.plan.total;
  assert.equal((await request(route + '/hardware', 'POST', { report: { ...report, checks: [] }, revision })).data.error, 'hardware_invalid');
  assert.equal((await request(route + '/hardware', 'POST', { report, revision, device: 'not-in-batch' })).status, 400);
  const { data: attached } = await request(route + '/hardware', 'POST', { report, revision, device: 'T480-04' });
  const [entry] = attached.hardwareReports;
  assert.equal(entry.device, 'T480-04');
  assert.equal((await request(route + '/analysis')).data.plan.total, base);
  assert.equal((await request(route + '/observe', 'POST', {
    field: 'devices', item: 'T480-08', outcome: 'good', revision: attached.revision, reportId: entry.id, minutes: 7
  })).data.error, 'hardware_invalid');
  const { data: observed } = await request(route + '/observe', 'POST', {
    field: 'devices', item: 'T480-04', outcome: 'good', revision: attached.revision, reportId: entry.id, minutes: 7
  });
  assert.equal(observed.history[0].hardwareReport, entry.id);
  assert.ok((await request(route + '/analysis')).data.plan.total > base);
  const { data: updated } = await request(route, 'PUT', { batch: { ...observed, name: 'Updated' }, revision: observed.revision });
  assert.deepEqual(updated.hardwareReports, [entry]);
  assert.equal((await request(route + '/hardware', 'DELETE', { reportId: entry.id, revision: updated.revision })).data.error, 'hardware_linked');
});

test('a reverse-proxied installation can import reports but cannot scan the server', async t => {
  const origin = 'https://bench.example.test';
  const request = await fixture(t, { origin, scanHardware: async () => assert.fail('server-side scan should be blocked') });
  const { data: workspace } = await request('/setup', 'POST', setup('personal'), { Origin: origin });
  assert.equal(workspace.localDiagnostics, false);
  const { status, data } = await request('/hardware/scan', 'POST', { quick: true }, { Origin: origin });
  assert.equal(status, 403);
  assert.equal(data.error, 'hardware_local_only');
});

test('USB scan routes require local mode and a workspace session', async t => {
  const mobile = {
    devices: async () => ({ devices: [{ handle: 'abc', platform: 'android', state: 'ready' }], tools: { android: true, ios: false } }),
    scan: async handle => ({ error: handle === 'abc' ? 'mobile_trust' : 'mobile_missing' })
  };
  const request = await fixture(t, { mobile });
  assert.equal((await request('/hardware/mobile/list', 'POST', {})).status, 401);
  await request('/setup', 'POST', setup('personal'));
  assert.equal((await request('/hardware/mobile/list', 'POST', {})).data.devices[0].platform, 'android');
  assert.equal((await request('/hardware/mobile/scan', 'POST', { handle: 'abc' })).data.error, 'mobile_trust');
  const origin = 'https://bench.example.test';
  const hosted = await fixture(t, { mobile, origin });
  await hosted('/setup', 'POST', setup('personal'), { Origin: origin });
  assert.equal((await hosted('/hardware/mobile/list', 'POST', {}, { Origin: origin })).data.error, 'hardware_local_only');
});
