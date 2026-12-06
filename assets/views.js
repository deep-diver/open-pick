import { ago, chip, compact, esc, fmtParams, getJSON, HUB_API, hubLink, humanSize, licenseChip, licenseClass, query, taskChip } from './core.js';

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
    task: x.pipeline_tag || null,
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
  license: tagValue(x.tags || [], 'license:'),
  size: tagValue(x.tags || [], 'size_categories:'),
});

const mergeById = (lists, factsOf) => {
  const seen = new Map();
  for (const x of lists.flat()) if (!seen.has(x.id)) seen.set(x.id, factsOf(x));
  return [...seen.values()];
};

async function fetchModels({ task, lang }, taxonomy) {
  const scoped = (id) => `${HUB_API}/models?pipeline_tag=${encodeURIComponent(id)}&${lang ? `filter=${encodeURIComponent(lang)}&` : ''}${MODEL_FIELDS}`;
  const relatedTask = taxonomy.taskOf[task]?.also?.[0] || null;
  const lists = await Promise.all([
    getJSON(`${scoped(task)}&sort=downloads&direction=-1&limit=100`),
    getJSON(`${scoped(task)}&sort=trendingScore&direction=-1&limit=60`),
    relatedTask ? getJSON(`${scoped(relatedTask)}&sort=downloads&direction=-1&limit=12`) : [],
  ]);
  return { models: mergeById(lists.slice(0, 2), modelFacts), related: relatedTask ? mergeById([lists[2]], modelFacts) : [], relatedTask };
}

async function fetchDatasets({ task, lang }, taxonomy) {
  const categories = taxonomy.taskOf[task]?.datasets || [];
  const byCategory = categories.map((c) =>
    getJSON(`${HUB_API}/datasets?filter=${encodeURIComponent(`task_categories:${c}`)}${lang ? `&filter=${encodeURIComponent(`language:${lang}`)}` : ''}&sort=downloads&direction=-1&limit=40`)
  );
  const lists = await Promise.all([...byCategory, getJSON(`${HUB_API}/datasets?sort=trendingScore&direction=-1&limit=60`)]);
  return mergeById(lists, datasetFacts).filter((d) => lists.at(-1).some((x) => x.id === d.id) || categories.length);
}

