const app = document.querySelector('#app');
const sheet = document.querySelector('#sheet');
const filters = document.querySelector('#filters');
const filterButton = document.querySelector('#filter');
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
// How it went for the person who posted, in a fixed order, each with the name of the color of its dot.
const TONES = [
  ['works', 'Worked', 'good'],
  ['mixed', 'Mixed', 'warn'],
  ['problems', 'Fell short', 'bad'],
];
// Why a use case may be worth a reader's attention, as a model judges it from what the person wrote.
const REASONS = { unexpected: 'Unexpected use', result: 'Strong result', caution: 'Went wrong' };
// Among the use cases worth a look, an unexpected one and a strong result come before what went wrong.
const RANK = { unexpected: 0, result: 1, caution: 2 };
const PICKS = 6;
const VISIT = 'open-pick.last-visit';
// The sources whose own words are kept with a use case.
const QUOTED = new Set(['hn-comment', 'mastodon', 'reddit', 'devto']);
// A page can bring its own data and label itself in the status bar; the sample-data page does both.
const page = window.OPEN_PICK || {};
const store = { useCases: null, taxonomy: null, meta: null, models: null, modelOf: null, pictures: null, industries: null, activities: null, sinceDate: '', order: [] };

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const trim = (text, max) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};
const shortAgo = (iso) => {
  const hours = (Date.now() - Date.parse(iso)) / 3.6e6;
  if (hours < 1) return 'now';
  if (hours < 24) return `${Math.floor(hours)}h ago`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d ago` : `${Math.floor(days / 7)}w ago`;
};
const ago = (iso) => {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};
const query = (params) =>
  Object.entries(params)
    .filter(([, value]) => value != null && value !== '' && value !== false)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
const hubUrl = (kind, id) => `${HUB}/${kind === 'dataset' ? 'datasets/' : ''}${id.split('/').map(encodeURIComponent).join('/')}`;
const idsOf = (useCase) => [...useCase.models, ...useCase.datasets];
const nameOf = (id) => id.split('/')[1] || id;

const ICON = {
  search: '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" /><path d="M10.5 10.5 14 14" /></svg>',
  filter: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4.5h12M2 11.5h12" /><circle cx="6" cy="4.5" r="1.9" class="knob" /><circle cx="10" cy="11.5" r="1.9" class="knob" /></svg>',
  close: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>',
  out: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5h6.5V10M12.5 3.5 3.5 12.5" /></svg>',
  left: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>',
  right: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>',
  branch: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 14V7a3 3 0 0 1 3-3h6" /><path d="m8.5 1.5 2.5 2.5-2.5 2.5" /></svg>',
};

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

// The id behind a model name as a summary writes it, when exactly one id reads the same without its punctuation.
const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
const idsByName = (items) => {
  const known = new Map();
  for (const id of new Set(items.flatMap(idsOf))) {
    for (const key of [plain(id), plain(nameOf(id))]) known.set(key, known.has(key) && known.get(key) !== id ? null : (known.get(key) ?? id));
  }
  return (name) => known.get(plain(name)) || null;
};

// A model name in a sentence is a way to every use case that names it, so it is a link. It gets a color and no background.
function emphasize(text, pattern, link) {
  const MODEL = '\u0001';
  const marked = pattern ? text.replace(pattern, (name) => `${MODEL}${name}${MODEL}`) : text;
  return marked
    .split(new RegExp(`(${MODEL}[^${MODEL}]*${MODEL})`))
    .map((piece) => {
      if (piece[0] !== MODEL) return esc(piece);
      const name = piece.slice(1, -1);
      const id = store.modelOf?.(name);
      return id ? `<a class="m" href="${link({ model: id })}" title="Every use case that names ${esc(id)}">${esc(name)}</a>` : `<span class="m">${esc(name)}</span>`;
    })
    .join('');
}

// The words of the post without the addresses, and without the spaces that tags leave behind.
const cleanQuote = (text) =>
  String(text || '')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/# ([\w-]+)/g, '#$1')
    .replace(/\s+/g, ' ')
    .trim();
const isExcerpt = (useCase) => (useCase.excerpt === undefined ? /^…|…$/.test(String(useCase.text || '')) : Boolean(useCase.excerpt));

function route() {
  const [, search] = location.hash.replace(/^#\/?/, '').split('?');
  const params = Object.fromEntries(new URLSearchParams(search || ''));
  return {
    q: params.q || '',
    model: params.model || '',
    activity: params.activity || '',
    industry: params.industry || '',
    tone: TONES.some(([id]) => id === params.tone) ? params.tone : '',
    // "all" has to be spelled out in the address, or it would fall back to the default.
    period: [...PERIODS.map(([id]) => id), 'all'].includes(params.period) ? params.period : '7d',
    since: params.since === '1',
    open: params.open || '',
  };
}

// An address for the page with some filters changed. Opening a use case is never carried along.
const go = (extra) => `#/?${query({ ...route(), open: '', ...extra })}`;
const pictureOf = (useCase) => store.pictures?.[useCase.id];
// A picture from the post is shown in the lists. One that is only the preview card of a linked page gets a thumbnail like the others,
// since a use case that shows a picture when it is opened should show it in the list too, but it is never the large picture of the lead.
const listPicture = (useCase) => (pictureOf(useCase)?.from === 'post' ? pictureOf(useCase) : null);
const headlineOf = (useCase) => useCase.headline || useCase.summary || useCase.title || useCase.text || '';
const toneOf = (useCase) => {
  const [label, color] = TONES.find(([id]) => id === useCase.tone)?.slice(1) || [];
  return label ? `<span class="tone ${color}"><i></i>${label}</span>` : '';
};

// When the last visit began, as a timestamp, or 0 when this is the first one or the last one was less than six hours ago.
// The tab remembers it for as long as it is open, so that a reload does not make the arrivals of this visit disappear.
function lastVisit() {
  const SIX_HOURS = 6 * 3_600_000;
  const now = Date.now();
  const stored = Number(localStorage.getItem(VISIT)) || 0;
  const inTab = sessionStorage.getItem(VISIT);
  if (inTab !== null) return Number(inTab) || 0;
  const since = stored && now - stored > SIX_HOURS ? stored : 0;
  sessionStorage.setItem(VISIT, String(since));
  localStorage.setItem(VISIT, String(since || !stored ? now : stored));
  return since;
}

const dayOf = (timestamp) => new Date(timestamp).toISOString().slice(0, 10);
const dayLabel = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

// One of each kind of use in turn, newest first, so that a column never runs on with the same thing.
function interleave(items) {
  const kinds = new Map();
  for (const item of items) kinds.set(item.activity || 'other', [...(kinds.get(item.activity || 'other') || []), item]);
  const out = [];
  for (let round = 0; out.length < items.length; round++) for (const list of kinds.values()) if (list[round]) out.push(list[round]);
  return out;
}

// Everything the page shows follows from the address: which use cases match, and how many each option of a filter would leave.
function compute(state) {
  const visible = (store.useCases?.items || []).filter((useCase) => useCase.summary !== null);
  const days = PERIODS.find(([id]) => id === state.period)?.[1] || 0;
  const since = days ? Date.now() - days * 86_400_000 : 0;
  const search = state.q.toLowerCase();
  const haystack = new Map(visible.map((useCase) => [useCase.id, `${useCase.title} ${useCase.text} ${useCase.summary || ''} ${useCase.headline || ''} ${idsOf(useCase).join(' ')}`.toLowerCase()]));
  // An option counts what choosing it would yield with every other filter kept, so it skips its own.
  const test = (useCase, skip) =>
    Date.parse(useCase.createdAt) >= since &&
    (skip === 'q' || !search || haystack.get(useCase.id).includes(search)) &&
    (skip === 'model' || !state.model || idsOf(useCase).includes(state.model)) &&
    (skip === 'activity' || !state.activity || useCase.activity === state.activity) &&
    (skip === 'industry' || !state.industry || useCase.industry === state.industry) &&
    (skip === 'tone' || !state.tone || useCase.tone === state.tone) &&
    (skip === 'since' || !state.since || !store.sinceDate || useCase.firstSeen > store.sinceDate);
  const newest = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt);
  const items = visible.filter((useCase) => test(useCase)).sort(newest);
  const filtered = Boolean(state.q || state.model || state.activity || state.industry || state.tone || state.since);
  // A use case that a model found worth a look leads, a handful of them. The rest follow.
  const worth = items.filter((useCase) => REASONS[useCase.reason]).sort((a, b) => RANK[a.reason] - RANK[b.reason] || newest(a, b));
  const picks = filtered ? [] : worth.slice(0, PICKS);
  const rest = interleave([...items.filter((useCase) => !REASONS[useCase.reason]), ...(filtered ? worth : worth.slice(PICKS))]);
  const count = (skip, keyOf) => {
    const tally = new Map();
    for (const useCase of visible) {
      if (!test(useCase, skip)) continue;
      for (const key of keyOf(useCase)) if (key) tally.set(key, (tally.get(key) || 0) + 1);
    }
    return tally;
  };
  return { visible, items, filtered, picks, rest, count, any: (skip) => visible.filter((useCase) => test(useCase, skip)).length, arrivals: store.sinceDate ? visible.filter((useCase) => useCase.firstSeen > store.sinceDate).length : 0 };
}

