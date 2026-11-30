# Does It Run Yet?

**Does GTA VI run on PC yet?** A one-page board of every serious port project, ranked on five wanted-level stars by **how far its own README says it gets, and how fast testers measure it**.

- 1 star: boots. 2: you control the player in the open world. 3: 15+ fps there. 4: 25+ fps, measured. 5: a story mission finished and 30+ fps, measured.
- Measured beats claimed: once 3 PortWatch Lab testers have run a port on an RTX 5070 (`REF_CARD` in `assets/board.js`), its stars use their median frame rate instead of the README's. A README's own frame rate earns up to 3 stars, because READMEs claim about twice what testers get on the same card.
- Same stars? Measured ports go first, fastest first, then the rest by GitHub stars. README frame rates come from each project's own PC, so they don't compare across projects.
- The answer at the top is the best project's level: Not yet, Barely, Sort of, Almost, Yes. Video links are shown where a project has one.
- **No ads, no affiliate links, no cookies, no game files.** Visits and clicks are counted with cookie-free [Umami](https://umami.is). MIT-licensed: if this site ever sells out, fork it.

## How it works

| File | What it is | Who edits it |
|---|---|---|
| `data/projects.json` | Tracked projects, their claims and proof links, plus scout search terms and ignored repos | A human |
| `data/reports.json` | Frame rates people reported for their graphics card, for "Can my PC run it?" | A human |
| `data/status.json` | Stars, last push, takedowns, README changes, new candidate repos and reports, PortWatch Lab frame rates per card | The scout |
| `scripts/scout.mjs` | Refreshes `status.json` from the GitHub API | — |
| `assets/board.js` | Ranking and verdict rules | — |

The `Scout and deploy` workflow runs every 3 hours: tests, scout, commit `status.json`, deploy to GitHub Pages. A push to `main` just redeploys.

The scout never edits claims. When a tracked README changes, the board shows "README changed, re-check due" until someone re-reads it and updates `checked` in `projects.json`. New repos land in `status.json` → `candidates`. They aren't shown or linked until a human moves them into `projects`, or into `ignore`.

### Steps

Set `claimed` to the furthest step the README states: `boots` → `menu` → `ingame` → `mission`. Put the frame rate the README gives for open-world play first in `fps` (the stars read the first number). `proof` is an optional video URL. `assets/board.js` turns these into stars.

`gpu` is the card that frame rate was measured on, written the way `gpuKey` gives it (`RTX 4070 Super`). It feeds the optimized score: the fps scaled up to an RTX 5090 with `POWER` in `assets/board.js`, from Tom's Hardware's rasterization table at 1440p Ultra. A card missing from `POWER` gets no score until you add its number from that table. Leave `gpu` out when the README doesn't say which card its frame rate is from.

### Can my PC run it?

The page reads the visitor's graphics card from WebGL (Chrome and Edge name it; other browsers fall back to a list) and asks for RAM. It answers from `data/reports.json`: the median frame rate of reports for the same card, on the same fps steps as the stars. It needs 3 reports for a card before it gives an answer.

The scout reads the `report` and `performance` issues of each repo in `sources` and lists the ones naming a card and a frame rate in `status.json` → `reportCandidates`. To approve one, copy it into `reports` (drop `by` and `title`) and check it against the issue:

- `fps` is the frame rate in the game world with frame generation off. Use the median or average the issue gives, else the middle of its range. Skip menu-only, cutscene-only, frame-generation-only and broken-picture numbers.
- One report per person per card: keep their latest.
- `gpu` is written the way `gpuKey` gives it (`npm test` checks this).

Put the URLs you reject in `ignore`.

Under the answer, the page names the fastest port on the visitor's card, from PortWatch Lab (credited in plain text, not linked: see "Sponsored by nobody"). Everyone there plays at 1440p upscaled to 4K without frame generation, so one card's numbers compare across ports. The scout reads each build's public stats (`/api/lab/stats/<build>`: the last 30 days, ray tracing off, the 12 most-reported cards per build) into `status.json` → `lab`. It keeps only builds whose repo is a live project in `projects.json`, so an untracked or torrent-only build never shows. A port needs 3 reports on a card to be listed.

## Deploy

1. Push this folder to a GitHub repo named `doesitrunyet` (or change the GitHub links in `index.html`).
2. **Settings → Pages → Source: GitHub Actions.**
3. **Actions → Scout and deploy → Run workflow.**
4. Custom domain: **Settings → Pages → Custom domain**, then point the domain's DNS at GitHub Pages.

## Run locally

```sh
npm test
GITHUB_TOKEN=$(gh auth token) npm run scout   # optional: refresh data
python -m http.server 8000                    # then open http://localhost:8000
```

Node 20+, no dependencies.

## Disclaimer

Fan-made and unofficial. Not affiliated with Rockstar Games, Take-Two Interactive or Microsoft. Claims are quoted from public READMEs and may be wrong. Project maintainers can open an issue to fix an entry.
