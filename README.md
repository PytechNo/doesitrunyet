# Does It Run Yet?

**Does GTA VI run on PC yet?** A one-page board of every serious port project, ranked on five wanted-level stars by **how far its own README says it gets, and how fast testers measure it**.

- 1 star: boots. 2: you control the player in the open world. 3: 15+ fps there. 4: 25+ fps, measured. 5: a story mission finished and 30+ fps, measured.
- Measured beats claimed: testers [submit runs](https://github.com/PytechNo/doesitrunyet/issues/new?template=run.yml) with one fixed test (below). Once 3 runs of a port on an RTX 5070 or RX 9070 XT (`REF_CARDS` in `assets/board.js`) are approved, its stars use their median frame rate instead of the README's. Until then they use PortWatch Lab's median, once 3 of its testers have run it on one of those cards: it's another site whose testers play at the same resolution and upscaling, though with ray tracing on since 16 December, so its numbers run a little low. With numbers on both cards, the RTX 5070's count. With neither, they use PortWatch's own estimate for its reference PC, an RTX 4070-class one, from 3 of its tests up (`EST_PC`): that card is slower than both, so the estimate errs low, and it still comes when the Lab's per-card API is down. An RX 9070 XT is a bit faster, so the two don't compare exactly. A README's own frame rate earns up to 3 stars, because READMEs claim about twice what testers get on the same card.
- The order follows PortWatch's race, the ranking on its homepage: the ports it counts (25 testers up, every part of its score measured, not under review) go first, best Lab score first, more testers on a tie (`byRace`). Taken-down ports still go last, and a few builds in its race aren't here: ones with no public repo, and ones taken down. Then the rest by stars. Same stars? Measured ports go first, fastest first, then the rest by GitHub stars (or the stars where a port moved, like CodeFloe). README frame rates come from each project's own PC, so they don't compare across projects. Repos taken down or deleted go last: the board shows 3 of them, and the rest behind a "Load more" button.
- The answer at the top is the best project's level: Not yet, Barely, Sort of, Almost, Yes. Video links are shown where a project has one.
- **No ads, no affiliate links, no cookies, no game files.** Visits and clicks are counted with cookie-free [Umami](https://umami.is). MIT-licensed: if this site ever sells out, fork it.

## How it works

| File | What it is | Who edits it |
|---|---|---|
| `data/projects.json` | Tracked projects, their claims and proof links, plus scout search terms and ignored repos | A human |
| `data/reports.json` | Approved runs and reports: port, graphics card, CPU, frame rate, and whether it used the fixed test. They feed "Can my PC run it?", and fixed-test runs on the RTX 5070 and RX 9070 XT feed the stars | A human |
| `data/status.json` | Stars, last push, takedowns, README changes, new candidate repos and reports, PortWatch Lab frame rates per card and race scores | The scout |
| `data/lab-runs.json` | Every PortWatch Lab run seen on a tracked port, with its card and CPU. Not used by the page yet | `node scripts/scout.mjs lab`, every 30 minutes |
| `.github/ISSUE_TEMPLATE/run.yml` | The "Submit a run" form on GitHub, with the fixed test | — |
| `worker/` | The endpoint behind the page's own run form: files each run as an issue (Cloudflare Worker) | — |
| `scripts/scout.mjs` | Refreshes `status.json` from the GitHub API, and a Forgejo host's (CodeFloe, Codeberg) for a project there | — |
| `assets/board.js` | Ranking and verdict rules | — |

The `Scout and deploy` workflow runs every 3 hours: tests, scout, commit `status.json`, deploy to GitHub Pages. A push to `main` just redeploys. The deploy adds the commit's short hash to the links to `app.js`, `board.js` and `style.css` (`?v=…`), so a browser holding old copies fetches new ones; it fails if those links stop matching.

The scout never edits claims. When a tracked README changes, the board shows "README changed, re-check due" until someone re-reads it and updates `checked` in `projects.json` (a date, or a UTC time like `2026-12-01T00:40:00Z` when the README changed that same day). Rows of repos taken down or deleted never show it, since their README can't be re-read; their entries keep what was last checked. Parts a project's own scripts rewrite on every commit don't count as a change: blocks between `<!-- name:start -->` and `<!-- name:end -->` (or `name-start` / `name-end`, but not `prettier-ignore`), and lines listing 10 or more GitHub profiles, like a thank-you list. A claim inside one of those flags nothing, so a re-check reads the whole README. New repos land in `status.json` → `candidates`. So do the builds PortWatch Lab tests that aren't in `projects.json` or `ignore`, listed first with their Lab id as `lab` (`labCandidates`): search missed larp, the Lab's top build, until 7 December. A search in `queries` can be `user:<name>`, to catch an author's repo after a takedown: `user:trustno1-coder` waits for VIctory on NVIDIA, whose author said it will come back to GitHub renamed; it came back as Darner on Codeberg first, then moved to CodeFloe (see "Projects off GitHub"). They aren't shown or linked until a human moves them into `projects`, or into `ignore`.

### Steps

Set `claimed` to the furthest step the README states: `boots` → `menu` → `ingame` → `mission`. Put the frame rate the README gives for open-world play first in `fps` (the stars read the first number). `proof` is an optional video URL. `assets/board.js` turns these into stars.

`pin` (1, 2, …) places a live project at that spot on the board by hand, above PortWatch's race and the rest, tagged "Editor's pick" (`byPinned`). Its stars, the "Most optimized" order and the answer at the top still follow the rules. None has one since 17 December, when the board began following PortWatch's race.

`gpu` is the card that frame rate was measured on, written the way `gpuKey` gives it (`RTX 4070 Super`). It feeds the optimized score: the fps scaled up to an RTX 5090 with `POWER` in `assets/board.js`, from Tom's Hardware's rasterization table at 1440p Ultra. A card missing from `POWER` gets no score until you add its number from that table. Leave `gpu` out when the README doesn't say which card its frame rate is from.

### Private builds

A build with no public repo or download goes in `projects` with `link` (the author's public post) instead of `repo`, and earns stars from that post the way others earn them from a README. Its row links the post, is tagged "Not released" and has no "Submit a run" link. The scout skips it, and it never shows in "Can my PC run it?" or on card pages, since nobody else can test it, so it can't pass 3 stars. When it goes public, swap `link` for its `repo`.

### Projects off GitHub

A project that moved from GitHub to a Forgejo host, such as Codeberg or CodeFloe, keeps its `repo` and adds `forge`, its host and path there: VIctory on NVIDIA has `"forge": "codefloe.com/TrustNo1/Darner"`. `repo` stays its name everywhere else: reports, runs, the run form, PortWatch Lab and `status.json` go by it, so the reports filed on GitHub stay with it. (A project that was never on GitHub gives its `owner/name` on the host as `repo` too.) The scout reads it from that host's API instead of GitHub's: stars, last push (Forgejo's `updated_at`, which some settings changes also move), gone, taken down or archived, and the README with the same rules as on GitHub. `status.json` notes where with `from`; the first read on a new host flags no re-check, since moving isn't a new claim, so re-read the README when you set or change `forge`. Its row links the host and shows its stars there, and it stays in "Can my PC run it?", the card pages and the run form like any live port. A run filed on GitHub may name it by its GitHub repo, its path on the host, or a path in `aka`, the ones it had before: Darner keeps `"aka": ["TrustNo1-Coder/Darner"]` from its day on Codeberg. When a project moves hosts again, change `forge` and put its old path in `aka`. The scout reads issues on GitHub only, so reports in a moved project's own issues aren't suggested yet.

### Submit a run: the fixed test

Testers send runs from the form on the page (`#submit`, no account needed), or from the [GitHub issue form]({RUN}) (label `run`; create that label in the repo, or GitHub won't add it). Both ask for the same test, so runs compare across ports and with PortWatch Lab's:

- Rendered at 1440p and upscaled to 4K: DLSS or FSR Quality, or XeSS Ultra Quality.
- Frame generation off, ray tracing off.
- After a minute in the open world, 60 seconds outdoors, driving if the port lets you, otherwise walking or turning the camera, as at PortWatch Lab. The average fps over those 60 seconds comes from CapFrameX, PresentMon or Afterburner, or six overlay readings, one every 10 seconds.

Both forms ask for only the port, the card, the fps and one box saying the tester followed the test; the GitHub form adds a box for "no game files". Every other field is optional and on show, nothing folded away: CPU, RAM, RAM type and operating system each have their own (RAM, RAM type and OS are pick-lists; RAM type is DDR5, DDR4, DDR3 or "Not sure", which the site's form files as no answer and the GitHub form as "Not sure", and stays in the issue for the reviewer: `parseReport` doesn't read it), then the port's build, a name and notes. Issues filed before 2 December have one "CPU, RAM and Windows version" field instead, and the scout still reads it. A screenshot with the fps overlay is optional: a run from either form comes out of the scout as `standard: true` only with the box ticked and a screenshot, so only those feed the stars. Without one, a run can still go into "Can my PC run it?". Reports from a port's own issues are never standard: their testers pick their own settings.

### Runs from the site's form

The page posts the form to a Cloudflare Worker (`worker/index.js`) at `api.doesitrunyet.com`. It checks the run (a port in `projects.json`, a card `gpuKey` can read, an fps from 0 to 500, the test box, a screenshot link that starts with `https://`) and files it as an issue labelled `run`, with the same headings as the GitHub form, so the scout reads it the same way. The issue's author is the token's owner, so the scout takes `by` from its "Your name" field. Hidden from people, a `website` field catches bots, and one address may send 3 runs a minute. If the Worker can't take a run, the page offers the GitHub form with the port and card filled in.

To deploy it, once:

1. Create a fine-grained GitHub token: repository access to `PytechNo/doesitrunyet` only, permission Issues: read and write.
2. From `worker/`: `npx wrangler deploy` (it claims `api.doesitrunyet.com` in the Cloudflare zone), then `npx wrangler secret put GITHUB_TOKEN` and paste the token.

Until it's deployed, sending a run from the page fails and the page points to the GitHub form instead.

### Can my PC run it?

The page reads the visitor's graphics card from WebGL (Chrome and Edge name it; other browsers fall back to a list) and asks for RAM. Then the visitor picks a port, so one port's numbers never mix with another's. The list holds only the ports tested on that card at least once, here or at PortWatch Lab, most tested first (`portsOn` in `assets/board.js`); a card no port has been tested on gets "Not tested yet" and the run form. It answers from `data/reports.json`: the median frame rate of that port's reports for the same card, fixed test or not, on the same fps steps as the stars. From 3 reports for a card it gives a full answer. With fewer, PortWatch Lab's median for that port and card answers instead, once it has 3 tests (`pcVerdict` in `assets/board.js`). With under 3 on both sides, the side with more runs still answers (ours on a tie), marked "Early answer" with a dashed top edge: one run gives a different word than its setup's median about 1 time in 3 (counted on 2 December), so the page says it could be a step off. The stars and card pages still need 3. The two sources are never mixed, since the Lab publishes medians but only its last 15 runs per port (the `recent` list in its stats), not every test behind them. VIctory on NVIDIA's README asks for an RTX card and 32 GB of RAM, so only its answer warns about those. The answer panel shows the word, the typical frame rate, what it rests on and the fps steps; under it, our reports for that port and card with each tester's CPU and RAM, newest first. When the Lab answers, the page says those reports aren't part of the answer. The CPU is shown, not matched: on 2 December, the 203 runs naming a CPU fell into 187 card, port and CPU setups, and only 15 setups had more than one run.

The scout reads the `report`, `performance` and `run` issues of each GitHub repo in `sources` (VIctory on NVIDIA's old repo, VIctory-SandBar's and this one), skipping one that's taken down or deleted. Darner's issues on CodeFloe aren't read: that needs Forgejo's issues API, and `npm test` only takes report URLs on GitHub for now. Ports taken down, and their reports, leave "Can my PC run it?"; the reports stay in `reports.json` in case the repo comes back. It lists the ones naming a card, a frame rate and a live port from `projects.json` in `status.json` → `reportCandidates`. `port` comes from the run form, or is the repo the issue is on. To approve one, copy it into `reports` (drop `by` and `title`) and check it against the issue:

- `fps` is the frame rate in the game world with frame generation off. Use the median or average the issue gives, else the middle of its range. Skip menu-only, cutscene-only, frame-generation-only and broken-picture numbers.
- For a run from either form, check the screenshot: the overlay should show about the frame rate given, in the open world. If it doesn't look like the fixed test, approve it with `standard` set to `false`, or reject it. A run without a screenshot comes in as `standard: false`.
- One report per person per card and port: keep their latest.
- `gpu` is written the way `gpuKey` gives it, and `port` is a repo in `projects.json` (`npm test` checks both, and that only this repo's issues are `standard`).
- `cpu` is the tester's processor the way `cpuKey` in `scripts/scout.mjs` writes it (PortWatch Lab's spelling, like `Ryzen 7 5800X3D` or `Core i5-13600K`), or `null` when the issue names no model. `npm test` checks it. The VIctory on NVIDIA reports filed before its takedown got theirs from the Wayback Machine's copies of the issues; the 9 with no readable copy, and the ones naming only a generation ("i5 10th gen"), are `null`.

Put the URLs you reject in `ignore`.

Beside the answer, "Fastest ports on your card" lists the card page's rows (`cardRows`: 3 runs up, one per port, fixed-test medians first), and picking one switches the answer to it. PortWatch Lab is credited in plain text, not linked (see "Sponsored by nobody"). Everyone there plays at 1440p upscaled to 4K without frame generation, and since 16 December with ray tracing on (the Lab dropped its ray-tracing-off mode then; ours stays off), so one card's numbers compare across ports there. The scout reads each build's public stats (`/api/lab/stats/<build>`: the last 30 days, ray tracing on, the 12 most-reported cards per build) into `status.json` → `lab`, plus `total`, every report on the build there, which the page shows beside each median so the gap with PortWatch's own count is visible. It keeps only builds whose repo is a live project in `projects.json`, so an untracked or torrent-only build never shows; an untracked one with a repo becomes a candidate instead. The scout also reads PortWatch's static scores file (`/data/community.json`, `labEstimates`) into `status.json` → `labEstimates`: one frame rate per build, ray tracing on, PortWatch's estimate for an RTX 4070-class PC, plus its race: the Lab score, testers and whether its homepage counts the build (`labRace`, PortWatch's own rule: 25 testers, every part of a Playable build's score measured, and not under review for reports from new accounts). The board's order follows that race (`raceOf`, `byRace`). The stars fall back to the frame rate, and while the API is down that file lists the Lab's builds for `labCandidates` too. A build the Lab lists with no repo matches the project whose `lab` is its Lab id (`labProject`): Darner's is `darner`, since the Lab stopped naming a repo for it once its own was gone and it won't name a mirror. A port needs 3 reports on a card to be listed. The Lab names testers' CPUs only in each build's `recent` list, its last 15 runs, and caches its stats for 5 minutes. Its busiest ports fill those 15 in 3 or 4 hours, faster than the scout runs, so the `PortWatch runs` workflow (`.github/workflows/lab.yml`) runs `node scripts/scout.mjs lab` every 30 minutes: it adds the new ones to `data/lab-runs.json` (`addRuns`), one run per line, newest first, and commits the file when it changed. Only that job writes the file, so it never clashes with the scout's commits; it takes live ports from the last `status.json` and makes no GitHub calls. GitHub often starts scheduled jobs late, so the gap can stretch. Its medians are per card only.

### Card links and card pages

Picking a card puts its link in the address bar (`#rtx-3060`), and opening that link picks the card and scrolls to the answer, so an answer can be shared.

`npm run build` (`scripts/build.mjs`) writes one page per card to `gpu/<card>/index.html`, like "Can an RTX 3060 run GTA VI on PC?", plus `sitemap.xml` listing them. A card gets a page once one live port has 3 reports on it here, or 3 tests at PortWatch Lab (`cardRows` in `assets/board.js`). Each row is one port's median. Fixed-test rows come first, and rows from our reports link every issue behind them. The deploy builds after the scout, so pages follow the data every 3 hours. `gpu/` and `sitemap.xml` are build output and aren't committed.

## Deploy

1. Push this folder to a GitHub repo named `doesitrunyet` (or change the GitHub links in `index.html`).
2. **Settings → Pages → Source: GitHub Actions.**
3. **Actions → Scout and deploy → Run workflow.**
4. Custom domain: **Settings → Pages → Custom domain**, then point the domain's DNS at GitHub Pages.

## Run locally

```sh
npm test
GITHUB_TOKEN=$(gh auth token) npm run scout   # optional: refresh data
npm run build                                 # card pages and sitemap.xml
python -m http.server 8000                    # then open http://localhost:8000
```

Node 20+, no dependencies.

## Disclaimer

Fan-made and unofficial. Not affiliated with Rockstar Games, Take-Two Interactive or Microsoft. Claims are quoted from public READMEs and may be wrong. Project maintainers can open an issue to fix an entry.
