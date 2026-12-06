import { ago, byRank, chip, compact, dateOnly, dayCutoff, esc, fmtParams, hubLink, humanSize, licenseChip, query, SOURCES, taskChip } from './core.js';
import { askView, finderView, playbookView, playbooksView } from './views.js';

const app = document.querySelector('#app');
const store = { taxonomy: null, radar: null, useCases: null, evidence: null, playbooks: null, meta: null, visit: null };
let mounted = [];
const onMount = (fn) => mounted.push(fn);

function trackVisit() {
  const now = Date.now();
  const read = (key) => Number(localStorage.getItem(`open-pick.${key}`)) || 0;
  let last = 0;
  let previous = 0;
  try {
    last = read('lastVisit');
    if (last && now - last > 30 * 60_000) localStorage.setItem('open-pick.previousVisit', String(last));
    if (!last || now - last > 30 * 60_000) localStorage.setItem('open-pick.lastVisit', String(now));
    previous = read('previousVisit');
  } catch {
    previous = 0;
  }
  return previous
    ? { since: new Date(previous).toISOString(), label: 'since your last visit' }
    : { since: new Date(now - 7 * 86_400_000).toISOString(), label: 'in the last 7 days' };
}

function decorate(taxonomy) {
  taxonomy.labelOf = Object.fromEntries(taxonomy.tasks.map((t) => [t.id, t.label]));
  taxonomy.taskOf = Object.fromEntries(taxonomy.tasks.map((t) => [t.id, t]));
  taxonomy.groupOf = Object.fromEntries(taxonomy.tasks.map((t) => [t.id, t.group]));
  taxonomy.groupLabel = Object.fromEntries(taxonomy.groups.map((g) => [g.id, g.label]));
}

function releaseItem(release, taxonomy) {
  const group = taxonomy.groupOf[release.task];
  const facts = [
    group ? taxonomy.groupLabel[group] : '',
    release.kind === 'dataset' ? 'dataset' : '',
    release.kind === 'model' ? fmtParams(release.params) : humanSize(release.size),
  ]
    .filter(Boolean)
    .map((text) => chip(text, text === 'dataset' ? 'accent' : ''))
    .join('');
  const links = [
    release.news?.length ? `<a href="${esc(release.news[0])}" target="_blank" rel="noopener">${release.news.length} news link${release.news.length > 1 ? 's' : ''}</a>` : '',
    release.hn ? `<a href="${esc(release.hnUrl)}" target="_blank" rel="noopener">Hacker News, ${release.hn} points</a>` : '',
  ].filter(Boolean).join(' · ');
  const variants = release.variants
    ? `<details><summary>${release.variants} more build${release.variants > 1 ? 's' : ''} (quantized, converted, or fine-tuned)</summary><div class="chips" style="margin-top:8px">${store.radar.releases
        .filter((v) => v.variantOf === `${release.kind}:${release.id}`)
        .map((v) => hubLink(v.kind, v.id))
        .join('')}</div></details>`
    : '';
  return `<article class="item">
    <div class="chips small">${facts}${release.license ? licenseChip(release.license) : ''}${chip(`${compact(release.likes)} likes`)}${chip(`${compact(release.downloads)} downloads / 30d`)}${release.derivative ? chip('derivative build') : ''}${!release.trusted && !release.derivative ? chip('community pick-up', 'accent') : ''}</div>
    <a class="title" style="font-size:16px" href="https://huggingface.co/${release.kind === 'dataset' ? 'datasets/' : ''}${esc(release.id)}" target="_blank" rel="noopener">${esc(release.id)}</a>
    <p class="why">${esc(release.why)}</p>
    <div class="meta">Released ${ago(release.createdAt)} · first seen ${dateOnly(release.firstSeen)}${links ? ` · ${links}` : ''}</div>
    ${variants}
  </article>`;
}