const columns = () => (window.innerWidth > 1100 ? 3 : window.innerWidth > 760 ? 2 : 1);

// An entry of the list: the picture when the post brings one, the headline, the sentence under it, and three facts.
function entry(useCase, link) {
  const fromPost = listPicture(useCase);
  return `<article class="entry${fromPost ? ' with-image' : ''}" data-uc="${esc(useCase.id)}">${
    fromPost ? `<img src="${esc(fromPost.src)}" alt="" width="${fromPost.width || 640}" height="${fromPost.height || 640}" loading="lazy" decoding="async" />` : ''
  }<h3><button type="button" data-open="${esc(useCase.id)}">${esc(headlineOf(useCase))}</button></h3>${
    useCase.summary && useCase.headline ? `<p class="sum">${emphasize(useCase.summary, store.models, link)}</p>` : ''
  }<p class="meta">${toneOf(useCase)}<span>${esc(SOURCES[sourceOf(useCase)] || useCase.source)}</span><span>${shortAgo(useCase.createdAt)}</span></p></article>`;
}

// The lead: one large use case, with the rest of the few worth a look in a column beside it.
function lead(picks, link) {
  const [first, ...rest] = picks;
  const fromPost = listPicture(first);
  // A picture that sits in the post itself goes above the lead in full. The preview card of a linked page stays small beside it.
  const banner = fromPost && fromPost.via !== 'preview' ? fromPost : null;
  const small = fromPost && !banner ? fromPost : null;
  const facts = (useCase) => `<span class="meta">${toneOf(useCase)}<span>${esc(SOURCES[sourceOf(useCase)] || useCase.source)}</span><span>${shortAgo(useCase.createdAt)}</span></span>`;
  return `<div class="feature">
    <article class="feature-main${banner ? ' with-image' : small ? ' with-preview' : ''}" data-uc="${esc(first.id)}">${
      banner ? `<img class="banner" src="${esc(banner.src)}" alt="${esc(banner.alt || 'Picture from the post')}" width="${banner.width || 640}" height="${banner.height || 640}" fetchpriority="high" decoding="async" />` : ''
    }<div class="feature-text">
        <p class="why">${REASONS[first.reason]}</p>
        <h3><button type="button" data-open="${esc(first.id)}">${esc(headlineOf(first))}</button></h3>
        <p class="sum">${first.summary && first.headline ? emphasize(first.summary, store.models, link) : ''}</p>
        ${facts(first)}
      </div>${
      small ? `<img class="small" src="${esc(small.src)}" alt="${esc(small.alt || 'Preview image of a page the post links to')}" width="${small.width || 640}" height="${small.height || 640}" loading="eager" decoding="async" />` : ''
    }</article>
    <div class="feature-side">${rest
      .map(
        (useCase) => `<a class="feature-item" href="${link({ open: useCase.id })}"><span class="why">${REASONS[useCase.reason]}</span><b>${esc(headlineOf(useCase))}</b><span class="sum">${esc(trim(useCase.summary || '', 150))}</span>${facts(useCase)}</a>`
      )
      .join('')}</div>
  </div>`;
}

