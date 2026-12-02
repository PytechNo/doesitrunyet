import { WANTED, WORDS, MIN_RAM, MIN_REPORTS, alive, repoUrl, wanted, verdict, byProgress, byOptimized, optimized, measuredFps, gpuKey, pcVerdict, fastestPorts, portsOn, cardSlug, cardRows, runUrl } from './board.js';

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

// Whose fixed-test median the stars use (board.js measuredFps).
const WHO = { ours: 'doesitrunyet testers', lab: 'PortWatch Lab testers' };
const levelText = n => (n ? `${n} of 5: ${WANTED[n - 1].label}` : 'No claims yet');

function row(p, i) {
  // ISO strings compare in time order; a change on the day we checked still flags, which errs safe.
  const stale = p.readmeChangedAt && p.readmeChangedAt > p.checked;
  const n = wanted(p), score = optimized(p);
  const facts = [
    p.measured && `On an ${p.measured.card}: ${num(p.measured.fps)} fps, median of ${p.measured.n} ${WHO[p.measured.source]}${p.measured.total ? ` (${p.measured.total} tests there in all)` : ''}.`,
    p.fps && `README: ${p.fps}.`,
    p.stars != null && `${p.stars.toLocaleString('en')} ${p.codeberg ? 'Codeberg' : 'GitHub'} stars.`,
    p.pushedAt && `Last push ${ago(p.pushedAt)}.`,
  ].filter(Boolean).join(' ');
  return h('li', { class: alive(p) ? 'port' : 'port down' },
    h('span', { class: 'rank', 'aria-hidden': 'true' }, String(i + 1)),
    h('div', { class: 'port-main' },
      h('h3', { class: 'port-name' }, h('a', { href: repoUrl(p), 'data-umami-event': 'port-repo', 'data-umami-event-repo': p.repo ?? p.name, 'data-umami-event-rank': i + 1 }, p.name)),
      h('p', { class: 'port-approach' }, p.approach,
        !p.repo && h('span', { class: 'tag' }, 'Not released'),
        DOWN[p.state] && h('span', { class: 'tag tag-down' }, DOWN[p.state]),
        stale && h('span', { class: 'tag' }, 'README changed, re-check due')),
      p.note && h('p', { class: 'port-note' }, p.note),
      facts && h('p', { class: 'port-facts' }, facts)),
    h('div', { class: 'port-level' },
      stars(n),
      h('p', { class: 'level-text' }, levelText(n)),
      n > 0 && h('p', { class: p.measured ? 'level-src measured' : 'level-src' }, p.measured ? 'Frame rate measured by testers' : p.repo ? 'From its README' : "From its author's post"),
      score != null && h('p', { class: 'opt-score' }, `Optimized score ${score}`),
      p.proof && h('a', { class: 'proof-link', href: p.proof, 'data-umami-event': 'port-video', 'data-umami-event-repo': p.repo }, `Watch the ${p.name} video`),
      alive(p) && p.repo && h('a', { class: 'run-link', href: '#submit', 'data-run-port': p.repo, 'data-umami-event': 'submit-run', 'data-umami-event-from': 'row', 'data-umami-event-repo': p.repo }, 'Submit a run')));
}

