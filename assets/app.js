const app = document.querySelector('#app');
const HUB = 'https://huggingface.co';
const SOURCES = { hn: 'Hacker News', gh: 'GitHub', devto: 'dev.to', mastodon: 'Mastodon', reddit: 'Reddit' };
// A Hacker News story and a comment under it count as the same source.
const sourceOf = (useCase) => useCase.source.replace(/^hn-comment$/, 'hn');
// The page opens on the last seven days, so that it reads as a weekly digest.
const PERIODS = [
  ['24h', 1, 'today'],
  ['7d', 7, 'this week'],
  ['30d', 30, 'this month'],
];
// How it went for the person who posted, in a fixed order. The sign shape carries the meaning without the color.
const TONES = [
  ['works', '✓', 'Worked'],
  ['mixed', '~', 'Mixed'],
  ['problems', '✕', 'Fell short'],
];
const NO_TASK = 'uncategorized';
// The dot marks the area. Color only separates pictures and video, in violet, from sound, in aqua; every other area takes a gray dot.
const MODALITY = { multimodal: 'vision', image: 'vision', video: 'vision', audio: 'audio' };
const dot = (group) => `<i class="dot ${MODALITY[group] || 'plain'}"></i>`;
// A page can bring its own data and label itself in the status bar; the sample-data page does both.
const page = window.OPEN_PICK || {};
const store = { useCases: null, taxonomy: null, meta: null, models: null, pictures: null, industries: null };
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
    // "all" has to be spelled out in the address, or it would fall back to the default.
    period: [...PERIODS.map(([id]) => id), 'all'].includes(params.period) ? params.period : '7d',
    sort: params.sort === 'old' ? 'old' : 'new',
    open: params.open || '',
  };
}

// An address for the page with some filters changed. Opening a use case is never carried along.
const go = (extra) => `#/?${query({ ...route(), open: '', ...extra })}`;

const sign = (tone) => `<i class="sign ${tone}">${TONES.find(([id]) => id === tone)?.[1] || ''}</i>`;
const taskLabel = (id) => (id === NO_TASK ? 'Uncategorized' : store.taxonomy.labelOf[id] || id);

// The line under every summary: how it went, the area, the industry, where the picture comes from, the source, and when.
function metaOf(useCase) {
  const [glyph, label] = TONES.find(([id]) => id === useCase.tone)?.slice(1) || [];
  const group = store.taxonomy.groupOf[useCase.task];
  const industry = store.industries?.shortOf[useCase.industry];
  const drawing = pictureOf(useCase);
  const fresh = Date.now() - 86_400_000;
  return `<p class="meta"><span class="facts">${glyph ? `<span class="tone ${useCase.tone}"><i class="sign ${useCase.tone}">${glyph}</i>${label}</span>` : ''}${
    group ? `<span class="area">${dot(group)}${esc(store.taxonomy.groupShort[group])}</span>` : ''
  }${industry ? `<span>${esc(industry)}</span>` : ''}</span><span class="facts">${
    // The source and the time are one item, so the time never stands alone on a line.
    drawing ? `<span>${drawing.from ? 'from the post' : 'AI-drawn picture'}</span>` : ''
  }<span>${esc(SOURCES[sourceOf(useCase)] || useCase.source)}${
    Date.parse(useCase.createdAt) >= fresh ? '<i class="new" title="Added in the last 24 hours"></i>' : ''
  }<span class="when">${shortAgo(useCase.createdAt)}</span></span></span></p>`;
}

// What a card shows: the picture when there is one, the line under it, and the summary as the way in.
function card(useCase, big) {
  const drawing = pictureOf(useCase);
  const text = useCase.summary ? emphasize(useCase.summary, store.models) : esc(trim(useCase.title || useCase.text, 200));
  const image = drawing ? `<img src="${esc(drawing.src)}" alt="" width="${drawing.width || 640}" height="${drawing.height || 640}" loading="lazy" decoding="async" />` : '';
  return `<article class="card ${big ? 'big' : 'row'}${drawing ? '' : ' plain'}" data-uc="${esc(useCase.id)}">${big ? `<div class="art">${image}</div>` : image}<div class="body">${metaOf(
    useCase
  )}<h3><button type="button" data-open="${esc(useCase.id)}">${text}</button></h3></div></article>`;
}