// Use cases worth a look for someone reading one: the same model counts most, then the same activity, then the same industry.
function relatedTo(useCase) {
  const mine = new Set(idsOf(useCase));
  return store.useCases.items
    .filter((other) => other.summary && other.id !== useCase.id && other.url !== useCase.url)
    .map((other) => {
      const same = idsOf(other).filter((id) => mine.has(id));
      const score = same.length * 3 + (other.activity && other.activity === useCase.activity ? 2 : 0) + (other.industry && other.industry === useCase.industry ? 1 : 0);
      const why = same.length ? `Also uses ${nameOf(same[0])}` : other.activity === useCase.activity ? `Also ${store.activities?.labelOf[other.activity] || ''}` : `Also in ${store.industries?.labelOf[other.industry] || ''}`;
      return { other, score, why };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.other.createdAt) - Date.parse(a.other.createdAt))
    .slice(0, 6);
}

// One use case at a time, as something to read: what it is, how it was run, how it went, the words of the post, and where to go next.
// A part is left out when the post says nothing for it. Nothing is filled in.
function caseSheet(useCase) {
  const detail = useCase.detail || {};
  const drawing = pictureOf(useCase);
  const fromPost = drawing?.from === 'post' ? drawing : null;
  const drawn = drawing && !fromPost ? drawing : null;
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const links = [
    toneOf(useCase),
    store.activities?.labelOf[useCase.activity] ? `<a href="${go({ activity: useCase.activity })}">${esc(store.activities.labelOf[useCase.activity])}</a>` : '',
    store.industries?.labelOf[useCase.industry] ? `<a href="${go({ industry: useCase.industry })}">${esc(store.industries.labelOf[useCase.industry])}</a>` : '',
    esc(SOURCES[sourceOf(useCase)] || useCase.source),
    shortAgo(useCase.createdAt),
  ].filter(Boolean);
  const quote = QUOTED.has(useCase.source) ? cleanQuote(useCase.text) : '';
  const excerpt = quote ? isExcerpt(useCase) : false;
  const row = (label, values) => (values?.length ? `<div><dt>${label}</dt><dd>${values.map(esc).join(', ')}</dd></div>` : '');
  const outcomes = [
    ['worked', 'Worked', 'good'],
    ['failed', 'Fell short', 'bad'],
    ['limits', 'Limits', 'warn'],
  ].filter(([key]) => detail[key]?.length);
  const related = relatedTo(useCase);
  const at = store.order.indexOf(useCase.id);
  return `<div class="sheet-bar">
      <div class="pager">
        <button type="button" class="icon-btn" data-step="-1" aria-label="Previous use case" ${at <= 0 ? 'disabled' : ''}>${ICON.left}</button>
        <button type="button" class="icon-btn" data-step="1" aria-label="Next use case" ${at < 0 || at >= store.order.length - 1 ? 'disabled' : ''}>${ICON.right}</button>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close">${ICON.close}</button>
    </div>
    <article class="case">
      ${REASONS[useCase.reason] ? `<p class="why">${REASONS[useCase.reason]}</p>` : ''}
      <h2 class="case-title">${esc(headlineOf(useCase))}</h2>
      <p class="case-meta">${links.join('<span class="gap"></span>')}</p>

      <section class="overview${drawn ? ' with-illustration' : ''}">
        ${useCase.summary && useCase.headline ? `<p class="lead">${emphasize(useCase.summary, store.models, go)}</p>` : ''}
        ${drawn ? `<figure class="illustration"><img src="${esc(drawn.src)}" alt="" width="112" height="112" loading="lazy" /><figcaption>Illustration drawn by AI${drawn.prompt ? ` <details><summary>Prompt</summary><p>${esc(drawn.prompt)}</p></details>` : ''}</figcaption></figure>` : ''}
      </section>
      ${
        fromPost
          ? `<figure class="from-post${fromPost.via === 'preview' ? ' preview' : ''}"><img src="${esc(fromPost.src)}" alt="${esc(fromPost.alt || 'Picture from the post')}" width="${fromPost.width || 640}" height="${fromPost.height || 640}" loading="lazy" /><figcaption><span>${fromPost.via === 'preview' ? 'Preview image of a page the post links to' : 'Picture from the post'}</span><a class="text-link" href="${esc(fromPost.page)}" target="_blank" rel="noopener">Where it sits ${ICON.out}</a></figcaption></figure>`
          : ''
      }

      ${
        ['models', 'tools', 'hardware', 'quantization'].some((key) => detail[key]?.length)
          ? `<section><h3 class="label">Setup</h3><dl class="setup">
              <div><dt>Models</dt><dd>${(detail.models || []).map((name) => { const id = store.modelOf?.(name); return id ? `<a href="${go({ model: id })}">${esc(name)}</a> <a class="text-link" href="${hubUrl('model', id)}" target="_blank" rel="noopener" aria-label="${esc(name)} on the Hugging Face Hub">${ICON.out}</a>` : esc(name); }).join(', ')}</dd></div>
              ${row('Tools', detail.tools)}${row('Hardware', detail.hardware)}${row('Quantization', detail.quantization)}
            </dl></section>`
          : ''
      }
      ${
        outcomes.length
          ? `<section><h3 class="label">Outcome</h3><ul class="outcomes">${outcomes.map(([key, label, color]) => `<li><span class="tone ${color}"><i></i>${label}</span><ul>${detail[key].map((value) => `<li>${esc(value)}</li>`).join('')}</ul></li>`).join('')}</ul></section>`
          : ''
      }
      ${
        quote
          ? `<section><h3 class="label">In their own words</h3><blockquote class="${quote.length > 420 ? 'clamped' : ''}">${esc(quote)}</blockquote>${
              quote.length > 420 ? '<button type="button" class="text-link more" data-more>Read the whole excerpt</button>' : ''
            }${excerpt ? '<p class="note">Only part of the post was collected. The whole of it is at the link below.</p>' : ''}</section>`
          : ''
      }
      <section class="sources">
        <a class="btn primary" href="${esc(useCase.url)}" target="_blank" rel="noopener">Read the post on ${esc(SOURCES[sourceOf(useCase)] || useCase.source)} ${ICON.out}</a>
        ${ids.map(([kind, id]) => `<a class="btn" href="${hubUrl(kind, id)}" target="_blank" rel="noopener">${esc(nameOf(id))} on the Hub ${ICON.out}</a>`).join('')}
      </section>
      ${
        related.length
          ? `<section><h3 class="label">Related use cases</h3><ul class="related">${related.map(({ other, why }) => `<li><a href="${go({ open: other.id })}"><span class="why">${esc(why)}</span><b>${esc(headlineOf(other))}</b><span class="meta">${toneOf(other)}<span>${esc(SOURCES[sourceOf(other)] || other.source)}</span></span></a></li>`).join('')}</ul></section>`
          : ''
      }
    </article>`;
}

