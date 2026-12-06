import { http, normalizeText, parseJSON, sleep } from './lib.mjs';

export function llmConfig() {
  const apiKey = process.env.LLM_API_KEY || process.env.HF_TOKEN;
  if (!apiKey) return null;
  return {
    apiKey,
    baseUrl: (process.env.LLM_BASE_URL || 'https://router.huggingface.co/v1').replace(/\/+$/, ''),
    model: process.env.LLM_MODEL || 'openai/gpt-oss-20b',
  };
}

async function post(config, payload) {
  const res = await http(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { authorization: `Bearer ${config.apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    timeout: 180_000,
    retries: 1,
  });
  return res.json();
}

async function ask(config, system, user, maxTokens) {
  const payload = {
    model: config.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    temperature: 0.2,
    max_tokens: maxTokens,
  };
  let data;
  try {
    data = await post(config, { ...payload, reasoning_effort: 'low' });
  } catch (err) {
    if (!/HTTP 400/.test(err.message)) throw err;
    data = await post(config, payload);
  }
  const choice = data.choices?.[0] || {};
  const raw = normalizeText(choice.message?.content || '');
  return { result: parseJSON(raw), note: `${choice.finish_reason || 'no finish reason'}, ${raw.length} chars of content` };
}

const chunk = (items, size) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, (i + 1) * size));

async function runBatches(config, items, size, buildPrompt, apply) {
  let done = 0;
  const attempt = async (batch) => {
    try {
      const { result, note } = await ask(config, ...buildPrompt(batch));
      if (!result?.items) {
        console.warn(`[warn] llm: unusable answer for a batch of ${batch.length} (${note})`);
        return false;
      }
      for (const row of result.items) apply(row, batch);
      return true;
    } catch (err) {
      console.warn(`[warn] llm batch failed: ${err.message}`);
      return false;
    }
  };
  for (const batch of chunk(items, size)) {
    if (await attempt(batch)) {
      done += 1;
      await sleep(400);
      continue;
    }
    if (batch.length <= 2) continue;
    console.warn(`[warn] llm: retrying that batch as two halves`);
    for (const half of chunk(batch, Math.ceil(batch.length / 2))) {
      await sleep(400);
      if (await attempt(half)) done += 1;
    }
    await sleep(400);
  }
  return done;
}

export function enrichReleases(config, releases, taxonomy) {
  const validTasks = new Set(taxonomy.tasks.map((t) => t.id));
  return runBatches(
    config,
    releases,
    8,
    (batch) => [
      'You are an editor who tracks releases of open-weight AI models and datasets. Answer with JSON only.',
      `For every item return {"items":[{"i":<index>,"why":"one sentence, at most 30 words, saying what it is, who it is for, and what is notable","importance":<integer 1-5, 5 = matters to most people>,"task":"<task id or null>"}]}.\nBase every claim on the item's fields and its summary. When the summary is missing, describe only the fields. Never guess what a model is for.\nTask ids: ${[...validTasks].join(', ')}\n\nItems:\n${JSON.stringify(
        batch.map((r, i) => ({
          i,
          id: r.id,
          kind: r.kind,
          task: r.task,
          params: r.params || null,
          license: r.license,
          likes: r.likes,
          downloads: r.downloads,
          created: r.createdAt?.slice(0, 10),
          news: r.context || [],
          summary: r.card ? String(r.card).slice(0, 600) : null,
        }))
      )}`,
      4_000,
    ],
    (row, batch) => {
      const release = batch[row.i];
      if (!release || typeof row.why !== 'string') return;
      release.why = row.why.trim().slice(0, 320);
      release.importance = Math.min(5, Math.max(1, Number(row.importance) || 3));
      release.llmWhy = true;
      if (validTasks.has(row.task)) release.task = row.task;
    }
  );
}

export function enrichUseCases(config, items, taxonomy) {
  const validTasks = new Set(taxonomy.tasks.map((t) => t.id));
  return runBatches(
    config,
    items,
    10,
    (batch) => [
      'You extract real-world use cases of open-weight AI models and datasets from web posts. A use case is a product, project, experiment, or workflow someone actually built or ran, not a release announcement or generic news. Only list Hub repo ids that appear verbatim in the post text. Answer with JSON only.',
      `For every item return {"items":[{"i":<index>,"use_case":true|false,"situation":"at most 15 words: what the person built or did","task":"<task id or null>","models":["org/name"],"datasets":["org/name"],"outcome":"positive"|"negative"|"neutral"|"unknown"}]}.\nTask ids: ${[...validTasks].join(', ')}\n\nItems:\n${JSON.stringify(
        batch.map((u, i) => ({ i, source: u.source, title: u.title, text: `${u.title} ${u.text}`.slice(0, 900) }))
      )}`,
      6_000,
    ],
    (row, batch) => {
      const item = batch[row.i];
      if (!item) return;
      item.reviewed = true;
      if (row.use_case === false) {
        item.rejected = true;
        return;
      }
      const text = `${item.title} ${item.text}`.toLowerCase();
      const mentioned = (ids) => [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((id) => text.includes(id.toLowerCase()));
      if (typeof row.situation === 'string' && row.situation.trim()) item.situation = row.situation.trim().slice(0, 200);
      if (validTasks.has(row.task)) item.task = row.task;
      item.models = [...new Set([...item.models, ...mentioned(row.models)])].slice(0, 6);
      item.datasets = [...new Set([...item.datasets, ...mentioned(row.datasets)])].slice(0, 6);
      if (['positive', 'negative', 'neutral', 'unknown'].includes(row.outcome)) item.outcome = row.outcome;
    }
  );
}
