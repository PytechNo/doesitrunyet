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
const WHO = { ours: 'reports here', lab: 'tests at PortWatch Lab, another site' };
const FIXED = '1440p upscaled to 4K, without frame generation or ray tracing';

const row = r => `<li><strong>${num(r.fps)} fps</strong> · <a href="https://github.com/${esc(r.repo)}" data-umami-event="card-port" data-umami-event-repo="${esc(r.repo)}">${esc(r.name)}</a>` +
  ` · median of ${r.n} ${WHO[r.source]}${r.total ? ` (${r.total} there in all)` : ''} · ${r.fixed ? 'fixed test' : "testers' own settings"}` +
  (r.reports ? ` · ${r.reports.map(x => `<a href="${esc(x.url)}" data-umami-event="card-report">#${esc(x.url.split('/').pop())}</a>`).join(' ')}` : '') + '</li>';

// Head, bar and footer around a card page or the card list. up: the way back to the site root.
const shell = ({ up, url, title, ogTitle, description, verdict, hash, run, from, main }) => `<!doctype html>
<html lang="en"${verdict ? ` data-verdict="${verdict}"` : ''}>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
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
      <nav aria-label="Site">
        <a href="${up}#board" data-umami-event="nav" data-umami-event-to="board">Board</a>
        <a href="${up}#${hash}" data-umami-event="nav" data-umami-event-to="mypc">My PC</a>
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

const missing = from => `<p class="mypc-intro">Card not here? Nobody has tested it ${MIN_REPORTS} times on one port yet. <a href="${esc(runUrl())}" data-umami-event="submit-run" data-umami-event-from="${from}-missing">Submit a run</a>.</p>`;

// One card's page: the answer from its first row (fastest on the fixed test, if any), then every row.
export function cardPage({ key, rows }, pages, updated) {
  const slug = cardSlug(key), top = rows[0], level = fpsLevel(top.fps);
  const question = `Can ${an(key)} run GTA VI on PC?`;
  const description = `What frame rate GTA VI's PC ports get on ${an(key)}: ${rows.slice(0, 3).map(r => `${r.name} ${num(r.fps)} fps`).join(', ')}. Medians from testers, not README claims. No ads.`;
  const lede = top.fixed
    ? `On the fixed test, the fastest port is ${top.name}: ${num(top.fps)} fps, the median of ${top.n} ${WHO[top.source]}. That's ${FIXED}.`
    : `The fastest port is ${top.name}: ${num(top.fps)} fps, the median of ${top.n} reports here at the testers' own settings.`;
  const others = pages.filter(p => p.key !== key).map(p => `<a href="../${cardSlug(p.key)}/" data-umami-event="card-other">${esc(p.key)}</a>`).join('\n          ');
  return shell({
    up: '../../', url: `${SITE}gpu/${slug}/`, title: `${question} Every port, measured`, ogTitle: question, description,
    verdict: level === 5 ? 'yes' : level >= 3 ? 'sortof' : 'no', hash: slug, run: runUrl(null, null, key), from: 'card', main: `
    <section class="hero card-hero" id="answer" aria-labelledby="question">
      <div class="wrap">
        <h1 id="question">${esc(question)}</h1>
        <p class="verdict">${WORDS[level]}</p>
        <p class="lede">${esc(lede)}</p>
        <p class="stamp">Updated ${day(updated)}. Each number is a median from ${MIN_REPORTS} or more testers.</p>
      </div>
    </section>

    <section class="section" aria-labelledby="ports-title">
      <div class="wrap">
        <h2 id="ports-title">Every port on the ${esc(key)}</h2>
        <p class="mypc-intro">Each row is one port's median frame rate in the game world on ${esc(an(key))}, without frame generation. Fixed-test rows come first, fastest first: everyone ran ${FIXED}, so they compare across ports. Rows at testers' own settings link to every report behind them. PortWatch Lab publishes only its medians. A port's other tests there are on other cards, with ray tracing on, or without a frame rate.</p>
        <ol class="pc-reports">
          ${rows.map(row).join('\n          ')}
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
        <p class="card-list">
          ${others}
        </p>
        ${missing('card')}
      </div>
    </section>`,
  });
}

// Every card page in one list, linked from the home page so crawlers reach them without the sitemap.
export function cardIndex(pages, updated) {
  const question = 'Which graphics cards can run GTA VI on PC?';
  const links = pages.map(p => `<a href="${cardSlug(p.key)}/" data-umami-event="cards-card">${esc(p.key)}</a>`).join('\n          ');
  return shell({
    up: '../', url: `${SITE}gpu/`, title: `${question} Every card tested`, ogTitle: question,
    description: `What frame rate GTA VI's PC ports get on ${pages.length} graphics cards, one page per card. Medians from testers, not README claims. No ads.`,
    hash: 'mypc', run: runUrl(), from: 'cards', main: `
    <section class="hero card-hero" id="answer" aria-labelledby="question">
      <div class="wrap">
        <h1 id="question">${question}</h1>
        <p class="lede">Each card here has a page with every port's median frame rate on it, from ${MIN_REPORTS} or more testers.</p>
        <p class="stamp">Updated ${day(updated)}.</p>
      </div>
    </section>

    <section class="section mypc" aria-labelledby="cards-title">
      <div class="wrap">
        <h2 id="cards-title">${pages.length} cards tested</h2>
        <p class="card-list">
          ${links}
        </p>
        ${missing('cards')}
      </div>
    </section>`,
  });
}

export const sitemap = pages => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}</loc></url>
  <url><loc>${SITE}gpu/</loc></url>
${pages.map(p => `  <url><loc>${SITE}gpu/${cardSlug(p.key)}/</loc></url>`).join('\n')}
</urlset>
`;

// Every card someone reported or PortWatch Lab lists, kept when at least one port has a row on it.
export const cardPages = (reports, status, projects) =>
  [...new Set([...reports.map(r => r.gpu), ...(status.lab?.ports ?? []).flatMap(p => Object.keys(p.cards))].map(gpuKey).filter(Boolean))]
    .sort().map(key => ({ key, rows: cardRows(key, reports, status, projects) })).filter(p => p.rows.length);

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