const sheetIsOpen = () => sheet.classList.contains('open');

function showDetail(id, moveFocus) {
  if (!id) {
    if (sheetIsOpen()) {
      sheet.classList.remove('open');
      sheet.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('locked');
      if (moveFocus && opener && document.contains(opener)) opener.focus({ preventScroll: true });
    }
    shownId = null;
    return;
  }
  const useCase = store.useCases?.items.find((item) => item.id === id && item.summary !== null);
  if (!useCase) return;
  if (!sheetIsOpen()) opener = document.activeElement;
  sheet.innerHTML = caseSheet(useCase);
  sheet.scrollTop = 0;
  sheet.classList.add('open');
  sheet.removeAttribute('aria-hidden');
  document.body.classList.toggle('locked', window.matchMedia('(max-width: 900px)').matches);
  shownId = id;
  if (moveFocus) sheet.querySelector('[data-close]')?.focus({ preventScroll: true });
}

let shown = null;
let shownId = null;
let opener = null;
let filterIsOpen = false;
let laidOut = 0;

function renderList(state, view) {
  if (!store.useCases || !store.taxonomy) {
    app.innerHTML = '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
    return;
  }
  const link = (extra) => `#/?${query({ ...state, ...extra })}`;
  const { items, picks, rest, arrivals, filtered } = view;
  const when = PERIODS.find(([id]) => id === state.period)?.[2];
  const count = `${items.length} use case${items.length === 1 ? '' : 's'}`;
  const intro = state.since && store.sinceDate
    ? `<b>${count}</b> added since your last visit on ${dayLabel(store.sinceDate)}.`
    : filtered
    ? `<b>${count}</b> match the filters.`
    : `<b>${count}</b> from ${when}, found on Hacker News, Mastodon, dev.to, and GitHub, and shortened by a model from the post.`;
  // Ways in for someone with nothing in mind: the kinds of use, the models, and the industries that have the most use cases.
  const tally = new Map();
  for (const useCase of items) for (const key of [useCase.activity, useCase.industry, ...idsOf(useCase)]) if (key) tally.set(key, (tally.get(key) || 0) + 1);
  const top = (keys, labelOf, n) =>
    [...new Set(items.flatMap(keys).filter(Boolean))]
      .map((id) => [id, labelOf(id), tally.get(id) || 0])
      .sort((a, b) => b[2] - a[2] || a[1].localeCompare(b[1]))
      .slice(0, n);
  const browse = (title, name, rows) =>
    rows.length
      ? `<div class="browse-row"><h2>${title}</h2><p>${rows.map(([id, label, n]) => `<a href="${link({ [name]: id })}"${state[name] === id ? ' class="on"' : ''}>${esc(label)} <b>${n}</b></a>`).join('')}</p></div>`
      : '';
  store.order = [...picks, ...rest].map((useCase) => useCase.id);
  store.rest = rest;

  app.innerHTML = `<header class="hero">
    <h1>What people do with open AI models</h1>
    <p>${intro}</p>
    ${arrivals && !state.since ? `<p class="since"><b>${arrivals}</b> added since your last visit on ${dayLabel(store.sinceDate)}. <a href="${link({ since: '1', period: 'all' })}">Show them</a></p>` : ''}
  </header>
  <div class="chips"></div>
  <nav class="browse" aria-label="Browse">
    ${browse('What they did', 'activity', top((useCase) => useCase.activity, (id) => store.activities?.labelOf[id] || id, 6))}
    ${browse('Model', 'model', top(idsOf, nameOf, 6))}
    ${browse('Industry', 'industry', top((useCase) => useCase.industry, (id) => store.industries?.labelOf[id] || id, 5))}
  </nav>
  ${
    picks.length
      ? `<section class="section"><div class="section-head"><h2>Worth a look</h2><p>Chosen by a model: what worked, what surprised, and what went wrong.</p></div>${lead(picks, link)}</section>`
      : ''
  }
  ${
    rest.length
      ? `<section class="section"><div class="section-head"><h2>${filtered ? 'Results' : 'More use cases'}</h2><p>Newest first, one of each kind in turn.</p><button class="random" type="button" title="Open a use case from this list at random">Surprise me</button></div><div class="grid">${'<div class="col"></div>'.repeat(columns())}</div></section>`
      : ''
  }
  ${!items.length ? '<p class="empty">No use cases match. Try fewer filters or a longer period.</p>' : ''}
  ${picks.length && !rest.length ? '<p class="empty">That is all for now.</p>' : ''}`;

  laidOut = columns();
  const grid = document.querySelector('.grid');
  const template = document.createElement('template');
  template.innerHTML = rest.map((useCase) => entry(useCase, link)).join('');
  if (grid) place([...template.content.children], grid);
  document.querySelector('.random')?.addEventListener('click', () => {
    const picked = rest[Math.floor(Math.random() * rest.length)];
    if (picked) location.hash = link({ open: picked.id });
  });
  if (store.meta) {
    document.querySelector('#status').innerHTML = page.load
      ? `${page.label ? `<span class="flag">${esc(page.label)}</span>` : ''}<a href="${esc(page.home || './')}">Real use cases ↗</a>`
      : `<a href="https://github.com/deep-diver/open-pick" title="Source and config" aria-label="Source on GitHub">${ICON.branch}</a><span>Updated ${ago(store.meta.generatedAt)}</span>`;
    document.querySelector('#foot').innerHTML = `${
      page.note ||
      'Found once a day on Hacker News, Mastodon, dev.to, and GitHub. Only posts where someone applied a model to get something done are listed. The headline, the sentence, the result, the groups, and the setup and outcome are written by a model from the post and can be wrong. The words marked "In their own words" are the poster\'s own. Each use case links back to the original.'
    } <a href="https://github.com/deep-diver/open-pick">Source</a>`;
  }
}

