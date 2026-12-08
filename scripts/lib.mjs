import { readFile } from 'node:fs/promises';

export const ROOT = new URL('../', import.meta.url);
export const HF = 'https://huggingface.co/api';
export const HUB_URL = 'https://huggingface.co';
export const UA = 'open-pick/0.1 (+https://github.com/deep-diver/open-pick)';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function loadJSON(path) {
  return JSON.parse(await readFile(new URL(path, ROOT), 'utf8'));
}

export async function loadOptionalJSON(path) {
  try {
    return await loadJSON(path);
  } catch {
    return null;
  }
}

export async function loadText(path) {
  return readFile(new URL(path, ROOT), 'utf8');
}

export async function http(url, { headers = {}, method = 'GET', body, timeout = 30_000, retries = 3, userAgent = UA } = {}) {
  let wait = 2_000;
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        method,
        body,
        headers: { 'user-agent': userAgent, accept: '*/*', ...headers },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.status === 429 || res.status >= 500) {
        await res.text();
        if (attempt >= retries) throw new Error(`HTTP ${res.status}`);
        await sleep(Number(res.headers.get('retry-after')) * 1_000 || wait);
        wait *= 2;
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt >= retries || /^HTTP 4\d\d/.test(err.message)) throw err;
      await sleep(wait);
      wait *= 2;
    }
  }
}

const hubHeaders = () => (process.env.HF_TOKEN ? { authorization: `Bearer ${process.env.HF_TOKEN}` } : {});

export async function hub(path) {
  const res = await http(HF + path, { headers: hubHeaders() });
  return res.json();
}

export const expand = (fields) => fields.map((f) => `expand[]=${encodeURIComponent(f)}`).join('&');

export const repoPath = (id) => String(id).split('/').map(encodeURIComponent).join('/');

export async function pool(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await fn(items[index], index);
      }
    })
  );
  return results;
}

