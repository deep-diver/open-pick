import { compact, esc, getJSON, HUB_API, hubUrl, licenseClass, licenseShort, paramsShort, query, shortAgo, sizeShort } from './core.js';

export const hubLink = (kind, id) => `<a href="${hubUrl(kind, id)}" target="_blank" rel="noopener">${esc(id)}</a>`;

export const licenseCell = (license) => {
  const kind = licenseClass(license);
  const tone = kind === 'permissive' || kind === 'commercial' ? 'per' : kind === 'non-commercial' ? 'non' : 'unk';
  return `<td class="mono lic ${tone}">${esc(licenseShort(license))}</td>`;
};

const MODEL_FIELDS = ['author', 'createdAt', 'likes', 'downloads', 'trendingScore', 'tags', 'pipeline_tag', 'safetensors']
  .map((f) => `expand[]=${f}`)
  .join('&');
const DERIVATIVE_TAG = /^(gguf|mlx|awq|gptq|onnx|coreml|openvino|base_model:)/;
const tagValue = (tags, prefix) => tags.find((t) => t.startsWith(prefix))?.slice(prefix.length) || null;

const modelFacts = (x) => {
  const tags = x.tags || [];
  const size = x.id.split('/')[1]?.match(/(\d+(?:\.\d+)?)\s*b(?=[-_.\s]|$)/i);
  return {
    id: x.id,
    org: x.author || x.id.split('/')[0],
    createdAt: x.createdAt,
    likes: x.likes || 0,
    downloads: x.downloads || 0,
    trending: x.trendingScore || 0,
    license: tagValue(tags, 'license:'),
    params: x.safetensors?.total ?? (size ? Number(size[1]) * 1e9 : null),
    derivative: tags.some((t) => DERIVATIVE_TAG.test(t)),
  };
};

const datasetFacts = (x) => ({
  id: x.id,
  org: x.id.split('/')[0],
  createdAt: x.createdAt,
  likes: x.likes || 0,
  downloads: x.downloads || 0,
  trending: 0,
  license: tagValue(x.tags || [], 'license:'),
  size: tagValue(x.tags || [], 'size_categories:'),
  derivative: false,
});

const mergeById = (lists, factsOf) => {
  const seen = new Map();
  for (const x of lists.flat()) if (!seen.has(x.id)) seen.set(x.id, factsOf(x));
  return [...seen.values()];
};

async function fetchModels(task, lang, taxonomy) {
  const scoped = (id) => `${HUB_API}/models?pipeline_tag=${encodeURIComponent(id)}&${lang ? `filter=${encodeURIComponent(lang)}&` : ''}${MODEL_FIELDS}`;
  const relatedTask = taxonomy.taskOf[task]?.also?.[0] || null;
  const lists = await Promise.all([
    getJSON(`${scoped(task)}&sort=downloads&direction=-1&limit=100`),
    getJSON(`${scoped(task)}&sort=trendingScore&direction=-1&limit=60`),
    relatedTask ? getJSON(`${scoped(relatedTask)}&sort=downloads&direction=-1&limit=12`) : [],
  ]);
  return { models: mergeById(lists.slice(0, 2), modelFacts), related: relatedTask ? mergeById([lists[2]], modelFacts) : [], relatedTask };
}

async function fetchDatasets(task, lang, taxonomy) {
  const categories = taxonomy.taskOf[task]?.datasets || [];
  const byCategory = categories.map((c) =>
    getJSON(
      `${HUB_API}/datasets?filter=${encodeURIComponent(`task_categories:${c}`)}${lang ? `&filter=${encodeURIComponent(`language:${lang}`)}` : ''}&sort=downloads&direction=-1&limit=40`
    )
  );
  return mergeById(await Promise.all(byCategory), datasetFacts);
}