// Each entry goes to the shortest column in turn, so that none of them waits for a taller neighbor.
function place(nodes, grid) {
  laidOut = grid.children.length;
  for (const node of nodes) {
    let shortest = grid.children[0];
    for (const column of grid.children) if (column.scrollHeight < shortest.scrollHeight) shortest = column;
    shortest.append(node);
  }
}

// When the window moves to another number of columns, the entries are dealt out again in their order.
function relayout() {
  const grid = document.querySelector('.grid');
  if (!grid || grid.children.length === columns()) return;
  const nodes = new Map([...grid.querySelectorAll('.entry')].map((node) => [node.dataset.uc, node]));
  grid.innerHTML = '<div class="col"></div>'.repeat(columns());
  place((store.rest || []).map((useCase) => nodes.get(useCase.id)).filter(Boolean), grid);
}

function renderFilters(state, view) {
  const link = (extra) => `#/?${query({ ...state, open: '', ...extra })}`;
  const opt = (name, id, label, count) => `<a class="opt${state[name] === id ? ' on' : ''}" href="${link({ [name]: id })}">${esc(label)}<b>${count}</b></a>`;
  const group = (title, name, rows, allLabel) =>
    `<section class="fgroup"><h3>${title}</h3><div class="opts">${opt(name, '', allLabel, view.any(name))}${rows.map(([id, label]) => opt(name, id, label, view.count(name, (useCase) => (name === 'model' ? idsOf(useCase) : [useCase[name]])).get(id) || 0)).join('')}</div></section>`;
  // Every option of a filter, with what it would leave. The key of an option is the model it names, or its own field.
  const keyOf = (name) => (name === 'model' ? idsOf : (useCase) => [useCase[name]]);
  const countOf = (name) => view.count(name, keyOf(name));
  // The options keep the order of their list, the models go by count, and the one chosen stays even when nothing matches it any more.
  const listed = (name, labelOf, order = []) =>
    [...new Set([...countOf(name).keys(), state[name]])]
      .filter((id) => id && labelOf(id))
      .sort((a, b) => (order.length ? order.indexOf(a) - order.indexOf(b) : (countOf(name).get(b) || 0) - (countOf(name).get(a) || 0)))
      .map((id) => [id, labelOf(id)])
      .slice(0, name === 'model' ? 14 : Infinity);
  const activityOrder = store.activities?.list.map((activity) => activity.id) || [];
  const industryOrder = store.industries?.list.map((industry) => industry.id) || [];
  filters.innerHTML = `<div class="filters-bar"><h2>Filter</h2><button type="button" class="text-link" data-reset>Reset all</button><button type="button" class="icon-btn" data-flip aria-label="Close the filters">${ICON.close}</button></div>
    <section class="fgroup"><h3>Period</h3><div class="seg">${[['24h', '24h'], ['7d', '7d'], ['30d', '30d'], ['all', 'All time']]
      .map(([id, label]) => `<a class="${state.period === id ? 'on' : ''}" href="${link({ period: id })}">${label}</a>`)
      .join('')}</div></section>
    ${group('Result', 'tone', TONES.filter(([id]) => view.count('tone', (u) => [u.tone]).get(id) || state.tone === id), 'Any result')}
    ${group('What they did', 'activity', listed('activity', (id) => store.activities?.labelOf[id], activityOrder), 'Everything')}
    ${group('Industry', 'industry', listed('industry', (id) => store.industries?.labelOf[id], industryOrder), 'Every industry')}
    ${group('Model', 'model', listed('model', nameOf), 'Every model')}
    ${store.sinceDate ? `<section class="fgroup"><h3>Added</h3><div class="opts">${opt('since', '1', `Since your last visit on ${dayLabel(store.sinceDate)}`, view.arrivals)}</div></section>` : ''}`;
}

