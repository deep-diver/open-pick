import { ago, byRank, compact, dateOnly, dayCutoff, esc, hubUrl, licenseClass, licenseShort, paramsShort, query, shortAgo, sizeShort, SOURCES, trim } from './core.js';
import { finderView, playbookView, playbooksView } from './views.js';

const app = document.querySelector('#app');
const store = { taxonomy: null, radar: null, useCases: null, evidence: null, playbooks: null, meta: null };
let mounted = [];
let lastView = null;
const onMount = (fn) => mounted.push(fn);

const PERIODS = { '24h': 1, '7d': 7, '30d': 30 };
const LIMIT = 80;
const SOURCE_SHORT = { hn: 'Hacker News', 'hn-comment': 'HN comment', gh: 'GitHub', devto: 'dev.to', mastodon: 'Mastodon', reddit: 'Reddit' };
const RELEASE_SORTS = {
  rank: () => byRank,
  downloads: () => (a, b) => b.downloads - a.downloads,
  likes: () => (a, b) => b.likes - a.likes,
  uses: (uses) => (a, b) => uses(b) - uses(a),
  new: () => (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
};
const CASE_SORTS = {
  score: () => (a, b) => b.score - a.score || Date.parse(b.firstSeen) - Date.parse(a.firstSeen),
  new: () => (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
};

function decorate(taxonomy) {
  taxonomy.labelOf = Object.fromEntries(taxonomy.tasks.map((t) => [t.id, t.label]));
  taxonomy.taskOf = Object.fromEntries(taxonomy.tasks.map((t) => [t.id, t]));
  taxonomy.groupOf = Object.fromEntries(taxonomy.tasks.map((t) => [t.id, t.group]));
  taxonomy.groupLabel = Object.fromEntries(taxonomy.groups.map((g) => [g.id, g.label]));
  taxonomy.groupShort = Object.fromEntries(taxonomy.groups.map((g) => [g.id, g.label.split(/[ &/]+/)[0]]));
}

const areaOf = (task) => store.taxonomy?.groupShort?.[store.taxonomy.groupOf[task]] || '—';
const evidenceFor = (kind, id) => store.evidence?.items?.[`${kind}:${id}`] || {};
const keyOf = (item) => `${item.kind}:${item.id}`;
const isVariant = (item) => Boolean(item.variantOf) && item.variants == null;
const hubLink = (kind, id, label = id) => `<a href="${hubUrl(kind, id)}" target="_blank" rel="noopener" title="${esc(id)}">${esc(label)}</a>`;
const inGroupOf = (group) => (task) =>
  group === 'all' || store.taxonomy.groupOf[task] === group || Boolean(store.taxonomy.taskOf[task]?.alsoGroups?.includes(group));
const areaItems = () => [['all', 'All areas'], ...store.taxonomy.groups.filter((g) => g.id !== 'other').map((g) => [g.id, g.groupShort])];

function toolbar(segments, searchValue, placeholder) {
  return `<div class="toolbar">${segments
    .map(
      (segment) =>
        `<div class="seg"><b>${segment.label}</b>${segment.items
          .map(([id, text]) => `<a class="${id === segment.active ? 'on' : ''}" href="${segment.url({ [segment.key]: id, open: '' })}">${esc(text)}</a>`)
          .join('')}</div>`
    )
    .join('<span class="sep"></span>')}<span class="grow"></span><label class="search"><span aria-hidden="true">/</span><input id="search" type="search" placeholder="${esc(
    placeholder
  )}" value="${esc(searchValue || '')}" aria-label="Search" autocomplete="off" /></label></div>`;
}

function bindSearch() {
  const input = document.querySelector('#search');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    timer = setTimeout(() => {
      const current = route();
      location.hash = `#/${current.view}?${query({ ...current.params, q, open: '' })}`;
    }, 220);
  });
}

function bindSort(selector, url) {
  document.querySelectorAll(`${selector} th[data-sort]`).forEach((th) => th.addEventListener('click', () => (location.hash = url({ sort: th.dataset.sort, open: '' }))));
}

