import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import {
  ROOT,
  classifyTask,
  compact,
  datasetFacts,
  extractHubIds,
  fmtParams,
  hub,
  HUB_URL,
  http,
  licenseLabel,
  loadJSON,
  loadOptionalJSON,
  loadText,
  modelFacts,
  pool,
  repoPath,
  taskLabel,
  toDate,
} from './lib.mjs';
import * as fetchers from './sources.mjs';
import { enrichReleases, enrichUseCases, llmConfig } from './llm.mjs';

const taxonomy = await loadJSON('config/tasks.json');
const config = await loadJSON('config/sources.json');
const trustedOrgs = new Set(
  (await loadText('config/orgs.txt'))
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean)
);

const prevRadar = (await loadOptionalJSON('data/radar.json')) || { releases: [], news: [], papers: [], trending: {} };
const prevUseCases = (await loadOptionalJSON('data/use-cases.json')) || { items: [] };
const firstRun = prevRadar.releases.length === 0;

const NOW = Date.now();
const DAY = 86_400_000;
const TODAY = new Date(NOW).toISOString().slice(0, 10);
const daysAgoISO = (days) => new Date(NOW - days * DAY).toISOString();
const ageDays = (iso) => (iso ? Math.max(0, (NOW - Date.parse(iso)) / DAY) : 999);
const since = {
  releases: daysAgoISO(firstRun ? 14 : 3),
  firehose: daysAgoISO(firstRun ? 3 : 1.25),
  news: daysAgoISO(firstRun ? 7 : 3),
  social: daysAgoISO(firstRun ? 4 : 2),
};
const sinceTs = (iso) => Math.floor(Date.parse(iso) / 1000);

const health = {};
async function source(id, fn) {
  const started = Date.now();
  try {
    const value = await fn();
    health[id] = { ok: true, ms: Date.now() - started };
    return value;
  } catch (err) {
    health[id] = { ok: false, ms: Date.now() - started, error: String(err.message || err).slice(0, 200) };
    console.warn(`[warn] ${id} failed: ${err.message}`);
    return null;
  }
}

console.log(`open-pick daily run ${TODAY} (first run: ${firstRun})`);

const [trusted, fire, trend, papersRaw, hn, masto, dev, gh, reddit] = await Promise.all([
  source('hub-orgs', () => fetchers.trustedReleases([...trustedOrgs], since.releases)),
  source('hub-firehose', () => fetchers.firehose(since.firehose, 12)),
  source('hub-trending', () => fetchers.trendingSnapshot()),
  source('hub-papers', () => fetchers.dailyPapers()),
  source('hn', () => fetchers.hackerNews(config.hn, sinceTs(since.social))),
  source('mastodon', () => fetchers.mastodon(config.mastodon.tags)),
  source('devto', () => fetchers.devto(config.devto.tags)),
  source('github', () => fetchers.githubProjects(config.github, new Date(NOW - config.github.createdDays * DAY).toISOString().slice(0, 10))),
  source('reddit', () => fetchers.reddit(config.reddit)),
]);

const newsRaw = [];
await Promise.all([
  ...config.feeds.map((feed) =>
    source(`feed:${feed.id}`, async () => {
      newsRaw.push(...(await fetchers.feedItems(feed)));
    })
  ),
  ...config.news.map((entry) =>
    source(`news:${entry.id}`, async () => {
      newsRaw.push(...(await fetchers.newsSearch(entry)));
    })
  ),
]);

const releases = new Map();
const put = (facts) => {
  const key = `${facts.kind}:${facts.id}`;
  releases.set(key, {
    news: [],
    ...releases.get(key),
    ...Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined && value !== null)),
    firstSeen: TODAY,
  });
};