function renderChrome(state, view) {
  const chips = [
    state.model && ['model', nameOf(state.model)],
    state.activity && ['activity', store.activities?.labelOf[state.activity] || state.activity],
    state.industry && ['industry', store.industries?.shortOf[state.industry] || state.industry],
    state.tone && ['tone', TONES.find(([id]) => id === state.tone)?.[1]],
    state.since && store.sinceDate && ['since', `since ${dayLabel(store.sinceDate)}`],
  ].filter(Boolean);
  document.querySelector('.chips').innerHTML = chips
    .map(([name, label]) => `<a class="chip" href="${go({ [name]: '' })}" title="Clear this filter">${esc(label)}${ICON.close}</a>`)
    .join('');
  filterButton.classList.toggle('on', chips.length > 0);
  filterButton.querySelector('b').textContent = chips.length ? chips.length : '';
}

function render() {
  const state = route();
  const key = JSON.stringify({ ...state, open: '' });
  if (!store.useCases || !store.taxonomy) {
    app.innerHTML = '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
    return;
  }
  const view = compute(state);
  if (key !== shown) {
    shown = key;
    renderList(state, view);
  }
  renderChrome(state, view);
  if (filterIsOpen) renderFilters(state, view);
  // A use case that was already open stays put when only a filter changed under it.
  if (state.open !== shownId) showDetail(state.open, Boolean(state.open));
}