function toggleRows(selector, attribute, url) {
  document.querySelector(selector)?.addEventListener('click', (event) => {
    if (event.target.closest('a, button')) return;
    const row = event.target.closest(`tr[${attribute}]`);
    const key = row?.getAttribute(attribute);
    if (key) location.hash = url({ open: store.open === key ? '' : key });
  });
}

function leadLine(release) {
  return release.hnTitle || (release.news || []).map((url) => store.radar.news.find((n) => n.url === url)?.title).find(Boolean) || '';
}

function releaseRow(release, lead) {
  const evidence = evidenceFor(release.kind, release.id);
  const mark = release.trusted
    ? '<span class="mark t" title="Tracked lab">●</span>'
    : release.derivative
      ? '<span class="mark c" title="Derivative build">○</span>'
      : '<span class="mark r" title="Community release">▲</span>';
  const license = licenseClass(release.license);
  const tone = license === 'permissive' || license === 'commercial' ? 'per' : license === 'non-commercial' ? 'non' : 'unk';
  const line = lead ? leadLine(release) : '';
  const [org, name] = release.id.split('/');
  return `<tr class="clickable${lead ? ' lead' : ''}" data-key="${esc(keyOf(release))}">
    <td class="idx">${mark}</td>
    <td class="id"><a href="${hubUrl(release.kind, release.id)}" target="_blank" rel="noopener"><span class="dim">${esc(org)}/</span>${esc(name)}</a>${
      line ? `<span class="sub">${esc(trim(line, 200))}</span>` : ''
    }</td>
    <td class="mute">${esc(areaOf(release.task))}</td>
    <td class="mono mute">${(release.kind === 'model' ? paramsShort(release.params) : sizeShort(release.size)) || '—'}</td>
    <td class="mono lic ${tone}">${esc(licenseShort(release.license))}</td>
    <td class="num">${compact(release.downloads)}</td>
    <td class="num mute hide-md">${compact(release.likes)}</td>
    <td class="num mute hide-lg">${evidence.threads || '·'}</td>
    <td class="num">${evidence.mentions || '·'}</td>
    <td class="num mute">${shortAgo(release.createdAt)}</td>
  </tr>`;
}

function releaseDetail(release) {
  const evidence = evidenceFor(release.kind, release.id);
  const news = (release.news || [])
    .map((url) => ({ url, title: store.radar.news.find((n) => n.url === url)?.title }))
    .filter((item) => item.title)
    .slice(0, 6);
  const variants = store.radar.releases.filter((item) => item.variantOf === keyOf(release) && item !== release);
  const rows = [
    ['Task', esc(store.taxonomy.labelOf[release.task] || 'Uncategorized')],
    ['Released', `${dateOnly(release.createdAt)} · first seen ${dateOnly(release.firstSeen)}`],
    release.langs?.length ? ['Languages', esc(release.langs.slice(0, 14).join(', '))] : null,
    news.length ? ['In the news', news.map((item) => `<a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(item.title)}</a>`).join('<br>')] : null,
    release.hn
      ? ['Hacker News', `<a href="${esc(release.hnUrl)}" target="_blank" rel="noopener">${esc(release.hnTitle || 'Discussion')}</a> · ${release.hn} points`]
      : null,
    evidence.threadTitles?.length ? ['Hub discussions', evidence.threadTitles.map(esc).join('<br>')] : null,
    evidence.mentions
      ? ['Use cases', `<a href="#/use-cases?model=${encodeURIComponent(release.id)}">${evidence.mentions} collected mention${evidence.mentions > 1 ? 's' : ''}</a>`]
      : null,
    variants.length ? ['Other builds', `<span class="variants">${variants.map((item) => hubLink(item.kind, item.id, item.id.split('/')[1])).join('')}</span>`] : null,
  ].filter(Boolean);
  return `<tr class="detail"><td></td><td colspan="9"><dl>${rows.map(([term, value]) => `<dt>${term}</dt><dd>${value}</dd>`).join(
    ''
  )}</dl><a class="act" href="#/finder?${query({ task: release.task })}">Compare every option in the finder →</a></td></tr>`;
}

