const app = document.querySelector('#app');
const HUB = 'https://huggingface.co';
const SOURCES = { hn: 'Hacker News', gh: 'GitHub', devto: 'dev.to', mastodon: 'Mastodon', reddit: 'Reddit' };
// A Hacker News story and a comment under it count as the same source.
const sourceOf = (useCase) => useCase.source.replace(/^hn-comment$/, 'hn');
const PERIODS = [
  ['24h', 1],
  ['7d', 7],
  ['30d', 30],
];
// How the use case went, in a fixed order. The sign shape carries the meaning without the color.
const TONES = [
  ['works', '✓', 'Works'],
  ['mixed', '~', 'Mixed'],
  ['problems', '✕', 'Problems'],
];
const NO_TASK = 'uncategorized';
const FACET_LIMIT = 8;
// The dot marks the area. Color only separates pictures and video, in violet, from sound, in aqua; every other area takes a gray dot.
const MODALITY = { multimodal: 'vision', image: 'vision', video: 'vision', audio: 'audio' };
const dot = (group) => `<i class="dot ${MODALITY[group] || 'plain'}"></i>`;
// A page can bring its own data and label itself in the status bar; the sample-data page does both.
const page = window.OPEN_PICK || {};
const store = { useCases: null, taxonomy: null, meta: null, more: {}, models: null, pictures: null, industries: null };
const pictureOf = (useCase) => store.pictures?.[useCase.id];

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trim = (text, max) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};
const shortAgo = (iso) => {
  const hours = (Date.now() - Date.parse(iso)) / 3.6e6;
  if (hours < 1) return 'now';
  if (hours < 24) return `${Math.floor(hours)}h`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d` : `${Math.floor(days / 7)}w`;
};
const ago = (iso) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};
const query = (params) =>
  Object.entries(params)
    .filter(([, value]) => value != null && value !== '')
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
const hubUrl = (kind, id) => `${HUB}/${kind === 'dataset' ? 'datasets/' : ''}${id.split('/').map(encodeURIComponent).join('/')}`;
const idsOf = (useCase) => [...useCase.models, ...useCase.datasets];

// One pattern for every model name in the data, longest first, so a long mention wins over a shorter one that starts the same way.
// A name may carry the organization in front of it, as in nvidia/Nemotron-3-Diarization.
function modelPattern(items) {
  const names = new Set(items.flatMap(idsOf).map((id) => id.split('/')[1] || id));
  const orgs = [...new Set(items.flatMap(idsOf).map((id) => id.split('/')[0]))].filter((org) => org.length > 1).map(escapeRe);
  const sources = new Map();
  const generic = new Set(['all', 'and', 'any', 'are', 'base', 'can', 'chat', 'code', 'data', 'dev', 'fast', 'flash', 'for', 'from', 'gpt', 'hub', 'image', 'instruct', 'large', 'medium', 'mini', 'model', 'nano', 'next', 'open', 'pro', 'small', 'text', 'the', 'tiny', 'this', 'video', 'vision']);
  for (const name of names) {
    const tokens = (name.match(/[a-z]+|\d+/gi) || []).map(escapeRe);
    // A summary often names only the start of a long model name, so keep every shorter start of it as well.
    for (let take = tokens.length; take >= 1; take--) {
      const source = tokens.slice(0, take).join('[\\s\\-_.]*');
      // A lone word has to stand on its own, so it needs three letters and must not be an everyday one.
      if ((take === 1 ? tokens[0].length < 3 || generic.has(tokens[0].toLowerCase()) : source.length < 4) || sources.has(source)) continue;
      sources.set(source, take);
    }
  }
  const ordered = [...sources].sort((a, b) => b[1] - a[1] || b[0].length - a[0].length).map(([source]) => source);
  return ordered.length ? new RegExp(`(?<![\\w])((?:${orgs.map((org) => `${org}/`).join('|')})?(?:${ordered.join('|')}))(?![\\w])`, 'gi') : null;
}

// Numbers worth a glance: a share, a size, a unit, or a thousands separator. Bare small digits are usually versions.
const NUMBER = /\d[\d,]*(?:\.\d+)?((?:\s?(?:%|ms|GB|MB|TB|kB|tok\/s|tokens?|frames?|pages?|rows?|steps?|languages?|hours?|minutes?|seconds?|photos?|images?|videos?|calls?|tickets?|words?|lines?))|[BMK]\b|\+)?/g;

function emphasize(text, model) {
  const MODEL = '\u0001';
  const FIGURE = '\u0002';
  // A lone word only counts as a model when it is written like a name, so "clip" the verb stays plain.
  const lone = (name) => { const word = name.replace(/^[^/]+\//, ''); return (word.match(/[a-z]+|\d+/gi) || []).length === 1 && !/^[A-Z]/.test(word); };
  let marked = model ? text.replace(model, (name) => (lone(name) ? name : `${MODEL}${name}${MODEL}`)) : text;
  marked = marked.replace(NUMBER, (figure, suffix, at) => {
    if (marked.slice(0, at).split(MODEL).length % 2 === 0) return figure;
    return suffix || figure.includes(',') ? `${FIGURE}${figure}${FIGURE}` : figure;
  });
  return marked
    .split(new RegExp(`(${MODEL}[^${MODEL}]*${MODEL}|${FIGURE}[^${FIGURE}]*${FIGURE})`))
    .map((piece) => {
      if (piece[0] === MODEL) return `<mark>${esc(piece.slice(1, -1))}</mark>`;
      if (piece[0] === FIGURE) return `<b class="n">${esc(piece.slice(1, -1))}</b>`;
      return esc(piece);
    })
    .join('');
}

function route() {
  const [, search] = location.hash.replace(/^#\/?/, '').split('?');
  const params = Object.fromEntries(new URLSearchParams(search || ''));
  return {
    q: params.q || '',
    area: params.area || params.group || '',
    industry: params.industry || '',
    task: params.task || '',
    model: params.model || '',
    source: params.source || '',
    tone: TONES.some(([id]) => id === params.tone) ? params.tone : '',
    period: params.period === 'all' ? '' : PERIODS.some(([id]) => id === params.period) ? params.period : '7d',
    sort: params.sort === 'old' ? 'old' : 'new',
    open: params.open || '',
  };
}

// A row is [id, label, count], with an optional sign that goes in front of the label.
function facet(title, name, rows, active, link) {
  const shown = store.more[name] || rows.length <= FACET_LIMIT ? rows : rows.slice(0, FACET_LIMIT);
  const hidden = rows.length - shown.length;
  return `<nav class="facet"><h2>${title}</h2><ul>${shown
    .map(
      ([id, label, count, sign]) =>
        `<li><a class="${id === active ? 'on' : ''}" href="${link({ [name]: id })}"${label.length > 30 ? ` title="${esc(label)}"` : ''}><span>${sign || ''}${esc(label)}</span><b>${count}</b></a></li>`
    )
    .join('')}${hidden > 0 || (store.more[name] && rows.length > FACET_LIMIT) ? `<li><button class="more" type="button" data-more="${name}">${hidden > 0 ? `Show ${hidden} more` : 'Show fewer'}</button></li>` : ''}</ul></nav>`;
}

const sign = (tone) => `<i class="sign ${tone}">${TONES.find(([id]) => id === tone)?.[1] || ''}</i>`;

// A picture either comes from the post, or a model drew it from a prompt about the use case. The caption says which, and the prompt stays one click away.
function picture(drawing, useCase) {
  const caption = drawing.from
    ? `<a href="${esc(drawing.page)}" target="_blank" rel="noopener">${drawing.page === useCase.url ? 'From the post' : 'From a page the post links to'}</a>`
    : `Drawn by <a href="${hubUrl('model', drawing.model)}" target="_blank" rel="noopener">${esc(drawing.model.split('/')[1])}</a>${
        drawing.prompt ? ` <details><summary>Prompt</summary><p>${esc(drawing.prompt)}</p></details>` : ''
      }`;
  return `<figure class="picture"><img src="${esc(drawing.src)}" alt="${esc(drawing.alt || (drawing.from ? 'Picture from the post' : ''))}" width="${drawing.width || 640}" height="${drawing.height || 640}" loading="lazy" />
    <figcaption>${caption}</figcaption></figure>`;
}

function detail(useCase, link) {
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const quote = useCase.text && useCase.text !== useCase.title ? useCase.text : '';
  const drawing = pictureOf(useCase);
  return `<tr class="detail uc"><td colspan="4">${drawing ? picture(drawing, useCase) : ''}${quote ? `<blockquote>${esc(quote)}</blockquote>` : ''}
    <p class="mono links"><a href="${esc(useCase.url)}" target="_blank" rel="noopener">Original post ↗</a> <span class="dim">on</span> ${esc(SOURCES[sourceOf(useCase)] || useCase.source)}${
      useCase.title ? ` <span class="dim">·</span> ${esc(trim(useCase.title, 120))}` : ''
    }</p>${
      ids.length
        ? `<p class="mono mute links">Mentions ${ids.map(([kind, id]) => `<a href="${link({ model: id })}">${esc(id)}</a> <a href="${hubUrl(kind, id)}" target="_blank" rel="noopener" title="Open on the Hugging Face Hub">Hub ↗</a>`).join(' <span class="dim">·</span> ')}</p>`
        : ''
    }</td></tr>`;
}

function render() {
  const state = route();
  // Re-rendering replaces the search box, so remember that it had focus and give it back afterwards.
  const hadFocus = document.activeElement?.id === 'search';
  const caret = hadFocus ? document.activeElement.selectionStart : null;
  if (!store.useCases || !store.taxonomy) {
    app.innerHTML = '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
    return;
  }
  const { taxonomy } = store;
  const link = (extra) => `#/?${query({ ...state, open: '', ...extra })}`;
  // Items the model found no use for stay in the data file; the explorer never shows them.
  const visible = store.useCases.items.filter((useCase) => useCase.summary !== null);
  const days = PERIODS.find(([id]) => id === state.period)?.[1] || 0;
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const fresh = Date.now() - 86_400_000;
  const search = state.q.toLowerCase();
  const taskOf = (useCase) => useCase.task || NO_TASK;
  const haystack = new Map(visible.map((useCase) => [useCase.id, `${useCase.title} ${useCase.text} ${useCase.summary || ''} ${idsOf(useCase).join(' ')}`.toLowerCase()]));
  const inArea = (item) => taxonomy.groupOf[item] === state.area || Boolean(taxonomy.taskOf[item]?.alsoGroups?.includes(state.area));
  // Each facet counts what its options would yield with every other filter kept.
  const test = (useCase, skip) =>
    Date.parse(useCase.createdAt) >= since &&
    (!search || haystack.get(useCase.id).includes(search)) &&
    (skip === 'area' || !state.area || inArea(useCase.task)) &&
    (skip === 'industry' || !state.industry || useCase.industry === state.industry) &&
    (skip === 'task' || !state.task || taskOf(useCase) === state.task) &&
    (skip === 'model' || !state.model || idsOf(useCase).includes(state.model)) &&
    (skip === 'source' || !state.source || sourceOf(useCase) === state.source) &&
    (skip === 'tone' || !state.tone || useCase.tone === state.tone);
  const counts = (skip, keyOf) => {
    const tally = new Map();
    for (const useCase of visible) {
      if (!test(useCase, skip)) continue;
      for (const key of keyOf(useCase)) tally.set(key, (tally.get(key) || 0) + 1);
    }
    return tally;
  };
  const options = (skip, keyOf, labelOf) =>
    [...counts(skip, keyOf)]
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || labelOf(a[0]).localeCompare(labelOf(b[0])))
      .map(([id, count]) => [id, labelOf(id), count]);
  const taskLabel = (id) => (id === NO_TASK ? 'Uncategorized' : taxonomy.labelOf[id] || id);
  const withActive = (rows, id, label) => (id && !rows.some(([key]) => key === id) ? [[id, label, 0], ...rows] : rows);
  const all = (skip) => visible.filter((useCase) => test(useCase, skip)).length;
  // The area tabs keep the order of the taxonomy, so each one stays where it was last time.
  const groupRank = new Map(taxonomy.groups.map((group, index) => [group.id, index]));
  const areas = withActive(options('area', (u) => [taxonomy.groupOf[u.task] || 'other'], (id) => taxonomy.groupLabel[id] || 'Other'), state.area, taxonomy.groupLabel[state.area] || state.area).sort(
    (a, b) => (groupRank.get(a[0]) ?? groupRank.size) - (groupRank.get(b[0]) ?? groupRank.size)
  );
  // The industries come from config/industries.json, where the model that summarizes also picks one for each use case.
  const { list = [], labelOf: industryLabel = {}, shortOf: industryShort = {}, aboutOf = {} } = store.industries || {};
  const industryRank = new Map(list.map((industry, index) => [industry.id, index]));
  const industries = withActive(options('industry', (u) => [u.industry], (id) => industryLabel[id] || id), state.industry, industryLabel[state.industry] || state.industry)
    .filter(([id]) => industryRank.has(id))
    .sort((a, b) => industryRank.get(a[0]) - industryRank.get(b[0]));
  // A strip of tabs for one kind of category: everything first, then each value that has use cases, in a fixed order.
  const strip = (name, everything, rows) =>
    `<nav class="tabs ${name}"><a class="${state[name] === '' ? 'on' : ''}" href="${link({ [name]: '' })}">${everything[0]}<b>${everything[1]}</b></a>${rows
      .map(
        ([id, label, count, about]) =>
          `<a class="${state[name] === id ? 'on' : ''}" href="${link({ [name]: id })}"${about ? ` title="${esc(about)}"` : ''}>${name === 'area' ? dot(id) : ''}<span>${esc(label)}</span><b>${count}</b></a>`
      )
      .join('')}</nav>`;
  const tasks = withActive(
    options('task', (u) => [taskOf(u)], taskLabel).filter(([id]) => !state.area || taxonomy.groupOf[id] === state.area || Boolean(taxonomy.taskOf[id]?.alsoGroups?.includes(state.area))),
    state.task,
    taskLabel(state.task)
  );
  const models = withActive(options('model', idsOf, (id) => id), state.model, state.model);
  const sources = withActive(options('source', (u) => [sourceOf(u)], (id) => SOURCES[id] || id), state.source, SOURCES[state.source] || state.source);
  const tally = counts('tone', (u) => (u.tone ? [u.tone] : []));
  const tones = TONES.filter(([id]) => tally.get(id) || id === state.tone).map(([id, glyph, label]) => [id, label, tally.get(id) || 0, sign(id)]);
  const items = visible
    .filter((useCase) => test(useCase))
    .sort((a, b) => (state.sort === 'old' ? 1 : -1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  const filtered = state.q || state.area || state.task || state.model || state.source || state.tone;
  const newest = state.sort === 'new';

  app.innerHTML = `${strip('area', ['All areas', all('area')], areas)}${
    store.industries ? strip('industry', ['All industries', all('industry')], industries.map(([id, label, count]) => [id, label, count, aboutOf[id]])) : ''
  }
<div class="explorer">
  <aside class="rail">
    ${facet('Result', 'tone', [['', 'All results', all('tone')], ...tones], state.tone, link)}
    ${facet('Task', 'task', [['', 'All tasks', all('task')], ...tasks], state.task, link)}
    ${facet('Model', 'model', [['', 'All models', all('model')], ...models], state.model, link)}
    ${facet('Source', 'source', [['', 'All sources', all('source')], ...sources], state.source, link)}
  </aside>
  <div class="content">
    <div class="bar"><label class="search"><span aria-hidden="true">/</span><input id="search" type="search" placeholder="Search use cases" value="${esc(state.q)}" aria-label="Search use cases" autocomplete="off" /></label>
      <div class="seg">${[['24h', '24h'], ['7d', '7d'], ['30d', '30d'], ['', 'All']]
        .map(([id, label]) => `<a class="${state.period === id ? 'on' : ''}" href="${link({ period: id })}">${label}</a>`)
        .join('')}</div></div>
    <p class="statline"><b>${items.length}</b> use case${items.length === 1 ? '' : 's'}${filtered ? ` · <a href="#/">reset filters</a>` : ''}</p>
    ${
      items.length
        ? `<table class="tbl fit"><thead><tr><th class="sortable w-88 ${newest ? 'on' : 'rev on'}" data-sort="when">When</th><th class="w-124 phone-off">Category</th><th>What people did</th><th class="w-228 phone-off">Models</th></tr></thead><tbody id="rows">${items
            .map((useCase) => {
              const what = useCase.summary || (useCase.source === 'hn-comment' ? trim(useCase.text, 200) : useCase.title || trim(useCase.text, 200));
              const shown = useCase.models.slice(0, 2);
              const [glyph, label] = TONES.find(([id]) => id === useCase.tone)?.slice(1) || [];
              const group = taxonomy.groupOf[useCase.task];
              const industry = industryShort[useCase.industry];
              const drawing = pictureOf(useCase);
              return `<tr class="clickable${useCase.summary ? ' sum' : ''}${state.open === useCase.id ? ' open' : ''}" data-uc="${esc(useCase.id)}">
    <td class="when"><span>${Date.parse(useCase.createdAt) >= fresh ? '<i class="new" title="Added in the last 24 hours"></i>' : ''}${shortAgo(useCase.createdAt)}</span>${
      glyph ? `<span class="tone ${useCase.tone}"><i class="sign ${useCase.tone}">${glyph}</i>${label}</span>` : ''
    }</td>
    <td class="where phone-off"><a class="area" href="${link({ area: group })}" title="Only ${esc(taxonomy.groupLabel[group] || group)}">${dot(group)}${esc(taxonomy.groupShort[group] || '—')}</a>${
      industry ? `<a class="industry" href="${link({ industry: useCase.industry })}" title="Only ${esc(industryLabel[useCase.industry] || industry)}">${esc(industry)}</a>` : ''
    }</td>
    <td class="what"><div class="${drawing ? 'with-pic' : ''}">${drawing ? `<img class="thumb" src="${esc(drawing.src)}" alt="" width="56" height="56" loading="lazy" decoding="async" />` : ''}<div>${useCase.summary ? emphasize(useCase.summary, store.models) : esc(what)}${
      group || industry
        ? `<span class="area-phone"><a href="${link({ area: group })}">${dot(group)}${esc(taxonomy.groupShort[group] || '—')}</a>${
            industry ? `<span class="dim"> · </span><a href="${link({ industry: useCase.industry })}">${esc(industry)}</a>` : ''
          }</span>`
        : ''
    }</div></div></td>
    <td class="models phone-off">${shown.map((id) => `<a href="${link({ model: id })}" title="${esc(id)}">${esc(id.split('/')[1])}</a>`).join('<br>')}${
      useCase.models.length > shown.length ? `<span class="more"> +${useCase.models.length - shown.length}</span>` : ''
    }</td>
  </tr>${state.open === useCase.id ? detail(useCase, link) : ''}`;
            })
            .join('')}</tbody></table>`
        : `<p class="empty">No use cases match. Try fewer filters or a longer period.</p>`
    }
  </div>
</div>`;

  if (store.meta) {
    document.querySelector('#status').innerHTML = page.load
      ? `${page.label ? `<span class="flag">${esc(page.label)}</span>` : ''}<a href="${esc(page.home || './')}">Real use cases ↗</a>`
      : `<span class="dot"></span><span>data ${ago(store.meta.generatedAt)}</span><a href="https://github.com/deep-diver/open-pick">GitHub ↗</a>`;
    document.querySelector('#foot').innerHTML = `${
      page.note ||
      'Collected once a day from Hacker News, Mastodon, dev.to, and GitHub. Only posts where someone applied a model to get something done are listed. Summaries, results, and industries come from a model and can be wrong; each row links to the original.'
    } · <a href="https://github.com/deep-diver/open-pick">Source and config</a>`;
  }

  // On a phone each strip scrolls sideways, so the chosen tab is brought into view without moving the page.
  for (const nav of document.querySelectorAll('nav.tabs')) {
    const chosen = nav.querySelector('a.on');
    if (chosen && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = chosen.offsetLeft - nav.clientWidth / 2 + chosen.offsetWidth / 2;
  }

  let timer;
  document.querySelector('#search').addEventListener('input', (event) => {
    clearTimeout(timer);
    const q = event.target.value.trim();
    timer = setTimeout(() => (location.hash = link({ q })), 220);
  });
  if (hadFocus) {
    const input = document.querySelector('#search');
    input.focus();
    input.setSelectionRange(caret, caret);
  }
  document.querySelector('th[data-sort]')?.addEventListener('click', () => (location.hash = link({ sort: newest ? 'old' : 'new' })));
  document.querySelector('#rows')?.addEventListener('click', (event) => {
    if (event.target.closest('a, button')) return;
    const row = event.target.closest('tr[data-uc]');
    if (row) location.hash = link({ open: state.open === row.dataset.uc ? '' : row.dataset.uc });
  });
  for (const button of document.querySelectorAll('[data-more]')) {
    button.addEventListener('click', () => {
      store.more[button.dataset.more] = !store.more[button.dataset.more];
      render();
    });
  }
}

async function boot() {
  const optional = async (path) => {
    try {
      const res = await fetch(path);
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };
  const [taxonomy, useCases, meta, pictures, industryConfig] = page.load
    ? await page.load()
    : await Promise.all([optional('config/tasks.json'), optional('data/use-cases.json'), optional('data/meta.json'), optional('data/pictures.json'), optional('config/industries.json')]);
  // The file names the pictures relative to the data folder; the page says where that folder is.
  store.pictures =
    pictures &&
    Object.fromEntries(Object.entries(pictures.items).map(([id, item]) => [id, { ...item, src: `${page.pictureBase || 'data/'}${item.file}`, model: pictures.model }]));
  if (taxonomy) {
    taxonomy.labelOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task.label]));
    taxonomy.taskOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task]));
    taxonomy.groupOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task.group]));
    taxonomy.groupLabel = Object.fromEntries(taxonomy.groups.map((group) => [group.id, group.label]));
    taxonomy.groupShort = Object.fromEntries(taxonomy.groups.map((group) => [group.id, group.label.split(/[ &/]+/)[0]]));
  }
  const industries = industryConfig?.industries || [];
  if (industries.length) {
    store.industries = {
      list: industries,
      labelOf: Object.fromEntries(industries.map((industry) => [industry.id, industry.label])),
      shortOf: Object.fromEntries(industries.map((industry) => [industry.id, industry.short])),
      aboutOf: Object.fromEntries(industries.map((industry) => [industry.id, industry.about])),
    };
  }
  Object.assign(store, { taxonomy, useCases, meta });
  store.models = useCases ? modelPattern(useCases.items) : null;
  render();
  window.addEventListener('hashchange', render);
  window.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.target.closest('input, textarea, select')) return;
    event.preventDefault();
    document.querySelector('#search')?.focus();
  });
}

boot();
