// Atlas reads the BUNDLE, never the files: it shows exactly what the index
// holds. When the index is stale the page is stale too, and says so in red.
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const enc = encodeURIComponent;
const SLOT = String.fromCharCode(1);
let B = null, S = null, TAGS = [], SUITS = new Map();

/* ---------------------------------------------------------------- markdown */
const byName = name => B.entries.find(e => e.title.toLowerCase() === name.toLowerCase() ||
  e.provenance.path.replace(/^.*\//, '').replace(/\.md$/, '').toLowerCase() === name.toLowerCase());

function inline(t) {
  const spans = []; // code spans first: `**` inside backticks is literal
  return esc(t).replace(/`([^`]+)`/g, (_, c) => `${SLOT}${spans.push(c) - 1}${SLOT}`)
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, tgt, lbl) => {
      const hit = byName(tgt.trim());
      return hit ? `<a href="#/note/${enc(hit.id)}">${lbl || tgt}</a>` : `<span class="dangling" title="not in the index">${lbl || tgt}</span>`;
    })
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, txt, href) =>
      /^https?:/.test(href) ? `<a href="${href}" target="_blank" rel="noreferrer">${txt}</a>` : `<span class="dangling">${txt}</span>`)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>')
    .replace(new RegExp(`${SLOT}(\\d+)${SLOT}`, 'g'), (_, n) => `<code>${spans[n]}</code>`);
}

function markdown(src) {
  const out = [], lines = src.split('\n');
  let i = 0, list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  while (i < lines.length) {
    const ln = lines[i];
    if (/^\s*(```|~~~)/.test(ln)) {
      close();
      const body = [];
      for (i++; i < lines.length && !/^\s*(```|~~~)/.test(lines[i]); i++) body.push(lines[i]);
      i++; out.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`); continue;
    }
    const h = ln.match(/^(#{1,6})\s+(.*)$/);
    if (h) { close(); out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue; }
    if (/^\s*\|.*\|\s*$/.test(ln) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] ?? '')) {
      close();
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(ln), rows = [];
      for (i += 2; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) rows.push(cells(lines[i]));
      out.push(`<div class="wide"><table><thead><tr>${head.map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
        rows.map(r => `<tr>${r.map(c => `<td>${inline(c)}</td>`).join('')}</tr>`).join('') + '</tbody></table></div>');
      continue;
    }
    const li = ln.match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
    if (li) {
      const want = /\d/.test(li[1]) ? 'ol' : 'ul';
      if (list !== want) { close(); out.push(`<${want}>`); list = want; }
      out.push(`<li>${inline(li[2])}</li>`); i++; continue;
    }
    if (/^\s*>/.test(ln)) {
      close();
      const q = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) q.push(lines[i].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${markdown(q.join('\n'))}</blockquote>`); continue;
    }
    if (!ln.trim()) { close(); i++; continue; }
    close();
    const para = [lines[i++]];
    while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|```|~~~|[-*+]\s|\d+\.\s|>|\|)/.test(lines[i])) para.push(lines[i++]);
    out.push(`<p>${inline(para.join(' '))}</p>`);
  }
  close();
  return out.join('\n');
}

/* ------------------------------------------------------------------ search */
const plain = md => md.replace(/```[\s\S]*?```/g, ' ').replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t, l) => l || t)
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`_|]/g, ' ').replace(/\s+/g, ' ');