function useCaseRow(useCase, textWidth, compactModels, sortable) {
  const title = useCase.source === 'hn-comment' ? trim(useCase.text, textWidth) : useCase.title || trim(useCase.text, textWidth);
  const what = useCase.summary ? (compactModels ? trim(useCase.summary, textWidth) : useCase.summary) : title;
  const shown = compactModels ? useCase.models.slice(0, 1) : useCase.models.slice(0, 2);
  const links = shown.map((id) => (compactModels ? hubLink('model', id, id.split('/')[1]) : hubLink('model', id))).join('<br>');
  const more = useCase.models.length > shown.length ? `<span class="dim"> +${useCase.models.length - shown.length}</span>` : '';
  return `<tr class="clickable${useCase.summary ? ' sum' : ''}" data-uc="${esc(useCase.id)}">
    <td class="num mute">${shortAgo(useCase.createdAt)}</td>
    <td class="mono mute hide-md">${SOURCE_SHORT[useCase.source] || useCase.source}</td>
    <td class="what">${esc(what)}</td>
    <td class="mute hide-md">${esc(areaOf(useCase.task))}</td>
    <td class="mono">${links}${more}</td>
    ${compactModels ? '' : `<td class="num mute hide-md">${useCase.score ? compact(useCase.score) : '·'}</td>`}
  </tr>`;
}

function useCaseDetail(useCase, colspan, compact) {
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const quote = useCase.text && useCase.text !== useCase.title ? useCase.text : '';
  const topic = useCase.title && (useCase.summary || quote);
  return `<tr class="detail uc"><td></td><td colspan="${colspan}">${
    useCase.summary ? `<p class="ai">Summary written by a model from the post and its thread</p>${compact ? `<p class="sum">${esc(useCase.summary)}</p>` : ''}` : ''
  }${quote ? `<blockquote>${esc(quote)}</blockquote>` : ''
  }<p class="mono" style="margin-top:10px"><a href="${esc(useCase.url)}" target="_blank" rel="noopener">Original post ↗</a>${
    topic ? ` <span class="dim">on</span> ${esc(trim(useCase.title, 120))}` : ''
  }</p>${
    ids.length ? `<p class="mono mute" style="margin-top:6px">Mentions ${ids.map(([kind, id]) => hubLink(kind, id)).join(' <span class="dim">·</span> ')}</p>` : ''
  }</td></tr>`;
}

const storyRow = (item) =>
  `<tr><td class="num mute">${dateOnly(item.publishedAt).slice(5)}</td><td class="what"><a href="${esc(item.url)}" target="_blank" rel="noopener">${esc(trim(item.title, 140))}</a></td><td class="mono mute hide-md">${esc(
    item.name || item.source
  )}</td></tr>`;