function useCaseItem(useCase, taxonomy) {
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const outcome = { positive: ['worked well', 'good'], negative: ['did not work', 'bad'], neutral: ['mixed results', ''] }[useCase.outcome];
  const original = (label) => `<a href="${esc(useCase.url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
  return `<article class="item">
    <div class="chips small">${chip(SOURCES[useCase.source] || useCase.source, 'accent')}${useCase.task ? taskChip(useCase.task, taxonomy) : ''}${outcome ? chip(outcome[0], outcome[1]) : ''}${useCase.score ? chip(`${compact(useCase.score)} ${useCase.source === 'gh' ? 'stars' : 'points'}`) : ''}</div>
    <div class="title">${esc(useCase.situation || useCase.title || useCase.text.slice(0, 140))}</div>
    ${useCase.situation ? `<div class="small">${original(useCase.title || 'Read the original')}</div>` : ''}
    ${useCase.text && useCase.text !== useCase.title ? `<p class="why">${esc(useCase.text)}</p>` : ''}
    <div class="chips">${ids.map(([kind, id]) => `<a class="chip mono" href="#/use-cases?model=${encodeURIComponent(id)}">${esc(id)}</a>`).join('')}</div>
    <div class="meta">${useCase.situation ? '' : `${original('Original post')} · `}${ago(useCase.createdAt)}</div>
  </article>`;
}

function playbookItem(playbook) {
  return `<div>
    <a class="title" href="#/playbooks/${esc(playbook.id)}">${esc(playbook.title)}</a>
    ${playbook.status !== 'published' ? '<span class="badge warn">Draft, not reviewed</span>' : ''}
    <p class="muted small">${esc(playbook.situation)}</p>
  </div>`;
}

function homeView() {
  const { taxonomy, radar, useCases, playbooks, visit } = store;
  if (!radar || !taxonomy) {
    return '<section><h1>Which open model or dataset should I use?</h1><p class="lede">The first daily run has not finished yet. Come back shortly.</p></section>';
  }
  const since = visit.since.slice(0, 10);
  const releases = radar.releases.filter((r) => !r.variantOf && r.firstSeen >= since);
  const cases = (useCases?.items || []).filter((u) => u.firstSeen >= since).sort((a, b) => b.score - a.score);
  const stories = [...radar.news, ...radar.papers].filter((n) => dateOnly(n.publishedAt || n.firstSeen) >= since);
  const top = radar.releases.filter((r) => !r.variantOf && !r.derivative).sort(byRank);
  const picks = top.filter((r) => r.firstSeen >= since).slice(0, 5);
  return `
  <section>
    <h1>Which open model or dataset should I use?</h1>
    <p class="lede">Live picks from the Hugging Face Hub, a daily release radar, and real use cases collected from around the web.</p>
    <div class="cta">
      <a class="btn primary" href="#/finder">Find a pick</a>
      <a class="btn" href="#/ask">Describe your situation</a>
    </div>
  </section>
  <section class="section">
    <div class="section-head"><h2>What's new ${esc(visit.label)}</h2><a href="#/radar">Open the radar</a></div>
    <div class="tiles">
      <div class="tile"><div class="label">New releases</div><div class="value">${compact(releases.length)}</div></div>
      <div class="tile"><div class="label">News stories and papers</div><div class="value">${compact(stories.length)}</div></div>
      <div class="tile"><div class="label">Real use cases</div><div class="value">${compact(cases.length)}</div></div>
    </div>
  </section>
  <section class="section">
    <div class="section-head"><h2>Releases worth a look</h2><a href="#/radar">All releases</a></div>
    <div class="card">${(picks.length ? picks : top.slice(0, 5)).map((r) => releaseItem(r, taxonomy)).join('') || '<p class="muted">Nothing yet.</p>'}</div>
  </section>
  <div class="cols section">
    <section>
      <div class="section-head"><h2>How people are using them</h2><a href="#/use-cases">All use cases</a></div>
      <div class="card">${cases.slice(0, 6).map((u) => useCaseItem(u, taxonomy)).join('') || '<p class="muted">No new use cases yet.</p>'}</div>
    </section>
    <section>
      <h2>Playbooks</h2>
      <div class="card stack">${(playbooks?.items || []).map(playbookItem).join('') || '<p class="muted">No playbooks yet.</p>'}<p class="small"><a href="#/playbooks">What playbooks are</a></p></div>
    </section>
  </div>`;
}

function radarView(params) {
  const { taxonomy, radar } = store;
  if (!radar || !taxonomy) return homeView();
  const period = ['24h', '7d', '30d'].includes(params.period) ? params.period : '7d';
  const group = taxonomy.groupLabel[params.group] ? params.group : 'all';
  const kind = ['model', 'dataset'].includes(params.kind) ? params.kind : 'all';
  const since = dayCutoff({ '24h': 1, '7d': 7, '30d': 30 }[period]);
  const inGroup = (task) => group === 'all' || taxonomy.groupOf[task] === group || Boolean(taxonomy.taskOf[task]?.alsoGroups?.includes(group));
  const limit = 60;
  const releases = radar.releases.filter((r) => r.firstSeen >= since && inGroup(r.task) && (kind === 'all' || kind === r.kind) && !r.variantOf).sort(byRank);
  const linkedNews = new Set(radar.releases.filter((r) => inGroup(r.task)).flatMap((r) => r.news || []));
  const stories = radar.news.filter((n) => dateOnly(n.publishedAt) >= since && (group === 'all' || linkedNews.has(n.url)));
  const papers = group === 'all' ? radar.papers.filter((p) => dateOnly(p.publishedAt) >= since) : [];
  const trending = radar.trending.models.filter((m) => inGroup(m.task)).slice(0, 12);
  const href = (extra) => `#/radar?${query({ period, group, kind, ...extra })}`;
  const pill = (label, url, on) => `<a class="${on ? 'on' : ''}" href="${url}">${label}</a>`;
  return `
  <section>
    <h1>Release radar</h1>
    <p class="lede">New models and datasets from trusted labs, plus community releases that are gaining traction, every day.</p>
    <div class="filters" style="margin-top:16px">
      ${[['24h', 'Last 24 hours'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days']].map(([id, label]) => pill(label, href({ period: id }), period === id)).join('')}
      <span class="faint">|</span>
      ${[['all', 'All types'], ['model', 'Models'], ['dataset', 'Datasets']].map(([id, label]) => pill(label, href({ kind: id }), kind === id)).join('')}
      <span class="faint">|</span>
      ${[['all', 'Every area'], ...taxonomy.groups.filter((g) => g.id !== 'other').map((g) => [g.id, g.label])].map(([id, label]) => pill(label, href({ group: id }), group === id)).join('')}
    </div>
  </section>
  <section>
    <div class="section-head"><h2>Releases (${releases.length})</h2>${releases.length > limit ? `<span class="muted small">Showing the ${limit} most significant. Narrow with the filters above.</span>` : ''}</div>
    <div class="card">${releases.slice(0, limit).map((r) => releaseItem(r, taxonomy)).join('') || '<p class="muted">No releases match these filters yet.</p>'}</div>
  </section>
  <div class="cols section">
    <section>
      <h2>In the news (${stories.length})</h2>
      <div class="card">${stories.map((n) => `<article class="item"><a class="title" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}</a><div class="meta">${esc(n.name || n.source)} · ${dateOnly(n.publishedAt)}</div></article>`).join('') || '<p class="muted">Nothing yet.</p>'}</div>
    </section>
    <section class="stack">
      <div>
        <h2>Trending on the Hub</h2>
        <div class="card">${trending.map((m) => `<article class="item"><a class="title mono" style="font-size:14px" href="https://huggingface.co/${esc(m.id)}" target="_blank" rel="noopener">${esc(m.id)}</a><div class="meta">${esc(taxonomy.labelOf[m.task] || 'uncategorized')}${m.delta != null ? ` · ${m.delta >= 0 ? '+' : ''}${compact(m.delta)} downloads in 24h` : ''}</div></article>`).join('') || '<p class="muted">Nothing yet.</p>'}</div>
      </div>
      ${papers.length ? `<div><h2>Daily papers</h2><div class="card">${papers.slice(0, 10).map((p) => `<article class="item"><a class="title" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(p.title)}</a><div class="meta">${p.upvotes || 0} upvotes · ${dateOnly(p.publishedAt)}</div></article>`).join('')}</div></div>` : ''}
    </section>
  </div>`;
}