async function loadResults(opts, store, taxonomy) {
  const box = document.querySelector('#finder-results');
  box.innerHTML = '<p class="muted">Loading live results from the Hugging Face Hub…</p>';
  try {
    const [modelResult, datasets] = await Promise.all([
      opts.need === 'datasets' ? { models: [], related: [], relatedTask: null } : fetchModels(opts, taxonomy),
      opts.need === 'models' ? [] : fetchDatasets(opts, taxonomy),
    ]);
    const { models, related, relatedTask } = modelResult;
    const budget = taxonomy.hardware.find((h) => h.id === opts.hw)?.maxParams;
    const licenseOk = (license) =>
      opts.lic === 'any' || (opts.lic === 'permissive' ? licenseClass(license) === 'permissive' : ['permissive', 'commercial'].includes(licenseClass(license)));
    const evidence = store.evidence?.items || {};
    const info = (kind, id) => evidence[`${kind}:${id}`];
    const mentions = (kind, id) => info(kind, id)?.mentions || 0;
    const score = (x, kind) =>
      Math.log10(x.downloads + 1) +
      0.5 * Math.log10(x.likes + 1) +
      Math.min(3, Math.log10(x.trending + 1) * 1.5) +
      Math.min(3, Math.log10(mentions(kind, x.id) + 1) * 2);
    const sorters = {
      best: (kind) => (a, b) => score(b, kind) - score(a, kind),
      downloads: () => (a, b) => b.downloads - a.downloads,
      likes: () => (a, b) => b.likes - a.likes,
      trending: () => (a, b) => b.trending - a.trending,
      smallest: () => (a, b) => (a.params || Infinity) - (b.params || Infinity),
      newest: () => (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      mentions: (kind) => (a, b) => mentions(kind, b.id) - mentions(kind, a.id),
    };
    const sort = (rows, kind) => rows.sort((sorters[opts.sort] || sorters.best)(kind)).slice(0, 25);

    const fittingModels = models.filter((m) => (!budget || !m.params || m.params <= budget) && licenseOk(m.license));
    const shownModels = sort(fittingModels.filter((m) => opts.all || !m.derivative), 'model');
    const hiddenModels = opts.all ? 0 : fittingModels.filter((m) => m.derivative).length;
    const shownRelated = relatedTask
      ? sort(related.filter((m) => (!budget || !m.params || m.params <= budget) && licenseOk(m.license) && !m.derivative), 'model').slice(0, 6)
      : [];
    const shownDatasets = sort(datasets.filter((d) => licenseOk(d.license)), 'dataset');

    const signals = (kind, x) =>
      `${mentions(kind, x.id) ? `<a class="chip accent" href="#/use-cases?model=${encodeURIComponent(x.id)}">${mentions(kind, x.id)} use-case mention${mentions(kind, x.id) > 1 ? 's' : ''}</a>` : ''}${
        info(kind, x.id)?.threads ? chip(`${info(kind, x.id).threads} active threads`) : ''
      }${x.derivative ? chip('derivative build') : ''}`;

    const modelTable = `<h2>Models (${shownModels.length}${hiddenModels > 0 ? ` of ${fittingModels.length}` : ''})</h2><div class="card" style="padding:6px 16px"><table class="table"><thead><tr><th>Model</th><th>Size</th><th>License</th><th class="num">Downloads / 30d</th><th class="num">Likes</th><th>Real-world signals</th></tr></thead><tbody>${shownModels
      .map(
        (m) =>
          `<tr><td>${hubLink('model', m.id)}<div class="faint small">${esc(m.org)} · released ${ago(m.createdAt)}</div></td><td>${fmtParams(m.params) || '<span class="faint">not listed</span>'}</td><td>${licenseChip(m.license)}</td><td class="num">${compact(m.downloads)}</td><td class="num">${compact(m.likes)}</td><td><div class="chips">${signals('model', m)}</div></td></tr>`
      )
      .join('')}</tbody></table></div>`;

    const datasetTable = `<h2>Datasets (${shownDatasets.length})</h2><div class="card" style="padding:6px 16px"><table class="table"><thead><tr><th>Dataset</th><th>Size</th><th>License</th><th class="num">Downloads / 30d</th><th class="num">Likes</th><th>Real-world signals</th></tr></thead><tbody>${shownDatasets
      .map(
        (d) =>
          `<tr><td>${hubLink('dataset', d.id)}<div class="faint small">${esc(d.org)} · released ${ago(d.createdAt)}</div></td><td>${humanSize(d.size) || '<span class="faint">not listed</span>'}</td><td>${licenseChip(d.license)}</td><td class="num">${compact(d.downloads)}</td><td class="num">${compact(d.likes)}</td><td><div class="chips">${signals('dataset', d)}</div></td></tr>`
      )
      .join('')}</tbody></table></div>`;

    const toggleUrl = `#/finder?${query({ ...opts, all: opts.all ? '' : '1' })}`;
    const relatedBlock =
      relatedTask && shownRelated.length
        ? `<h3 style="margin:24px 0 4px">Also worth a look: ${esc(taxonomy.labelOf[relatedTask].toLowerCase())}</h3><p class="muted small">The Hub files these models under a different task, so they are not in the table above. <a href="#/finder?${query({ need: opts.need, task: relatedTask, lang: opts.lang, hw: opts.hw, lic: opts.lic, sort: opts.sort })}">Browse them all</a>.</p><div class="chips">${shownRelated.map((m) => `<a class="chip mono" href="https://huggingface.co/${esc(m.id)}" target="_blank" rel="noopener">${esc(m.id)}</a>`).join('')}</div>`
        : '';
    box.innerHTML = `<p class="muted small">Ranked live from the Hub. "Best match" blends downloads, likes, trending, and use-case mentions.${hiddenModels > 0 ? ` ${hiddenModels} derivative build${hiddenModels > 1 ? 's are' : ' is'} hidden. <a href="${toggleUrl}">Show them</a>` : opts.all && fittingModels.some((m) => m.derivative) ? ` <a href="${toggleUrl}">Hide derivative builds</a>` : ''}</p>${
      shownModels.length ? modelTable : '<p class="note">No model matches these filters yet. Try relaxing the size or license.</p>'
    }${relatedBlock}${opts.need === 'both' || opts.need === 'datasets' ? (shownDatasets.length ? datasetTable : '<p class="note">No dataset matches these filters yet.</p>') : ''}`;
  } catch (err) {
    box.innerHTML = `<p class="note">Could not reach the Hugging Face Hub (${esc(err.message)}). Try again in a moment.</p>`;
  }
}

export function finderView(params, store, onMount) {
  const { taxonomy, playbooks } = store;
  if (!taxonomy) return '<p class="muted">Loading…</p>';
  const need = ['models', 'datasets', 'both'].includes(params.need) ? params.need : 'models';
  const task = taxonomy.taskOf[params.task] ? params.task : 'text-generation';
  const lang = params.lang || '';
  const hw = taxonomy.hardware.some((h) => h.id === params.hw) ? params.hw : 'any';
  const lic = ['commercial', 'permissive'].includes(params.lic) ? params.lic : 'any';
  const sort = params.sort || 'best';
  const all = params.all === '1';
  const go = (extra) => (location.hash = `#/finder?${query({ need, task, lang, hw, lic, sort, all: all ? '1' : '', ...extra })}`);
  const options = taxonomy.groups
    .map((g) => `<optgroup label="${esc(g.label)}">${taxonomy.tasks.filter((t) => t.group === g.id).map((t) => `<option value="${t.id}"${t.id === task ? ' selected' : ''}>${esc(t.label)}</option>`).join('')}</optgroup>`)
    .join('');
  const select = (name, label, optionsHtml, value) =>
    `<label>${label}<select name="${name}">${optionsHtml.replace(`value="${esc(value)}"`, `value="${esc(value)}" selected`)}</select></label>`;
  const matches = (playbooks?.items || []).filter((p) => p.task === task || (p.tasks || []).includes(task));
  onMount(() => {
    const form = document.querySelector('#finder-form');
    form.addEventListener('change', (event) => {
      const { name, value } = event.target;
      if (name === 'task') go({ task: value, lang: taxonomy.taskOf[value].langs ? lang : '' });
      else go({ [name]: value });
    });
    form.querySelectorAll('[data-need]').forEach((button) => button.addEventListener('click', () => go({ need: button.dataset.need })));
    loadResults({ need, task, lang, hw, lic, sort, all }, store, taxonomy);
  });
  const note = sessionStorage.getItem('open-pick.note');
  sessionStorage.removeItem('open-pick.note');
  return `
  <section>
    <h1>Find a pick</h1>
    <p class="lede">Describe your situation with a few choices. The page queries the Hugging Face Hub live and ranks what fits, with reasons you can check.</p>
    ${note ? `<p class="note">${esc(note)}</p>` : ''}
    ${matches.map((p) => `<p class="note">A playbook covers this: <a href="#/playbooks/${esc(p.id)}">${esc(p.title)}</a>${p.status !== 'published' ? ' (draft, not reviewed)' : ''}</p>`).join('')}
  </section>
  <div class="cols split" style="margin-top:24px">
    <form class="card form" id="finder-form">
      <label>What do you need?<span class="seg">${['models', 'datasets', 'both'].map((n) => `<button type="button" data-need="${n}" class="${n === need ? 'on' : ''}">${n === 'both' ? 'Both' : n[0].toUpperCase() + n.slice(1)}</button>`).join('')}</span></label>
      ${select('task', 'What are you trying to do?', options, task)}
      ${taxonomy.taskOf[task].langs ? select('lang', 'Language', `<option value="">Any language</option>${taxonomy.languages.map((l) => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}`, lang) : ''}
      ${need !== 'datasets' ? select('hw', 'Runs on', taxonomy.hardware.map((h) => `<option value="${h.id}">${esc(h.label)}</option>`).join(''), hw) : ''}
      ${select('lic', 'License', '<option value="">Any license</option><option value="commercial">Commercial use allowed</option><option value="permissive">Permissive only (MIT, Apache, BSD)</option>', lic)}
      ${select('sort', 'Rank by', '<option value="best">Best match</option><option value="downloads">Most downloaded</option><option value="likes">Most liked</option><option value="trending">Trending now</option><option value="mentions">Most use-case mentions</option><option value="smallest">Smallest first</option><option value="newest">Newest first</option>', sort)}
    </form>
    <div id="finder-results" class="stack"><p class="muted">Loading live results from the Hugging Face Hub…</p></div>
  </div>`;
}

const DRAFT = '<span class="badge warn">Draft, not reviewed</span>';

export function playbooksView(store) {
  const { taxonomy, playbooks } = store;
  const items = playbooks?.items || [];
  return `
  <section>
    <h1>Playbooks</h1>
    <p class="lede">Short, opinionated guides for one situation at a time: what to pick, why, and what to fall back to. Every pick shows live Hub numbers and lists new releases that might challenge it.</p>
    <div class="card stack">${items
      .map(
        (p) => `<div><a class="title" href="#/playbooks/${esc(p.id)}">${esc(p.title)}</a> ${p.status !== 'published' ? DRAFT : ''}<div class="chips" style="margin-top:6px">${taskChip(p.task, taxonomy)}${(p.languages || []).map((l) => chip(l)).join('')}${p.challengers?.length ? chip(`${p.challengers.length} new challenger${p.challengers.length > 1 ? 's' : ''}`, 'accent') : ''}</div><p class="muted small">${esc(p.situation)}</p></div>`
      )
      .join('') || '<p class="muted">No playbooks yet.</p>'}</div>
  </section>
  <section class="section">
    <h2>Write one</h2>
    <p class="muted">A playbook is one JSON file in the <span class="mono">playbooks/</span> folder of the repository: the situation, three to five picks with the reason for each, and any pitfalls. Copy <span class="mono">playbooks/_template.json</span>, fill it in, and open a pull request. Files marked <span class="mono">draft</span> appear with a warning until they are reviewed.</p>
  </section>`;
}

export function playbookView(id, store) {
  const { taxonomy, playbooks } = store;
  const p = (playbooks?.items || []).find((x) => x.id === id);
  if (!p) return '<section><h1>Playbook not found</h1><p class="lede"><a href="#/playbooks">Back to playbooks</a></p></section>';
  const hardware = taxonomy.hardware.find((h) => h.id === p.hardware)?.label;
  return `
  <section>
    <p class="small"><a href="#/playbooks">All playbooks</a></p>
    <h1>${esc(p.title)}</h1>
    <p>${p.status !== 'published' ? DRAFT : ''}</p>
    <p class="lede">${esc(p.situation)}</p>
    <div class="chips">${taskChip(p.task, taxonomy)}${(p.languages || []).map((l) => chip(taxonomy.languages.find((x) => x.id === l)?.label || l)).join('')}${hardware ? chip(hardware) : ''}${chip(`Updated ${p.updated || 'unknown'}`)}</div>
    <p style="margin-top:12px"><a class="btn" href="#/finder?${query({ task: p.task, lang: p.languages?.[0], hw: p.hardware })}">Compare every option in the finder</a></p>
  </section>
  <section class="section">
    <h2>Picks</h2>
    <div class="card stack">${(p.picks || [])
      .map(
        (pick, i) => `<div><div class="title">${hubLink(pick.kind, pick.id)} ${chip(pick.role || `option ${i + 1}`, 'accent')}</div><p class="muted">${esc(pick.why)}</p><div class="chips small">${
          pick.found === false
            ? chip('not found on the Hub', 'bad')
            : [pick.params ? chip(fmtParams(pick.params)) : '', pick.license ? chip(pick.license) : '', chip(`${compact(pick.likes)} likes`), chip(`${compact(pick.downloads)} downloads / 30d`), pick.lastModified ? chip(`updated ${ago(pick.lastModified)}`) : ''].filter(Boolean).join('')
        }</div></div>`
      )
      .join('')}</div>
  </section>
  ${
    p.challengers?.length
      ? `<section class="section"><h2>New releases worth comparing</h2><div class="card">${p.challengers.map((c) => `<article class="item"><div class="title">${hubLink('model', c.id)} ${chip(ago(c.createdAt))}</div><p class="why">${esc(c.why)}</p></article>`).join('')}</div></section>`
      : ''
  }
  ${p.notes?.length ? `<section class="section"><h2>Notes</h2><ul class="muted">${p.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>` : ''}
  ${p.snippet ? `<section class="section"><h2>Start here</h2><pre><code>${esc(p.snippet)}</code></pre></section>` : ''}`;
}

const PROVIDERS = {
  hf: { label: 'Hugging Face (your HF token)', baseUrl: 'https://router.huggingface.co/v1', model: 'openai/gpt-oss-20b', help: 'Create a read token at huggingface.co/settings/tokens.' },
  openrouter: { label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-oss-20b', help: 'Create a key at openrouter.ai/keys.' },
  groq: { label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'openai/gpt-oss-20b', help: 'Create a key at console.groq.com/keys.' },
  gemini: { label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/', model: '', help: 'Create a key at aistudio.google.com, then type a model id.' },
  openai: { label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: '', help: 'Create a key at platform.openai.com, then type a model id.' },
  custom: { label: 'Custom (OpenAI-compatible)', baseUrl: '', model: '', help: 'Any chat-completions endpoint that allows browser calls.' },
};

const parseJSON = (text) => {
  const cleaned = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/```(?:json)?/gi, '');
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
};

export function askView(store, onMount) {
  const { taxonomy } = store;
  if (!taxonomy) return '<p class="muted">Loading…</p>';
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('open-pick.ask') || '{}');
  } catch {
    saved = {};
  }
  const provider = PROVIDERS[saved.provider] ? saved.provider : 'hf';
  onMount(() => {
    const form = document.querySelector('#ask-form');
    const providerSelect = form.querySelector('[name=provider]');
    const modelInput = form.querySelector('[name=model]');
    providerSelect.addEventListener('change', () => (modelInput.value = PROVIDERS[providerSelect.value].model));
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type=submit]');
      const box = document.querySelector('#ask-result');
      const settings = {
        provider: providerSelect.value,
        key: form.querySelector('[name=key]').value.trim(),
        model: modelInput.value.trim(),
        baseUrl: form.querySelector('[name=baseurl]').value.trim().replace(/\/+$/, '') || PROVIDERS[providerSelect.value].baseUrl,
      };
      try {
        localStorage.setItem('open-pick.ask', JSON.stringify(settings));
      } catch {
        // storage can be unavailable in private mode; the request still works for this page
      }
      const situation = form.querySelector('[name=situation]').value.trim();
      if (!settings.key || !settings.model || !situation) {
        box.innerHTML = '<p class="note">Add an API key, a model id, and a description of your situation.</p>';
        return;
      }
      button.disabled = true;
      box.innerHTML = '<p class="muted">Reading your situation…</p>';
      try {
        const res = await fetch(`${settings.baseUrl}/chat/completions`, {
          method: 'POST',
          headers: { authorization: `Bearer ${settings.key}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model: settings.model,
            temperature: 0.2,
            messages: [
              { role: 'system', content: 'You map a person\'s situation onto the filters of a model finder. Answer with JSON only.' },
              {
                role: 'user',
                content: `Return {"task":"<task id>","need":"models"|"datasets"|"both","language":"<ISO 639-1 code or null>","hardware":"<hardware id>","license":"any"|"commercial"|"permissive","summary":"<at most 60 words: your reading of the situation and what to look for>"}.\nTask ids: ${taxonomy.tasks.map((t) => t.id).join(', ')}\nHardware ids: ${taxonomy.hardware.map((h) => h.id).join(', ')}\nLanguage codes: ${taxonomy.languages.map((l) => l.id).join(', ')}\n\nSituation: """${situation}"""`,
              },
            ],
          }),
        });
        const text = (await res.json()).choices?.[0]?.message?.content;
        const plan = parseJSON(text);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const valid = plan && taxonomy.taskOf[plan.task];
        if (!valid) throw new Error('the model did not return a usable answer; try rephrasing');
        sessionStorage.setItem('open-pick.note', `From your description: ${String(plan.summary || '').slice(0, 400)}`);
        location.hash = `#/finder?${query({ task: plan.task, need: plan.need, lang: plan.language, hw: taxonomy.hardware.some((h) => h.id === plan.hardware) ? plan.hardware : 'any', lic: plan.license })}`;
      } catch (err) {
        box.innerHTML = `<p class="note">The request failed: ${esc(err.message)}. Check the key and model id, or use the finder directly.</p>`;
      } finally {
        button.disabled = false;
      }
    });
  });
  return `
  <section>
    <h1>Describe your situation</h1>
    <p class="lede">Write a sentence or two and a language model turns it into finder filters. This page has no server, so the call goes straight from your browser to a provider using your own key, which is stored only in this browser.</p>
  </section>
  <form class="card form" id="ask-form" style="max-width:640px;margin-top:24px">
    <label>Your situation<textarea name="situation" rows="4" placeholder="For example: I need to transcribe Korean customer calls on one consumer GPU, and the model has to be free for commercial use."></textarea></label>
    <div class="cols">
      <label>Provider<select name="provider">${Object.entries(PROVIDERS).map(([id, p]) => `<option value="${id}"${id === provider ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>
      <label>API key<input name="key" type="password" autocomplete="off" placeholder="Paste your key" value="${esc(saved.key || '')}" /></label>
    </div>
    <div class="cols">
      <label>Model id<input name="model" value="${esc(saved.model ?? PROVIDERS[provider].model)}" /></label>
      ${provider === 'custom' || !PROVIDERS[provider].baseUrl ? `<label>Base URL<input name="baseurl" value="${esc(saved.baseUrl || '')}" placeholder="https://…/v1" /></label>` : '<input name="baseurl" type="hidden" value="" />'}
    </div>
    <p class="faint small">${esc(PROVIDERS[provider].help)}</p>
    <div><button class="btn primary" type="submit">Turn this into picks</button></div>
    <div id="ask-result"></div>
  </form>`;
}
