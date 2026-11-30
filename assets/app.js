import { WANTED, alive, wanted, verdict, byProgress } from './board.js';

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
// Umami loads before this module; it's absent when a blocker stops it, so every call is optional.
const track = (name, data) => window.umami?.track(name, data);

const DOWN = { gone: 'Repo gone', dmca: 'Taken down (DMCA)', archived: 'Archived' };

// Five wanted-level stars, filled up to the level the README earns.
const STAR = 'M12 2.6l2.8 6 6.6.7-4.9 4.5 1.4 6.5L12 17l-5.9 3.3 1.4-6.5L2.6 9.3l6.6-.7z';
function stars(n) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'stars');
  svg.setAttribute('viewBox', `0 0 ${WANTED.length * 24} 24`);
  svg.setAttribute('aria-hidden', 'true');
  WANTED.forEach((_, i) => {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', STAR);
    path.setAttribute('transform', `translate(${i * 24} 0)`);
    path.setAttribute('class', i < n ? 'earned' : 'unreached');
    svg.append(path);
  });
  return svg;
}

const levelText = n => (n ? `${n} of 5: ${WANTED[n - 1].label}` : 'No claims yet');

function row(p, i) {
  // ISO strings compare in time order; a change on the day we checked still flags, which errs safe.
  const stale = p.readmeChangedAt && p.readmeChangedAt > p.checked;
  const n = wanted(p);
  const facts = [
    p.fps && `${p.fps}.`,
    p.stars != null && `${p.stars.toLocaleString('en')} GitHub stars.`,
    p.pushedAt && `Last push ${ago(p.pushedAt)}.`,
  ].filter(Boolean).join(' ');
  return h('li', { class: alive(p) ? 'port' : 'port down' },
    h('span', { class: 'rank', 'aria-hidden': 'true' }, String(i + 1)),
    h('div', { class: 'port-main' },
      h('h3', { class: 'port-name' }, h('a', { href: `https://github.com/${p.repo}`, 'data-umami-event': 'port-repo', 'data-umami-event-repo': p.repo, 'data-umami-event-rank': i + 1 }, p.name)),
      h('p', { class: 'port-approach' }, p.approach,
        DOWN[p.state] && h('span', { class: 'tag tag-down' }, DOWN[p.state]),
        stale && h('span', { class: 'tag' }, 'README changed, re-check due')),
      p.note && h('p', { class: 'port-note' }, p.note),
      facts && h('p', { class: 'port-facts' }, facts)),
    h('div', { class: 'port-level' },
      stars(n),
      h('p', { class: 'level-text' }, levelText(n)),
      p.proof && h('a', { class: 'proof-link', href: p.proof, 'data-umami-event': 'port-video', 'data-umami-event-repo': p.repo }, `Watch the ${p.name} video`)));
}

function showVerdict(list, updated) {
  const { word, level, top } = verdict(list);
  $('verdict-word').textContent = word;
  document.documentElement.dataset.verdict = level === 5 ? 'yes' : level >= 2 ? 'sortof' : 'no';
  const next = WANTED[level];
  track('verdict', { word, level, top: top?.repo ?? 'none' });
  $('verdict-line').textContent = [
    top && level ? `Furthest along: ${top.name}.` : 'No project claims to boot yet.',
    top?.fps && `Its README says ${top.fps}.`,
    next && `Next star: ${next.means.charAt(0).toLowerCase()}${next.means.slice(1)}`,
  ].filter(Boolean).join(' ');
  $('stamp').textContent = [
    `${list.filter(alive).length} projects tracked.`,
    updated && `Stats checked ${ago(updated)}.`,
    'Affiliate links on this page: 0.',
  ].filter(Boolean).join(' ');
}

// Scroll depth: one event per section, the first time its top passes 60% of the screen.
const seen = new IntersectionObserver(entries => entries.forEach(e => {
  if (!e.isIntersecting) return;
  seen.unobserve(e.target);
  track('section-view', { section: e.target.id });
}), { rootMargin: '0px 0px -40% 0px' });
document.querySelectorAll('main .section').forEach(s => seen.observe(s));

$('ladder').append(...WANTED.map((s, i) =>
  h('li', {}, stars(i + 1), h('h3', {}, `${i + 1} ${i ? 'stars' : 'star'}: ${s.label}`), h('p', {}, s.means))));

const get = url => fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`${url}: HTTP ${r.status}`))));
try {
  const [data, status] = await Promise.all([get('data/projects.json'), get('data/status.json').catch(() => ({}))]);
  const list = data.projects.map(p => ({ ...p, ...status.repos?.[p.repo] })).sort(byProgress);
  showVerdict(list, status.updated);
  $('ports').replaceChildren(...list.map(row));
} catch (e) {
  console.error(e);
  track('board-error', { message: e.message });
  $('verdict-word').textContent = 'Offline';
  $('verdict-line').textContent = "Couldn't load the board. Try again in a minute.";
  $('ports').replaceChildren(h('li', { class: 'empty' }, 'No data.'));
}