function setFilters(open) {
  filterIsOpen = open;
  filters.classList.toggle('open', open);
  filterButton.setAttribute('aria-expanded', String(open));
  if (open) renderFilters(route(), compute(route()));
}

document.addEventListener('click', (event) => {
  const control = event.target.closest('[data-open], [data-close], [data-step], [data-more], [data-flip], [data-reset]');
  if (control) {
    if (control.hasAttribute('data-open')) location.hash = go({ open: control.dataset.open });
    if (control.hasAttribute('data-close')) location.hash = go({ open: '' });
    if (control.hasAttribute('data-step')) {
      const next = store.order[store.order.indexOf(route().open) + Number(control.dataset.step)];
      if (next) location.hash = go({ open: next });
    }
    if (control.hasAttribute('data-more')) {
      const quote = control.parentElement.querySelector('blockquote');
      quote.classList.toggle('clamped');
      control.textContent = quote.classList.contains('clamped') ? 'Read the whole excerpt' : 'Show less';
    }
    if (control.hasAttribute('data-flip')) setFilters(!filterIsOpen);
    if (control.hasAttribute('data-reset')) location.hash = '#/';
    return;
  }
  // A click anywhere else shuts the filters.
  if (filterIsOpen && !event.target.closest('#filters, #filter')) setFilters(false);
  // A whole entry opens its use case. A link or a button inside it does what it says instead.
  const card = event.target.closest('.entry, .feature-main');
  if (card && !event.target.closest('a, button')) location.hash = go({ open: card.dataset.uc });
});
filterButton.addEventListener('click', () => setFilters(!filterIsOpen));

