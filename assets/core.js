export const esc = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const compact = (n) => {
  const v = Number(n) || 0;
  if (v >= 1e9) return `${(v / 1e9).toFixed(v >= 1e10 ? 0 : 1).replace(/\.0$/, '')}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(/\.0$/, '')}k`;
  return String(v);
};

export const fmtParams = (params) => {
  if (!params) return '';
  if (params >= 1e9) return `${(params / 1e9).toFixed(params >= 1e10 ? 0 : 1).replace(/\.0$/, '')}B params`;
  return params >= 1e6 ? `${Math.round(params / 1e6)}M params` : `${Math.round(params / 1e3)}k params`;
};

export const humanSize = (size) => {
  if (!size) return '';
  const range = size.match(/^([\d.]+[KMB]?)<n<([\d.]+[KMB]?)$/);
  if (range) return `${range[1]}-${range[2]} rows`;
  return size.startsWith('n<') ? `under ${size.slice(2)} rows` : size;
};

export function ago(iso) {
  if (!iso) return '';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  if (days < 365) return Math.floor(days / 30) === 1 ? 'a month ago' : `${Math.floor(days / 30)} months ago`;
  return Math.floor(days / 365) === 1 ? 'a year ago' : `${Math.floor(days / 365)} years ago`;
}

export const dateOnly = (iso) => (iso ? iso.slice(0, 10) : '');
export const dayCutoff = (days) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

export const HUB_API = 'https://huggingface.co/api';
export const hubUrl = (kind, id) =>
  `https://huggingface.co/${kind === 'dataset' ? 'datasets/' : kind === 'space' ? 'spaces/' : ''}${id}`;

export const SOURCES = { hn: 'Hacker News', 'hn-comment': 'Hacker News', gh: 'GitHub', devto: 'dev.to', mastodon: 'Mastodon', reddit: 'Reddit' };

const PERMISSIVE = new Set(['mit', 'mit-0', 'apache-2.0', 'apache', 'bsd-3-clause', 'bsd-2-clause', 'cc0-1.0', 'unlicense', 'wtfpl', 'isc', 'zlib', 'artistic-2.0']);
const COMMERCIAL = new Set([
  ...PERMISSIVE,
  'cc-by-4.0',
  'cc-by-3.0',
  'cc-by-2.0',
  'cc-by-sa-4.0',
  'cc-by-sa-3.0',
  'cc-by-nd-4.0',
  'odc-by',
  'odbl',
  'pddl',
  'cdla-permissive-2.0',
  'cdla-sharing-1.0',
  'openrail++',
  'bigscience-bloom-rail-1.0',
  'bigcode-openrail-m',
  'mpl-2.0',
  'lgpl-2.1',
  'lgpl-3.0',
  'gpl-2.0',
  'gpl-3.0',
  'llama3',
  'llama3.1',
  'llama3.2',
  'llama3.3',
  'llama4',
  'gemma',
  'qwen-license',
  'nvidia-open-model-license',
  'apple-amlr',
  'sam-open-license',
]);
const NON_COMMERCIAL = /non-?commercial|research[- ]only|^cc-by-nc|^cc-nc|qwen-research|mistral-research|embeddinggemma-remix/i;

export function licenseClass(license) {
  if (!license) return 'unknown';
  if (COMMERCIAL.has(license)) return PERMISSIVE.has(license) ? 'permissive' : 'commercial';
  if (NON_COMMERCIAL.test(license)) return 'non-commercial';
  return 'unknown';
}

export const licenseLabel = (license) =>
  !license ? 'license not declared' : { other: 'custom license', unknown: 'license not declared' }[license] || license;

export const licenseChip = (license) => {
  const kind = licenseClass(license);
  const cls = kind === 'permissive' || kind === 'commercial' ? 'good' : kind === 'non-commercial' ? 'warn' : '';
  return `<span class="chip ${cls}" title="${kind === 'permissive' ? 'Permissive license: commercial use is fine' : kind === 'commercial' ? 'Commercial use allowed, check the conditions' : kind === 'non-commercial' ? 'Not licensed for commercial use' : 'Check the license before relying on it'}">${esc(licenseLabel(license))}</span>`;
};

export const chip = (text, cls = '') => `<span class="chip ${cls}">${esc(text)}</span>`;

export const taskChip = (task, taxonomy) =>
  task ? `<a class="chip" href="#/finder?task=${encodeURIComponent(task)}">${esc(taxonomy.labelOf[task] || task)}</a>` : '';

export const hubLink = (kind, id) => `<a class="mono" href="${hubUrl(kind, id)}" target="_blank" rel="noopener">${esc(id)}</a>`;

export const byRank = (a, b) => (b.importance || b.score || 0) - (a.importance || a.score || 0);

export const query = (params) =>
  Object.entries(params)
    .filter(([, v]) => v != null && v !== '' && v !== 'any')
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');

export async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
