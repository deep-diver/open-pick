const app = document.querySelector('#app');
const sheet = document.querySelector('#sheet');
const filters = document.querySelector('#filters');
const filterButton = document.querySelector('#filter');
const modelButton = document.querySelector('#model');
const modelPanel = document.querySelector('#models');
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
// A pitfall is worth a look because something went wrong in it, whichever way the person's own work went.
const REASONS = { unexpected: 'Unexpected use', result: 'Strong result', caution: 'Pitfall' };
const WHY = 'Why it is worth a look, as a model judged it from the post';
// Among the use cases worth a look, an unexpected one and a strong result come before what went wrong.
const RANK = { unexpected: 0, result: 1, caution: 2 };
// They fill one row.
const PICKS = 3;
const VISIT = 'open-pick.last-visit';
// The sources whose own words are kept with a use case.
const QUOTED = new Set(['hn-comment', 'mastodon', 'reddit', 'devto']);
// A page can bring its own data and label itself in the status bar; the sample-data page does both.
const page = window.OPEN_PICK || {};
const store = { useCases: null, taxonomy: null, meta: null, models: null, modelOf: null, pictures: null, industries: null, activities: null, sinceDate: '', order: [] };

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
// In a list the name is written short, without the organization in front of it. The whole id is one hover away and is written in the open use case.
function emphasize(text, pattern, link, short = false) {
  const MODEL = '\u0001';
  const marked = pattern ? text.replace(pattern, (name) => `${MODEL}${name}${MODEL}`) : text;
  return marked
    .split(new RegExp(`(${MODEL}[^${MODEL}]*${MODEL})`))
    .map((piece) => {
      if (piece[0] !== MODEL) return esc(piece);
      const name = piece.slice(1, -1);
      const id = store.modelOf?.(name);
      const shown = short && name.includes('/') ? name.slice(name.indexOf('/') + 1) : name;
      if (!id) return `<span class="m">${esc(shown)}</span>`;
      return `<a class="m" href="${link({ model: id })}" title="Every use case that names ${esc(id)}">${esc(shown)}</a>`;
    })
    .join('');
}

// The sources where a word after a hash mark is a tag and not part of a sentence.
const TAGGED = new Set(['mastodon', 'reddit']);