const decode = (text = '') =>
  text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Number.parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;(?=(?:nbsp|lt|gt|quot|apos|#0?39|#x[0-9a-f]+|#\d+);)/gi, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;|&#0?39;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();

export const htmlToText = (html = '') =>
  decode(
    html
      .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, href, text) =>
        /\/tags\/|\/@[^/]+$|\/browse\//.test(href) || text.trim() === href.trim() ? text : `${text} (${href})`
      )
      .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .replace(/(https?:)\/+\s+/g, '$1//')
    .trim();

export const toDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const DERIVATIVE_TAGS = new Set(['gguf', 'mlx', 'awq', 'gptq', 'onnx', 'coreml', 'openvino', 'compressed-tensors', 'bitsandbytes', 'fp8', 'int8', 'int4', '4-bit', '8-bit', 'ctranslate2', 'transformers.js']);
const DERIVATIVE_NAME = /(^|[-_])(gguf|awq|gptq|int4|int8|fp8|fp16|bf16|mlx|onnx|bnb|4bit|8bit|w4a16|ct2|coreml)(-|$)|quantiz/i;
const NOT_A_LANGUAGE = new Set(['tf', 'pt', 'jax', 'ai', 'ml', 'js', 'go', 'rs', 'db', 'ui', 'io', 'nlp', 'cv', 'rl', 'ts', 'cs', 'sh']);
const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const HUB_SKIP = new Set(['docs', 'blog', 'papers', 'settings', 'join', 'login', 'tasks', 'pricing', 'search', 'collections', 'chat', 'front', 'discuss', 'organizations', 'premium', 'professional', 'enterprise', 'legal', 'privacy', 'terms', 'models', 'datasets', 'spaces', 'api', 'huggingface', 'brands', 'support', 'account', 'notifications', 'activity']);
const DATASET_ORGS = new Set(['HuggingFaceFW', 'argilla', 'mlfoundations', 'LAION', 'common-canvas', 'allenai', 'ServiceNow-AI', 'Salesforce', 'databricks', 'mosaicml', 'open-thought', 'PrimeIntellect', 'HuggingFaceH4', 'ibm-granite', 'naver-clova-ix']);

const tagsWith = (tags, prefix) => tags.filter((t) => t.startsWith(prefix)).map((t) => t.slice(prefix.length));
const paramsFromName = (id) => {
  const match = (id.split('/')[1] || '').match(/(\d+(?:\.\d+)?)\s*b(?=[-_.\s]|$)/i);
  return match ? Number(match[1]) * 1e9 : null;
};

export function modelFacts(x) {
  const tags = x.tags || [];
  const derivative =
    tags.some((t) => t.startsWith('base_model:')) || tags.some((t) => DERIVATIVE_TAGS.has(t)) || DERIVATIVE_NAME.test(x.id.split('/')[1] || '');
  return {
    id: x.id,
    org: x.author || x.id.split('/')[0],
    task: x.pipeline_tag || null,
    createdAt: x.createdAt,
    lastModified: x.lastModified ?? null,
    likes: x.likes || 0,
    downloads: x.downloads || 0,
    trending: x.trendingScore || 0,
    license: tagsWith(tags, 'license:')[0] || null,
    langs: tags.filter((t) => LANGUAGE_TAG.test(t) && !NOT_A_LANGUAGE.has(t)),
    params: x.safetensors?.total ?? paramsFromName(x.id),
    derivative,
    library: x.library_name ?? null,
  };
}

export function extractHubIds(text, knownOrgs, knownModelIds = null) {
  const found = { model: new Set(), dataset: new Set(), space: new Set() };
  const seen = new Set();
  for (const match of text.matchAll(/huggingface\.co\/(?:(models|datasets|spaces)\/)?([A-Za-z0-9](?:[\w.-]*\w)?\/[A-Za-z0-9](?:[\w.-]*\w)?)/g)) {
    const prefix = match[1];
    const id = match[2];
    if (HUB_SKIP.has(prefix || id.split('/')[0])) continue;
    const kind = prefix === 'datasets' ? 'dataset' : prefix === 'spaces' ? 'space' : 'model';
    if (!seen.has(kind + id)) {
      seen.add(kind + id);
      found[kind].add(id);
    }
  }
  for (const match of text.matchAll(/(?<![\w/.-])([A-Za-z][\w-]*)\/([A-Za-z0-9](?:[\w.-]*\w)?)(?![\w.-]*[/@])/g)) {
    const id = match[0];
    if (!knownOrgs.has(match[1]) || seen.has('model' + id) || seen.has('dataset' + id) || (knownModelIds && !knownModelIds.has(id))) continue;
    seen.add('model' + id);
    found[DATASET_ORGS.has(match[1]) ? 'dataset' : 'model'].add(id);
  }
  return { models: [...found.model], datasets: [...found.dataset], spaces: [...found.space] };
}

const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// A way to tell which models a text names, from the models that are known, each given as { id, quality }.
// A model is named by the letters and numbers of its name on the Hub, whichever punctuation stands between them, or by the start of its name:
// "Llama 3.3 70B", "Cohere Transcribe 2", or "DeepSeek V4.1 Flash". Models that share such a start count as one, and the one of higher quality
// is named. The start has to be three letters-and-numbers deep, so "Qwen3" and "Whisper" alone name none, and it has to lead to models of one
// size only, so "Llama 3.3" and "Qwen3.8" name none. It may not go on with another number or with a variant that is not known, as "Qwen4.5"
// is not "Qwen4" and "Qwen 4 Max" names no open model.
export function modelNames(known) {
  // Every name by the letters and numbers it is made of, with the model of higher quality among those that share it.
  const names = new Set();
  const best = new Map();
  for (const { id, quality } of known) {
    const key = String(id).split('/')[1]?.toLowerCase().match(/[a-z]+|\d+/g)?.join(' ');
    if (!key) continue;
    names.add(key);
    if (!best.has(key) || quality > best.get(key).quality) best.set(key, { id, quality });
  }
  // The models of one size: the start of a name up to its size, as "llama 3 3 70 b" for Llama-3.3-70B-Instruct. A name without a size is one by itself.
  const sizeOf = (key) => {
    const tokens = key.split(' ');
    const at = tokens.findIndex((token, i) => /^\d+$/.test(token) && tokens[i + 1] === 'b');
    return at < 1 ? '' : tokens.slice(0, at + 2).join(' ');
  };
  const lineOf = new Map([...best.keys()].map((key) => [key, sizeOf(key) || key]));
  const ofLine = new Map();
  for (const key of best.keys()) ofLine.set(lineOf.get(key), [...(ofLine.get(lineOf.get(key)) || []), key]);
  // Of the models of one size, the one of higher quality.
  const pick = (line) => ofLine.get(line).reduce((a, b) => (best.get(b).quality > best.get(a).quality ? b : a));
  // A name is itself named, except for a name that is only the size it shares with longer names: "Llama 3.3 70B" names Llama-3.3-70B-Instruct.
  const leads = new Map();
  for (const [key, model] of best) leads.set(key, lineOf.get(key) === key && ofLine.get(key).length > 1 ? best.get(pick(key)) : model);
  for (const key of best.keys()) {
    const tokens = key.split(' ');
    for (let take = 3; take < tokens.length; take++) {
      const lead = tokens.slice(0, take).join(' ');
      if (leads.has(lead)) continue;
      const under = [...best.keys()].filter((other) => other.startsWith(lead));
      const lines = new Set(under.map((other) => lineOf.get(other)));
      // A start that leads to models of more than one size names none of them.
      if (lines.size === 1) leads.set(lead, best.get(pick([...lines][0])));
    }
  }
  const patterns = [...leads]
    .map(([lead, { id }]) => ({
      lead,
      id,
      re: new RegExp(`(?<![\\w])${lead.split(' ').map(escapeRe).join('[\\s\\-_.]*')}(?![\\w]|\\.\\d${names.has(lead) ? '' : `|[\\s._-]+(?:max|plus|pro|ultra|mini|turbo|flash|preview|lite|nano|beta|air|super|premium)(?![\\w])`})`, 'i'),
    }))
    // The longest start is tried first, so that a whole name is found before a start of it.
    .sort((a, b) => b.lead.length - a.lead.length);
  return (text) => {
    let rest = String(text || '');
    const hits = new Map();
    for (const { id, re } of patterns) {
      if (!re.test(rest)) continue;
      hits.set(id, true);
      rest = rest.replace(re, (found) => ' '.repeat(found.length));
    }
    return [...hits.keys()];
  };
}

export function classifyTask(text, taxonomy) {
  const value = String(text).toLowerCase();
  const hit = (keyword) => {
    const key = keyword.trim();
    return key.length <= 4 && /^[a-z0-9]+$/.test(key) ? new RegExp(`(?<![\\w.-])${key}(?![\\w.-])`).test(value) : value.includes(keyword);
  };
  for (const pass of [false, true]) {
    for (const task of taxonomy.tasks) {
      if (Boolean(task.generic) === pass && (task.keywords || []).some(hit)) return task.id;
    }
  }
  return null;
}

export const compact = (n) => {
  const value = Number(n) || 0;
  if (value >= 1e9) return `${(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(value >= 1e4 ? 0 : 1)}k`;
  return String(value);
};

// One Hacker News story can give thirty use cases, and then the page is that discussion. Each story keeps at most `perStory` of its comments:
// the ones that are use cases, then the ones not read yet, then the ones found to be no use, the newest first in each.
// Returns what is left and how many were left out.
export function spreadStories(list, perStory) {
  const stories = new Map();
  for (const item of list) {
    if (item.source === 'hn-comment' && item.title) stories.set(item.title, [...(stories.get(item.title) || []), item]);
  }
  const rank = (item) => (typeof item.summary === 'string' && item.summary ? 0 : item.summary === undefined ? 1 : 2);
  const dropped = new Set();
  for (const same of stories.values()) same.sort((a, b) => rank(a) - rank(b) || Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(perStory).forEach((item) => dropped.add(item));
  return [list.filter((item) => !dropped.has(item)), dropped.size];
}

// The same post can come in under two ids, for instance when two Mastodon instances list it. It is kept once:
// the copy that already has a summary wins, then the one already judged as no use, then the one seen first.
// Returns what is left and how many copies were dropped.
export function dropDuplicates(list) {
  const rank = (item) => (typeof item.summary === 'string' && item.summary ? 0 : item.summary === null ? 1 : 2);
  const best = new Map();
  for (const item of list) {
    const held = best.get(item.url);
    if (!held || rank(item) < rank(held) || (rank(item) === rank(held) && String(item.firstSeen) < String(held.firstSeen))) best.set(item.url, item);
  }
  const kept = new Set(best.values());
  return [list.filter((item) => kept.has(item)), list.length - kept.size];
}

export const normalizeText = (text) => String(text || '').replace(/[‐‑]/g, '-').replace(/[   ]/g, ' ');

export function parseJSON(text) {
  const cleaned = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}
