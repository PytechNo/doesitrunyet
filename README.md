# Does It Run Yet?

**Does GTA VI run on PC yet?** A one-page board of every serious port project, ranked by what has been **shown on video**, not what has been claimed.

- Each project gets up to five wanted-level stars: boots, main menu, in the world, a mission done, 30 fps.
- **Claims** (outlined stars) come from each project's own README. They're shown, never counted.
- **Proof** (gold stars) is a public video of the step happening. Only proof moves the answer at the top.
- **No ads, no affiliate links, no trackers, no game files.** MIT-licensed: if this site ever sells out, fork it.

## How it works

| File | What it is | Who edits it |
|---|---|---|
| `data/projects.json` | Tracked projects, their claims and proof links, plus scout search terms and ignored repos | A human |
| `data/status.json` | Stars, last push, takedowns, README changes, new candidate repos | The scout |
| `scripts/scout.mjs` | Refreshes `status.json` from the GitHub API | — |
| `assets/board.js` | Ranking and verdict rules | — |

The `Scout and deploy` workflow runs every 3 hours: tests, scout, commit `status.json`, deploy to GitHub Pages. A push to `main` just redeploys.

The scout never edits claims. When a tracked README changes, the board shows "README changed, re-check due" until someone re-reads it and updates `checked` in `projects.json`. New repos land in `status.json` → `candidates`. They aren't shown or linked until a human moves them into `projects`, or into `ignore`.

### Steps

`boots` → `menu` → `ingame` → `mission` → `fps30`. Set `claimed` to the furthest step the README states. Set `proven` and `proof` (a video URL) only after watching the video.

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
