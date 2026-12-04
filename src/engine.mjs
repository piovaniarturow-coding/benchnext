const EPSILON = 1e-7;

function portfolio(batch, hourly, maxNodes) {
  const catalog = new Map(batch.catalog.map(row => [row.group, row.cost]));
  const inventory = Map.groupBy(batch.parts.filter(p => p.state === 'good'), p => p.group);
  const baseline = batch.devices.reduce((total, d) => total + d.salvage, 0);
  const jobs = [];
  for (const device of batch.devices) {
    if (device.state !== 'good') continue;
    const labor = hourly * device.minutes / 60;
    const gross = device.resale - labor - device.salvage;
    const slots = device.needs.map(group => {
      const choices = (inventory.get(group) ?? [])
        .filter(p => p.source !== device.id)
        .map(p => ({ kind: p.source ? 'donor' : 'stock', group, cost: p.cost, id: p.id, source: p.source }));
      if (catalog.has(group)) choices.push({ kind: 'buy', group, cost: catalog.get(group) });
      return choices.sort((a, b) => a.cost - b.cost);
    }).sort((a, b) => a.length - b.length);
    if (slots.some(s => !s.length)) continue;
    const remainingQuote = Array(slots.length + 1).fill(0);
    for (let k = slots.length - 1; k >= 0; k--) remainingQuote[k] = remainingQuote[k + 1] + slots[k][0].cost;
    const upper = gross - remainingQuote[0];
    if (upper > EPSILON) jobs.push({ device, labor, gross, slots, remainingQuote, upper });
  }
  jobs.sort((a, b) => b.upper - a.upper || a.device.id.localeCompare(b.device.id));
  const remainder = Array(jobs.length + 1).fill(0);
  for (let i = jobs.length - 1; i >= 0; i--) remainder[i] = remainder[i + 1] + jobs[i].upper;
  let best = 0, nodes = 0, bestRows = [], unexploredUpper = 0;
  const use = new Set(), repairs = new Set(), sources = new Map(), rows = [];

  function visit(upper) {
    if (upper <= best + EPSILON) return false;
    if (nodes >= maxNodes) {
      unexploredUpper = Math.max(unexploredUpper, upper);
      return false;
    }
    nodes++;
    return true;
  }

  function search(index, score) {
    if (score > best + EPSILON) { best = score; bestRows = rows.slice(); }
    if (index === jobs.length || !visit(score + remainder[index])) return;
    const job = jobs[index];
    const { device, slots, remainingQuote, gross, labor } = job;
    const assignment = [];
    function assign(slot, cost) {
      const gainBound = gross - cost - remainingQuote[slot];
      if (gainBound <= EPSILON || !visit(score + gainBound + remainder[index + 1])) return;
      if (slot === slots.length) {
        rows.push({ device: device.id, value: device.resale - labor - cost, uplift: gross - cost, labor, assignment: assignment.slice() });
        search(index + 1, score + gross - cost);
        rows.pop();
        return;
      }
      for (const choice of slots[slot]) {
        if (choice.id && use.has(choice.id)) continue;
        if (choice.source && repairs.has(choice.source)) continue;
        if (choice.id) use.add(choice.id);
        if (choice.source) sources.set(choice.source, (sources.get(choice.source) ?? 0) + 1);
        assignment.push(choice);
        assign(slot + 1, cost + choice.cost);
        assignment.pop();
        if (choice.id) use.delete(choice.id);
        if (choice.source) {
          const count = sources.get(choice.source);
          if (count === 1) sources.delete(choice.source);
          else sources.set(choice.source, count - 1);
        }
      }
    }
    if (!sources.has(device.id)) {
      repairs.add(device.id);
      assign(0, 0);
      repairs.delete(device.id);
    }
    search(index + 1, score);
  }

  search(0, 0);
  bestRows.sort((a, b) => b.uplift - a.uplift || a.device.localeCompare(b.device));
  const repaired = new Set(bestRows.map(row => row.device));
  const donors = new Set(bestRows.flatMap(row => row.assignment.map(p => p.source).filter(Boolean)));
  const orders = new Map();
  for (const row of bestRows) for (const part of row.assignment) {
    if (part.kind !== 'buy') continue;
    const order = orders.get(part.group) ?? { group: part.group, quantity: 0, unitCost: part.cost };
    order.quantity++;
    orders.set(part.group, order);
  }
  const gap = Math.max(0, unexploredUpper - best);
  return {
    total: baseline + best, baseline, uplift: best, gap,
    exact: gap <= EPSILON, nodes, orders: [...orders.values()],
    rows: [...bestRows.map(row => ({ ...row, action: 'repair' })),
      ...batch.devices.filter(d => !repaired.has(d.id)).map(d => ({
        device: d.id, action: donors.has(d.id) ? 'donor' : 'salvage', value: d.salvage, uplift: 0, assignment: []
      }))]
  };
}