for (const x of trusted?.models || []) put({ ...modelFacts(x), kind: 'model', trusted: true });
for (const x of trusted?.datasets || []) put({ ...datasetFacts(x), kind: 'dataset', trusted: true });
for (const x of fire || []) {
  const facts = modelFacts(x);
  if (trustedOrgs.has(facts.org) || facts.derivative || ageDays(facts.createdAt) > 3) continue;
  if (facts.likes >= 10 || facts.downloads >= 1000 || facts.trending >= 2) put({ ...facts, kind: 'model', trusted: false });
}
for (const x of trend?.models || []) {
  const facts = modelFacts(x);
  if (!releases.has(`model:${facts.id}`) && !facts.derivative && ageDays(facts.createdAt) <= 30) put({ ...facts, kind: 'model', trusted: trustedOrgs.has(facts.org) });
}
for (const x of trend?.datasets || []) {
  const facts = datasetFacts(x);
  if (!releases.has(`dataset:${facts.id}`) && ageDays(facts.createdAt) <= 30) put({ ...facts, kind: 'dataset', trusted: trustedOrgs.has(facts.org) });
}

const byName = new Map();
const families = new Map();
for (const release of releases.values()) {
  const name = release.id.split('/')[1].toLowerCase();
  if (name.length >= 5) byName.set(name, release);
  const family = release.id.split('/')[1].match(/^[a-z]+[\s\-_.]*\d+[a-z]?/i)?.[0].toLowerCase().replace(/[\s\-_.]+/g, '');
  if (family) families.set(family, [...(families.get(family) || []), release]);
}
const familyPatterns = new Map();
function familyPattern(family) {
  if (!familyPatterns.has(family)) {
    familyPatterns.set(family, new RegExp(`(?<![\\w])${(family.match(/[a-z]+|\d+/g) || []).map(escapeRe).join('[\\s\\-_.]*')}(?![\\w])`, 'i'));
  }
  return familyPatterns.get(family);
}
function referencedKeys(text) {
  const keys = new Set();
  const ids = hubIds(text);
  for (const id of ids.models) keys.add(`model:${id}`);
  for (const id of ids.datasets) keys.add(`dataset:${id}`);
  const lower = text.toLowerCase();
  for (const [name, release] of byName) if (lower.includes(name)) keys.add(`${release.kind}:${release.id}`);
  for (const [family, members] of families) {
    if (familyPattern(family).test(text)) for (const release of members) keys.add(`${release.kind}:${release.id}`);
  }
  return [...keys].filter((key) => releases.has(key));
}


function humanSize(size) {
  if (!size) return null;
  const range = size.match(/^([\d.]+[KMB]?)<n<([\d.]+[KMB]?)$/);
  if (range) return `${range[1]}-${range[2]} rows`;
  return size.startsWith('n<') ? `under ${size.slice(2)} rows` : size;
}

function heuristicWhy(release) {
  const parts = [release.trusted ? `New from ${release.org}` : 'Rising fast'];
  if (release.task) parts.push(taskLabel(release.task, taxonomy));
  const size = release.kind === 'model' ? fmtParams(release.params) : humanSize(release.size);
  if (size) parts.push(size);
  const license = licenseLabel(release.license);
  if (license) parts.push(license);
  const age = Math.round(ageDays(release.createdAt));
  parts.push(`${compact(release.likes)} likes and ${compact(release.downloads)} downloads in ${age} day${age === 1 ? '' : 's'}`);
  if (release.derivative) parts.push('derivative build');
  return parts.join(' · ');
}

function significance(release) {
  let score = release.trusted ? 2.5 : 0;
  if (release.derivative) score -= 2;
  score += Math.min(2, Math.log10(release.likes + 1) * 0.8);
  score += Math.min(1.5, Math.log10(release.downloads + 1) / 3);
  score += Math.min(1.5, Math.log10(release.trending + 1) / 2);
  score += Math.min(1, release.news.length * 0.5 + (release.hn ? 0.5 : 0));
  if (!release.derivative && release.kind === 'model' && release.params >= 7e9) score += 0.5;
  return Math.round(Math.max(0, score) * 10) / 10;
}
const rank = (release) => release.score || 0;

const freshReleases = [...releases.values()];
for (const release of freshReleases) {
  release.score = significance(release);
  release.why = heuristicWhy(release);
}