function useCasesView(params) {
  const { taxonomy, useCases } = store;
  if (!useCases || !taxonomy) return homeView();
  const group = taxonomy.groupLabel[params.group] ? params.group : 'all';
  const source = SOURCES[params.source] ? params.source : 'all';
  const model = params.model || '';
  const search = (params.q || '').toLowerCase();
  const all = useCases.items || [];
  const items = all.filter(
    (u) =>
      (group === 'all' || taxonomy.groupOf[u.task] === group || Boolean(taxonomy.taskOf[u.task]?.alsoGroups?.includes(group))) &&
      (source === 'all' || u.source === source) &&
      (!model || u.models.includes(model) || u.datasets.includes(model)) &&
      (!search || `${u.title} ${u.text}`.toLowerCase().includes(search))
  );
  const href = (extra) => `#/use-cases?${query({ group, source, model, q: params.q, ...extra })}`;
  const pill = (label, url, on) => `<a class="${on ? 'on' : ''}" href="${url}">${label}</a>`;
  onMount(() => {
    const input = document.querySelector('#uc-search');
    let timer;
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => (location.hash = `#/use-cases?${query({ group, source, model, q: input.value.trim() })}`), 250);
    });
  });
  const present = new Set(all.map((u) => u.source));
  return `
  <section>
    <h1>Real use cases</h1>
    <p class="lede">Posts, projects, and write-ups where people say what they built with an open model or dataset, collected daily from Hacker News, GitHub, dev.to, Mastodon, and Reddit.</p>
    ${model ? `<p class="note">Showing use cases that mention <span class="mono">${esc(model)}</span>. <a href="#/use-cases">Clear</a></p>` : ''}
    <div class="filters" style="margin-top:16px">
      <input id="uc-search" type="search" placeholder="Search use cases" value="${esc(params.q || '')}" aria-label="Search use cases" style="min-width:200px" />
      ${[['all', 'Every area'], ...taxonomy.groups.filter((g) => g.id !== 'other').map((g) => [g.id, g.label])].map(([id, label]) => pill(label, href({ group: id }), group === id)).join('')}
    </div>
    <div class="filters">
      ${[['all', 'All sources'], ...Object.entries(SOURCES).filter(([id]) => id !== 'hn-comment' && present.has(id)).map(([id, label]) => [id === 'hn' ? 'hn' : id, label])].map(([id, label]) => pill(label, href({ source: id }), source === id)).join('')}
    </div>
  </section>
  <section>
    <div class="section-head"><h2>${items.length} use case${items.length === 1 ? '' : 's'}</h2></div>
    <div class="card">${items.map((u) => useCaseItem(u, taxonomy)).join('') || '<p class="muted">No use cases match. Try fewer filters.</p>'}</div>
  </section>`;
}

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [path, search] = hash.split('?');
  const [view, arg] = path.split('/');
  return { view: view || 'home', arg, params: Object.fromEntries(new URLSearchParams(search || '')) };
}

function render() {
  const { view, arg, params } = route();
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === view));
  const views = {
    home: homeView,
    radar: () => radarView(params),
    'use-cases': () => useCasesView(params),
    finder: () => finderView(params, store, onMount),
    playbooks: () => (arg ? playbookView(arg, store) : playbooksView(store)),
    ask: () => askView(store, onMount),
  };
  app.innerHTML = (views[view] || homeView)();
  if (store.meta) {
    const failed = Object.entries(store.meta.sources || {}).filter(([, s]) => !s.ok).map(([id]) => id);
    document.querySelector('#foot').innerHTML = `Data refreshed ${ago(store.meta.generatedAt)} by a daily GitHub Action${failed.length ? `. Sources not reached in the last run: ${esc(failed.join(', '))}` : ''}. Hub data comes from the Hugging Face API; use cases link to their original posts. · <a href="https://github.com/deep-diver/open-pick">Source and config on GitHub</a>`;
  }
  window.scrollTo(0, 0);
  for (const fn of mounted.splice(0)) fn();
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
  Object.assign(store, { taxonomy, radar: radar?.releases ? radar : null, useCases, evidence, playbooks, meta, visit: trackVisit() });
  render();
  window.addEventListener('hashchange', render);
}

boot();
