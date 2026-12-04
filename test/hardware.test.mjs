import test from 'node:test';
import assert from 'node:assert/strict';
import { collectHardware, validateHardware } from '../src/hardware.mjs';

test('the collector performs a short known-answer calculation and validates its own report', async () => {
  const report = await collectHardware({ quick: true });
  const readings = validateHardware(report);
  assert.equal(readings.format, 'benchnext-hardware');
  assert.equal(readings.checks.find(c => c.kind === 'cpu').status, 'pass');
  assert.ok(['pass', 'unavailable'].includes(readings.checks.find(c => c.kind === 'memory').status));
  assert.ok(readings.checks.some(c => c.kind === 'disk'));
  assert.ok(readings.checks.some(c => c.kind === 'battery'));
  assert.ok(readings.checks.some(c => c.kind === 'display'));
});

test('validation strips extra data and rejects invalid dates and metric types', () => {
  const check = { kind: 'battery', name: 'Battery', status: 'info', reason: 'batteryReading',
    metrics: [{ key: 'charge', value: 80, raw: 'extra' }], extra: true };
  const report = { format: 'benchnext-hardware', version: 1, collected: '2026-11-30T09:00:00.000Z',
    platform: 'win32', quick: false, checks: [check], ignored: 'extra' };
  const normalized = validateHardware(report);
  assert.equal(normalized.ignored, undefined);
  assert.equal(normalized.checks[0].extra, undefined);
  assert.deepEqual(normalized.checks[0].metrics[0], { key: 'charge', value: 80 });
  assert.throws(() => validateHardware({ ...report, collected: '2026-11-31T09:00:00.000Z' }));
  assert.throws(() => validateHardware({ ...report, checks: [{ ...check, metrics: [{ key: 'charge', value: '80' }] }] }));
});