function search(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits = [];
  for (const e of B.entries) {
    const hay = `${e.title}\n${e.tags.join(' ')}\n${e.body}`.toLowerCase();
    if (!terms.every(t => hay.includes(t))) continue;
    let score = 0;
    for (const t of terms) {
      if (e.title.toLowerCase().includes(t)) score += 40;
      if (e.headings.some(h => h.text.toLowerCase().includes(t))) score += 12;
      if (e.tags.some(g => g.includes(t))) score += 8;
      score += Math.min(10, e.body.toLowerCase().split(t).length - 1);
    }
    hits.push({ e, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 50);
}

/* ------------------------------------------------------------------- icons */
const PATHS = {
  map: '<path d="M14.1 5.550a2 2 0 0 0 1.800 0l3.650-1.830A1 1 0 0 1 21 4.620v12.760a1 1 0 0 1-.55.9l-4.550 2.270a2 2 0 0 1-1.800 0l-4.200-2.100a2 2 0 0 0-1.800 0l-3.650 1.830A1 1 0 0 1 3 19.380V6.620a1 1 0 0 1 .55-.9l4.550-2.270a2 2 0 0 1 1.800 0zM15 5.760v15M9 3.240v15"/>',
  notes: '<path d="M14.500 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.500zM14 2v6h6M8 13h8M8 17h5"/>',
  twice: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M16 8V6a3 3 0 0 0-3-3H6a3 3 0 0 0-3 3v7a3 3 0 0 0 3 3h2"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.700-3.700"/>', check: '<path d="M20 6 9 17l-5-5"/>', warn: '<path d="M12 8v5M12 16.500v.01M10.300 3.900 2.500 17.500A2 2 0 0 0 4.200 20.500h15.600a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z"/>',
};
const icon = (n, more = '') => `<svg class="ic ${more}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[n]}</svg>`;

/* ------------------------------------------------------------------- views */
const tagCounts = () => {
  const t = {};
  for (const e of B.entries) for (const g of e.tags) t[g] = (t[g] || 0) + 1;
  return Object.entries(t).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
};
/** Every tag has one colour, the same everywhere, by how often it is used. */
const suit = t => `--c:var(--suit-${(SUITS.get(t) ?? 0) % 8})`;
const chip = t => `<a class="tag" style="${suit(t)}" href="#/tag/${enc(t)}">#${esc(t)}</a>`;
const pairs = () => B.duplicates.exact.length + B.duplicates.near.length;
// Folders by their last name; the full path is in the tooltip.
const folder = d => d.split('/').filter(Boolean).pop() ?? d;
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const topOf = (title, line) => `<div class="head"><h1>${title}</h1>${line ? `<p>${line}</p>` : ''}</div>`;
const where = e => `${e.provenance.dir}/${e.provenance.path}${e.provenance.commit ? ` @ ${e.provenance.commit}` : ''}`;
/** The file a note comes from, and its folder when there are several. */
const from = e => `<span class="path" title="${esc(where(e))}">${icon('notes')}<span>${B.sources.length > 1 ? `<b>${esc(e.sourceLabel)}</b> · ` : ''}${esc(e.provenance.path)}</span></span>`;
const row = (e, extra = '') => `<article class="card"><a class="open" href="#/note/${enc(e.id)}"><h3>${esc(e.title)}</h3>${extra}${from(e)}</a><div class="tags">${e.tags.map(chip).join('')}</div></article>`;

function viewNotes() {
  const several = B.sources.length > 1;
  return topOf(count(B.entries.length, 'note'), `${several ? `From ${B.sources.length} folders. ` : ''}Every one says which file it comes from.`) + B.sources.map(s => {
    const list = B.entries.filter(e => e.source === s.id).sort((a, b) => a.provenance.path.localeCompare(b.provenance.path));
    const top = e => (e.provenance.path.includes('/') ? e.provenance.path.split('/')[0] : ''), places = [...new Set(list.map(top))];
    return (several ? `<h2 class="source" title="${esc(s.dir)}">${esc(s.label)} <small>${list.length}</small></h2>` : '') +
      (places.map(p => {
        const here = list.filter(e => top(e) === p);
        return `${p ? `<h2 class="sect">${esc(p)} <small>${here.length}</small></h2>` : ''}<div class="grid">${here.map(e => row(e)).join('')}</div>`;
      }).join('') || '<p class="empty">Nothing here yet.</p>') +
      `<p class="reads" title="${esc(s.dir)}">Atlas reads ${s.globs.map(esc).join(' and ')} in ${esc(folder(s.dir))}.</p>`;
  }).join('');
}

function viewNote(id) {
  const e = B.entries.find(x => x.id === id);
  if (!e) return '<p class="empty">Not in the index.</p>';
  const titled = e.headings.some(h => h.depth === 1); // a note without a heading of its own still gets its name
  return `<div class="from" title="${esc(where(e))}"><span class="face">${icon('notes')}</span><div><b>${esc(folder(e.provenance.dir))}/${esc(e.provenance.path)}</b>` +
    `<small>${e.provenance.commit ? `Read at commit ${esc(e.provenance.commit)}` : 'Not in git'}, ${count(e.words, 'word')}</small></div></div>` +
    `<article class="doc">${titled ? '' : `<h1>${esc(e.title)}</h1>`}${markdown(e.body)}</article><div class="tags">${e.tags.map(chip).join('')}</div>`;
}

const viewMaps = () => topOf('Maps', TAGS.length ? 'One for every tag, with the notes that carry it. A tag on three notes or more also gets a map in your vault, in <code>Maps/Generated</code>.' : 'No note has a tag yet. Atlas reads them from the <code>tags:</code> at the top of a note.') +
  `<div class="grid maps">${TAGS.map(([t, n]) => `<a class="map" style="${suit(t)}" href="#/tag/${enc(t)}"><b>#${esc(t)}</b><span>${B.entries.filter(e => e.tags.includes(t)).map(e => esc(e.title)).slice(0, 4).join(', ')}${n > 4 ? ` and ${n - 4} more` : ''}</span><i>${count(n, 'note')}</i></a>`).join('')}</div>`;

const viewTag = t => { const list = B.entries.filter(e => e.tags.includes(t)).sort((a, b) => a.title.localeCompare(b.title)); return `<div class="head" style="${suit(t)}"><h1 class="own">#${esc(t)}</h1><p>${list.length ? count(list.length, 'note') : 'No note has this tag.'}</p></div><div class="grid">${list.map(e => row(e)).join('')}</div>`; };

function viewDuplicates() {
  const d = B.duplicates, of = id => B.entries.find(x => x.id === id), side = id => { const e = of(id); return e ? `<a href="#/note/${enc(id)}"><b>${esc(e.title)}</b>${from(e)}</a>` : esc(id); };
  return topOf(pairs() ? `${pairs()} to merge` : 'No duplicates', pairs() ? 'Two notes that say the same soon say different things. Merge them, or let one point at the other.' : 'No two notes say the same.') +
    [...d.exact.map(ids => [100, ids]), ...d.near.map(p => [Math.min(99, Math.round(p.score * 100)), [p.a, p.b]])]
      .map(([much, ids]) => `<div class="twin"><div class="much"><strong>${much}%</strong>the same</div><div class="sides">${ids.map(side).join('')}</div></div>`).join('');
}

/** The words around what was found, without the title, from one whole word to another. */
function around(e, terms) {
  const body = plain(e.body.replace(/^\s*#\s.*$/m, '')).replace(/-{3,}/g, ' ').replace(/\s+/g, ' ').trim(), low = body.toLowerCase(), hits = terms.map(t => low.indexOf(t)).filter(p => p >= 0), first = hits.length ? Math.min(...hits) : 0;
  const a = first > 70 ? body.indexOf(' ', first - 60) + 1 : 0, z = body.length > a + 190 ? body.lastIndexOf(' ', a + 190) : body.length;
  return terms.reduce((html, t) => html.replace(new RegExp(`(${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'), '<mark>$1</mark>'), esc(`${a ? '... ' : ''}${body.slice(a, z)}${z < body.length ? ' ...' : ''}`));
}

function viewSearch(q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean), hits = search(q);
  return topOf(hits.length ? count(hits.length, 'result') : 'Nothing found', hits.length ? '' : 'No note has all of these words.') + `<div class="grid one">${hits.map(h => row(h.e, `<p>${around(h.e, terms)}</p>`)).join('')}</div>`;
}

/* ------------------------------------------------------------- freshness */
/** In plain words while all is well; what is stale keeps the server's own words, they name the reason. */
const FINE = { bundle: a => `${count(a.entries ?? 0, 'note')}, none of them changed`, maps: () => 'As new as the notes', server: () => 'Runs the newest code' };
const says = a => (a.lastError ? 'The last rebuild failed' : a.fresh && FINE[a.id] ? FINE[a.id](a) : a.reason[0].toUpperCase() + a.reason.slice(1));

function renderFreshness() {
  const banner = $('#stale'), bad = S ? S.artifacts.filter(a => !a.fresh) : [];
  $('#fresh').innerHTML = S ? `<button class="state ${bad.length ? 'stale' : ''}" aria-expanded="false">${icon(bad.length ? 'warn' : 'check')}<span>${bad.length ? 'Out of date' : 'Up to date'}</span></button><div class="rows">${S.artifacts.map(a => `<div class="freshrow ${a.fresh ? '' : 'stale'}" title="${esc(a.lastError ?? a.reason)}"><b>${esc(a.label)}</b><span>${esc(says(a))}</span></div>`).join('')}<p id="built"></p></div>` : '';
  $('#fresh .state')?.addEventListener('click', (e) => { const open = $('#fresh').classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', open); });
  banner.hidden = !!S && !bad.length;
  banner.innerHTML = !S ? `${icon('warn')}<div><b>Nobody knows how fresh this is.</b> The server did not answer.</div>` : bad.length ? `${icon('warn')}<div><b>${bad.length === 1 ? 'Something here is out of date.' : `${bad.length} things here are out of date.`}</b> ${bad.map(a => `${esc(a.label)}: ${esc(a.lastError ?? a.reason)}`).join('. ')}</div>` : '';
}

function renderRail(active) {
  const link = (href, label, n, sign, on = active === href) => `<a href="${href}" class="${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''}>${sign}<span>${label}</span>${n ? `<i>${n}</i>` : ''}</a>`;
  $('#nav').innerHTML = link('#/', 'Notes', B.entries.length, icon('notes'), active === '#/' || active === '#/note' || active === '#/search') + link('#/maps', 'Maps', TAGS.length, icon('map'), active === '#/maps' || active.startsWith('#/tag')) + link('#/duplicates', 'Duplicates', pairs(), icon('twice'));
  $('#tags').innerHTML = !TAGS.length ? '' : `<h4>Tags</h4>${TAGS.slice(0, 8).map(([t, n]) => `<a style="${suit(t)}" href="#/tag/${enc(t)}" class="${active === `#/tag/${enc(t)}` ? 'on' : ''}"><u></u><span>${esc(t)}</span><i>${n}</i></a>`).join('')}`;
  if ($('#built')) $('#built').textContent = `Made ${new Date(B.builtAt).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}`;
}

function route() {
  const [, head = '', ...rest] = location.hash.split('/');
  const arg = decodeURIComponent(rest.join('/'));
  const q = $('#q').value.trim();
  const html = head === 'search' ? viewSearch(arg) : head === 'note' ? viewNote(arg) : head === 'maps' ? viewMaps()
    : head === 'tag' ? viewTag(arg) : head === 'duplicates' ? viewDuplicates() : viewNotes();
  if (head !== 'search' && q) $('#q').value = '';
  if (head === 'search' && !q) $('#q').value = arg; // a search opened from a link
  renderRail(head === 'tag' ? location.hash : `#/${head}`);
  $('#fresh').classList.remove('open');
  $('#view').innerHTML = html;
  window.scrollTo(0, 0);
}

async function boot() {
  try { S = await (await fetch('/status.json')).json(); } catch { S = null; }
  renderFreshness();
  const r = await fetch('/bundle.json').catch(() => null);
  if (!r?.ok) { $('#view').innerHTML = topOf('No index yet') + `<p class="empty">${esc(r ? await r.text() : 'The server did not answer.')}</p>`; return; }
  B = await r.json();
  TAGS = tagCounts();
  SUITS = new Map(TAGS.map(([t], i) => [t, i]));
  $('#q').addEventListener('input', e => { location.hash = e.target.value.trim() ? `#/search/${enc(e.target.value.trim())}` : '#/'; });
  document.addEventListener('keydown', e => { if (e.key === '/' && document.activeElement !== $('#q')) { e.preventDefault(); $('#q').focus(); } });
  window.addEventListener('hashchange', route);
  route();
}
boot();