function showVerdict(list, updated) {
  const { word, level, top } = verdict(list);
  $('verdict-word').textContent = word;
  document.documentElement.dataset.verdict = level === 5 ? 'yes' : level >= 2 ? 'sortof' : 'no';
  const next = WANTED[level];
  track('verdict', { word, level, top: top?.repo ?? 'none' });
  $('verdict-line').textContent = [
    top && level ? `Furthest along: ${top.name}.` : 'No project claims to boot yet.',
    top?.measured ? `On an ${top.measured.card}, ${WHO[top.measured.source]} get ${num(top.measured.fps)} fps.` : top?.fps && `Its README says ${top.fps}.`,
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

// Can my PC run it? The browser names the card through WebGL; the visitor picks RAM, since browsers report 8 GB at most.
function detectGpu() {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  } catch { return ''; }
}

const num = x => x.toLocaleString('en', { maximumFractionDigits: 1 });
const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function pcAnswer(v, port) {
  const n = v.reports.length, fps = v.reports.map(r => num(r.fps)), lab = v.lab;
  if (!v.key) return ['Pick your card', 'Choose your graphics card to see what people with the same card got.'];
  if (n >= MIN_REPORTS) return [WORDS[v.level], `${n} people with ${v.key} reported ${port}: ${num(v.median)} fps is typical, from ${fps[0]} to ${fps.at(-1)}. Their reports are listed below.`];
  if (!port) return ['Not tested yet', `Nobody has reported a frame rate with ${v.key} on any port yet, here or at PortWatch Lab, another site.`];
  // Too few reports here, so PortWatch Lab's median answers when it has enough tests (board.js pcVerdict).
  const ours = n && `${n === 1 ? 'One report' : `${n} reports`} for ${port} with ${v.key} here so far: ${fps.join(' and ')} fps.`;
  const there = lab && `PortWatch Lab, another site, has ${lab.n === 1 ? 'one test' : `${lab.n} tests`} of ${port} with ${v.key} at the fixed test, 1440p upscaled to 4K: ${num(lab.fps)} fps${lab.n > 1 ? ' is the median' : ''}.`;
  return v.level == null ? ['Too few reports', [ours, there, `The answer needs at least ${MIN_REPORTS}.`].filter(Boolean).join(' ')]
    : [WORDS[v.level], [there, ours].filter(Boolean).join(' ')];
}

// The port whose README asks for an NVIDIA RTX card and MIN_RAM, so only its answer warns about them.
// Now Darner on Codeberg, whose README asks for both too (re-read 2 December).
const VICTORY = 'trustno1-coder/VIctory-NVIDIA';

function setupPc(reports, status, projects) {
  const lab = status.lab;
  const labOf = repo => lab?.ports?.find(p => p.repo === repo);
  const detected = gpuKey(detectGpu());
  const labCards = (lab?.ports ?? []).flatMap(p => Object.keys(p.cards));
  const cards = [...new Set([detected, ...reports.map(r => gpuKey(r.gpu)), ...labCards].filter(Boolean))].sort();
  $('pc-gpu').replaceChildren(h('option', { value: '' }, 'Pick your card'), ...cards.map(k => h('option', { value: k }, k)));
  // A card link (#rtx-3060) beats the detected card, so a shared answer opens on the card it was shared for.
  const linked = cards.find(k => `#${cardSlug(k)}` === location.hash);
  $('pc-gpu').value = linked ?? detected ?? '';
  const detectedLine = detected ? `Your browser says your card is ${detected}. Change it if that's wrong.`
    : "Your browser didn't name your graphics card, so pick it from the list.";
  $('pc-detected').textContent = linked ? `Showing ${linked}, from the link. Pick your own card to see yours.` : detectedLine;
  if (linked) $('mypc').scrollIntoView();
  const show = () => {
    // Card first, then only the ports tested on it, so each answer is one port's numbers; a port the new card has stays picked.
    const key = gpuKey($('pc-gpu').value), was = $('pc-port').value, ports = portsOn(key, reports, lab, projects);
    $('pc-port').replaceChildren(...(ports.length ? ports.map(p => h('option', { value: p.repo }, p.name)) : [h('option', { value: '' }, 'None tested yet')]));
    if (ports.some(p => p.repo === was)) $('pc-port').value = was;
    const ram = Number($('pc-ram').value), port = $('pc-port').value;
    const v = pcVerdict(reports.filter(r => r.port === port), key, ram, labOf(port)?.cards);
    const name = ports.find(p => p.repo === port)?.name;
    const [word, line] = pcAnswer(v, name);
    Object.assign($('pc-submit').dataset, { runPort: port, runGpu: v.key ?? '' });
    $('pc-submit').textContent = !v.key ? 'Submit your run' : v.reports.length || v.lab ? `Add your ${v.key} run` : `Be the first with ${v.key}`;
    $('pc-word').textContent = word;
    $('pc-word').dataset.tone = v.level == null ? 'none' : v.level === 5 ? 'yes' : v.level >= 3 ? 'sortof' : 'no';
    $('pc-line').textContent = line;
    // The card's own page, which the build makes for every card with a row (scripts/build.mjs).
    $('pc-page').replaceChildren(...(v.key && cardRows(v.key, reports, status, projects, 1).length
      ? [h('a', { href: `gpu/${cardSlug(v.key)}/`, 'data-umami-event': 'mypc-card-page' }, `Every port tested on ${v.key}`)] : []));
    $('pc-warn').textContent = port !== VICTORY ? '' : [
      v.key && !v.rtx && `${name}'s README asks for an NVIDIA RTX card, and ${v.key} isn't one.`,
      v.lowRam && `${name}'s README asks for ${MIN_RAM} GB of RAM, and you picked ${ram} GB.`,
    ].filter(Boolean).join(' ');
    const fast = fastestPorts(lab, v.key);
    $('pc-fastest').replaceChildren(...(fast.length ? [
      `Separately, testers with ${v.key} at PortWatch Lab, another site, got: `,
      ...fast.flatMap((p, i) => [i ? ', then ' : '',
        h('a', { href: repoUrl(projects.find(x => x.repo === p.repo) ?? p), 'data-umami-event': 'mypc-fastest', 'data-umami-event-repo': p.repo }, p.name),
        ` ${num(p.fps)} fps (median of ${p.n} tests${p.total ? `, ${p.total} there in all` : ''})`]),
      ". They all run the fixed test, 1440p upscaled to 4K, so compare them only with reports marked fixed test. PortWatch Lab publishes these medians but only its last 15 runs per port, so its tests aren't listed here. A port's other tests there are on other cards, with ray tracing on, or without a frame rate.",
    ] : []));
    $('pc-reports').replaceChildren(...[...v.reports].sort((a, b) => b.date.localeCompare(a.date)).map(r => h('li', {},
      h('strong', {}, `${num(r.fps)} fps`),
      ` · ${r.standard ? 'fixed test' : 'own settings'} · ${r.ram ? `${r.ram} GB RAM` : 'RAM not given'} · ${r.build ?? 'build not given'} · ${day.format(new Date(r.date))} · `,
      h('a', { href: r.url, 'data-umami-event': 'mypc-report' }, `Report #${r.url.split('/').pop()}`))));
    return { port: port || 'none', gpu: v.key ?? 'none', ram: ram || 'unset', word };
  };
  // Track only picks: the first show() runs on every page load.
  $('pc-form').addEventListener('change', () => {
    const v = show();
    $('pc-detected').textContent = detectedLine;
    // The address bar becomes the card link to share; only on a pick, so a plain visit keeps its URL.
    history.replaceState(null, '', v.gpu === 'none' ? location.pathname + location.search : `#${cardSlug(v.gpu)}`);
    track('my-pc', v);
  });
  show();
}

// Submit your run: the worker (worker/index.js) files each run as a GitHub issue for review, so testers need no account.
const RUN_API = 'https://api.doesitrunyet.com/run';
function setupRun(live) {
  const form = $('run-form'), status = $('run-status'), button = form.querySelector('button');
  const ports = live.filter(p => p.repo).sort((a, b) => a.name.localeCompare(b.name));
  $('run-port').replaceChildren(h('option', { value: '' }, 'Pick the port'), ...ports.map(p => h('option', { value: p.repo }, p.name)));
  $('run-gpu').value ||= gpuKey(detectGpu()) ?? '';
  // "Submit a run" links on the board and in the My PC answer fill in their port and card.
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-run-port]');
    if (!a) return;
    if (ports.some(p => p.repo === a.dataset.runPort)) $('run-port').value = a.dataset.runPort;
    if (a.dataset.runGpu) $('run-gpu').value = a.dataset.runGpu;
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = new FormData(form), port = data.get('port');
    button.disabled = true;
    status.textContent = 'Sending your run.';
    try {
      const res = await fetch(RUN_API, { method: 'POST', body: data }).catch(() => null);
      const out = await res?.json().catch(() => ({}));
      if (!res?.ok) throw new Error(out?.error ?? "The form isn't answering right now.");
      form.reset();
      $('run-gpu').value = data.get('gpu');
      status.replaceChildren('Thanks, your run is in. ', out.url ? h('a', { href: out.url }, 'See it on GitHub') : '',
        out.url ? '. ' : '', 'We check every run by hand before it counts.');
      track('run-sent', { port, gpu: gpuKey(data.get('gpu')) ?? 'other' });
    } catch (err) {
      const name = ports.find(p => p.repo === port)?.name;
      status.replaceChildren(`${err.message} `, h('a', { href: runUrl(port, name, gpuKey(data.get('gpu'))) }, 'Send it on GitHub instead'), '.');
      track('run-failed', { error: err.message });
    } finally {
      button.disabled = false;
    }
  });
}

