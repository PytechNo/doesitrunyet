// Build: one page per graphics card (gpu/<card>/index.html), the list of them (gpu/index.html) and sitemap.xml, from the data files.
// The deploy runs it after the scout. All are build output, not committed. Node 20+, no dependencies.
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { WORDS, MIN_REPORTS, fpsLevel, gpuKey, cardSlug, cardRows, runUrl } from '../assets/board.js';

const ROOT = new URL('../', import.meta.url);
const SITE = 'https://doesitrunyet.com/';
const read = f => readFile(new URL(f, ROOT), 'utf8').then(JSON.parse);

// Port names, issue URLs and build names come from GitHub, so everything is escaped.
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const num = x => x.toLocaleString('en', { maximumFractionDigits: 1 });
const an = key => `${/^(RTX|RX|Arc)/.test(key) ? 'an' : 'a'} ${key}`; // an RTX 3060, a GTX 1080
const day = iso => new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(iso));
const WHO = { ours: ['report', 'here'], lab: ['test', 'at PortWatch Lab, another site'] };
const who = ({ n, source }) => `${n > 1 ? 'median of ' : ''}${n} ${WHO[source][0]}${n > 1 ? 's' : ''} ${WHO[source][1]}`;
const FIXED = '1440p upscaled to 4K without frame generation';
// Ours run with ray tracing off; PortWatch Lab's testers have played with it on since 16 December.
const RT = { ours: 'without ray tracing', lab: 'with ray tracing on' };
const tone = level => (level === 5 ? 'yes' : level >= 3 ? 'sortof' : 'no');
const MAKER = { RTX: 'NVIDIA GeForce', GTX: 'NVIDIA GeForce', RX: 'AMD Radeon', Arc: 'Intel Arc' };

