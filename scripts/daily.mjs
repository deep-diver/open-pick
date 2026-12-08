import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { ROOT, classifyTask, compact, extractHubIds, hub, http, loadJSON, loadOptionalJSON, loadText, modelFacts, modelNames, pool, repoPath, dropDuplicates, spreadStories, toDate } from './lib.mjs';
import * as fetchers from './sources.mjs';
import { savePictures } from './pictures.mjs';
import { classifyIndustries, describeUseCases, headlineUseCases, judgeUseCases, llmConfig, secondLook, summarizeUseCases, writePicturePrompts } from './llm.mjs';

const taxonomy = await loadJSON('config/tasks.json');
const config = await loadJSON('config/sources.json');
const industries = (await loadOptionalJSON('config/industries.json'))?.industries;
const activities = (await loadOptionalJSON('config/activities.json'))?.activities;
const pictureConfig = await loadOptionalJSON('config/pictures.json');
const trustedOrgs = new Set(
  (await loadText('config/orgs.txt'))
    .split('\n')
    .map((line) => line.replace(/#.*/, '').trim())
    .filter(Boolean)
);
const prevUseCases = (await loadOptionalJSON('data/use-cases.json')) || { items: [] };
const firstRun = prevUseCases.items.length === 0;

const NOW = Date.now();
const DAY = 86_400_000;
const TODAY = new Date(NOW).toISOString().slice(0, 10);
const daysAgoISO = (days) => new Date(NOW - days * DAY).toISOString();
const since = { social: daysAgoISO(firstRun ? 4 : 2) };
const sinceTs = (iso) => Math.floor(Date.parse(iso) / 1000);
let storiesLeftOut = 0;
let duplicates = 0;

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

const GENERIC_NAMES = new Set(['badges', 'assets', 'models', 'brand', 'config', 'images', 'logos']);
const ALIAS_QUERIES = ['qwen', 'llama', 'deepseek', 'mistral', 'gemma', 'gpt-oss', 'phi', 'kimi', 'glm', 'whisper', 'flux', 'stable-diffusion', 'sdxl', 'siglip', 'yolo', 'deberta', 'bge', 'minilm', 'kokoro', 'piper', 'xtts', 'parakeet', 'voxtral', 'wav2vec2', 'ltx', 'hunyuan', 'cogvideo', 'granite', 'ernie', 'internvl', 'llava', 'pixtral', 'moondream', 'florence', 'nemotron', 'olmo', 'aya', 'exaone', 'embeddinggemma', 'nomic-embed', 'gte', 'mxbai', 'jina-embeddings', 'e5', 'rwkv', 'smol', 'minicpm', 'seed-oss', 'wan'];

// Hub search for well-known model families, so that a post can name a model in plain words and still be resolved to a repo id.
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

const [hn, masto, dev, gh, reddit, trend, aliasSeed] = await Promise.all([
  source('hn', () => fetchers.hackerNews(config.hn, sinceTs(since.social))),
  source('mastodon', () => fetchers.mastodon(config.mastodon, since.social)),
  source('devto', () => fetchers.devto(config.devto.tags)),
  source('github', () => fetchers.githubProjects(config.github, new Date(NOW - config.github.createdDays * DAY).toISOString().slice(0, 10))),
  source('reddit', () => fetchers.reddit(config.reddit)),
  source('hub-trending', () => fetchers.trendingModels()),
  source('hub-aliases', seedAliases),
]);

// Names a post may use without a link: model families from the Hub, models that are trending, and models named by earlier use cases.
const known = new Map();
const learn = (id, task, quality, seeded = false) => {
  const name = String(id).split('/')[1]?.toLowerCase();
  if (!name || name.length < 6 || (!seeded && !/\d/.test(name))) return;
  known.set(name, [...(known.get(name) || []), { id, task, quality }]);
};
const popularity = (x) => Math.log10((x.likes || 0) + 1) + Math.log10((x.downloads || 0) + 1) / 3;
for (const info of aliasSeed || []) learn(info.id, info.task, popularity(info), true);
for (const x of trend || []) {
  const facts = modelFacts(x);
  learn(facts.id, facts.task, popularity(facts) - (facts.derivative ? 1e6 : 0));
}
for (const useCase of prevUseCases.items) for (const id of useCase.models || []) learn(id, null, 0);
const best = new Map([...known.entries()].map(([name, options]) => [name, [...options].sort((a, b) => b.quality - a.quality)[0]]));
const mentions = modelNames([...best.values()]);
const FALLBACK_TASK = { 'image-text-to-text': 'text-generation', 'any-to-any': 'text-generation', 'feature-extraction': 'text-generation' };

const realIds = new Set([...best.values()].map((info) => `model:${info.id}`));
const knownModelIds = new Set([...realIds].map((key) => key.slice(6)));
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

const QUOTED_SOURCES = new Set(['hn-comment', 'mastodon', 'reddit', 'devto']);
const isProjectStory = (story) =>
  /^show hn/i.test(story.title || '') ||
  /github\.com\//.test(story.link || '') ||
  /\b(i|we)\s+(built|made|wrote|released|open[- ]sourced|launched|ported|trained)\b/i.test(story.title || '');

// The words of the post are kept as a window around the first model it names, so that the page can quote them.
const EXCERPT = 700;
function snippet(text, needle) {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= EXCERPT) return { text: clean, excerpt: false };
  let at = needle ? clean.toLowerCase().indexOf(needle.toLowerCase()) : -1;
  if (at < 0) at = 0;
  const start = Math.max(0, Math.min(at - 140, clean.length - EXCERPT));
  return { text: `${start > 0 ? '…' : ''}${clean.slice(start, start + EXCERPT)}${start + EXCERPT < clean.length ? '…' : ''}`, excerpt: true };
}

async function toUseCase(candidate) {
  const createdAt = toDate(candidate.createdAt);
  if (!createdAt || createdAt < since.social) return null;
  if (candidate.source === 'hn' && !isProjectStory(candidate)) return null;
  if (candidate.source === 'mastodon' && (candidate.text || '').replace(/https?:\/\/\S+/g, ' ').replace(/#[\w-]+/g, ' ').trim().length < 140) return null;
  const title = (candidate.title || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const quote = QUOTED_SOURCES.has(candidate.source) ? (candidate.text || '').replace(/\s+/g, ' ').trim() : '';
  const link = candidate.source === 'hn-comment' ? '' : candidate.link || '';
  // A comment names a model in its own words. The title of the discussion it sits under belongs to someone else, and
  // most comments under a story about a model are about another model or none.
  const own = candidate.source === 'hn-comment' ? '' : title;
  const search = `${own} ${candidate.text || ''} ${link} ${candidate.readme || ''}`;
  const ids = hubIds(search);
  for (const [plural, kind] of [
    ['models', 'model'],
    ['datasets', 'dataset'],
  ]) {
    ids[plural] = (await Promise.all(ids[plural].map((id) => verify(kind, id).then((ok) => (ok ? id : null))))).filter(Boolean);
  }
  for (const id of mentions(search)) if (!ids.models.includes(id)) ids.models.push(id);
  if (!ids.models.length && !ids.datasets.length && !ids.spaces.length) return null;
  const firstName = (ids.models[0] || ids.datasets[0] || ids.spaces[0]).split('/')[1];
  const modelTask = best.get(firstName.toLowerCase())?.task;
  const task = classifyTask(` ${(candidate.tags || []).join(' ')} `, taxonomy) || classifyTask(`${title} ${quote}`, taxonomy) || FALLBACK_TASK[modelTask] || modelTask || null;
  const passage = snippet(quote || title, firstName);
  return {
    id: candidate.id,
    url: candidate.url,
    link: candidate.link || null,
    // Where a Mastodon post was read, since each instance knows it by a different number.
    api: candidate.api || null,
    source: candidate.source,
    title,
    text: passage.text,
    excerpt: passage.excerpt,
    createdAt,
    // The searches that found the post, to see where the candidates come from.
    found: candidate.found || [],
    score: candidate.score || 0,
    task,
    models: ids.models.slice(0, 6),
    datasets: ids.datasets.slice(0, 6),
    spaces: ids.spaces.slice(0, 3),
  };
}

async function withReadmes(items) {
  return pool(items, 8, async (item) => {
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
const freshUseCases = (await Promise.all(candidates.map(toUseCase))).filter(Boolean);

function merge(previous, fresh, keyOf, keep, cap, sort) {
  const map = new Map(previous.map((item) => [keyOf(item), item]));
  for (const item of fresh) {
    const key = keyOf(item);
    map.set(key, { ...map.get(key), ...item, firstSeen: map.get(key)?.firstSeen || TODAY });
  }
  return [...map.values()].filter(keep).sort(sort).slice(0, cap);
}

let useCaseList = merge(prevUseCases.items, freshUseCases, (u) => u.id, (u) => u.firstSeen >= daysAgoISO(90), 1500, (a, b) => Date.parse(b.firstSeen) - Date.parse(a.firstSeen) || b.score - a.score);

[useCaseList, storiesLeftOut] = spreadStories(useCaseList, config.hn.perStory ?? 10);
[useCaseList, duplicates] = dropDuplicates(useCaseList);

// With --dry-run the run stops here: nothing is read by a model and nothing is written, and the lines say where the candidates come from.
if (process.argv.includes('--dry-run')) {
  const fresh = new Set(freshUseCases.map((item) => item.id));
  const isNew = (item) => fresh.has(item.id);
  const shown = (item) => Boolean(item.summary);
  const comments = (item) => item.source === 'hn-comment';
  const orgs = (item) => [...new Set(item.models.map((id) => id.split('/')[0]))];
  const tally = (rows, keyOf) => {
    const counts = new Map();
    for (const row of rows) for (const key of [].concat(keyOf(row))) if (key) counts.set(key, (counts.get(key) || 0) + 1);
    return [...counts].sort((a, b) => b[1] - a[1]);
  };
  const show = (label, rows, keyOf, n = 14) => console.log(`${label}: ${tally(rows, keyOf).slice(0, n).map(([key, count]) => `${key} ${count}`).join(', ')}`);
  console.log(`candidates ${useCaseList.length}, of which ${fresh.size} found by this run and ${useCaseList.filter(shown).length} use cases`);
  show('by source', useCaseList, (item) => item.source);
  show('found by this run, by source', useCaseList.filter(isNew), (item) => item.source);
  show('found by this run, Hacker News comments by search', useCaseList.filter((item) => isNew(item) && comments(item)), (item) => item.found);
  show('found by this run, Hacker News comments by discussion', useCaseList.filter((item) => isNew(item) && comments(item)), (item) => item.title.slice(0, 60), 8);
  show('by model organization', useCaseList, orgs);
  show('found by this run, by model organization', useCaseList.filter(isNew), orgs);
  show('use cases by model organization', useCaseList.filter(shown), orgs);
  console.log(`comments left out beyond ${config.hn.perStory ?? 10} per discussion: ${storiesLeftOut}; duplicates dropped: ${duplicates}`);
  process.exit(0);
}

const llm = llmConfig();
const llmStatus = { enabled: Boolean(llm), model: llm?.model || null, summarized: 0, empty: 0, failed: 0, classified: 0, industryFailed: 0, described: 0, describeFailed: 0, headlined: 0, headlineFailed: 0, judged: 0, judgeFailed: 0, looked: 0, lookFailed: 0, picturePrompts: 0, pictureFailed: 0, tokens: { prompt: 0, completion: 0 }, error: null };
if (llm) {
  try {
    await summarizeUseCases(llm, useCaseList, fetchers.useCaseContext, llmStatus);
    await describeUseCases(llm, useCaseList, fetchers.useCaseContext, llmStatus);
    if (industries) await classifyIndustries(llm, useCaseList, industries, llmStatus);
    if (activities) await judgeUseCases(llm, useCaseList, activities, llmStatus);
    // The second reading comes after the judging, because it also takes the use cases that were found worth a look.
    await secondLook(llm, useCaseList, fetchers.useCaseContext, llmStatus);
    await headlineUseCases(llm, useCaseList, fetchers.useCaseContext, llmStatus);
    await writePicturePrompts(llm, useCaseList, fetchers.useCaseContext, llmStatus);
  } catch (err) {
    llmStatus.error = String(err.message || err).slice(0, 200);
  }
}
// Each use case gets the picture its post brings, or a drawn one when it brings none.
let pictures = null;
if (pictureConfig) {
  try {
    pictures = await savePictures(useCaseList, { token: process.env.HF_TOKEN, model: pictureConfig.model, style: pictureConfig.style, undrawn: pictureConfig.undrawn });
  } catch (err) {
    pictures = { tool: false, error: String(err.message || err).slice(0, 200) };
  }
  if (!pictures.tool) console.warn(`[warn] no picture was saved: ${pictures.error || 'Pillow is not installed (pip install pillow)'}`);
}
// The tally goes into the status file; the pictures themselves were written as they were saved.
// A use case that dropped out of the list takes its picture with it.
if (pictures?.tool) {
  const known = new Set(useCaseList.map((useCase) => useCase.id));
  const gone = Object.entries(pictures.output.items).filter(([id]) => !known.has(id));
  for (const [id, entry] of gone) {
    delete pictures.output.items[id];
    await unlink(new URL(`data/${entry.file}`, ROOT)).catch(() => {});
  }
  if (gone.length) {
    await writeFile(new URL('data/pictures.json', ROOT), `${JSON.stringify({ model: pictures.output.model, items: pictures.output.items }, null, 1)}\n`);
    console.log(`pictures: ${gone.length} forgotten with the use cases that left`);
  }
}
const pictureTally = pictures && Object.fromEntries(Object.entries(pictures).filter(([key]) => key !== 'output'));
// Items the model found no use for stay in the file so they are not judged again, but the site skips them.
const shownUseCases = useCaseList.filter((useCase) => useCase.summary !== null);
const leftOut = useCaseList.length - shownUseCases.length;

await mkdir(new URL('data/', ROOT), { recursive: true });
const generatedAt = new Date().toISOString();
await Promise.all([
  writeFile(new URL('data/use-cases.json', ROOT), `${JSON.stringify({ generatedAt, items: useCaseList })}\n`),
  writeFile(
    new URL('data/meta.json', ROOT),
    `${JSON.stringify({
      generatedAt,
      firstRun,
      llm: llmStatus,
      pictures: pictureTally || null,
      counts: { useCases: shownUseCases.length, leftOut, models: new Set(shownUseCases.flatMap((useCase) => useCase.models)).size },
      sources: health,
    })}\n`
  ),
]);

console.log(`use cases ${shownUseCases.length} shown, ${leftOut} left out (${freshUseCases.length} new)`);
if (storiesLeftOut) console.log(`stories: ${storiesLeftOut} use cases left out beyond ${config.hn.perStory ?? 10} per story`);
if (duplicates) console.log(`duplicates: ${duplicates} copies of a post already in the list were dropped`);
if (pictures) console.log(
  `pictures: ${pictures.fromPost} from the post, ${pictures.none} with none, ${pictures.drawn} drawn${pictures.failed ? `, ${pictures.failed} failed` : ''}${pictures.later ? `, ${pictures.later} left for the next run` : ''}${pictures.tool ? '' : ` (none saved: ${pictures.error || 'Pillow is not installed'})`}`
);
const failed = Object.entries(health).filter(([, h]) => !h.ok);
console.log(failed.length ? `sources failed: ${failed.map(([id, h]) => `${id} (${h.error})`).join(', ')}` : 'all sources ok');
console.log(
  llm
    ? `llm: ${llm.model} · ${llmStatus.summarized} summarized (${llmStatus.empty} with no use case), ${llmStatus.failed} failed, ${llmStatus.classified} sorted by industry, ${llmStatus.described} described, ${llmStatus.headlined} headlines, ${llmStatus.judged} judged, ${llmStatus.looked} left out by a second look, ${llmStatus.picturePrompts} picture prompts, ${compact(llmStatus.tokens.prompt)} prompt and ${compact(llmStatus.tokens.completion)} completion tokens${llmStatus.error ? `, error: ${llmStatus.error}` : ''}`
    : 'llm: not configured (use cases show titles only)'
);
