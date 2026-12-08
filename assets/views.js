import { compact, esc, paramsShort, query, shortAgo } from './core.js';
import { hubLink, licenseCell, loadResults } from './hub.js';

export function finderView(params, store, onMount) {
  const { taxonomy, playbooks } = store;
  if (!taxonomy) return '<p class="empty">Loading…</p>';
  const need = ['models', 'datasets', 'both'].includes(params.need) ? params.need : 'models';
  const task = taxonomy.taskOf[params.task] ? params.task : 'text-generation';
  const lang = params.lang || '';
  const hw = taxonomy.hardware.some((h) => h.id === params.hw) ? params.hw : 'any';
  const lic = ['commercial', 'permissive'].includes(params.lic) ? params.lic : 'any';
  const sort = params.sort || 'best';
  const all = params.all === '1';
  const go = (extra) => (location.hash = `#/finder?${query({ need, task, lang, hw, lic, sort, all: all ? '1' : '', ...extra })}`);
  const select = (name, label, options, value) =>
    `<label class="ctl"><span>${label}</span><select name="${name}">${options.replace(`value="${value}"`, `value="${value}" selected`)}</select></label>`;
  const groups = taxonomy.groups
    .map(
      (g) =>
        `<optgroup label="${esc(g.label)}">${taxonomy.tasks.filter((t) => t.group === g.id).map((t) => `<option value="${t.id}">${esc(t.label)}</option>`).join('')}</optgroup>`
    )
    .join('');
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
  return `
  <section class="page-head">
    <div><h1>Finder</h1><p>Ranks live Hugging Face Hub results for one situation. Downloads, likes, and collected use-case mentions decide the order.</p></div>
  </section>
  ${matches.map((p) => `<p class="note">A playbook covers this: <a href="#/playbooks/${esc(p.id)}">${esc(p.title)}</a>${p.status !== 'published' ? ' (draft)' : ''}</p>`).join('')}
  <div class="finder">
    <form class="controls" id="finder-form">
      <div class="ctl"><span>Need</span><div class="segbtn">${['models', 'datasets', 'both']
        .map((n) => `<button type="button" data-need="${n}" class="${n === need ? 'on' : ''}">${n === 'both' ? 'Both' : n[0].toUpperCase() + n.slice(1)}</button>`)
        .join('')}</div></div>
      ${select('task', 'Task', groups, task)}
      ${taxonomy.taskOf[task].langs ? select('lang', 'Language', `<option value="">Any language</option>${taxonomy.languages.map((l) => `<option value="${l.id}">${esc(l.label)}</option>`).join('')}`, lang) : ''}
      ${need !== 'datasets' ? select('hw', 'Runs on', taxonomy.hardware.map((h) => `<option value="${h.id}">${esc(h.label)}</option>`).join(''), hw) : ''}
      ${select('lic', 'License', '<option value="any">Any license</option><option value="commercial">Commercial use allowed</option><option value="permissive">Permissive only</option>', lic)}
      ${select('sort', 'Rank by', '<option value="best">Best match</option><option value="downloads">Most downloaded</option><option value="likes">Most liked</option><option value="trending">Trending</option><option value="mentions">Most use-case mentions</option><option value="smallest">Smallest first</option><option value="newest">Newest first</option>', sort)}
    </form>
    <div id="finder-results"><p class="empty">Loading live results from the Hub…</p></div>
  </div>`;
}

export function playbooksView(store) {
  const items = store.playbooks?.items || [];
  return `
  <section class="page-head">
    <div><h1>Playbooks</h1><p>Short, opinionated guides for one situation at a time. Each pick shows live Hub numbers and lists new releases that might challenge it.</p></div>
    <p class="statline"><b>${items.length}</b> playbook${items.length === 1 ? '' : 's'}</p>
  </section>
  <table class="tbl">
    <thead><tr><th>Playbook</th><th>Area</th><th>Situation</th><th class="num">Picks</th><th class="num hide-md">New challengers</th><th class="num">Updated</th></tr></thead>
    <tbody>${items
      .map(
        (p) => `<tr><td class="id"><a href="#/playbooks/${esc(p.id)}">${esc(p.title)}</a>${p.status !== 'published' ? ' <span class="flag">Draft</span>' : ''}</td><td class="mute">${esc(store.taxonomy.labelOf[p.task] || p.task || '—')}</td><td class="what mute">${esc(p.situation || '')}</td><td class="num">${p.picks?.length || 0}</td><td class="num hide-md">${p.challengers?.length || '·'}</td><td class="num mute">${p.updated ? shortAgo(p.updated) : '·'}</td></tr>`
      )
      .join('')}</tbody>
  </table>
  ${items.length ? '' : '<p class="empty">No playbooks yet.</p>'}
  <p class="note">To add one, copy <span class="mono">playbooks/_template.json</span> in the repository and open a pull request. Files marked draft show a warning until they are reviewed.</p>`;
}