function radarView(params) {
  const { taxonomy, radar } = store;
  if (!radar || !taxonomy) return '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
  const period = PERIODS[params.period] ? params.period : '7d';
  const group = params.group === 'all' || taxonomy.groupLabel[params.group] ? params.group : 'all';
  const kind = ['model', 'dataset'].includes(params.kind) ? params.kind : 'all';
  const sort = RELEASE_SORTS[params.sort] ? params.sort : 'rank';
  const search = (params.q || '').toLowerCase();
  store.open = params.open || '';
  const since = dayCutoff(PERIODS[period]);
  const inGroup = inGroupOf(group);
  const uses = (release) => evidenceFor(release.kind, release.id).mentions || 0;
  const url = (extra) => `#/radar?${query({ period, group, kind, sort, q: params.q, ...extra })}`;
  const scoped = radar.releases.filter((release) => release.firstSeen >= since && inGroup(release.task) && (kind === 'all' || kind === release.kind));
  const rows = scoped.filter((release) => !isVariant(release) && (!search || release.id.toLowerCase().includes(search))).sort(RELEASE_SORTS[sort](uses));
  const builds = scoped.filter((release) => isVariant(release)).length;
  const head = (key, label, classes) => `<th class="sortable ${sort === key ? `on${key === 'new' ? ' rev' : ''}` : ''} ${classes}" data-sort="${key}">${label}</th>`;
  const withDetail = (release, lead) => releaseRow(release, lead) + (store.open === keyOf(release) ? releaseDetail(release) : '');
  const groupRow = (label, count) => `<tr class="group"><td></td><td colspan="9">${label}<span>${count}</span></td></tr>`;

  let body = '';
  if (sort === 'rank') {
    const labs = rows.filter((release) => release.trusted && !release.derivative);
    const rest = rows.filter((release) => !(release.trusted && !release.derivative));
    const shownLabs = labs.slice(0, LIMIT);
    const shownRest = rest.slice(0, Math.max(0, LIMIT - shownLabs.length));
    body =
      (labs.length ? groupRow('Tracked labs', labs.length) + shownLabs.map((release, index) => withDetail(release, index < 3)).join('') : '') +
      (rest.length ? groupRow('Community, rising', rest.length) + shownRest.map((release) => withDetail(release, false)).join('') : '');
  } else {
    body = rows.slice(0, LIMIT).map((release) => withDetail(release, false)).join('');
  }

  const allCases = store.useCases?.items || [];
  const recentCases = allCases.filter((useCase) => useCase.firstSeen >= since && useCase.summary !== null);
  const cases = recentCases.filter((useCase) => group === 'all' || inGroup(useCase.task)).sort(CASE_SORTS.score()).slice(0, 8);
  const linked = new Set(scoped.flatMap((release) => release.news || []));
  const stories = radar.news.filter((item) => dateOnly(item.publishedAt) >= since && (group === 'all' || linked.has(item.url))).slice(0, 8);
  const trending = radar.trending.models.filter((item) => inGroup(item.task)).slice(0, 8);
  const papers = group === 'all' ? radar.papers.slice(0, 5) : [];
  const caseRow = (useCase) => useCaseRow(useCase, 110, true) + (store.open === useCase.id ? useCaseDetail(useCase, 4, true) : '');

  onMount(() => {
    bindSearch();
    bindSort('.tbl.radar', url);
    toggleRows('#radar-rows', 'data-key', url);
    toggleRows('#radar-cases', 'data-uc', url);
  });

  return `
  <section class="page-head">
    <div><h1>Releases</h1><p>New models and datasets from tracked labs, plus community releases that are picking up. Click a row for context.</p></div>
    <p class="statline"><b>${rows.length}</b> releases · <b>${rows.filter((r) => r.trusted).length}</b> from labs${builds ? ` · <b>${builds}</b> more builds` : ''}</p>
  </section>
  ${toolbar(
    [
      { key: 'period', label: 'Period', active: period, url, items: [['24h', '24 hours'], ['7d', '7 days'], ['30d', '30 days']] },
      { key: 'group', label: 'Area', active: group, url, items: areaItems() },
      { key: 'kind', label: 'Type', active: kind, url, items: [['all', 'All'], ['model', 'Models'], ['dataset', 'Datasets']] },
    ],
    params.q,
    'Search releases'
  )}
  <table class="tbl fit radar">
    <thead><tr><th class="w-36"></th><th>Release</th><th class="w-80">Area</th><th class="w-90">Size</th><th class="w-120">License</th>${head(
      'downloads',
      'DL / 30d',
      'num w-90'
    )}${head('likes', 'Likes', 'num w-80 hide-md')}<th class="num w-90 hide-lg">Hub disc.</th>${head('uses', 'Use cases', 'num w-90')}${head('new', 'Age', 'num w-60')}</tr></thead>
    <tbody id="radar-rows">${body}</tbody>
  </table>
  ${rows.length > LIMIT ? `<p class="note">Showing the ${LIMIT} highest-ranked. Narrow the period, area, or type to see the rest.</p>` : ''}
  ${rows.length ? '' : '<p class="empty">No releases match. Widen the period or clear the search.</p>'}
  <div class="cols">
    <section class="sec">
      <div class="sec-head"><h2>Use cases <span>${recentCases.length}</span></h2><a href="#/use-cases">All use cases →</a></div>
      <table class="tbl fit">
        <thead><tr><th class="num w-56">When</th><th class="w-90 hide-md">Source</th><th>What people did</th><th class="w-80 hide-md">Area</th><th class="w-190">Model</th></tr></thead>
        <tbody id="radar-cases">${cases.map(caseRow).join('')}</tbody>
      </table>
    </section>
    <section class="sec">
      <div class="sec-head"><h2>In the news</h2></div>
      <table class="tbl fit">
        <thead><tr><th class="num w-56">Date</th><th>Story</th><th class="w-110 hide-md">Source</th></tr></thead>
        <tbody>${stories.map(storyRow).join('')}</tbody>
      </table>
      ${
        papers.length
          ? `<div class="sec-head" style="margin-top:28px"><h2>Daily papers</h2></div><table class="tbl fit"><thead><tr><th class="num w-70">Upvotes</th><th>Paper</th></tr></thead><tbody>${papers
              .map((paper) => `<tr><td class="num mute">${paper.upvotes || 0}</td><td class="what"><a href="${esc(paper.url)}" target="_blank" rel="noopener">${esc(trim(paper.title, 140))}</a></td></tr>`)
              .join('')}</tbody></table>`
          : ''
      }
      <div class="sec-head" style="margin-top:28px"><h2>Trending on the Hub</h2></div>
      <table class="tbl fit">
        <thead><tr><th class="num w-36">#</th><th>Model</th><th class="w-80">Area</th><th class="num w-90">DL / 30d</th><th class="num w-70">24h</th></tr></thead>
        <tbody>${trending
          .map(
            (item, index) =>
              `<tr><td class="num mute">${index + 1}</td><td class="id">${hubLink('model', item.id)}</td><td class="mute">${esc(areaOf(item.task))}</td><td class="num">${compact(
                item.downloads
              )}</td><td class="num ${item.delta > 0 ? 'up' : item.delta < 0 ? 'down' : 'mute'}">${item.delta == null ? '·' : `${item.delta > 0 ? '+' : ''}${compact(item.delta)}`}</td></tr>`
          )
          .join('')}</tbody>
      </table>
    </section>
  </div>`;
}