function observed(batch, candidate, state) {
  return { ...batch, [candidate.field]: batch[candidate.field].map(item =>
    item.id === candidate.id ? { ...item, state } : item) };
}

function purchaseChanges(previous, next) {
  const before = new Map(previous.orders.map(order => [order.group, order.quantity]));
  const after = new Map(next.orders.map(order => [order.group, order.quantity]));
  return [...new Set([...before.keys(), ...after.keys()])].sort().flatMap(group => {
    const from = before.get(group) ?? 0, to = after.get(group) ?? 0;
    return from === to ? [] : [{ group, from, to }];
  });
}

export function analyze(batch, settings, limits = {}) {
  const maxNodes = limits.nodes ?? 12000;
  const maxTests = limits.tests ?? 40;
  const { hourly, testBudget } = settings;
  const solve = situation => portfolio(situation, hourly, maxNodes);
  const plan = solve(batch);
  const needed = new Set(batch.devices.filter(d => d.state !== 'failed').flatMap(d => d.needs));
  const candidates = [
    ...batch.devices.filter(d => d.state === 'unknown' && d.p > 0).map(d => ({ ...d, field: 'devices' })),
    ...batch.parts.filter(p => p.state === 'unknown' && p.p > 0 && needed.has(p.group)).map(p => ({ ...p, field: 'parts' }))
  ].filter(c => c.test <= testBudget);
  candidates.sort((a, b) => b.p / b.test - a.p / a.test || a.id.localeCompare(b.id));
  const selected = candidates.slice(0, maxTests);
  const scenarios = new Map();
  let solvesExact = plan.exact;
  const key = c => c.field + ':' + c.id;
  const evaluate = (situation, c) => {
    const outcome = solve(observed(situation, c, 'good'));
    solvesExact &&= outcome.exact;
    return outcome;
  };
  const ranked = selected.map(c => {
    const pass = evaluate(batch, c);
    scenarios.set(key(c), pass);
    // A failed result leaves the set of executable options unchanged.
    const gross = c.p * Math.max(0, pass.total - plan.total);
    return { id: c.id, field: c.field, p: c.p, minutes: c.test, passTotal: pass.total,
      failTotal: plan.total, cost: hourly * c.test / 60, gross, net: gross - hourly * c.test / 60,
      purchasesOnPass: purchaseChanges(plan, pass),
      changed: pass.rows.filter(r => r.action === 'repair' &&
        JSON.stringify(r) !== JSON.stringify(plan.rows.find(old => old.device === r.device))).map(r => r.device)
    };
  });
  const rank = (a, b) => b.net / b.minutes - a.net / a.minutes || b.net - a.net || a.id.localeCompare(b.id);
  ranked.sort(rank);

  // Evaluate a bounded two-test continuation after a pass, including candidates with no standalone value.
  const pairCandidates = [...new Set([...ranked.slice(0, 8), ...ranked.filter(r => r.gross < EPSILON).slice(0, 4)])];
  const alternatives = [];
  for (const [i, first] of pairCandidates.entries()) {
    const a = selected.find(c => key(c) === key(first));
    const passA = scenarios.get(key(a));
    for (const second of pairCandidates.slice(i + 1)) {
      if (first.minutes + second.minutes > testBudget) continue;
      const b = selected.find(c => key(c) === key(second));
      const both = evaluate(observed(batch, a, 'good'), b);
      for (const [step, follow, pass] of [[first, second, passA], [second, first, scenarios.get(key(b))]]) {
        const continueNet = follow.p * Math.max(0, both.total - pass.total) - follow.cost;
        if (continueNet <= EPSILON) continue;
        const net = step.net + step.p * continueNet;
        const minutes = step.minutes + step.p * follow.minutes;
        if (net / minutes <= step.net / step.minutes + EPSILON) continue;
        const option = { ...step, net, minutes, firstMinutes: step.minutes, follow: { id: follow.id, field: follow.field },
          bothTotal: both.total, purchasesAfterBoth: purchaseChanges(plan, both), gross: net + hourly * minutes / 60, cost: hourly * minutes / 60,
          changed: both.rows.filter(r => r.action === 'repair' &&
            JSON.stringify(r) !== JSON.stringify(plan.rows.find(old => old.device === r.device))).map(r => r.device) };
        alternatives.push(option);
      }
    }
  }
  const bestByTest = new Map();
  for (const option of [...ranked, ...alternatives].sort(rank)) if (!bestByTest.has(key(option))) bestByTest.set(key(option), option);
  const tests = [...bestByTest.values()].filter(r => r.net > EPSILON);
  return { plan, tests, evaluated: selected.length, eligible: candidates.length, exactScenarios: solvesExact };
}