function detailOf(useCase) {
  const { taxonomy } = store;
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const quote = useCase.text && useCase.text !== useCase.title ? useCase.text : '';
  const drawing = pictureOf(useCase);
  const group = taxonomy.groupOf[useCase.task];
  const industry = store.industries?.labelOf[useCase.industry];
  // A picture either comes from the post, or a model drew it from a prompt about the use case. The line says which, and the prompt stays one click away.
  const origin = drawing?.from
    ? `<a href="${esc(drawing.page)}" target="_blank" rel="noopener">${drawing.page === useCase.url ? 'From the post' : 'From a page the post links to'} ↗</a>`
    : drawing
      ? `Drawn by <a href="${hubUrl('model', drawing.model)}" target="_blank" rel="noopener">${esc(drawing.model.split('/')[1])}</a> from a prompt${
          drawing.prompt ? ` <details><summary>Show it</summary><p>${esc(drawing.prompt)}</p></details>` : ''
        }`
      : '';
  const fact = (name, label, target) => (label ? `<span>${name} <a href="${target}">${esc(label)}</a></span>` : '');
  return `<button class="close" type="button" aria-label="Close">✕</button>
    <div class="inner">
      ${drawing ? `<div class="side"><img src="${esc(drawing.src)}" alt="${esc(drawing.alt || (drawing.from ? 'Picture from the post' : ''))}" width="${drawing.width || 640}" height="${drawing.height || 640}" /><div class="origin">${origin}</div></div>` : ''}
      <div class="main">
        <h2>${useCase.summary ? emphasize(useCase.summary, store.models) : esc(trim(useCase.title || useCase.text, 200))}</h2>
        ${metaOf(useCase)}
        ${quote ? `<blockquote>${esc(quote)}</blockquote>` : ''}
        <p class="mono links"><a href="${esc(useCase.url)}" target="_blank" rel="noopener">Original post ↗</a> <span class="dim">on</span> ${esc(
          SOURCES[sourceOf(useCase)] || useCase.source
        )}${useCase.title ? ` <span class="dim">·</span> ${esc(trim(useCase.title, 120))}` : ''}</p>
        ${
          ids.length
            ? `<p class="mono mute links">Mentions ${ids
                .map(([kind, id]) => `<a href="${go({ model: id })}">${esc(id)}</a> <a href="${hubUrl(kind, id)}" target="_blank" rel="noopener" title="Open on the Hugging Face Hub">Hub ↗</a>`)
                .join(' <span class="dim">·</span> ')}</p>`
            : ''
        }
        <p class="mono mute links">${[
          fact('Area', taxonomy.groupLabel[group], go({ area: group })),
          fact('Industry', industry, go({ industry: useCase.industry })),
          useCase.task ? fact('Task', taskLabel(useCase.task), go({ task: useCase.task })) : '',
          fact('Source', SOURCES[sourceOf(useCase)], go({ source: sourceOf(useCase) })),
        ]
          .filter(Boolean)
          .join(' <span class="dim">·</span> ')}</p>
      </div>
    </div>`;
}

// One use case at a time is shown in this dialog, with the quote and the way back to the original.
const dialog = document.createElement('dialog');
dialog.className = 'detail';
dialog.setAttribute('aria-label', 'Use case');
document.body.append(dialog);
let shownInDialog = null;
const closeDialog = () => {
  if (route().open) location.hash = go({ open: '' });
  else dialog.close();
};

function showDialog(id) {
  if (!id) {
    if (dialog.open) dialog.close();
    shownInDialog = null;
    return;
  }
  if (id === shownInDialog && dialog.open) return;
  const useCase = store.useCases?.items.find((item) => item.id === id && item.summary !== null);
  if (!useCase) return;
  dialog.innerHTML = detailOf(useCase);
  shownInDialog = id;
  dialog.scrollTop = 0;
  if (!dialog.open) dialog.showModal();
}

dialog.addEventListener('click', (event) => {
  if (event.target.closest('.close')) return closeDialog();
  // A click that lands on the dialog element itself hit the backdrop around its content.
  if (event.target === dialog) closeDialog();
});
dialog.addEventListener('cancel', (event) => {
  event.preventDefault();
  closeDialog();
});

let shown = null;