const tracked = [
  ...new Set([
    ...(trend?.models || []).map(modelFacts).filter((m) => !m.derivative).map((m) => m.id),
    ...prevRadar.releases.filter((r) => r.kind === 'model' && !r.derivative).sort((a, b) => rank(b) - rank(a)).slice(0, 40).map((r) => r.id),
  ]),
].slice(0, 80);

const GENERIC_NAMES = new Set(['badges', 'assets', 'models', 'brand', 'config', 'images', 'logos']);
const ALIAS_QUERIES = ['qwen', 'llama', 'deepseek', 'mistral', 'gemma', 'gpt-oss', 'phi', 'kimi', 'glm', 'whisper', 'flux', 'stable-diffusion', 'sdxl', 'siglip', 'yolo', 'deberta', 'bge', 'minilm', 'kokoro', 'piper', 'xtts', 'parakeet', 'voxtral', 'wav2vec2', 'ltx', 'hunyuan', 'cogvideo', 'granite', 'ernie', 'internvl', 'llava', 'pixtral', 'moondream', 'florence', 'nemotron', 'olmo', 'aya', 'exaone', 'embeddinggemma', 'nomic-embed', 'gte', 'mxbai', 'jina-embeddings', 'e5', 'rwkv', 'smol', 'minicpm', 'seed-oss', 'wan'];

async function seedAliases() {
  const rows = await pool(ALIAS_QUERIES, 5, async (query) => {
    try {
      return await hub(`/models?search=${encodeURIComponent(query)}&sort=downloads&direction=-1&limit=25&expand[]=downloads&expand[]=likes&expand[]=tags&expand[]=author&expand[]=pipeline_tag`);
    } catch {
      return [];
    }
  });
  const seeded = new Map();
  for (const x of rows.flat()) {
    const facts = modelFacts(x);
    const name = x.id.split('/')[1];
    if (facts.derivative || !trustedOrgs.has(facts.org) || name.length < 6 || GENERIC_NAMES.has(name.toLowerCase())) continue;
    const key = name.toLowerCase();
    if (!seeded.has(key)) seeded.set(key, { id: x.id, task: facts.task, likes: facts.likes, downloads: facts.downloads });
  }
  return [...seeded];
}

const [aliasSeed, discussionRows] = await Promise.all([
  source('hub-aliases', seedAliases),
  source('hub-discussions', () => fetchers.discussionsFor(tracked, since.social)),
]);
const threads = {};
for (const row of discussionRows || []) threads[row.id] = { count: row.items.length, titles: row.items.slice(0, 3).map((d) => d.title) };

const known = new Map();
const learn = (id, task, quality, seeded = false) => {
  const name = String(id).split('/')[1]?.toLowerCase();
  if (!name || name.length < 6 || (!seeded && !/\d/.test(name))) return;
  known.set(name, [...(known.get(name) || []), { id, task, quality }]);
};
const popularity = (x) => Math.log10((x.likes || 0) + 1) + Math.log10((x.downloads || 0) + 1) / 3;
for (const info of aliasSeed || []) learn(info.id, info.task, popularity(info), true);
for (const x of trend?.models || []) {
  const facts = modelFacts(x);
  learn(facts.id, facts.task, popularity(facts) - (facts.derivative ? 1e6 : 0));
}
for (const r of [...prevRadar.releases, ...freshReleases]) {
  if (r.kind === 'model') learn(r.id, r.task, rank(r) + popularity(r) / 10 - (r.derivative ? 1e6 : 0));
}
for (const t of prevRadar.trending?.models || []) learn(t.id, t.task, popularity(t) - (t.derivative ? 1e6 : 0));
const best = new Map([...known.entries()].map(([name, options]) => [name, [...options].sort((a, b) => b.quality - a.quality)[0]]));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const namePatterns = [...best.entries()]
  .map(([name, info]) => ({
    info,
    re: new RegExp(`(?<![\\w])${(name.match(/[a-z]+|\d+/g) || []).map(escapeRe).join('[\\s\\-_.]*')}(?![\\w])`, 'i'),
  }))
  .sort((a, b) => b.re.source.length - a.re.source.length);