const row = r => `<li><strong>${num(r.fps)} fps</strong> · <a href="${esc(r.url)}" data-umami-event="card-port" data-umami-event-repo="${esc(r.repo)}">${esc(r.name)}</a>` +
  ` · ${who(r)}${r.total ? ` (${r.total} there in all)` : ''} · ${r.fixed ? 'fixed test' : "testers' own settings"}` +
  (r.reports ? ` · ${r.reports.map(x => `<a href="${esc(x.url)}" data-umami-event="card-report">#${esc(x.url.split('/').pop())}</a>`).join(' ')}` : '') + '</li>';

// Head, bar and footer around a card page or the card list. up: the way back to the site root.
const shell = ({ up, url, title, ogTitle, description, verdict, noindex, hash, run, from, main }) => `<!doctype html>
<html lang="en"${verdict ? ` data-verdict="${verdict}"` : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">${noindex ? '\n  <meta name="robots" content="noindex">' : ''}
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${esc(ogTitle)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${SITE}assets/og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Does GTA VI run on PC yet? in big letters over a sunset city skyline with palm trees.">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="theme-color" content="#1c0a3a">
  <meta name="color-scheme" content="dark">
  <link rel="icon" href="${up}favicon.ico" sizes="32x32">
  <link rel="icon" href="${up}assets/favicon.svg" type="image/svg+xml">
  <link rel="icon" href="${up}assets/favicon-96.png" type="image/png" sizes="96x96">
  <link rel="apple-touch-icon" href="${up}apple-touch-icon.png">
  <link rel="manifest" href="${up}site.webmanifest">
  <link rel="stylesheet" href="${up}assets/style.css">
  <script defer src="https://cloud.umami.is/script.js" data-website-id="db6cf766-8b99-4144-97fd-e89cac06c8fc"></script>
</head>
<body>
  <a class="skip" href="#answer">Skip to the answer</a>

  <header class="bar">
    <div class="wrap bar-inner">
      <a class="logo" href="${up}" data-umami-event="nav" data-umami-event-to="home">Does It Run Yet?</a>
      <div class="social">
        <a class="nav-icon" href="https://x.com/intent/user?screen_name=mcusson_" aria-label="@mcusson_ on X" title="@mcusson_ on X" data-umami-event="nav" data-umami-event-to="x"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg></a>
        <a class="nav-icon" href="https://github.com/PytechNo" aria-label="PytechNo on GitHub" title="PytechNo on GitHub" data-umami-event="nav" data-umami-event-to="github"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.105 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg></a>
      </div>
      <nav aria-label="Site">
        <a href="${up}#board" data-umami-event="nav" data-umami-event-to="board">Board</a>
        <a href="${up}#${hash}" data-umami-event="nav" data-umami-event-to="mypc">Can my PC run it?</a>
        <a href="${up}gpu/"${from === 'cards' ? ' aria-current="page"' : ''} data-umami-event="nav" data-umami-event-to="gpus">FPS by GPU</a>
        <a href="${up}#rules" data-umami-event="nav" data-umami-event-to="rules">Rules</a>
        <a class="nav-cta" href="${esc(run)}" data-umami-event="submit-run" data-umami-event-from="${from}-nav">Submit a run</a>
      </nav>
    </div>
  </header>

  <main>${main}
  </main>

  <footer class="foot">
    <div class="wrap">
      <p>Fan-made and unofficial. Not affiliated with Rockstar Games, Take-Two Interactive or Microsoft. Grand Theft Auto is their trademark. No ads, no affiliate links, no game files.</p>
      <p>Raw data: <a href="${up}data/reports.json">reports.json</a> and <a href="${up}data/status.json">status.json</a>. Source: <a href="https://github.com/PytechNo/doesitrunyet">GitHub</a>.</p>
    </div>
  </footer>
</body>
</html>
`;

// What the card search matches: maker and name, so "Radeon" finds every AMD card.
const findText = key => `${MAKER[key.split(' ')[0]] ?? ''} ${key}`;

// A search box over a list of cards: hides each [data-find] item whose text doesn't hold the search.
// Spaces and case don't count, so "rtx3060ti" finds the RTX 3060 Ti. Shown only once its script runs,
// so without scripts there's no box that does nothing.
const finder = list => `<div class="pc-form" role="search" id="gpu-find" hidden>
          <label>Find your card <input type="search" id="gpu-search" placeholder="RTX 3060, RX 7800 XT" autocomplete="off"></label>
        </div>
        <p class="pc-detected" id="gpu-count" aria-live="polite"></p>
        ${list}
        <script>
          const box = document.getElementById('gpu-search'), out = document.getElementById('gpu-count');
          const flat = s => s.toLowerCase().replace(/\\s+/g, '');
          const items = [...document.querySelectorAll('[data-find]')].map(el => [el, flat(el.dataset.find)]);
          document.getElementById('gpu-find').hidden = false;
          box.addEventListener('input', () => {
            const q = flat(box.value);
            let n = 0;
            for (const [el, text] of items) n += !(el.hidden = !text.includes(q));
            out.textContent = !q ? '' : n ? n + (n === 1 ? ' card' : ' cards') : 'No card matches "' + box.value.trim() + '".';
          });
        </script>`;

const missing = from => `<p class="mypc-intro">Card not here? Nobody has run GTA VI on it yet. <a href="${esc(runUrl())}" data-umami-event="submit-run" data-umami-event-from="${from}-missing">Submit a run</a>.</p>`;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// One card's page: the answer from its first row (fastest on the fixed test, if any), then every row.
// A card with no port at MIN_REPORTS yet (thin) lists every run it has, says "Too early" and stays out of search.
export function cardPage({ key, rows, all = rows, runs }, pages, updated) {
  const slug = cardSlug(key), top = rows[0], level = top && fpsLevel(top.fps), list = top ? rows : all;
  const question = `Can ${an(key)} run GTA VI on PC?`;
  const description = `What frame rate GTA VI's PC ports get on ${an(key)}: ${list.slice(0, 3).map(r => `${r.name} ${num(r.fps)} fps`).join(', ')}. Medians from testers, not README claims. No ads.`;
  const lede = !top ? `Only ${plural(runs, 'run')} so far. A verdict needs ${MIN_REPORTS} on one port, so take ${runs === 1 ? 'it' : 'these'} as a hint.`
    : top.fixed ? `On the fixed test, the fastest port is ${top.name}: ${num(top.fps)} fps, the ${who(top)}. That's ${FIXED}, ${RT[top.source]}.`
    : `The fastest port is ${top.name}: ${num(top.fps)} fps, the median of ${top.n} reports here at the testers' own settings.`;
  const intro = top
    ? `Each row is one port's median frame rate in the game world on ${esc(an(key))}, without frame generation. Fixed-test rows come first, fastest first: everyone ran ${FIXED}, so they compare across ports, though PortWatch Lab's testers play with ray tracing on and ours with it off, so its rows run a little low. Rows at testers' own settings link to every report behind them. PortWatch Lab publishes its medians but only its last 15 runs per port, so its rows link to no tests. A port's other tests there are on other cards or without a frame rate.`
    : `Each row is one port's frame rate in the game world on ${esc(an(key))}, without frame generation, from fewer than ${MIN_REPORTS} testers. Rows link to the reports behind them.`;
  const others = pages.filter(p => p.key !== key).map(p => `<a href="../${cardSlug(p.key)}/" data-find="${esc(findText(p.key))}" data-umami-event="card-other">${esc(p.key)}</a>`).join('\n          ');
  return shell({
    up: '../../', url: `${SITE}gpu/${slug}/`, title: `${question} Every port, measured`, ogTitle: question, description,
    verdict: top && tone(level), noindex: !top, hash: slug, run: runUrl(null, null, key), from: 'card', main: `
    <section class="hero card-hero" id="answer" aria-labelledby="question">
      <div class="wrap">
        <h1 id="question">${esc(question)}</h1>
        <p class="verdict">${top ? WORDS[level] : 'Too early'}</p>
        <p class="lede">${esc(lede)}</p>
        <p class="stamp">Updated ${day(updated)}.${top ? ` Each number is a median from ${MIN_REPORTS} or more testers.` : ''}</p>
      </div>
    </section>

    <section class="section" aria-labelledby="ports-title">
      <div class="wrap">
        <h2 id="ports-title">Every port on the ${esc(key)}</h2>
        <p class="mypc-intro">${intro}</p>
        <ol class="pc-reports">
          ${list.map(row).join('\n          ')}
        </ol>
        <p class="hero-cta">
          <a class="button" href="${esc(runUrl(null, null, key))}" data-umami-event="submit-run" data-umami-event-from="card">Add your ${esc(key)} run</a>
          <a href="../../#${slug}" data-umami-event="card-mypc">Check your RAM and one port at a time</a>
        </p>
      </div>
    </section>

    <section class="section mypc" aria-labelledby="cards-title">
      <div class="wrap">
        <h2 id="cards-title">Other cards</h2>
        ${finder(`<p class="card-list">
          ${others}
        </p>`)}
        <p class="mypc-intro"><a href="../" data-umami-event="card-all">See every card with its run count</a>.</p>
        ${missing('card')}
      </div>
    </section>`,
  });
}

// One card in the list: maker, name, run count and its verdict word, colored like the card page's.
const tile = p => {
  const top = p.rows[0], level = top && fpsLevel(top.fps), [brand, number] = p.key.split(' ');
  return `<li data-find="${esc(findText(p.key))}"><a class="gpu-tile" href="${cardSlug(p.key)}/"${top ? ` data-verdict="${tone(level)}"` : ''} data-umami-event="cards-card">
            <span class="gpu-num" aria-hidden="true">${esc(number)}</span>
            <span class="gpu-maker">${MAKER[brand] ?? ''}</span>
            <span class="gpu-name">${esc(p.key)}</span>
            <span class="gpu-runs"><strong>${p.runs}</strong> ${p.runs === 1 ? 'run' : 'runs'}</span>
            <span class="gpu-word">${top ? `${WORDS[level]} · ${num(top.fps)} fps` : 'Too early'}</span>
          </a></li>`;
};

// Every card page in one list, most runs first, linked from the home page so crawlers reach them without the sitemap.
export function cardIndex(pages, updated) {
  const question = 'Which graphics cards can run GTA VI on PC?';
  const count = source => pages.flatMap(p => p.all).filter(r => r.source === source).reduce((s, r) => s + r.n, 0);
  return shell({
    up: '../', url: `${SITE}gpu/`, title: `${question} Every card tested`, ogTitle: question,
    description: `What frame rate GTA VI's PC ports get on ${pages.length} graphics cards, one page per card. Medians from testers, not README claims. No ads.`,
    hash: 'mypc', run: runUrl(), from: 'cards', main: `
    <section class="hero card-hero" id="answer" aria-labelledby="question">
      <div class="wrap">
        <h1 id="question">${question}</h1>
        <p class="verdict">${plural(pages.length, 'card')}</p>
        <p class="lede">Every graphics card with a run on a live port: ${plural(count('ours'), 'report')} here and ${plural(count('lab'), 'test')} at PortWatch Lab, another site. Pick yours for its frame rates.</p>
        <p class="stamp">Updated ${day(updated)}.</p>
      </div>
    </section>

    <section class="section mypc" aria-labelledby="cards-title">
      <div class="wrap">
        <h2 id="cards-title">Most runs first</h2>
        <p class="mypc-intro">The word on each card is its verdict from the fastest port with ${MIN_REPORTS} or more runs on it. Too early means no port has that many yet.</p>
        ${finder(`<ul class="gpu-grid">
          ${[...pages].sort((a, b) => b.runs - a.runs).map(tile).join('\n          ')}
        </ul>`)}
        ${missing('cards')}
      </div>
    </section>`,
  });
}

export const sitemap = pages => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}</loc></url>
  <url><loc>${SITE}gpu/</loc></url>
