// The site's "Submit your run" form posts here, so testers need no GitHub account. Each run becomes an issue on the repo,
// labelled "run", with the same headings as .github/ISSUE_TEMPLATE/run.yml: the scout reads it and a human reviews it
// like any other run. Nothing reaches the board without that review. Deploy: README, "Runs from the site's form".
import { gpuKey } from '../assets/board.js';

const REPO = 'PytechNo/doesitrunyet';
const SITE = 'https://doesitrunyet.com';

// One line, cut to length. A field can't start a heading the scout reads, and GitHub notifies anyone @mentioned
// in an issue, so a zero-width space after @ keeps a tester's text from pinging people.
const line = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max).replace(/@/g, '@\u200b');

// The issue for one run, or the error the form shows the tester.
export function runIssue(f, projects) {
  const port = projects.find(p => p.repo && p.repo.toLowerCase() === String(f.get('port') ?? '').toLowerCase());
  const gpu = line(f.get('gpu'), 80), card = gpuKey(gpu), fps = Number(f.get('fps')), shot = line(f.get('screenshot'), 300);
  if (!port) return { error: 'Pick a port from the list.' };
  if (!card) return { error: 'Name your graphics card, like RTX 5070 or RX 9070 XT.' };
  if (!(fps > 0 && fps <= 500)) return { error: 'Give the average fps as a number, like 17.4.' };
  if (f.get('test') !== 'on') return { error: 'Tick the box to say you followed the test.' };
  if (shot && !/^https:\/\/\S+$/.test(shot)) return { error: 'The screenshot needs to be a link starting with https://.' };
  // GitHub writes "_No response_" for a skipped field; the scout reads that as empty.
  const section = (title, value) => `### ${title}\n\n${value || '_No response_'}`;
  return {
    title: `Run: ${port.name} on ${card}`,
    labels: ['run'],
    body: [
      section('Port repo', port.repo),
      section('GPU and driver', gpu),
      section('Average fps in the game world', String(fps)),
      section('Test settings', '- [x] I followed the test.'),
      section('Screenshot with an fps overlay', shot),
      section('CPU', line(f.get('cpu'), 80)),
      section('RAM', line(f.get('ram'), 20)),
      section('RAM type', /^DDR[345]$/.exec(f.get('ramtype') ?? '')?.[0]),
      section('Operating system', line(f.get('os'), 20)),
      section('Port build or commit', line(f.get('build'), 60)),
      section('Your name', line(f.get('name'), 40)),
      // Last, so whatever it holds can't stand in for a heading above. The reviewer reads it.
      section('Notes', String(f.get('notes') ?? '').trim().slice(0, 1000).replace(/@/g, '@\u200b')),
      '_Sent from the form on doesitrunyet.com._',
    ].join('\n\n'),
  };
}

export default {
  async fetch(req, env) {
    const reply = (status, body) => Response.json(body, { status, headers: { 'Access-Control-Allow-Origin': SITE } });
    if (req.method !== 'POST') return reply(405, { error: 'Send the form with POST.' });
    const f = await req.formData().catch(() => null);
    if (!f) return reply(400, { error: "That wasn't a form." });
    // People never see this field; bots fill it in. They get a success and nothing is filed.
    if (f.get('website')) return reply(201, {});
    if (env.LIMIT && !(await env.LIMIT.limit({ key: req.headers.get('CF-Connecting-IP') ?? '' })).success)
      return reply(429, { error: 'Too many runs at once. Try again in a minute.' });
    const projects = await fetch(`${SITE}/data/projects.json`).then(r => r.json()).then(d => d.projects).catch(() => null);
    if (!projects) return reply(502, { error: "Couldn't load the list of ports. Try again in a minute." });
    const issue = runIssue(f, projects);
    if (issue.error) return reply(400, issue);
    const res = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'doesitrunyet-run-form' },
      body: JSON.stringify(issue),
    });
    if (!res.ok) {
      console.error(`GitHub issues: HTTP ${res.status} ${await res.text()}`);
      return reply(502, { error: "GitHub didn't take the run." });
    }
    return reply(201, { url: (await res.json()).html_url });
  },
};
