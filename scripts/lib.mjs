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

export async function hubPaged(path, { maxPages = 1, stopAt = null } = {}) {
  const out = [];
  let url = HF + path;
  for (let page = 0; page < maxPages; page++) {
    const res = await http(url, { headers: hubHeaders(), timeout: 60_000 });
    const batch = await res.json();
    out.push(...batch);
    const last = batch[batch.length - 1];
    const next = (res.headers.get('link') || '').match(/<([^>]+)>;\s*rel="next"/);
    if (!last || !next || (stopAt && last.createdAt < stopAt)) break;
    url = next[1];
  }
  return out;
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

export function parseFeed(xml) {
  const items = [];
  for (const block of xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/g) || []) {
    const title = decode((block.match(/<title[^>]*>([\s\S]*?)<\/title>/) || [])[1]);
    const link = (block.match(/<link[^>]*href="([^"]+)"/) || block.match(/<link[^>]*>([\s\S]*?)<\/link>/) || [])[1];
    const dateRaw = (block.match(/<(?:pubDate|published|updated|dc:date)\b[^>]*>([\s\S]*?)<\/(?:pubDate|published|updated|dc:date)>/) || [])[1];
    const summary = decode((block.match(/<(?:description|summary|content|content:encoded)\b[^>]*>([\s\S]*?)<\/(?:description|summary|content|content:encoded)>/)?.[1] || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
    if (!title || !link) continue;
    items.push({ title, url: decode(link), publishedAt: toDate(dateRaw), summary: summary.slice(0, 400) });
  }
  return items;
}

const DERIVATIVE_TAGS = new Set(['gguf', 'mlx', 'awq', 'gptq', 'onnx', 'coreml', 'openvino', 'compressed-tensors', 'bitsandbytes', 'fp8', 'int8', 'int4', '4-bit', '8-bit', 'ctranslate2', 'transformers.js']);
const DERIVATIVE_NAME = /(^|[-_])(gguf|awq|gptq|int4|int8|fp8|fp16|bf16|mlx|onnx|bnb|4bit|8bit|w4a16|ct2|coreml)(-|$)|quantiz/i;
const NOT_A_LANGUAGE = new Set(['tf', 'pt', 'jax', 'ai', 'ml', 'js', 'go', 'rs', 'db', 'ui', 'io', 'nlp', 'cv', 'rl', 'ts', 'cs', 'sh']);
const LANGUAGE_TAG = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;
const COMMERCIAL_LICENSES = new Set([
  'mit', 'mit-0', 'apache-2.0', 'apache', 'bsd-3-clause', 'bsd-2-clause', 'cc0-1.0', 'unlicense', 'wtfpl', 'isc', 'zlib', 'artistic-2.0', 'afl-3.0', 'ncsa',
  'cc-by-4.0', 'cc-by-3.0', 'cc-by-2.0', 'cc-by-sa-4.0', 'cc-by-sa-3.0', 'cc-by-nd-4.0', 'odc-by', 'odbl', 'pddl', 'cdla-permissive-2.0', 'cdla-sharing-1.0',
  'openrail++', 'bigscience-bloom-rail-1.0', 'bigcode-openrail-m', 'mpl-2.0', 'lgpl-2.1', 'lgpl-3.0', 'gpl-2.0', 'gpl-3.0',
  'llama3', 'llama3.1', 'llama3.2', 'llama3.3', 'llama4', 'gemma', 'qwen-license', 'nvidia-open-model-license', 'apple-amlr', 'sam-open-license',
]);
const NON_COMMERCIAL_LICENSE = /non-?commercial|research[- ]only|^cc-by-nc|^cc-nc|qwen-research|mistral-research|embeddinggemma-remix/i;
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

export function datasetFacts(x) {
  const tags = x.tags || [];
  return {
    id: x.id,
    org: x.author || x.id.split('/')[0],
    task: tagsWith(tags, 'task_categories:').find((t) => t !== 'other') || null,
    tasks: tagsWith(tags, 'task_categories:').filter((t) => t !== 'other'),
    createdAt: x.createdAt,
    lastModified: x.lastModified ?? null,
    likes: x.likes || 0,
    downloads: x.downloads || 0,
    trending: x.trendingScore || 0,
    license: tagsWith(tags, 'license:')[0] || null,
    langs: tagsWith(tags, 'language:'),
    size: tagsWith(tags, 'size_categories:')[0] || null,
    description: (x.description || '').replace(/\s+/g, ' ').trim().slice(0, 240),
  };
}

export function licenseClass(license) {
  if (!license) return 'unknown';
  if (COMMERCIAL_LICENSES.has(license)) return 'commercial';
  if (NON_COMMERCIAL_LICENSE.test(license)) return 'non-commercial';
  return 'unknown';
}

export const licenseLabel = (license) => (!license ? null : { other: 'custom license', unknown: 'license not declared' }[license] || license);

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

export const taskLabel = (id, taxonomy) => taxonomy.tasks.find((t) => t.id === id)?.label || id || 'Uncategorized';

export const compact = (n) => {
  const value = Number(n) || 0;
  if (value >= 1e9) return `${(value / 1e9).toFixed(value >= 1e10 ? 0 : 1)}B`;
  if (value >= 1e6) return `${(value / 1e6).toFixed(value >= 1e7 ? 0 : 1)}M`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(value >= 1e4 ? 0 : 1)}k`;
  return String(value);
};

export const fmtParams = (params) => {
  if (!params) return null;
  if (params >= 1e9) return `${(params / 1e9).toFixed(params >= 1e10 ? 0 : 1).replace(/\.0$/, '')}B params`;
  if (params >= 1e6) return `${Math.round(params / 1e6)}M params`;
  return `${Math.round(params / 1e3)}k params`;
};

export const daysAgo = (days, now = Date.now()) => new Date(now - days * 86_400_000).toISOString().slice(0, 10);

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