export async function loadResults(opts, store, taxonomy) {
  const box = document.querySelector('#finder-results');
  const evidence = store.evidence?.items || {};
  const info = (kind, id) => evidence[`${kind}:${id}`] || {};
  const budget = taxonomy.hardware.find((h) => h.id === opts.hw)?.maxParams;
  const licenseOk = (license) =>
    opts.lic === 'any' || (opts.lic === 'permissive' ? licenseClass(license) === 'permissive' : ['permissive', 'commercial'].includes(licenseClass(license)));
  const fits = (x) => (!budget || !x.params || x.params <= budget) && licenseOk(x.license);
  const score = (kind, x) =>
    Math.log10(x.downloads + 1) +
    0.5 * Math.log10(x.likes + 1) +
    Math.min(3, Math.log10(x.trending + 1) * 1.5) +
    Math.min(3, Math.log10((info(kind, x.id).mentions || 0) + 1) * 2);
  const sorters = {
    best: (kind) => (a, b) => score(kind, b) - score(kind, a),
    downloads: () => (a, b) => b.downloads - a.downloads,
    likes: () => (a, b) => b.likes - a.likes,
    trending: () => (a, b) => b.trending - a.trending,
    mentions: (kind) => (a, b) => (info(kind, b.id).mentions || 0) - (info(kind, a.id).mentions || 0),
    smallest: () => (a, b) => (a.params || Infinity) - (b.params || Infinity),
    newest: () => (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
  };
  const pick = (rows, kind) => [...rows].sort((sorters[opts.sort] || sorters.best)(kind)).slice(0, 30);

  try {
    const [modelResult, datasets] = await Promise.all([
      opts.need === 'datasets' ? { models: [], related: [], relatedTask: null } : await fetchModels(opts.task, opts.lang, taxonomy),
      opts.need === 'models' ? [] : await fetchDatasets(opts.task, opts.lang, taxonomy),
    ]);
    const fitting = modelResult.models.filter(fits);
    const shown = pick(fitting.filter((m) => opts.all || !m.derivative), 'model');
    const hidden = opts.all ? 0 : fitting.filter((m) => m.derivative).length;
    const shownDatasets = pick(datasets.filter((d) => licenseOk(d.license)), 'dataset');
    const shownRelated = modelResult.relatedTask ? pick(modelResult.related.filter((m) => fits(m) && !m.derivative), 'model').slice(0, 6) : [];

    const row = (kind, x) =>
      `<tr><td class="id"><a href="${hubUrl(kind, x.id)}" target="_blank" rel="noopener"><span class="dim">${esc(x.org)}/</span>${esc(x.id.split('/')[1])}</a></td><td class="mono mute">${(kind === 'model' ? paramsShort(x.params) : sizeShort(x.size)) || '—'}</td>${licenseCell(
        x.license
      )}<td class="num">${compact(x.downloads)}</td><td class="num mute hide-md">${compact(x.likes)}</td><td class="num mute hide-lg">${info(kind, x.id).threads || '·'}</td><td class="num">${
        info(kind, x.id).mentions
          ? `<a href="#/use-cases?model=${encodeURIComponent(x.id)}" title="Collected use cases that mention this">${info(kind, x.id).mentions}</a>`
          : '·'
      }</td><td class="num mute">${shortAgo(x.createdAt)}</td></tr>`;
    const table = (title, rows, kind) =>
      `<div class="sec-head" style="margin-top:28px"><h2>${title} <span>${rows.length}</span></h2></div><table class="tbl fit"><thead><tr><th>${
        kind === 'model' ? 'Model' : 'Dataset'
      }</th><th class="w-80">Size</th><th class="w-120">License</th><th class="num w-90">DL / 30d</th><th class="num w-80 hide-md">Likes</th><th class="num w-90 hide-lg">Hub disc.</th><th class="num w-90">Use cases</th><th class="num w-60">Age</th></tr></thead><tbody>${rows
        .map((x) => row(kind, x))
        .join('')}</tbody></table>`;

    const toggle = `#/finder?${query({ ...opts, all: opts.all ? '' : '1' })}`;
    box.innerHTML = `<p class="statline" style="margin:4px 0 18px">${
      opts.need === 'datasets' ? '' : `<b>${shown.length}</b> of <b>${fitting.length}</b> models fit`
    }${hidden ? ` · <b>${hidden}</b> derivative builds hidden · <a href="${toggle}">show</a>` : opts.all && fitting.some((m) => m.derivative) ? ` <a href="${toggle}">Hide derivative builds</a>` : ''}</p>${
      shown.length ? table('Models', shown, 'model') : opts.need === 'datasets' ? '' : '<p class="empty">No model fits these choices yet. Relax the size or license.</p>'
    }${
      shownRelated.length
        ? `<div class="related"><h3>Also filed under ${esc(taxonomy.labelOf[modelResult.relatedTask])}</h3><p class="mono">${shownRelated.map((m) => hubLink('model', m.id)).join(' <span class="dim">·</span> ')}</p><p><a class="mono" href="#/finder?${query({ need: opts.need, task: modelResult.relatedTask, lang: opts.lang, hw: opts.hw, lic: opts.lic, sort: opts.sort })}">Browse all →</a></p></div>`
        : ''
    }${
      opts.need === 'both' || opts.need === 'datasets'
        ? shownDatasets.length
          ? table('Datasets', shownDatasets, 'dataset')
          : '<p class="empty">No dataset fits these choices yet.</p>'
        : ''
    }`;
  } catch (err) {
    box.innerHTML = `<p class="empty">Could not reach the Hugging Face Hub (${esc(err.message)}). Try again in a moment.</p>`;
  }
}