const get = url => fetch(url, { cache: 'no-cache' }).then(r => (r.ok ? r.json() : Promise.reject(new Error(`${url}: HTTP ${r.status}`))));
const statusLoad = get('data/status.json').catch(() => ({}));
const projectsLoad = get('data/projects.json'), reportsLoad = get('data/reports.json');
Promise.all([reportsLoad, statusLoad, projectsLoad]).then(([d, s, pr]) => {
  // Taken-down ports leave "Can my PC run it?" with their reports: nobody can get them, and their issue links are dead.
  const live = pr.projects.filter(p => alive({ ...s.repos?.[p.repo] })), repos = new Set(live.map(p => p.repo));
  setupPc(d.reports.filter(r => repos.has(r.port)), s, live);
  setupRun(live);
}).catch(e => {
  console.error(e);
  $('pc-word').textContent = 'Offline';
  $('pc-line').textContent = "Couldn't load the reports. Try again in a minute.";
});
try {
  // Without reports the board still ranks, on PortWatch Lab's numbers alone.
  const [data, status, { reports }] = await Promise.all([projectsLoad, statusLoad, reportsLoad.catch(() => ({ reports: [] }))]);
  const list = data.projects.map(p => ({ ...p, ...status.repos?.[p.repo], measured: measuredFps(reports, status.lab, p.repo) }));
  showVerdict(list, status.updated);
  const sortBy = by => {
    $('ports').replaceChildren(...[...list].sort(by === 'optimized' ? byOptimized : byProgress).map(row));
    document.querySelectorAll('[data-sort]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === by)));
  };
  document.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => sortBy(b.dataset.sort)));
  sortBy('stars');
} catch (e) {
  console.error(e);
  track('board-error', { message: e.message });
  $('verdict-word').textContent = 'Offline';
  $('verdict-line').textContent = "Couldn't load the board. Try again in a minute.";
  $('ports').replaceChildren(h('li', { class: 'empty' }, 'No data.'));
}