function render() {
  const state = route();
  // Opening or closing a use case changes nothing else, so the page stays and only the dialog moves.
  const key = JSON.stringify({ ...state, open: '' });
  if (key === shown) return showDialog(state.open);
  const hadFocus = document.activeElement?.id === 'search';
  const caret = hadFocus ? document.activeElement.selectionStart : null;
  shown = key;
  if (dialog.open) dialog.close();
  if (!store.useCases || !store.taxonomy) {
    app.innerHTML = '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
    return;
  }
  const { taxonomy } = store;
  const link = (extra) => `#/?${query({ ...state, open: '', ...extra })}`;
  // Items the model found no use for stay in the data file; the page never shows them.
  const visible = store.useCases.items.filter((useCase) => useCase.summary !== null);
  const days = PERIODS.find(([id]) => id === state.period)?.[1] || 0;
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const search = state.q.toLowerCase();
  const haystack = new Map(visible.map((useCase) => [useCase.id, `${useCase.title} ${useCase.text} ${useCase.summary || ''} ${idsOf(useCase).join(' ')}`.toLowerCase()]));
  const inArea = (item) => taxonomy.groupOf[item] === state.area || Boolean(taxonomy.taskOf[item]?.alsoGroups?.includes(state.area));
  // Each menu counts what its options would yield with every other filter kept.
  const test = (useCase, skip) =>
    Date.parse(useCase.createdAt) >= since &&
    (!search || haystack.get(useCase.id).includes(search)) &&
    (skip === 'area' || !state.area || inArea(useCase.task)) &&
    (skip === 'industry' || !state.industry || useCase.industry === state.industry) &&
    (skip === 'task' || !state.task || (useCase.task || NO_TASK) === state.task) &&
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
  // A chosen value stays in its menu even when nothing matches it any more.
  const withActive = (rows, id, label) => (id && !rows.some(([key]) => key === id) ? [[id, label, 0], ...rows] : rows);
  // The areas and the industries keep the order of their lists, so each one stays where it was last time.
  const inOrder = (rows, ids) => [...rows].sort((a, b) => ids.indexOf(a[0]) - ids.indexOf(b[0]));
  const any = (skip) => visible.filter((useCase) => test(useCase, skip)).length;
  const areas = inOrder(
    withActive(options('area', (u) => [taxonomy.groupOf[u.task] || 'other'], (id) => taxonomy.groupLabel[id] || 'Other'), state.area, taxonomy.groupLabel[state.area] || state.area),
    taxonomy.groups.map((group) => group.id)
  );
  const { list: industryList = [], labelOf: industryLabel = {}, shortOf: industryShort = {}, aboutOf = {} } = store.industries || {};
  const industries = inOrder(
    withActive(options('industry', (u) => [u.industry], (id) => industryLabel[id] || id), state.industry, industryLabel[state.industry] || state.industry).filter(([id]) =>
      industryList.some((industry) => industry.id === id)
    ),
    industryList.map((industry) => industry.id)
  );
  const tally = counts('tone', (u) => (u.tone ? [u.tone] : []));
  const tones = TONES.filter(([id]) => tally.get(id) || id === state.tone).map(([id, glyph, label]) => [id, label, tally.get(id) || 0, sign(id)]);
  const items = visible
    .filter((useCase) => test(useCase))
    .sort((a, b) => (state.sort === 'old' ? 1 : -1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  const filtered = state.q || state.area || state.industry || state.task || state.model || state.source || state.tone;
  // A picture that the post brings is worth more than a drawn one, so those use cases lead.
  const originals = items.filter((useCase) => pictureOf(useCase)?.from === 'post');
  const others = items.filter((useCase) => pictureOf(useCase)?.from !== 'post');
  const when = PERIODS.find(([id]) => id === state.period)?.[2];
  const count = `${items.length} use case${items.length === 1 ? '' : 's'}`;
  const intro = filtered
    ? `<b>${count}</b> of ${visible.length} match the filters. <a href="#/">Reset the filters</a>`
    : `<b>${count}</b>${state.period === 'all' ? ', kept for 90 days,' : ` from ${when},`} collected from Hacker News, GitHub, dev.to, and Mastodon. Each line is written by a model from the original post, and each one links back to it.`;

  // A menu of links with counts. The row for a value is [id, label, count], with an optional mark in front of the label and a hint for the pointer.
  const menu = (name, title, rows, note) => {
    const chosen = rows.find(([id]) => id && id === state[name]);
    return `<details class="menu${chosen ? ' on' : ''}" data-menu="${name}"><summary>${chosen ? `${title}: <b>${esc(trim(chosen[1], 24))}</b>` : title}</summary><div class="panel">${rows
      .map(([id, label, count, mark, hint]) => `<a class="${id === state[name] ? 'on' : ''}" href="${link({ [name]: id })}"${hint ? ` title="${esc(hint)}"` : ''}>${mark || ''}<span>${esc(label)}</span><b>${count}</b></a>`)
      .join('')}${note ? `<p class="note">${note}</p>` : ''}</div></details>`;
  };
  const chips = [
    state.model && ['model', state.model],
    state.task && ['task', taskLabel(state.task)],
    state.source && ['source', SOURCES[state.source] || state.source],
  ]
    .filter(Boolean)
    .map(([name, label]) => `<a class="chip" href="${link({ [name]: '' })}" title="Clear this filter">${esc(label)} <span aria-hidden="true">×</span></a>`)
    .join('');
  const block = (title, note, body, aside = '') => `<section class="block"><div class="block-head"><div><h2>${title}</h2>${note ? `<p>${note}</p>` : ''}</div>${aside}</div>${body}</section>`;

  app.innerHTML = `<header class="intro">
    <h1>What people did with open models and datasets</h1>
    <p>${intro}</p>
  </header>
  <div class="toolbar">
    <label class="search"><span aria-hidden="true">/</span><input id="search" type="search" placeholder="Search use cases" value="${esc(state.q)}" aria-label="Search use cases" autocomplete="off" /></label>
    ${menu('area', 'Area', [['', 'All areas', any('area')], ...areas.map(([id, label, count]) => [id, label, count, dot(id)])])}
    ${menu('industry', 'Industry', [['', 'All industries', any('industry')], ...industries.map(([id, label, count]) => [id, label, count, '', aboutOf[id]])])}
    ${menu('tone', 'Result', [['', 'Any result', any('tone')], ...tones], 'How it went for the person who posted, as a model judges it from what they wrote.')}
    ${chips ? `<div class="chips">${chips}</div>` : ''}
    <div class="seg">${[['24h', '24h'], ['7d', '7d'], ['30d', '30d'], ['all', 'All']]
      .map(([id, label]) => `<a class="${state.period === id ? 'on' : ''}" href="${link({ period: id })}">${label}</a>`)
      .join('')}</div>
  </div>
  ${
    originals.length
      ? block(
          'Pictures from the posts',
          'These pictures come with the posts themselves, or with a page that a post links to.',
          `<div class="shelf">${originals.map((useCase) => card(useCase, true)).join('')}</div>`
        )
      : ''
  }
  ${
    others.length
      ? block(
          'More use cases',
          'The pictures here are drawn by a model from a prompt about the use case.',
          `<div class="feed">${others.map((useCase) => card(useCase, false)).join('')}</div>`,
          `<button class="random" type="button" title="Open a use case from this list at random">Pick one at random</button>`
        )
      : ''
  }
  ${!items.length ? '<p class="empty">No use cases match. Try fewer filters or a longer period.</p>' : ''}`;

  if (store.meta) {
    document.querySelector('#status').innerHTML = page.load
      ? `${page.label ? `<span class="flag">${esc(page.label)}</span>` : ''}<a href="${esc(page.home || './')}">Real use cases ↗</a>`
      : `<span class="dot"></span><span>data ${ago(store.meta.generatedAt)}</span><a href="https://github.com/deep-diver/open-pick">GitHub ↗</a>`;
    document.querySelector('#foot').innerHTML = `${
      page.note ||
      'Collected once a day from Hacker News, Mastodon, dev.to, and GitHub. Only posts where someone applied a model to get something done are listed. Summaries, results, and industries come from a model and can be wrong; each row links to the original.'
    } · <a href="https://github.com/deep-diver/open-pick">Source and config</a>`;
  }

  if (hadFocus) {
    const input = document.querySelector('#search');
    input.focus();
    input.setSelectionRange(caret, caret);
  }

  let timer;
  document.querySelector('#search').addEventListener('input', (event) => {
    clearTimeout(timer);
    const q = event.target.value.trim();
    timer = setTimeout(() => (location.hash = go({ q })), 220);
  });
  document.querySelector('.random')?.addEventListener('click', () => {
    const picked = others[Math.floor(Math.random() * others.length)];
    if (picked) location.hash = go({ open: picked.id });
  });
  showDialog(state.open);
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
  // The file names the pictures relative to the data folder; the page says where that folder is.
  store.pictures =
    pictures &&
    Object.fromEntries(Object.entries(pictures.items).map(([id, item]) => [id, { ...item, src: `${page.pictureBase || 'data/'}${item.file}`, model: pictures.model }]));
  store.models = useCases ? modelPattern(useCases.items) : null;
  render();
  window.addEventListener('hashchange', render);
  app.addEventListener('click', (event) => {
    // Only one menu is open at a time, and a click anywhere else closes it.
    const inside = event.target.closest('details.menu');
    for (const open of app.querySelectorAll('details.menu[open]')) if (open !== inside) open.open = false;
    if (event.target.closest('[data-open]')) return (location.hash = go({ open: event.target.closest('[data-open]').dataset.open }));
    if (event.target.closest('a, summary')) return;
    const card = event.target.closest('.card');
    if (card) location.hash = go({ open: card.dataset.uc });
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') for (const open of app.querySelectorAll('details.menu[open]')) open.open = false;
    if (event.key !== '/' || event.target.closest('input, textarea, select')) return;
    event.preventDefault();
    document.querySelector('#search')?.focus();
  });
}

boot();