function useCasesView(params) {
  const { taxonomy, useCases } = store;
  if (!useCases || !taxonomy) return '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
  const group = params.group === 'all' || taxonomy.groupLabel[params.group] ? params.group : 'all';
  const source = SOURCES[params.source] ? params.source : 'all';
  const model = params.model || '';
  const search = (params.q || '').toLowerCase();
  const sort = CASE_SORTS[params.sort] ? params.sort : 'score';
  store.open = params.open || '';
  const inGroup = inGroupOf(group);
  const url = (extra) => `#/use-cases?${query({ group, source, model, sort, q: params.q, ...extra })}`;
  const all = (useCases.items || []).filter((useCase) => useCase.summary !== null);
  const present = new Set(all.map((useCase) => useCase.source));
  const sourceItems = [['all', 'All sources'], ['hn', 'Hacker News'], ['gh', 'GitHub'], ['devto', 'dev.to'], ['mastodon', 'Mastodon'], ['reddit', 'Reddit']].filter(
    ([id]) => id === 'all' || present.has(id)
  );
  const items = all
    .filter(
      (useCase) =>
        (group === 'all' || inGroup(useCase.task)) &&
        (source === 'all' || useCase.source === source || (source === 'hn' && useCase.source === 'hn-comment')) &&
        (!model || useCase.models.includes(model) || useCase.datasets.includes(model)) &&
        (!search || `${useCase.title} ${useCase.text} ${useCase.summary || ''} ${[...useCase.models, ...useCase.datasets].join(' ')}`.toLowerCase().includes(search))
    )
    .sort(CASE_SORTS[sort]());
  const head = (key, label, classes) => `<th class="sortable ${sort === key ? `on${key === 'new' ? ' rev' : ''}` : ''} ${classes}" data-sort="${key}">${label}</th>`;

  onMount(() => {
    bindSearch();
    bindSort('.tbl.fit', url);
    toggleRows('#use-case-rows', 'data-uc', url);
  });

  return `
  <section class="page-head">
    <div><h1>Use cases</h1><p>Posts, projects, and write-ups where people say what they did with a specific open model or dataset. Each row shows a model-written summary of the post and its thread. Click a row for the original quote. Only posts where someone applied a model to get something done are listed; announcements, opinions, benchmarks, and speed or engine reports are left out.</p></div>
    <p class="statline"><b>${items.length}</b> use cases${model ? ` · mentioning <b>${esc(model)}</b> · <a href="#/use-cases">clear</a>` : ''}</p>
  </section>
  ${toolbar(
    [
      { key: 'group', label: 'Area', active: group, url, items: areaItems() },
      { key: 'source', label: 'Source', active: source, url, items: sourceItems },
    ],
    params.q,
    'Search use cases'
  )}
  <table class="tbl fit">
    <thead><tr>${head('new', 'When', 'num w-56')}<th class="w-90">Source</th><th>What people did</th><th class="w-80">Area</th><th class="w-250">Models</th>${head('score', 'Points', 'num w-70 hide-md')}</tr></thead>
    <tbody id="use-case-rows">${items.map((useCase) => useCaseRow(useCase, 170, false) + (store.open === useCase.id ? useCaseDetail(useCase, 5) : '')).join('')}</tbody>
  </table>
  ${items.length ? '' : '<p class="empty">No use cases match. Try fewer filters or a different search.</p>'}`;
}

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [path, search] = hash.split('?');
  const [view, arg] = path.split('/');
  return { view: view || 'radar', arg, params: Object.fromEntries(new URLSearchParams(search || '')) };
}

