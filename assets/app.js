import { WANTED, WORDS, MIN_RAM, alive, repoUrl, wanted, verdict, byPinned, byOptimized, optimized, measuredFps, raceOf, gpuKey, pcVerdict, portsOn, cardSlug, cardRows, runUrl } from './board.js';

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
  // A taken-down or deleted repo's README can't be re-read, so its row never asks for it.
  const stale = alive(p) && p.readmeChangedAt && p.readmeChangedAt > p.checked;
  const n = wanted(p), score = optimized(p);
  const facts = [
    p.measured && (p.measured.source === 'estimate' ? `On an ${p.measured.card}: ${num(p.measured.fps)} fps, PortWatch Lab's estimate from ${p.measured.n} tests.`
      : `On an ${p.measured.card}: ${num(p.measured.fps)} fps, median of ${p.measured.n} ${WHO[p.measured.source]}${p.measured.total ? ` (${p.measured.total} tests there in all)` : ''}.`),
    p.fps && `README: ${p.fps}.`,
    p.stars != null && `${p.stars.toLocaleString('en')} ${p.forge ? `stars on ${p.forge.split('/')[0]}` : 'GitHub stars'}.`,
    p.pushedAt && `Last push ${ago(p.pushedAt)}.`,
  ].filter(Boolean).join(' ');
  return h('li', { class: alive(p) ? 'port' : 'port down' },
    h('span', { class: 'rank', 'aria-hidden': 'true' }, String(i + 1)),
    h('div', { class: 'port-main' },
      h('h3', { class: 'port-name' }, h('a', { href: repoUrl(p), 'data-umami-event': 'port-repo', 'data-umami-event-repo': p.repo ?? p.name, 'data-umami-event-rank': i + 1 }, p.name)),
      h('p', { class: 'port-approach' }, p.approach,
        p.pin && h('span', { class: 'tag' }, "Editor's pick"),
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
    top?.measured ? (top.measured.source === 'estimate' ? `PortWatch Lab estimates ${num(top.measured.fps)} fps on an ${top.measured.card}.` : `On an ${top.measured.card}, ${WHO[top.measured.source]} get ${num(top.measured.fps)} fps.`)
      : top?.fps && `Its README says ${top.fps}.`,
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

const plural = (n, one, many) => `${n === 1 ? 'one' : n === 2 ? 'two' : n} ${n === 1 ? one : many}`;

// The answer panel's text: what it rests on (board.js pcVerdict says which side answers, and whether it's early) and one plain line.
function pcAnswer(v, port) {
  if (!v.key) return { word: 'Pick your card', line: 'Choose your graphics card to see what players with the same card got.' };
  if (!port) return { word: 'Not tested yet', line: `Nobody has reported a frame rate with ${v.key} yet, here or at PortWatch Lab. Yours would be the first.` };
  const lab = v.from === 'lab', count = lab ? plural(v.runs, 'PortWatch Lab test', 'PortWatch Lab tests') : plural(v.runs, 'run', 'runs');
  const ours = lab && v.reports.length ? ` There ${v.reports.length === 1 ? 'is one report' : `are ${plural(v.reports.length, 'report', 'reports')}`} here too, below.` : '';
  const fps = v.reports.map(r => num(r.fps));
  return {
    word: WORDS[v.level],
    fps: num(v.fps),
    basis: v.early ? `Early answer: ${count}` : `Median of ${count}`,
    line: (v.early ? `Only ${count} so far, so the real answer could be a step higher or lower. Add yours to firm it up.`
      : lab ? 'From PortWatch Lab, another site whose testers use the same fixed test, 1440p upscaled to 4K, but with ray tracing on.'
      : `The typical frame rate in the open world. The runs went from ${fps[0]} to ${fps.at(-1)} fps.`) + ours,
  };
}

const runItem = r => h('li', {},
  h('strong', {}, `${num(r.fps)} fps`),
  h('span', {}, [r.cpu ?? 'CPU not given', r.ram && `${r.ram} GB RAM`].filter(Boolean).join(' · ')),
  h('span', { class: 'pc-run-meta' }, [r.standard ? 'Fixed test' : 'Own settings', day.format(new Date(r.date)), r.build].filter(Boolean).join(' · '), ' · ',
    h('a', { href: r.url, 'data-umami-event': 'mypc-report' }, `Report #${r.url.split('/').pop()}`)));

// The port whose README asks for an NVIDIA RTX card and MIN_RAM, so only its answer warns about them.
// Now Darner on CodeFloe, whose README asks for both too (re-read 2 December).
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
    const a = pcAnswer(v, name);
    Object.assign($('pc-submit').dataset, { runPort: port, runGpu: v.key ?? '' });
    $('pc-submit').textContent = !v.key ? 'Submit your run' : v.reports.length || v.lab ? `Add your ${v.key} run` : `Be the first with ${v.key}`;
    $('pc-answer').dataset.tone = v.level == null ? 'none' : v.level === 5 ? 'yes' : v.level >= 3 ? 'sortof' : 'no';
    $('pc-answer').toggleAttribute('data-early', v.early);
    $('pc-for').textContent = v.key && name ? `${name} on ${v.key}` : '';
    $('pc-word').textContent = a.word;
    $('pc-fps').replaceChildren(...(a.fps ? [h('strong', {}, a.fps), ' fps typical'] : []));
    $('pc-basis').textContent = a.basis ?? '';
    $('pc-line').textContent = a.line;
    $('pc-scale').hidden = v.level == null;
    for (const li of $('pc-scale').children) li.toggleAttribute('aria-current', Number(li.dataset.level) === v.level);
    // The card's own page, which the build makes for every card with a row (scripts/build.mjs).
    $('pc-page').replaceChildren(...(v.key && cardRows(v.key, reports, status, projects, 1).length
      ? [h('a', { href: `gpu/${cardSlug(v.key)}/`, 'data-umami-event': 'mypc-card-page' }, `Every port tested on ${v.key}`)] : []));
    $('pc-warn').textContent = port !== VICTORY ? '' : [
      v.key && !v.rtx && `${name}'s README asks for an NVIDIA RTX card, and ${v.key} isn't one.`,
      v.lowRam && `${name}'s README asks for ${MIN_RAM} GB of RAM, and you picked ${ram} GB.`,
    ].filter(Boolean).join(' ');
    // Our reports, newest first. A PortWatch Lab answer has none of its own tests to list: the Lab publishes medians only.
    $('pc-runs-box').hidden = !v.reports.length;
    $('pc-runs-title').textContent = v.from === 'lab' ? 'Reports here' : 'The runs behind this answer';
    $('pc-runs-note').textContent = v.from === 'lab' ? "They aren't part of the answer above, which comes from PortWatch Lab." : '';
    $('pc-reports').replaceChildren(...[...v.reports].sort((x, y) => y.date.localeCompare(x.date)).map(runItem));
    // The card page's rows (MIN_REPORTS up), one per port: fixed-test medians first, since only they compare across ports.
    const best = v.key ? cardRows(v.key, reports, status, projects).filter((r, i, all) => all.findIndex(x => x.repo === r.repo) === i) : [];
    $('pc-side').hidden = !best.length;
    $('pc-best-title').textContent = `Fastest ports on ${v.key}`;
    $('pc-best').replaceChildren(...best.map(r => h('li', {},
      h('button', { type: 'button', 'data-port': r.repo, 'aria-pressed': String(r.repo === port), 'data-umami-event': 'mypc-fastest', 'data-umami-event-repo': r.repo }, r.name),
      h('strong', {}, `${num(r.fps)} fps`),
      h('small', {}, r.source === 'lab' ? `Median of ${r.n} PortWatch Lab tests${r.total ? `, ${r.total} there in all` : ''}` : `Median of ${r.n} runs here${r.fixed ? '' : ', own settings'}`))));
    return { port: port || 'none', gpu: v.key ?? 'none', ram: ram || 'unset', word: a.word, early: v.early };
  };
  // A port in the fastest list picks that port, then the answer is redrawn like any other pick.
  $('pc-best').addEventListener('click', e => {
    const b = e.target.closest('button[data-port]');
    if (!b) return;
    $('pc-port').value = b.dataset.port;
    $('pc-port').dispatchEvent(new Event('change', { bubbles: true }));
    $('pc-answer').scrollIntoView({ block: 'nearest' });
  });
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
  $('pc-scale').hidden = true;
});
try {
  // Without reports the board still ranks, on PortWatch Lab's numbers alone.
  const [data, status, { reports }] = await Promise.all([projectsLoad, statusLoad, reportsLoad.catch(() => ({ reports: [] }))]);
  const list = data.projects.map(p => ({ ...p, ...status.repos?.[p.repo], measured: measuredFps(reports, status.lab, p.repo, status.labEstimates), race: raceOf(status.labEstimates, p.repo) }));
  showVerdict(list, status.updated);
  // Taken-down ports sort last: show the first 3, the rest behind a button, once opened for either sort.
  let allDown = false;
  const sortBy = by => {
    const rows = [...list].sort(by === 'optimized' ? byOptimized : byPinned).map(row);
    const cut = allDown ? rows.length : rows.filter(r => !r.classList.contains('down')).length + 3;
    const more = rows.length > cut && h('li', { class: 'more' },
      h('button', { type: 'button', class: 'button ghost', 'data-umami-event': 'board-more' }, `Load ${rows.length - cut} more taken-down ports`));
    if (more) more.firstChild.addEventListener('click', () => { allDown = true; more.replaceWith(...rows.slice(cut)); });
    $('ports').replaceChildren(...rows.slice(0, cut), ...(more ? [more] : []));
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