let timer;
document.querySelector('#search').addEventListener('input', (event) => {
  clearTimeout(timer);
  const q = event.target.value.trim();
  timer = setTimeout(() => (location.hash = go({ q })), 220);
});
document.querySelector('#search').addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && event.target.value) {
    event.target.value = '';
    location.hash = go({ q: '' });
  }
});

window.addEventListener('keydown', (event) => {
  // A key is for whatever has the focus, so typing in a field never moves around the page.
  if (event.target.closest?.('input, textarea, select')) return;
  if (event.key === '/') {
    event.preventDefault();
    document.querySelector('#search').focus();
  } else if (event.key === 'Escape') {
    if (filterIsOpen) setFilters(false);
    else if (sheetIsOpen()) location.hash = go({ open: '' });
  } else if (sheetIsOpen() && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.target.closest?.('a.m, input')) {
    const next = store.order[store.order.indexOf(route().open) + (event.key === 'ArrowRight' ? 1 : -1)];
    if (next) location.hash = go({ open: next });
  }
});

let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(relayout, 150);
});

async function boot() {
  const optional = async (path) => {
    try {
      const res = await fetch(path);
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  };
  const [taxonomy, useCases, meta, pictures, industryConfig, activityConfig] = page.load
    ? await page.load()
    : await Promise.all([optional('config/tasks.json'), optional('data/use-cases.json'), optional('data/meta.json'), optional('data/pictures.json'), optional('config/industries.json'), optional('config/activities.json')]);
  if (taxonomy) {
    taxonomy.labelOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task.label]));
    taxonomy.groupOf = Object.fromEntries(taxonomy.tasks.map((task) => [task.id, task.group]));
  }
  const pick = (list, field) => Object.fromEntries((list || []).map((item) => [item.id, item[field]]));
  store.industries = industryConfig?.industries?.length ? { list: industryConfig.industries, labelOf: pick(industryConfig.industries, 'label'), shortOf: pick(industryConfig.industries, 'short') } : null;
  store.activities = activityConfig?.activities?.length ? { list: activityConfig.activities, labelOf: pick(activityConfig.activities, 'label') } : null;
  Object.assign(store, { taxonomy, useCases, meta });
  // The file names the pictures relative to the data folder; the page says where that folder is.
  store.pictures =
    pictures &&
    Object.fromEntries(Object.entries(pictures.items).map(([id, item]) => [id, { ...item, src: `${page.pictureBase || 'data/'}${item.file}`, model: pictures.model }]));
  store.models = useCases ? modelPattern(useCases.items) : null;
  store.modelOf = useCases ? idsByName(useCases.items) : null;
  const searchBox = document.querySelector('#search');
  const syncSearch = () => {
    const q = route().q;
    if (document.activeElement !== searchBox && searchBox.value !== q) searchBox.value = q;
  };
  window.addEventListener('hashchange', () => {
    syncSearch();
    render();
  });
  try {
    const since = lastVisit();
    store.sinceDate = since ? dayOf(since) : '';
  } catch {
    // Without storage for it, nothing can be said about the last visit.
  }
  syncSearch();
  render();
}

boot();