${pages.filter(p => p.rows.length).map(p => `  <url><loc>${SITE}gpu/${cardSlug(p.key)}/</loc></url>`).join('\n')}
</urlset>
`;

// Every card someone reported or PortWatch Lab lists, kept when a live port has at least one run on it.
// rows: the medians from MIN_REPORTS up; all: every run, which the run count adds up.
export const cardPages = (reports, status, projects) =>
  [...new Set([...reports.map(r => r.gpu), ...(status.lab?.ports ?? []).flatMap(p => Object.keys(p.cards))].map(gpuKey).filter(Boolean))]
    .sort().map(key => {
      const all = cardRows(key, reports, status, projects, 1);
      return { key, rows: cardRows(key, reports, status, projects), all, runs: all.reduce((s, r) => s + r.n, 0) };
    }).filter(p => p.runs);

async function main() {
  const [{ projects }, { reports }, status] = await Promise.all([read('data/projects.json'), read('data/reports.json'), read('data/status.json').catch(() => ({}))]);
  const pages = cardPages(reports, status, projects);
  const updated = status.updated ?? new Date().toISOString();
  // gpu/ holds only build output, so a card that lost its rows loses its page.
  await rm(new URL('gpu/', ROOT), { recursive: true, force: true });
  for (const p of pages) {
    const dir = new URL(`gpu/${cardSlug(p.key)}/`, ROOT);
    await mkdir(dir, { recursive: true });
    await writeFile(new URL('index.html', dir), cardPage(p, pages, updated));
  }
  await mkdir(new URL('gpu/', ROOT), { recursive: true }); // no cards yet still leaves the list the home page links to
  await writeFile(new URL('gpu/index.html', ROOT), cardIndex(pages, updated));
  await writeFile(new URL('sitemap.xml', ROOT), sitemap(pages));
  console.log(`Built ${pages.length} card pages, their list and sitemap.xml.`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