export function playbookView(id, store) {
  const { taxonomy, playbooks } = store;
  const playbook = (playbooks?.items || []).find((p) => p.id === id);
  if (!playbook) return `<section class="page-head"><div><h1>Playbook not found</h1></div></section><p class="empty"><a href="#/playbooks">Back to playbooks</a></p>`;
  const draft = playbook.status !== 'published';
  const hardware = taxonomy.hardware.find((h) => h.id === playbook.hardware)?.label;
  const language = (playbook.languages || []).map((code) => taxonomy.languages.find((l) => l.id === code)?.label || code).join(', ');
  const facts = [
    ['Area', taxonomy.labelOf[playbook.task] || playbook.task],
    language && ['Language', language],
    hardware && ['Runs on', hardware],
    ['Updated', playbook.updated || 'unknown'],
  ].filter(Boolean);
  const challengers = playbook.challengers || [];
  return `
  <section class="page-head">
    <div>
      <p class="back"><a href="#/playbooks">← All playbooks</a></p>
      <div class="title-row"><h1>${esc(playbook.title)}</h1>${draft ? '<span class="flag">Draft, not reviewed</span>' : ''}</div>
      <p>${esc(playbook.situation)}</p>
      <div class="facts">${facts.map(([name, value]) => `<span><b>${esc(name)}</b> ${esc(value)}</span>`).join('')}</div>
      <a class="btn" href="#/finder?${query({ task: playbook.task, lang: playbook.languages?.[0], hw: playbook.hardware })}">Compare every option in the finder →</a>
    </div>
  </section>
  <div class="sec-head"><h2>Picks <span>${playbook.picks?.length || 0}</span></h2></div>
  <table class="tbl">
    <thead><tr><th>Repo</th><th>Role</th><th class="hide-md">Why this pick</th><th>Size</th><th>License</th><th class="num">DL / 30d</th><th class="num hide-md">Likes</th><th class="num">Updated</th></tr></thead>
    <tbody>${(playbook.picks || [])
      .map(
        (pick, index) => `<tr><td class="id">${hubLink(pick.kind, pick.id)}</td><td class="role">${esc(pick.role || `option ${index + 1}`)}</td><td class="what mute hide-md">${esc(pick.why || '')}</td><td class="mono mute">${pick.params ? paramsShort(pick.params) : '—'}</td>${licenseCell(
          pick.license
        )}<td class="num">${compact(pick.downloads)}</td><td class="num mute hide-md">${compact(pick.likes)}</td><td class="num mute">${pick.found === false ? '<span class="down">not found</span>' : shortAgo(pick.lastModified)}</td></tr>`
      )
      .join('')}</tbody>
  </table>
  ${
    challengers.length
      ? `<div class="sec-head" style="margin-top:40px"><h2>New releases worth comparing <span>${challengers.length}</span></h2></div><table class="tbl"><thead><tr><th>Release</th><th>Area</th><th class="num">Age</th></tr></thead><tbody>${challengers
          .map((c) => `<tr><td class="id">${hubLink('model', c.id)}</td><td class="mute">${esc(taxonomy.labelOf[c.task] || c.task || '—')}</td><td class="num mute">${shortAgo(c.createdAt)}</td></tr>`)
          .join('')}</tbody></table>`
      : ''
  }
  ${playbook.notes?.length ? `<div class="sec-head" style="margin-top:40px"><h2>Notes</h2></div><ul class="notes">${playbook.notes.map((note) => `<li>${esc(note)}</li>`).join('')}</ul>` : ''}
  ${
    playbook.snippet
      ? `<div class="sec-head" style="margin-top:40px"><h2>Start here</h2></div><pre><code>${esc(playbook.snippet)}</code></pre>`
      : ''
  }`;
}
