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
const NO_TASK = 'uncategorized';
const FACET_LIMIT = 8;
// A page can bring its own data and label itself in the status bar; the sample-data page does both.
const page = window.OPEN_PICK || {};
const store = { useCases: null, taxonomy: null, meta: null, more: {} };

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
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

function route() {
  const [, search] = location.hash.replace(/^#\/?/, '').split('?');
  const params = Object.fromEntries(new URLSearchParams(search || ''));
  return {
    q: params.q || '',
    area: params.area || params.group || '',
    task: params.task || '',
    model: params.model || '',
    source: params.source || '',
    period: params.period === 'all' ? '' : PERIODS.some(([id]) => id === params.period) ? params.period : '7d',
    sort: params.sort === 'old' ? 'old' : 'new',
    open: params.open || '',
  };
}

function facet(title, name, rows, active, link) {
  const shown = store.more[name] || rows.length <= FACET_LIMIT ? rows : rows.slice(0, FACET_LIMIT);
  const hidden = rows.length - shown.length;
  return `<nav class="facet"><h2>${title}</h2><ul>${shown
    .map(
      ([id, label, count]) =>
        `<li><a class="${id === active ? 'on' : ''}" href="${link({ [name]: id })}"${label.length > 30 ? ` title="${esc(label)}"` : ''}><span>${esc(label)}</span><b>${count}</b></a></li>`
    )
    .join('')}${hidden > 0 || (store.more[name] && rows.length > FACET_LIMIT) ? `<li><button class="more" type="button" data-more="${name}">${hidden > 0 ? `Show ${hidden} more` : 'Show fewer'}</button></li>` : ''}</ul></nav>`;
}

function detail(useCase, link) {
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const quote = useCase.text && useCase.text !== useCase.title ? useCase.text : '';
  return `<tr class="detail uc"><td colspan="5">${quote ? `<blockquote>${esc(quote)}</blockquote>` : ''}
    <p class="mono links"><a href="${esc(useCase.url)}" target="_blank" rel="noopener">Original post ↗</a>${useCase.title ? ` <span class="dim">on</span> ${esc(trim(useCase.title, 120))}` : ''}</p>${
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
  const search = state.q.toLowerCase();
  const ids = (useCase) => [...useCase.models, ...useCase.datasets];
  const taskOf = (useCase) => useCase.task || NO_TASK;
  const haystack = new Map(visible.map((useCase) => [useCase.id, `${useCase.title} ${useCase.text} ${useCase.summary || ''} ${ids(useCase).join(' ')}`.toLowerCase()]));
  const inArea = (item) => taxonomy.groupOf[item] === state.area || Boolean(taxonomy.taskOf[item]?.alsoGroups?.includes(state.area));
  // Each facet counts what its options would yield with every other filter kept.
  const test = (useCase, skip) =>
    Date.parse(useCase.createdAt) >= since &&
    (!search || haystack.get(useCase.id).includes(search)) &&
    (skip === 'area' || !state.area || inArea(useCase.task)) &&
    (skip === 'task' || !state.task || taskOf(useCase) === state.task) &&
    (skip === 'model' || !state.model || ids(useCase).includes(state.model)) &&
    (skip === 'source' || !state.source || sourceOf(useCase) === state.source);
  const options = (skip, keyOf, labelOf) => {
    const counts = new Map();
    for (const useCase of visible) {
      if (!test(useCase, skip)) continue;
      for (const key of keyOf(useCase)) counts.set(key, (counts.get(key) || 0) + 1);
    }
    return [...counts]
      .filter(([, count]) => count > 0)
      .sort((a, b) => b[1] - a[1] || labelOf(a[0]).localeCompare(labelOf(b[0])))
      .map(([id, count]) => [id, labelOf(id), count]);
  };
  const taskLabel = (id) => (id === NO_TASK ? 'Uncategorized' : taxonomy.labelOf[id] || id);
  const withActive = (rows, id, label) => (id && !rows.some(([key]) => key === id) ? [[id, label, 0], ...rows] : rows);
  const all = (skip) => visible.filter((useCase) => test(useCase, skip)).length;
  const areas = withActive(options('area', (u) => [taxonomy.groupOf[u.task] || 'other'], (id) => taxonomy.groupLabel[id] || 'Other'), state.area, taxonomy.groupLabel[state.area] || state.area);
  const tasks = withActive(
    options('task', (u) => [taskOf(u)], taskLabel).filter(([id]) => !state.area || taxonomy.groupOf[id] === state.area || Boolean(taxonomy.taskOf[id]?.alsoGroups?.includes(state.area))),
    state.task,
    taskLabel(state.task)
  );
  const models = withActive(options('model', ids, (id) => id), state.model, state.model);
  const sources = withActive(options('source', (u) => [sourceOf(u)], (id) => SOURCES[id] || id), state.source, SOURCES[state.source] || state.source);
  const items = visible
    .filter((useCase) => test(useCase))
    .sort((a, b) => (state.sort === 'old' ? 1 : -1) * (Date.parse(a.createdAt) - Date.parse(b.createdAt)));
  const filtered = state.q || state.area || state.task || state.model || state.source;
  const newest = state.sort === 'new';

  app.innerHTML = `<div class="explorer">
  <aside class="rail">
    ${facet('Area', 'area', [['', 'All areas', all('area')], ...areas], state.area, link)}
    ${facet('Task', 'task', [['', 'All tasks', all('task')], ...tasks], state.task, link)}
    ${facet('Model', 'model', [['', 'All models', all('model')], ...models], state.model, link)}
    ${facet('Source', 'source', [['', 'All sources', all('source')], ...sources], state.source, link)}
  </aside>
  <div class="content">
    <div class="bar"><label class="search"><span aria-hidden="true">/</span><input id="search" type="search" placeholder="Search use cases" value="${esc(state.q)}" aria-label="Search use cases" autocomplete="off" /></label>
      <div class="seg">${[['24h', '24h'], ['7d', '7d'], ['30d', '30d'], ['', 'All']]
        .map(([id, label]) => `<a class="${state.period === id ? 'on' : ''}" href="${link({ period: id })}">${label}</a>`)
        .join('')}</div></div>
    <p class="statline"><span><b>${items.length}</b> use case${items.length === 1 ? '' : 's'}${filtered ? ` · <a href="#/">reset filters</a>` : ''}</span><span class="dim">Summaries are written by a model from the post and its thread</span></p>
    ${
      items.length
        ? `<table class="tbl fit"><thead><tr><th class="sortable w-56 ${newest ? 'on' : 'rev on'}" data-sort="when">When</th><th class="w-92 hide-md">Source</th><th>What people did</th><th class="w-100 hide-md">Area</th><th class="w-280">Models</th></tr></thead><tbody id="rows">${items
            .map((useCase) => {
              const what = useCase.summary || (useCase.source === 'hn-comment' ? trim(useCase.text, 200) : useCase.title || trim(useCase.text, 200));
              const shown = useCase.models.slice(0, 2);
              return `<tr class="clickable${useCase.summary ? ' sum' : ''}" data-uc="${esc(useCase.id)}">
    <td class="num mute">${shortAgo(useCase.createdAt)}</td>
    <td class="mono mute hide-md">${SOURCES[sourceOf(useCase)] || useCase.source}</td>
    <td class="what">${esc(what)}</td>
    <td class="mute area hide-md">${esc(taxonomy.groupShort[taxonomy.groupOf[useCase.task]] || '—')}</td>
    <td class="mono models">${shown.map((id) => `<a href="${link({ model: id })}" title="${esc(id)}"><span class="dim">${esc(id.split('/')[0])}/</span>${esc(id.split('/')[1])}</a>`).join('<br>')}${
                useCase.models.length > shown.length ? `<span class="dim"> +${useCase.models.length - shown.length}</span>` : ''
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
      'Collected once a day from Hacker News, Mastodon, dev.to, and GitHub. Only posts where someone applied a model to get something done are listed. Summaries are written by a model and can be wrong; each row links to the original.'
    } · <a href="https://github.com/deep-diver/open-pick">Source and config</a>`;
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
  const [taxonomy, useCases, meta] = page.load
    ? await page.load()
    : await Promise.all([optional('config/tasks.json'), optional('data/use-cases.json'), optional('data/meta.json')]);
  if (taxonomy) {
    taxonomy.labelOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task.label]));
    taxonomy.taskOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task]));
    taxonomy.groupOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task.group]));
    taxonomy.groupLabel = Object.fromEntries(taxonomy.groups.map((group) => [group.id, group.label]));
    taxonomy.groupShort = Object.fromEntries(taxonomy.groups.map((group) => [group.id, group.label.split(/[ &/]+/)[0]]));
  }
  Object.assign(store, { taxonomy, useCases, meta });
  render();
  window.addEventListener('hashchange', render);
  window.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.target.closest('input, textarea, select')) return;
    event.preventDefault();
    document.querySelector('#search')?.focus();
  });
}

boot();
