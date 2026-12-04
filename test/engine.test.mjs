import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze } from '../src/engine.mjs';
import { makeSample, importCsv, validateBatch } from '../src/model.mjs';

const device = (id, resale, needs, state = 'good') => ({ id, name: id, resale, needs, state, salvage: 0, test: 4, p: .8, minutes: 0 });
const part = (id, source, group, state = 'good') => ({ id, source, group, state, cost: 0, test: 3, p: .9 });
const settings = { hourly: 30, testBudget: 25 };
const exactValue = b => analyze(b, { ...settings, testBudget: 0 }).plan.total;

test('the example changes a two-screen order to one after the donor test', () => {
  const batch = makeSample();
  const initial = analyze(batch, settings);
  assert.equal(initial.tests[0].id, 'LCD-03');
  assert.equal(initial.plan.orders[0].quantity, 2);
  assert.deepEqual(initial.tests[0].purchasesOnPass, [{ group: 'T480-LCD', from: 2, to: 1 }]);
  batch.parts.find(p => p.id === 'LCD-03').state = 'good';
  const after = analyze(batch, settings);
  assert.equal(after.plan.orders[0].quantity, 1);
  assert.equal(after.plan.total, initial.plan.total + 98);
  assert.ok(after.plan.rows.some(r => r.assignment.some(a => a.id === 'LCD-03')));
});

test('a donor cannot also be repaired, and its part cannot be double assigned', () => {
  const batch = validateBatch({ name: 'Competing units', devices: [
    device('A', 125, ['LCD']), device('B', 90, ['LCD']), device('C', 40, [])
  ], parts: [part('C-LCD', 'C', 'LCD')], catalog: [{ group: 'LCD', cost: 100 }] });
  const { plan } = analyze(batch, settings);
  assert.equal(plan.total, 125);
  assert.equal(plan.rows.find(r => r.device === 'C').action, 'donor');
  assert.equal(plan.rows.flatMap(r => r.assignment).filter(p => p.id === 'C-LCD').length, 1);
});

test('the solver gives up the cheapest assignment when the donor is worth more as a repair', () => {
  const batch = validateBatch({ name: 'Opportunity cost', devices: [
    device('A', 125, ['LCD']), device('C', 90, [])
  ], parts: [part('C-LCD', 'C', 'LCD')], catalog: [{ group: 'LCD', cost: 70 }] });
  const { plan } = analyze(batch, settings);
  assert.equal(plan.total, 145);
  assert.equal(plan.orders[0].quantity, 1);
});

test('lookahead finds complementary tests and respects the total bench budget', () => {
  const batch = validateBatch({ name: 'Complementary evidence', devices: [
    device('A', 120, ['LCD'], 'unknown'), device('D', 0, [], 'failed')
  ], parts: [part('D-LCD', 'D', 'LCD', 'unknown')], catalog: [] });
  const both = analyze(batch, settings);
  assert.equal(both.tests.length, 2);
  assert.equal(both.tests[0].bothTotal, 120);
  assert.equal(both.plan.total, 0);
  assert.equal(analyze(batch, { ...settings, testBudget: 6 }).tests.length, 0);
});

test('multiple slots require distinct physical components', () => {
  const batch = validateBatch({ name: 'Duplicate slots', devices: [device('A', 100, ['RAM', 'RAM'])],
    parts: [part('A-RAM', null, 'RAM')], catalog: [] });
  assert.equal(exactValue(batch), 0);
  batch.catalog.push({ group: 'RAM', cost: 25 });
  assert.equal(exactValue(batch), 75);
});

test('search gap remains a valid bound when the search is interrupted', () => {
  const batch = makeSample();
  const optimal = exactValue(batch);
  for (const nodes of [0, 1, 3, 7]) {
    const { plan } = analyze(batch, { ...settings, testBudget: 0 }, { nodes });
    assert.ok(plan.total <= optimal);
    assert.ok(plan.total + plan.gap >= optimal - 1e-6);
  }
});

test('CSV handles quotes and duplicate compatibility requirements with validation', () => {
  const b = importCsv('id,name,state,resale,salvage,minutes,probability,needs\r\n1,"a, ""b""",unknown,30,2,9,.75,LCD|LCD\r\n', 'Import');
  assert.equal(b.devices[0].name, 'a, "b"');
  assert.equal(b.devices[0].p, .75);
  assert.deepEqual(b.devices[0].needs, ['LCD', 'LCD']);
  assert.throws(() => importCsv('id,name,state,resale,salvage,minutes\n1,a,good,,2,5', 'Invalid'), /invalid_data/);
});