function modelMentions(text) {
  let rest = text;
  const hits = new Map();
  for (const { info, re } of namePatterns) {
    if (!re.test(rest)) continue;
    hits.set(info.id, info);
    rest = rest.replace(re, (found) => ' '.repeat(found.length));
  }
  return [...hits.values()];
}
const FALLBACK_TASK = { 'image-text-to-text': 'text-generation', 'any-to-any': 'text-generation', 'feature-extraction': 'text-generation' };

async function attachCardIntros(releases) {
  await pool(releases, 4, async (release) => {
    try {
      const readme = await (
        await http(`${HUB_URL}/${release.kind === 'dataset' ? 'datasets/' : ''}${repoPath(release.id)}/raw/main/README.md`)
      ).text();
      release.card = readme
        .replace(/^---[\s\S]*?\n---/, ' ')
        .split('\n')
        .filter((line) => !/^\s*(>|<!\[|\[!|<!--|---|\|)/.test(line))
        .join(' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[#>*`|]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 700);
    } catch {
      release.card = null;
    }
  });
}

const realIds = new Set([
  ...releases.keys(),
  ...[...best.values()].map((info) => `model:${info.id}`),
  ...(prevRadar.releases || []).map((r) => `${r.kind}:${r.id}`),
  ...(prevRadar.trending?.models || []).map((t) => `model:${t.id}`),
  ...(prevRadar.trending?.datasets || []).map((t) => `dataset:${t.id}`),
  ...(trend?.datasets || []).map((x) => `dataset:${x.id}`),
]);
const knownModelIds = new Set([...realIds].filter((key) => key.startsWith('model:')).map((key) => key.slice(6)));
const verified = new Map();
const verify = async (kind, id) => {
  const key = `${kind}:${id}`;
  if (realIds.has(key)) return true;
  if (!verified.has(key)) {
    const lookup = verified.size < 60 ? hub(`/${kind === 'model' ? 'models' : 'datasets'}/${repoPath(id)}?expand[]=downloads`).then(() => realIds.add(key), () => false) : Promise.resolve(false);
    verified.set(key, lookup);
  }
  return verified.get(key);
};

function hubIds(text) {
  const ids = extractHubIds(text, trustedOrgs, knownModelIds);
  for (const [kind, plural] of [
    ['model', 'models'],
    ['dataset', 'datasets'],
  ]) {
    ids[plural] = [
      ...new Set(
        ids[plural].map((id) => {
          const key = `${kind}:${id}`;
          if (realIds.has(key)) return id;
          const candidates = [...realIds].filter((k) => k.startsWith(key) && k[key.length] === '-').sort((a, b) => a.length - b.length);
          return candidates.length && candidates.every((k) => k.startsWith(candidates[0])) ? candidates[0].slice(kind.length + 1) : id;
        })
      ),
    ];
  }
  return ids;
}

const SEARCHED_NEWS = new Set(config.news.map((entry) => entry.id));
const OPEN_ONLY_FEEDS = new Set(config.feeds.filter((feed) => feed.openModelsOnly).map((feed) => feed.id));
const OPEN_MODEL_WORDS = /open[- ]weight|open[- ]source (?:model|llm|speech|vision)|open model|\bgemma\b|\bqwen|llama|deepseek|mistral|hugging ?face|whisper|\bphi-\d|gpt-oss|\bfalcon\b|local (?:llm|model)|fine-?tun|text-to-image|stable diffusion|\bflux\b/i;
const RELEASE_WORDS = /open[- ]weight|open[- ]source (?:model|llm)|new (?:model|llm)|release|launch|introduc|announc|unveil|gemma|qwen|llama|deepseek|mistral|\bllms?\b|diffusion|checkpoint|weights|fine-?tun|hugging ?face|whisper|\bvlm\b|embedd|dataset|benchmark|distill|quantiz/i;
const relevant = (item) => {
  const text = `${item.title} ${item.summary || ''}`;
  if (SEARCHED_NEWS.has(item.source)) return true;
  return OPEN_ONLY_FEEDS.has(item.source) ? OPEN_MODEL_WORDS.test(text) : RELEASE_WORDS.test(text);
};
const news = [
  ...new Map(
    newsRaw
      .filter((item) => item.url && (!item.publishedAt || item.publishedAt >= since.news) && relevant(item))
      .map((item) => [item.url, { ...item, publishedAt: item.publishedAt || TODAY }])
  ).values(),
];
for (const item of news) {
  for (const key of referencedKeys(`${item.title} ${item.summary || ''}`)) {
    const release = releases.get(key);
    if (!release.news.includes(item.url)) release.news.push(item.url);
  }
}
for (const story of hn?.stories || []) {
  for (const key of referencedKeys(`${story.title} ${story.link || ''}`)) {
    const release = releases.get(key);
    if (story.score >= (config.hn.minPoints || 0) && story.score >= (release.hn || 0)) Object.assign(release, { hn: story.score, hnUrl: story.url, hnTitle: story.title });
  }
}

const QUOTED_SOURCES = new Set(['hn-comment', 'mastodon', 'reddit', 'devto']);
const PROJECT_SOURCES = new Set(['gh', 'devto', 'hn', 'reddit']);
const DID_SOMETHING = /\b(i|we|our|i've|we've|i'm|using|use|used|built|build|building|running|run|deploy(?:ed|ing)?|shipped|made|creating|created|implemented|integrated|migrated|switched|replaced|wrote|training|trained|testing|tested|tried|recommend|suggest|serve|serving|hosted|hosting)\b/i;
const isProjectStory = (story) =>
  /^show hn/i.test(story.title || '') ||
  /github\.com\//.test(story.link || '') ||
  /\b(i|we)\s+(built|made|wrote|released|open[- ]sourced|launched|ported|trained)\b/i.test(story.title || '');

function snippet(text, needle) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 360) return clean;
  let at = needle ? clean.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) at = 0;
  const start = Math.max(0, Math.min(at - 120, clean.length - 360));
  return `${start > 0 ? '…' : ''}${clean.slice(start, start + 360)}${start + 360 < clean.length ? '…' : ''}`;
}

async function toUseCase(candidate) {
  const createdAt = toDate(candidate.createdAt);
  if (!createdAt || createdAt < since.social) return null;
  if (candidate.source === 'hn' && !isProjectStory(candidate)) return null;
  if (candidate.source === 'mastodon' && (candidate.text || '').replace(/https?:\/\/\S+/g, ' ').replace(/#[\w-]+/g, ' ').trim().length < 140) return null;
  const title = (candidate.title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const quote = QUOTED_SOURCES.has(candidate.source) ? (candidate.text || '').replace(/\s+/g, ' ').trim() : '';
  const link = candidate.source === 'hn-comment' ? '' : candidate.link || '';
  const search = `${title} ${candidate.text || ''} ${link} ${candidate.readme || ''}`;
  const ids = hubIds(search);
  for (const [plural, kind] of [
    ['models', 'model'],
    ['datasets', 'dataset'],
  ]) {
    ids[plural] = (await Promise.all(ids[plural].map((id) => verify(kind, id).then((ok) => (ok ? id : null))))).filter(Boolean);
  }
  for (const mention of modelMentions(search)) if (!ids.models.includes(mention.id)) ids.models.push(mention.id);
  if (!ids.models.length && !ids.datasets.length && !ids.spaces.length) return null;
  if (!PROJECT_SOURCES.has(candidate.source) && !DID_SOMETHING.test(`${title} ${quote}`)) return null;
  const firstName = (ids.models[0] || ids.datasets[0] || ids.spaces[0]).split('/')[1];
  const modelTask = best.get(firstName.toLowerCase())?.task;
  const task = classifyTask(` ${(candidate.tags || []).join(' ')} `, taxonomy) || classifyTask(`${title} ${quote}`, taxonomy) || FALLBACK_TASK[modelTask] || modelTask || null;
  return {
    id: candidate.id,
    url: candidate.url,
    link: candidate.link || null,
    source: candidate.source,
    title,
    text: snippet(quote || title, firstName),
    createdAt,
    score: candidate.score || 0,
    task,
    models: ids.models.slice(0, 6),
    datasets: ids.datasets.slice(0, 6),
    spaces: ids.spaces.slice(0, 3),
  };
}

async function withReadmes(items) {
  return pool(items, 4, async (item) => {
    const repo = (item.url || '').split('github.com/')[1]?.replace(/\/$/, '');
    if (!repo) return item;
    try {
      const body = await (await http(`https://raw.githubusercontent.com/${repo}/HEAD/README.md`)).text();
      return { ...item, readme: body.slice(0, 6000) };
    } catch {
      return item;
    }
  });
}

const candidates = [
  ...(hn?.stories || []).map((c) => ({ ...c, source: 'hn' })),
  ...(hn?.comments || []).map((c) => ({ ...c, source: 'hn-comment' })),
  ...(masto || []).map((c) => ({ ...c, source: 'mastodon' })),
  ...(dev || []).map((c) => ({ ...c, source: 'devto' })),
  ...(gh ? await withReadmes(gh.map((c) => ({ ...c, source: 'gh' }))) : []),
  ...(reddit?.posts || []).map((c) => ({ ...c, source: 'reddit' })),
];
const rejectedPath = 'data/rejected.json';
const rejected = Object.fromEntries(Object.entries((await loadOptionalJSON(rejectedPath)) || {}).filter(([, date]) => date >= daysAgoISO(90).slice(0, 10)));
const freshUseCases = (await Promise.all(candidates.map(toUseCase))).filter((useCase) => useCase && !rejected[useCase.id]);

const prevReleaseByKey = new Map(prevRadar.releases.map((r) => [`${r.kind}:${r.id}`, r]));
const reviewedBefore = new Set(prevUseCases.items.filter((u) => u.reviewed).map((u) => u.id));

const llm = llmConfig();
const llmStatus = { enabled: Boolean(llm), model: llm?.model || null, releases: 0, useCases: 0, error: null };
if (llm) {
  const releaseTarget = freshReleases.filter((r) => !r.derivative && ageDays(r.createdAt) <= 14).sort((a, b) => rank(b) - rank(a)).slice(0, 40);
  const useCaseTarget = freshUseCases.filter((u) => !reviewedBefore.has(u.id)).sort((a, b) => b.score - a.score).slice(0, 100);
  const newsTitleByUrl = new Map(news.map((item) => [item.url, item.title]));
  for (const release of releaseTarget) {
    release.context = [...(release.news || []).map((url) => newsTitleByUrl.get(url)), release.hnTitle].filter(Boolean).slice(0, 3);
  }
  try {
    await attachCardIntros(releaseTarget);
    llmStatus.releases = await enrichReleases(llm, releaseTarget, taxonomy);
    llmStatus.useCases = await enrichUseCases(llm, useCaseTarget, taxonomy);
  } catch (err) {
    llmStatus.error = String(err.message || err).slice(0, 200);
  }
  for (const release of releaseTarget) {
    delete release.card;
    delete release.context;
  }
  for (const useCase of freshUseCases) if (useCase.rejected) rejected[useCase.id] = TODAY;
  if (Object.keys(rejected).length) await writeFile(new URL(rejectedPath, ROOT), `${JSON.stringify(rejected)}\n`);
}
for (const release of freshReleases) {
  const prev = prevReleaseByKey.get(`${release.kind}:${release.id}`);
  if (!release.llmWhy && prev?.llmWhy) Object.assign(release, { why: prev.why, importance: prev.importance, task: prev.task, llmWhy: true });
}

function merge(previous, fresh, keyOf, keep, cap, sort) {
  const map = new Map(previous.map((item) => [keyOf(item), item]));
  for (const item of fresh) {
    const key = keyOf(item);
    map.set(key, { ...map.get(key), ...item, firstSeen: map.get(key)?.firstSeen || TODAY });
  }
  return [...map.values()].filter(keep).sort(sort).slice(0, cap);
}
const newestFirst = (a, b) => Date.parse(b.publishedAt || b.firstSeen) - Date.parse(a.publishedAt || a.firstSeen);

const releaseList = merge(
  prevRadar.releases,
  freshReleases,
  (r) => `${r.kind}:${r.id}`,
  (r) => ageDays(r.createdAt) <= 60 && r.firstSeen >= daysAgoISO(45).slice(0, 10),
  700,
  (a, b) => rank(b) - rank(a)
);
const newsList = merge(prevRadar.news, news, (n) => n.url, (n) => (n.publishedAt || n.firstSeen) >= daysAgoISO(14), 300, newestFirst);
const paperList = merge(
  prevRadar.papers,
  (papersRaw || []).filter((p) => p.id && p.publishedAt >= since.news),
  (p) => p.id,
  (p) => p.publishedAt >= daysAgoISO(14),
  150,
  (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
);
const useCaseList = merge(
  prevUseCases.items,
  freshUseCases,
  (u) => u.id,
  (u) => !u.rejected && u.firstSeen >= daysAgoISO(90),
  1500,
  (a, b) => Date.parse(b.firstSeen) - Date.parse(a.firstSeen) || b.score - a.score
);

if (!llm) {
  for (const release of releaseList) {
    delete release.importance;
    delete release.llmWhy;
    release.why = heuristicWhy(release);
  }
  for (const useCase of useCaseList) {
    delete useCase.situation;
    delete useCase.outcome;
    delete useCase.reviewed;
  }
}

const familyOf = (id) =>
  id
    .split('/')[1]
    .toLowerCase()
    .replace(/[-_](gguf|fp8|fp16|bf16|awq|gptq|mlx|onnx|int4|int8|4bit|8bit|litert|nvfp4|mxfp4|w4a16|ct2|coreml)([-_].*)?$/, '');
const variantFamilies = new Map();
for (const release of releaseList) {
  const key = `${release.kind}:${familyOf(release.id)}`;
  variantFamilies.set(key, [...(variantFamilies.get(key) || []), release]);
}
for (const members of variantFamilies.values()) {
  members.sort((a, b) => Number(Boolean(a.derivative)) - Number(Boolean(b.derivative)) || rank(b) - rank(a));
  const [primary, ...variants] = members;
  primary.variants = variants.length;
  delete primary.variantOf;
  for (const variant of variants) {
    variant.variantOf = `${primary.kind}:${primary.id}`;
    delete variant.variants;
  }
}

const evidence = {};
const bump = (kind, id, useCase) => {
  const key = `${kind}:${id}`;
  const entry = (evidence[key] ||= { mentions: 0, sources: {} });
  entry.mentions += 1;
  entry.sources[useCase.source] = (entry.sources[useCase.source] || 0) + 1;
  entry.lastSeen = useCase.firstSeen > (entry.lastSeen || '') ? useCase.firstSeen : entry.lastSeen;
};
for (const useCase of useCaseList) {
  useCase.models.forEach((id) => bump('model', id, useCase));
  useCase.datasets.forEach((id) => bump('dataset', id, useCase));
}
for (const [id, info] of Object.entries(threads)) {
  evidence[`model:${id}`] = { ...{ mentions: 0, sources: {}, ...evidence[`model:${id}`] }, threads: info.count, threadTitles: info.titles };
}

function trendingList(kind, items, factsOf, limit) {
  const before = new Map((prevRadar.trending?.[kind] || []).map((t) => [t.id, t]));
  const keep = ['id', 'task', 'likes', 'downloads', 'trending', 'params', 'license', 'derivative', 'createdAt', 'size'];
  return items.slice(0, limit).map((x) => {
    const facts = factsOf(x);
    const entry = Object.fromEntries(keep.filter((k) => facts[k] !== undefined && facts[k] !== null).map((k) => [k, facts[k]]));
    return { ...entry, delta: before.has(facts.id) ? facts.downloads - before.get(facts.id).downloads : null };
  });
}
const spaceFacts = (x) => ({ id: x.id, likes: x.likes || 0, trending: x.trendingScore || 0, createdAt: x.createdAt, sdk: x.sdk || null });
const trending = {
  models: trendingList('models', trend?.models || [], modelFacts, 40),
  datasets: trendingList('datasets', trend?.datasets || [], datasetFacts, 20),
  spaces: trendingList('spaces', trend?.spaces || [], spaceFacts, 20),
};

async function buildPlaybooks() {
  const names = (await readdir(new URL('playbooks/', ROOT)).catch(() => [])).filter((n) => n.endsWith('.json') && !n.startsWith('_'));
  const playbooks = [];
  for (const name of names) {
    try {
      const playbook = JSON.parse(await readFile(new URL(`playbooks/${name}`, ROOT), 'utf8'));
      if (playbook?.id && playbook?.title) playbooks.push(playbook);
    } catch (err) {
      console.warn(`[warn] playbook ${name} skipped: ${err.message}`);
    }
  }
  return pool(playbooks, 3, async (playbook) => {
    const picks = await pool(playbook.picks || [], 3, async (pick) => {
      try {
        const isDataset = pick.kind === 'dataset';
        const fields = isDataset ? ['likes', 'downloads', 'lastModified', 'tags'] : ['likes', 'downloads', 'lastModified', 'tags', 'safetensors', 'pipeline_tag'];
        const data = await hub(`/${isDataset ? 'datasets' : 'models'}/${repoPath(pick.id)}?${fields.map((f) => `expand[]=${f}`).join('&')}`);
        const facts = isDataset ? datasetFacts(data) : modelFacts(data);
        return { ...pick, found: true, likes: facts.likes, downloads: facts.downloads, lastModified: facts.lastModified, params: facts.params || null, license: facts.license };
      } catch {
        return { ...pick, found: false };
      }
    });
    const picked = new Set(picks.map((p) => p.id));
    const tasks = new Set(playbook.tasks || (playbook.task ? [playbook.task] : []));
    const challengers = releaseList
      .filter((r) => r.kind === 'model' && !r.derivative && !r.variantOf && !picked.has(r.id) && r.task && tasks.has(r.task) && ageDays(r.createdAt) <= 45)
      .slice(0, 4)
      .map((r) => ({ id: r.id, why: r.why, task: r.task, createdAt: r.createdAt }));
    return { ...playbook, picks, challengers };
  });
}
const playbooks = await buildPlaybooks();

await mkdir(new URL('data/', ROOT), { recursive: true });
const write = (name, value) => writeFile(new URL(`data/${name}`, ROOT), `${JSON.stringify(value)}\n`);
const generatedAt = new Date().toISOString();
await Promise.all([
  write('radar.json', { generatedAt, releases: releaseList, news: newsList, papers: paperList, trending }),
  write('use-cases.json', { generatedAt, items: useCaseList }),
  write('evidence.json', { generatedAt, items: evidence }),
  write('playbooks.json', { generatedAt, items: playbooks }),
  write('meta.json', {
    generatedAt,
    firstRun,
    llm: llmStatus,
    counts: { releases: releaseList.length, news: newsList.length, papers: paperList.length, useCases: useCaseList.length, playbooks: playbooks.length, modelNames: best.size },
    sources: health,
  }),
]);

console.log(
  `releases ${releaseList.length} (${freshReleases.length} refreshed) · news ${newsList.length} · papers ${paperList.length} · use cases ${useCaseList.length} (${freshUseCases.length} new) · playbooks ${playbooks.length}`
);
const failed = Object.entries(health).filter(([, h]) => !h.ok);
console.log(failed.length ? `sources failed: ${failed.map(([id, h]) => `${id} (${h.error})`).join(', ')}` : 'all sources ok');
console.log(`llm: ${llm ? `enabled, ${llmStatus.releases} release batches, ${llmStatus.useCases} use-case batches${llmStatus.error ? `, error: ${llmStatus.error}` : ''}` : 'not configured (heuristic mode)'}`);