// The words of the post as something to read. The addresses go, and so do the tags of Mastodon and Reddit and the handles a post ends with.
// Then goes what those leave behind: the bracket an address sat in, an empty pair of brackets, a bracket left open, a space before a mark,
// and the colon or dash that led to an address at the end.
function cleanQuote(text, source) {
  const tagged = TAGGED.has(source);
  let out = String(text || '')
    .replace(/\((?:https?:\/\/|www\.)\S*\)/g, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/g, ' ');
  // Where a hash mark makes a tag, the whole tag goes. Elsewhere the mark is kept, as in a number sign.
  out = (tagged ? out.replace(/#\s?[\p{L}\p{N}_]+/gu, ' ') : out.replace(/(^|\s)# ([\w-]+)/g, '$1#$2')).replace(/\(\s*\)/g, ' ').replace(/\s+/g, ' ');
  // A bracket that is never closed goes, and so does one that was never opened. A smiley keeps its bracket.
  const open = [];
  const drop = new Set();
  for (let at = 0; at < out.length; at++) {
    if (out[at] === '(' || out[at] === '[') open.push(at);
    else if (out[at] === ')' || out[at] === ']') {
      if (open.length) open.pop();
      else if (!/[:;=8\-]/.test(out[at - 1] || '')) drop.add(at);
    }
  }
  for (const at of open) drop.add(at);
  out = out
    .split('')
    .filter((_, at) => !drop.has(at))
    .join('');
  out = out
    .replace(/\s+([,.;:!?)])/g, '$1')
    .replace(/^[\s,:;]+|[\s,:;\-—–]+$/g, '');
  return (tagged ? dropHandles(out) : out).trim();
}

// A post on Mastodon often ends, after its last sentence, with a handle or a bare address, which says nothing once the tags are gone.
// A few words there are taken for that only when each is one word with a hyphen, a dot, or an at sign in it.
function dropHandles(text) {
  const ends = [...text.matchAll(/[.!?。？！](?=\s|$)/g)];
  const end = ends.length ? ends[ends.length - 1].index + 1 : 0;
  const tail = text.slice(end).trim();
  const words = tail ? tail.split(' ') : [];
  if (!tail || words.length > 3 || !words.every((word) => /^@?[\w.-]+$/.test(word)) || !words.some((word) => /[-.@]/.test(word))) return text;
  return text.slice(0, end).trim();
}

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
const headlineOf = (useCase) => useCase.headline || useCase.summary || useCase.title || useCase.text || '';
// How it went for the person who posted, as a model read their words. It says nothing about whether the use case is worth a look.
const toneOf = (useCase) => {
  const [label, color] = TONES.find(([id]) => id === useCase.tone)?.slice(1) || [];
  return label ? `<span class="tone ${color}" title="How it went for the person who posted, as a model read their words"><i></i>${label}</span>` : '';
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

// The kinds of use that are only about having or trying a model. They come after the kinds in which a model was put to a purpose.
const LATE = new Set(['run', 'compare']);

// One of each kind of use in turn, newest first, so that a column never runs on with the same thing.
function interleave(items) {
  const kinds = new Map();
  for (const item of items) kinds.set(item.activity || 'other', [...(kinds.get(item.activity || 'other') || []), item]);
  const order = [...kinds].sort(([a], [b]) => LATE.has(a) - LATE.has(b));
  const out = [];
  for (let round = 0; out.length < items.length; round++) for (const [, list] of order) if (list[round]) out.push(list[round]);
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
  // A few that are worth a look fill the row under the title. The rest follow, and among them the other ones worth a look come first.
  const worth = items.filter((useCase) => REASONS[useCase.reason]).sort((a, b) => RANK[a.reason] - RANK[b.reason] || newest(a, b));
  const picks = filtered ? [] : worth.slice(0, PICKS);
  const rest = interleave([...worth.slice(picks.length), ...items.filter((useCase) => !REASONS[useCase.reason])]);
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

const shortActivity = (id) => store.activities?.shortOf?.[id] || store.activities?.labelOf?.[id] || '';

// A picture that shows the thing itself: one that sits in the post, in a README, or behind a link in it.
// The preview card of a linked page is left out of the list, since it is often made to sell the page rather than to show the use.
const informative = (useCase) => {
  const pic = pictureOf(useCase);
  return pic?.from === 'post' && pic.via !== 'preview' ? pic : null;
};

// A picture that a model drew only stands for the use case, and is marked as drawn.
const drawn = (useCase) => {
  const pic = pictureOf(useCase);
  return pic && pic.from !== 'post' ? pic : null;
};

// The picture of a use case, for a row of the list and for the top of its open view: one that shows the thing itself when the post brings it,
// and otherwise one that a model drew. Both fill one box, of the same size, shape, and place. Both are a button that shows the picture large.
// The button carries what the large view says: where the picture comes from, the prompt when one was drawn, where it sits, and its use case.
function thumb(useCase, titled = true) {
  const real = informative(useCase);
  const ai = real ? null : drawn(useCase);
  const pic = real || ai;
  if (!pic) return '';
  const facts = [
    `data-caption="${ai ? 'Illustration drawn by AI' : 'Picture from the post'}"`,
    real?.page ? `data-href="${esc(real.page)}" data-href-label="Where it sits"` : '',
    ai?.prompt ? `data-prompt="${esc(ai.prompt)}"` : '',
    titled ? `data-title="${esc(headlineOf(useCase))}" data-box-open="${esc(useCase.id)}"` : '',
  ].filter(Boolean).join(' ');
  return `<button type="button" class="thumb${ai ? ' ai' : ''}" data-zoom ${facts} title="Show large" aria-label="Show the picture large"><img src="${esc(pic.src)}" alt="${real ? esc(real.alt || 'Picture from the post') : ''}" width="${pic.width || 640}" height="${pic.height || 640}" loading="lazy" decoding="async" />${
    ai ? '<span class="mark">AI</span>' : ''
  }</button>`;
}

// Any other picture in the open use case is a button as well, with what the large view says.
const zoomable = (pic, caption, extra = '') =>
  `<button type="button" class="zoom" data-zoom data-caption="${esc(caption)}" ${extra} title="Show large" aria-label="Show the picture large"><img src="${esc(pic.src)}" alt="" width="${pic.width || 640}" height="${pic.height || 640}" loading="lazy" decoding="async" /></button>`;

function entry(useCase, link, pick = false, fresh = false) {
  return `<article class="entry${pick ? ' pick' : ''}" data-uc="${esc(useCase.id)}">
    <h3><button type="button" data-open="${esc(useCase.id)}">${esc(headlineOf(useCase))}</button></h3>
    ${useCase.summary && useCase.headline ? `<p class="sum">${emphasize(useCase.summary, store.models, link, true)}</p>` : ''}
    <p class="meta">${pick && REASONS[useCase.reason] ? `<span class="why" title="${WHY}">${REASONS[useCase.reason]}</span>` : ''}${toneOf(useCase)}<span class="src">${esc(SOURCES[sourceOf(useCase)] || useCase.source)}</span><span>${shortAgo(useCase.createdAt)}</span>${
      fresh ? '<span class="new">New</span>' : ''
    }</p>
    <span class="side">${thumb(useCase)}</span>
  </article>`;
}

// Use cases worth a look for someone reading one: the same model counts most, then the same activity, then the same industry.
function relatedTo(useCase) {
  const mine = new Set(idsOf(useCase));
  return store.useCases.items
    .filter((other) => other.summary && other.id !== useCase.id && other.url !== useCase.url)
    .map((other) => {
      const same = idsOf(other).filter((id) => mine.has(id));
      const score = same.length * 3 + (other.activity && other.activity === useCase.activity ? 2 : 0) + (other.industry && other.industry === useCase.industry ? 1 : 0);
      const why = same.length ? `Also uses ${nameOf(same[0])}` : other.activity === useCase.activity ? `Also ${shortActivity(other.activity)}` : `Also in ${store.industries?.labelOf[other.industry] || ''}`;
      return { other, score, why };
    })
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || Date.parse(b.other.createdAt) - Date.parse(a.other.createdAt))
    .slice(0, 6);
}

// One use case at a time, as something to read, in the order a reader asks for it: what was done, with its picture beside the headline,
// what came of it, how it was done, where to read it, and what to read next. The post is linked once, under the sentence; the row further down
// leads to the models on the Hub. The rest is kept for the end: the words of the post, the preview card of a linked page, and the groups
// the use case was filed under. A part is left out when the post says nothing for it. Nothing is filled in.
function caseSheet(useCase) {
  const detail = useCase.detail || {};
  const picture = pictureOf(useCase);
  const fromPost = picture?.from === 'post' ? picture : null;
  // The preview card of a linked page is not the picture of the use case, so it is kept for the end.
  const preview = fromPost && fromPost.via === 'preview' ? fromPost : null;
  const source = SOURCES[sourceOf(useCase)] || useCase.source;
  const ids = [...useCase.models.map((id) => ['model', id]), ...useCase.datasets.map((id) => ['dataset', id])];
  const filed = [
    store.activities?.labelOf[useCase.activity] ? `<a href="${go({ activity: useCase.activity })}">${esc(store.activities.labelOf[useCase.activity])}</a>` : '',
    store.industries?.labelOf[useCase.industry] ? `<a href="${go({ industry: useCase.industry })}">${esc(store.industries.labelOf[useCase.industry])}</a>` : '',
  ].filter(Boolean);
  const quote = QUOTED.has(useCase.source) ? cleanQuote(useCase.text, useCase.source) : '';
  const excerpt = quote ? isExcerpt(useCase) : false;
  // What the post names for the setup is a row of tags, one for each.
  const row = (label, values) => (values?.length ? `<div><dt>${label}</dt><dd class="tags">${values.map((value) => `<span class="tag">${esc(value)}</span>`).join('')}</dd></div>` : '');
  const outcomes = [
    ['worked', 'Worked', 'good'],
    ['failed', 'Fell short', 'bad'],
    ['limits', 'Limits', 'warn'],
  ].filter(([key]) => detail[key]?.length);
  // The related use cases go in groups by what ties them to this one, and the tie is written once over its group.
  const groups = new Map();
  for (const { other, why } of relatedTo(useCase)) groups.set(why, [...(groups.get(why) || []), other]);
  const at = store.order.indexOf(useCase.id);
  const neighbour = (step) => store.useCases.items.find((item) => item.id === store.order[at + step] && item.summary !== null) || null;
  const before = at > 0 ? neighbour(-1) : null;
  const after = at >= 0 && at < store.order.length - 1 ? neighbour(1) : null;
  return `<div class="sheet-bar">
      <div class="pager">
        <button type="button" class="icon-btn" data-step="-1" aria-label="Previous use case" ${before ? '' : 'disabled'}>${ICON.left}</button>
        <button type="button" class="icon-btn" data-step="1" aria-label="Next use case" ${after ? '' : 'disabled'}>${ICON.right}</button>
      </div>
      <button type="button" class="icon-btn" data-close aria-label="Close">${ICON.close}</button>
    </div>
    <article class="case">
      ${REASONS[useCase.reason] ? `<p class="why" title="${WHY}">${REASONS[useCase.reason]}</p>` : ''}
      <div class="case-head">
        <div>
          <h2 class="case-title">${esc(headlineOf(useCase))}</h2>
          <p class="case-meta">${toneOf(useCase)}<span>${esc(source)}</span><span>${shortAgo(useCase.createdAt)}</span></p>
        </div>
        ${thumb(useCase, false)}
      </div>

      <section class="overview">
        ${useCase.summary && useCase.headline ? `<p class="lead">${emphasize(useCase.summary, store.models, go)}</p>` : ''}
        <p class="to-post"><a class="btn primary" href="${esc(useCase.url)}" target="_blank" rel="noopener">Read the post on ${esc(source)} ${ICON.out}</a></p>
      </section>
      ${
        outcomes.length
          ? `<section><h3 class="label">Outcome</h3><ul class="outcomes">${outcomes.map(([key, label, color]) => `<li><span class="tone ${color}"><i></i>${label}</span><ul>${detail[key].map((value) => `<li>${esc(value)}</li>`).join('')}</ul></li>`).join('')}</ul></section>`
          : ''
      }
      ${
        ['models', 'tools', 'hardware', 'quantization'].some((key) => detail[key]?.length)
          ? `<section><h3 class="label">Setup</h3><dl class="setup">
              <div><dt>Models</dt><dd class="tags">${(detail.models || []).map((name) => { const id = store.modelOf?.(name); return id ? `<span class="tag"><a href="${go({ model: id })}" title="Every use case that names ${esc(id)}">${esc(name)}</a><a class="text-link" href="${hubUrl('model', id)}" target="_blank" rel="noopener" aria-label="${esc(name)} on the Hugging Face Hub">${ICON.out}</a></span>` : `<span class="tag">${esc(name)}</span>`; }).join('')}</dd></div>
              ${row('Tools', detail.tools)}${row('Hardware', detail.hardware)}${row('Quantization', detail.quantization)}
            </dl></section>`
          : ''
      }
      ${ids.length ? `<section class="sources">${ids.map(([kind, id]) => `<a class="btn" href="${hubUrl(kind, id)}" target="_blank" rel="noopener">${esc(nameOf(id))} on the Hub ${ICON.out}</a>`).join('')}</section>` : ''}
      ${
        before || after
          ? `<nav class="step" aria-label="The use cases before and after this one">${
              before ? `<a href="${go({ open: before.id })}"><span>Previous</span><b>${esc(headlineOf(before))}</b></a>` : '<i></i>'
            }${after ? `<a class="next" href="${go({ open: after.id })}"><span>Next</span><b>${esc(headlineOf(after))}</b></a>` : '<i></i>'}</nav>`
          : ''
      }
      ${
        groups.size
          ? `<section><h3 class="label">Related use cases</h3><ul class="related">${[...groups].map(([why, others]) => `<li class="tie">${esc(why)}</li>${others.map((other) => `<li><a href="${go({ open: other.id })}"><b>${esc(headlineOf(other))}</b><span class="meta">${toneOf(other)}<span>${esc(SOURCES[sourceOf(other)] || other.source)}</span></span></a></li>`).join('')}`).join('')}</ul></section>`
          : ''
      }
      <div class="extra">
        ${
          quote
            ? `<section><h3 class="label">In their own words</h3><blockquote class="${quote.length > 280 ? 'clamped' : ''}">${esc(quote)}</blockquote>${
                quote.length > 280 ? '<button type="button" class="text-link more" data-more>Read the whole excerpt</button>' : ''
              }${excerpt ? '<p class="note">Only part of the post was collected. The whole of it is at the link to the post.</p>' : ''}</section>`
            : ''
        }
        ${
          preview
            ? `<div class="aside-pictures"><figure class="illustration">${zoomable(preview, 'Preview image of a page the post links to', `data-href="${esc(preview.page)}" data-href-label="The page"`)}<figcaption><a href="${esc(preview.page)}" target="_blank" rel="noopener">Preview image of a page the post links to</a></figcaption></figure></div>`
            : ''
        }
        ${filed.length ? `<p class="filed">Filed under ${filed.join(' ')}</p>` : ''}
      </div>
    </article>`;
}

const sheetIsOpen = () => sheet.classList.contains('open');
const box = document.querySelector('#lightbox');
const pictureIsOpen = () => box.classList.contains('open');
let pictureOpener = null;

// A picture shown large over everything, with where it comes from, the prompt when a model drew it, where it sits, and a way on to its use case.
function showPicture(button) {
  const img = button.querySelector('img');
  pictureOpener = document.activeElement;
  box.innerHTML = `<div class="lightbox-bar"><span>${esc(button.dataset.caption)}</span><button type="button" class="icon-btn" data-shut-box aria-label="Close">${ICON.close}</button></div>
    <div class="lightbox-stage"><figure><img src="${esc(img.currentSrc || img.src)}" alt="${esc(img.alt)}" /></figure>
    <div class="lightbox-caption">${
      button.dataset.title ? `<b>${esc(button.dataset.title)}</b>` : ''
    }<p>${
      button.dataset.boxOpen ? `<button type="button" class="text-link" data-box-open="${esc(button.dataset.boxOpen)}">Open this use case</button>` : ''
    }${
      button.dataset.href ? `<a class="text-link" href="${esc(button.dataset.href)}" target="_blank" rel="noopener">${esc(button.dataset.hrefLabel || 'Where it sits')} ${ICON.out}</a>` : ''
    }${
      button.dataset.prompt ? `<details><summary>The prompt it was drawn from</summary><span>${esc(button.dataset.prompt)}</span></details>` : ''
    }</p></div></div>`;
  box.classList.add('open');
  box.removeAttribute('aria-hidden');
  document.body.classList.add('locked');
  box.querySelector('[data-shut-box]').focus({ preventScroll: true });
}

function shutPicture() {
  if (!pictureIsOpen()) return;
  box.classList.remove('open');
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = '';
  // On a phone the page stays locked under an open use case.
  document.body.classList.toggle('locked', sheetIsOpen() && window.matchMedia('(max-width: 900px)').matches);
  if (pictureOpener && document.contains(pictureOpener)) pictureOpener.focus({ preventScroll: true });
}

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
let modelsIsOpen = false;

function renderList(state, view) {
  if (!store.useCases || !store.taxonomy) {
    app.innerHTML = '<p class="empty">The first daily run has not finished yet. Come back shortly.</p>';
    return;
  }
  // No link in the list carries the use case that is open, so that choosing a chip or a model there never opens one.
  const link = (extra) => `#/?${query({ ...state, open: '', ...extra })}`;
  const { items, picks, rest, arrivals, filtered } = view;
  const when = PERIODS.find(([id]) => id === state.period)?.[2];
  const count = `${items.length} use case${items.length === 1 ? '' : 's'}`;
  // On a phone the sentence stops after the number, so that the first use case comes into view at once.
  const intro = state.since && store.sinceDate
    ? `<b>${count}</b> added since your last visit on ${dayLabel(store.sinceDate)}.`
    : filtered
    ? `<b>${count}</b> match the filters.`
    : `<b>${count}</b> from ${when}<span class="found">, found on Hacker News, Mastodon, dev.to, and GitHub</span><span class="found">, shortened by a model from the post</span><span class="brief">, shortened by a model.</span>`;
  // A way in for someone with nothing in mind: the kinds of use in the period, each with what choosing it would leave, the largest first.
  // Eight fit in one row on a wide screen. The one that is on stays in the row, at its front, so that it can be turned off.
  // Models and industries are chosen in the Filter panel.
  const kinds = view.count('activity', (useCase) => [useCase.activity]);
  const ranked = [...kinds].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const chosen = state.activity ? [[state.activity, kinds.get(state.activity) || 0]] : [];
  const browse = [...chosen, ...ranked.filter(([id]) => id !== state.activity)]
    .slice(0, 8)
    .map(([id, n]) => {
      const on = state.activity === id;
      // A chip that is on turns its filter off again.
      return `<a href="${link({ activity: on ? '' : id })}"${on ? ' class="on" aria-pressed="true"' : ''}>${esc(shortActivity(id))} <b>${n}</b></a>`;
    })
    .join('');
  // The heading over the feed names what was chosen under a filter, and the period otherwise.
  const names = [
    state.activity && store.activities?.labelOf[state.activity],
    state.industry && store.industries?.labelOf[state.industry],
    state.model && nameOf(state.model),
    state.tone && TONES.find(([id]) => id === state.tone)?.[1],
  ].filter(Boolean);
  const heading = filtered ? names.join(' and ') || 'Results' : when ? when[0].toUpperCase() + when.slice(1) : 'All time';
  // A use case added since the last visit is marked as new, unless the list shows only those.
  const fresh = store.sinceDate && !state.since ? new Set(items.filter((useCase) => useCase.firstSeen > store.sinceDate).map((useCase) => useCase.id)) : new Set();
  store.order = [...picks, ...rest].map((useCase) => useCase.id);

  app.innerHTML = `<header class="hero">
    <h1>What people do with open AI models</h1>
    <p>${intro}</p>
    ${arrivals && !state.since ? `<p class="since"><b>${arrivals}</b> added since your last visit on ${dayLabel(store.sinceDate)}. <a href="${link({ since: '1', period: 'all' })}">Show them</a></p>` : ''}
  </header>
  <div class="chips"></div>
  ${browse ? `<nav class="browse" aria-label="What they did">${browse}</nav>` : ''}
  <div class="feed-head"><h2>${picks.length ? 'Worth a look' : heading}</h2>${picks.length ? '<p>Chosen by a model. The tag says why.</p>' : ''}<button class="random" type="button" title="Open a use case at random">Surprise me</button></div>
  <div class="feed">${picks.map((useCase) => entry(useCase, link, true, fresh.has(useCase.id))).join('')}</div>
  ${rest.length ? `<div class="feed rest">${rest.map((useCase) => entry(useCase, link, false, fresh.has(useCase.id))).join('')}</div>` : ''}
  ${!items.length ? '<p class="empty">No use cases match. Try fewer filters or a longer period.</p>' : ''}
  ${picks.length && !rest.length ? '<p class="empty">That is all for now.</p>' : ''}`;

  fadeRows();
  if (modelsIsOpen) renderModels(state, view);
  document.querySelector('.random')?.addEventListener('click', () => {
    const list = [...picks, ...rest];
    const picked = list[Math.floor(Math.random() * list.length)];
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
    ${group('Model', 'model', listed('model', nameOf), 'Every model')}
    ${group('Result', 'tone', TONES.filter(([id]) => view.count('tone', (u) => [u.tone]).get(id) || state.tone === id), 'Any result')}
    ${group('What they did', 'activity', listed('activity', (id) => store.activities?.labelOf[id], activityOrder), 'Everything')}
    ${group('Industry', 'industry', listed('industry', (id) => store.industries?.labelOf[id], industryOrder), 'Every industry')}
    ${store.sinceDate ? `<section class="fgroup"><h3>Added</h3><div class="opts">${opt('since', '1', `Since your last visit on ${dayLabel(store.sinceDate)}`, view.arrivals)}</div></section>` : ''}`;
}

// The row of chips runs past the edge of the screen on a narrow one, and fades out there.
function fadeRows() {
  for (const row of document.querySelectorAll('.browse')) row.classList.toggle('scrolls', row.scrollWidth > row.clientWidth + 1);
}

// The models of the period under a button of their own in the header, for someone who comes for one model.
// It is one click away there, where the Filter panel is a click and a look away.
function renderModels(state, view) {
  const link = (extra) => `#/?${query({ ...route(), open: '', ...extra })}`;
  const counts = view.count('model', idsOf);
  const rows = [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 14)
    .map(([id, n]) => `<a class="opt${state.model === id ? ' on' : ''}" href="${link({ model: id })}">${esc(nameOf(id))}<b>${n}</b></a>`)
    .join('');
  modelPanel.innerHTML = `<div class="models-bar"><h2>Model</h2><button type="button" class="text-link" data-unmodel${state.model ? '' : ' hidden'}>Every model</button><button type="button" class="icon-btn" data-shut aria-label="Close the models">${ICON.close}</button></div><div class="opts one">${
    state.model && !counts.get(state.model) ? `<a class="opt on" href="${link({ model: '' })}">${esc(nameOf(state.model))}<b>0</b></a>` : ''
  }${rows}</div>${!rows.length ? '<p class="empty">No model is named in this period.</p>' : ''}`;
}

function setModels(open) {
  modelsIsOpen = open;
  modelPanel.classList.toggle('open', open);
  modelButton.setAttribute('aria-expanded', String(open));
  modelButton.classList.toggle('on', open);
  if (open) {
    if (filterIsOpen) setFilters(false);
    renderModels(route(), compute(route()));
  }
}

function renderChrome(state, view) {
  // The kind of use is not repeated here, since its chip above the list is already on and turns it off.
  const chips = [
    state.model && ['model', nameOf(state.model)],
    state.industry && ['industry', store.industries?.shortOf[state.industry] || state.industry],
    state.tone && ['tone', TONES.find(([id]) => id === state.tone)?.[1]],
    state.since && store.sinceDate && ['since', `since ${dayLabel(store.sinceDate)}`],
  ].filter(Boolean);
  const on = chips.length + (state.activity ? 1 : 0);
  document.querySelector('.chips').innerHTML = chips
    .map(([name, label]) => `<a class="chip" href="${go({ [name]: '' })}" title="Clear this filter">${esc(label)}${ICON.close}</a>`)
    .join('');
  filterButton.classList.toggle('on', on > 0);
  filterButton.querySelector('b').textContent = on ? on : '';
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
  if (open && modelsIsOpen) setModels(false);
  filters.classList.toggle('open', open);
  filterButton.setAttribute('aria-expanded', String(open));
  if (open) renderFilters(route(), compute(route()));
}

document.addEventListener('click', (event) => {
  // Over a picture shown large, the page under it takes no click. A click on the dark around the picture or on its close button shuts it,
  // and its way on opens the use case.
  if (pictureIsOpen()) {
    if (event.target === box || event.target.closest('[data-shut-box]')) shutPicture();
    else if (event.target.closest('[data-box-open]')) {
      const id = event.target.closest('[data-box-open]').dataset.boxOpen;
      shutPicture();
      location.hash = go({ open: id });
    }
    return;
  }
  // A click outside the open use case shuts it. A click on another row opens that one instead, and a click in the header
  // or on a chip does what it says as well, since each of them gives the page an address with no use case in it.
  if (sheetIsOpen() && !event.target.closest('#sheet') && !event.target.closest('.entry')) location.hash = go({ open: '' });
  // A picture is shown large, and the click goes no further, so that the row it sits in stays shut.
  const zoom = event.target.closest('[data-zoom]');
  if (zoom) {
    showPicture(zoom);
    return;
  }
  const control = event.target.closest('[data-open], [data-close], [data-step], [data-more], [data-flip], [data-reset], [data-unmodel], [data-shut]');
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
    if (control.hasAttribute('data-unmodel')) location.hash = go({ model: '' });
    if (control.hasAttribute('data-shut')) setModels(false);
    return;
  }
  // A model chosen from its list shuts that list.
  if (event.target.closest('#models a')) setModels(false);
  // A click anywhere else shuts the panels.
  if (filterIsOpen && !event.target.closest('#filters, #filter')) setFilters(false);
  if (modelsIsOpen && !event.target.closest('#models, #model')) setModels(false);
  // A whole entry opens its use case. A link or a button inside it does what it says instead.
  const card = event.target.closest('.entry');
  if (card && !event.target.closest('a, button')) location.hash = go({ open: card.dataset.uc });
});
filterButton.addEventListener('click', () => setFilters(!filterIsOpen));
modelButton?.addEventListener('click', () => setModels(!modelsIsOpen));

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
  if (event.key === '/' && !pictureIsOpen()) {
    event.preventDefault();
    document.querySelector('#search').focus();
  } else if (event.key === 'Escape') {
    if (pictureIsOpen()) shutPicture();
    else if (filterIsOpen) setFilters(false);
    else if (modelsIsOpen) setModels(false);
    else if (sheetIsOpen()) location.hash = go({ open: '' });
  } else if (sheetIsOpen() && !pictureIsOpen() && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') && !event.target.closest?.('a.m, input')) {
    const next = store.order[store.order.indexOf(route().open) + (event.key === 'ArrowRight' ? 1 : -1)];
    if (next) location.hash = go({ open: next });
  }
});

window.addEventListener('resize', fadeRows);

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
  store.activities = activityConfig?.activities?.length ? { list: activityConfig.activities, labelOf: pick(activityConfig.activities, 'label'), shortOf: pick(activityConfig.activities, 'short') } : null;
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
