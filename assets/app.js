import { STEPS, level, alive, verdict, byProgress } from './board.js';

const $ = id => document.getElementById(id);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids.filter(k => k != null && k !== false));
  return el;
};

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
function ago(iso) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  for (const [unit, sec] of [['day', 86400], ['hour', 3600], ['minute', 60]])
    if (Math.abs(s) >= sec) return rtf.format(Math.round(s / sec), unit);
  return 'just now';
}
const DOWN = { gone: 'Repo gone', dmca: 'Taken down (DMCA)', archived: 'Archived' };

// Five wanted-level stars: filled up to what's on video, outlined up to what's claimed.
const STAR = 'M12 2.6l2.8 6 6.6.7-4.9 4.5 1.4 6.5L12 17l-5.9 3.3 1.4-6.5L2.6 9.3l6.6-.7z';
function stars(proven, claimed) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'stars');
  svg.setAttribute('viewBox', `0 0 ${STEPS.length * 24} 24`);
  svg.setAttribute('aria-hidden', 'true');
  STEPS.forEach((_, i) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', STAR);
    path.setAttribute('transform', `translate(${i * 24} 0)`);
    path.setAttribute('class', i <= proven ? 'on-video' : i <= claimed ? 'claimed' : 'unreached');
    svg.append(path);
  });
  return svg;
}

function levelText(p) {
  const pv = level(p.proven), cl = level(p.claimed);
  const parts = [];
  if (pv >= 0) parts.push(`On video: ${STEPS[pv].label}`);
  if (cl > pv) parts.push(`Claims: ${STEPS[cl].label}`);
  return parts.join('. ') || 'No claims yet';
}

function row(p, i) {
  // ISO strings compare in time order; a change on the day we checked still flags, which errs safe.
  const stale = p.readmeChangedAt && p.readmeChangedAt > p.checked;
  const facts = [
    p.fps && `${p.fps}.`,
    p.stars != null && `${p.stars.toLocaleString('en')} GitHub stars.`,
    p.pushedAt && `Last push ${ago(p.pushedAt)}.`,
  ].filter(Boolean).join(' ');
  return h('li', { class: alive(p) ? 'port' : 'port down' },
    h('span', { class: 'rank', 'aria-hidden': 'true' }, String(i + 1)),
    h('div', { class: 'port-main' },
      h('h3', { class: 'port-name' }, h('a', { href: `https://github.com/${p.repo}` }, p.name)),
      h('p', { class: 'port-approach' }, p.approach,
        DOWN[p.state] && h('span', { class: 'tag tag-down' }, DOWN[p.state]),
        stale && h('span', { class: 'tag' }, 'README changed, re-check due')),
      p.note && h('p', { class: 'port-note' }, p.note),
      facts && h('p', { class: 'port-facts' }, facts)),
    h('div', { class: 'port-level' },
      stars(level(p.proven), level(p.claimed)),
      h('p', { class: 'level-text' }, levelText(p)),
      p.proof && h('a', { class: 'proof-link', href: p.proof }, `Watch the ${p.name} video`)));
}

function showVerdict(list, updated) {
  const { word, proven, claimed } = verdict(list);
  const step = id => STEPS[level(id)].label.toLowerCase();
  $('verdict-word').textContent = word;
  document.documentElement.dataset.verdict = { Yes: 'yes', 'Sort of': 'sortof' }[word] ?? 'no';
  const line = [proven
    ? `Furthest on video: ${proven.name}, ${step(proven.proven)}${proven.fps ? ` (${proven.fps})` : ''}.`
    : 'Nothing has been shown on video yet.'];
  if (claimed && level(claimed.claimed) > level(proven?.proven))
    line.push(`Furthest claim: ${claimed.name} says "${step(claimed.claimed)}", not on video yet.`);
  $('verdict-line').textContent = line.join(' ');
  $('stamp').textContent = [
    `${list.filter(alive).length} projects tracked.`,
    updated && `Stats checked ${ago(updated)}.`,
    'Affiliate links on this page: 0.',
  ].filter(Boolean).join(' ');
}

$('ladder').append(...STEPS.map((s, i) =>
  h('li', {}, stars(i, i), h('h3', {}, `${i + 1} ${i ? 'stars' : 'star'}: ${s.label}`), h('p', {}, s.means))));

const get = url => fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`${url}: HTTP ${r.status}`))));
try {
  const [data, status] = await Promise.all([get('data/projects.json'), get('data/status.json').catch(() => ({}))]);
  const list = data.projects.map(p => ({ ...p, ...status.repos?.[p.repo] })).sort(byProgress);
  showVerdict(list, status.updated);
  $('ports').replaceChildren(...list.map(row));
} catch (e) {
  console.error(e);
  $('verdict-word').textContent = 'Offline';
  $('verdict-line').textContent = "Couldn't load the board. Try again in a minute.";
  $('ports').replaceChildren(h('li', { class: 'empty' }, 'No data.'));
}
