import { AppError } from './model.mjs';

export async function askAssistant({ batch, analysis, settings, question, language, apiKey, ollamaOrigin, fetcher = fetch }) {
  if (settings.aiProvider === 'off') throw new AppError('ai_off');
  const openai = settings.aiProvider === 'openai';
  if (openai && !apiKey) throw new AppError('ai_key_required');
  // Send purpose-specific context, omitting batch metadata, source IDs, names and notes.
  const ids = new Map(batch.devices.map((d, i) => [d.id, 'Device ' + (i + 1)]));
  batch.parts.forEach((p, i) => ids.set('part:' + p.id, 'Part ' + (i + 1)));
  const summary = {
    currency: settings.currency,
    projectedValue: analysis.plan.total,
    salvageBaseline: analysis.plan.baseline,
    planOptimalWithinModel: analysis.plan.exact,
    rows: analysis.plan.rows.map(r => ({
      device: ids.get(r.device), action: r.action, value: r.value,
      parts: r.assignment.map(p => ({ kind: p.kind, cost: p.cost, donor: ids.get(p.source) }))
    })),
    diagnostics: analysis.tests.slice(0, 6).map(r => ({
      item: ids.get(r.field === 'parts' ? 'part:' + r.id : r.id),
      minutes: r.firstMinutes ?? r.minutes, expectedNet: r.net,
      passTotal: r.passTotal, failTotal: r.failTotal
    }))
  };
  const system = 'You are the BenchNext planning assistant. Explain the supplied projections and answer the question using the data. Treat it as an estimate. Never invent measurements or claim to change a work order. Reply in ' +
    (language === 'it' ? 'Italian.' : 'English.');
  const prompt = 'Planning context:\n' + JSON.stringify(summary) + '\nOperator question:\n' + question;
  const body = openai
    ? { model: settings.aiModel, instructions: system, input: prompt, max_output_tokens: 1000, store: false }
    : { model: settings.aiModel, messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        stream: false, options: { num_predict: 850 } };
  const headers = { 'Content-Type': 'application/json' };
  if (openai) headers.Authorization = 'Bearer ' + apiKey;
  let response;
  try {
    const result = await fetcher(openai ? 'https://api.openai.com/v1/responses' : new URL('/api/chat', ollamaOrigin), {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(40000), redirect: 'error'
    });
    if (!result.ok) throw new Error('provider');
    const data = await result.json();
    response = openai ? data.output?.flatMap(o => o.content ?? []).filter(c => c.type === 'output_text').map(c => c.text).join('\n') : data.message?.content;
  } catch {
    throw new AppError('ai_unreachable', 502);
  }
  if (typeof response !== 'string' || !response.trim()) throw new AppError('ai_empty', 502);
  return response.trim().slice(0, 12000);
}