function render() {
  const { view, arg, params } = route();
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === view));
  const views = {
    radar: () => radarView(params),
    'use-cases': () => useCasesView(params),
    finder: () => finderView(params, store, onMount),
    playbooks: () => (arg ? playbookView(arg, store) : playbooksView(store)),
  };
  app.innerHTML = (views[view] || radarView)(params);
  if (store.meta) {
    document.querySelector('#status').innerHTML = `<span class="dot"></span><span>data ${ago(store.meta.generatedAt)}</span><a href="https://github.com/deep-diver/open-pick">GitHub ↗</a>`;
    document.querySelector('#foot').innerHTML = `Collected once a day from the Hugging Face Hub, Hacker News, GitHub, dev.to, Mastodon, and news feeds. Rankings use downloads, likes, and collected mentions, not benchmarks. Use-case summaries are written by a model from the post and its thread. · <a href="https://github.com/deep-diver/open-pick">Source and config</a>`;
  }
  for (const fn of mounted.splice(0)) fn();
  if (view !== lastView) window.scrollTo(0, 0);
  lastView = view;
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
  const [taxonomy, radar, useCases, evidence, playbooks, meta] = await Promise.all([
    optional('config/tasks.json'),
    optional('data/radar.json'),
    optional('data/use-cases.json'),
    optional('data/evidence.json'),
    optional('data/playbooks.json'),
    optional('data/meta.json'),
  ]);
  if (taxonomy) decorate(taxonomy);
  Object.assign(store, { taxonomy, radar: radar?.releases ? radar : null, useCases, evidence, playbooks, meta });
  render();
  window.addEventListener('hashchange', render);
  window.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.target.closest('input, textarea, select')) return;
    event.preventDefault();
    document.querySelector('#search')?.focus();
  });
}

boot();
