# open-pick

Which open model or dataset should I use for this situation?

open-pick is a static site, rebuilt every day, with two jobs:

1. **Keep up with the pace of releases.** A daily job watches the Hugging Face Hub for new models and datasets from trusted labs, spots community releases that are gaining traction, and attaches related news, Hacker News threads, and Hub discussions.
2. **Collect real use cases.** The same job gathers posts, projects, and write-ups where people say what they built with a specific open model or dataset, then counts those mentions as evidence.

The site turns that into three tools: a **release radar**, a **use-case browser**, and a **finder** that ranks live Hub results for a situation you describe with a few choices.

Site: https://deep-diver.github.io/open-pick/

## How the daily job works

`scripts/daily.mjs` runs once a day in GitHub Actions (Node 22, no dependencies) and commits its output to `data/`.

| Step | What it does | Sources |
|---|---|---|
| Releases | New repos from the orgs in `config/orgs.txt`, plus new community repos that already have likes, downloads, or a trending score | Hub API |
| Context | News, blog posts, and Hacker News stories linked to a release by name | Feeds in `config/sources.json`, Google News, Bing News, Hacker News |
| Papers | The Hub's Daily Papers | Hub API |
| Use cases | Posts and projects that name a specific model, checked against real repo ids | Hacker News stories and comments, GitHub, dev.to, Mastodon, Reddit (optional) |
| Evidence | Mentions per model and dataset, plus active Hub discussion threads | Derived |
| Playbooks | Live stats for each playbook pick, and new releases in the same task | `playbooks/*.json`, Hub API |

Each run merges with the previous day, so `firstSeen` is stable and the home page can show what is new since a visitor's last visit. Releases are kept for 45 days, use cases for 90.

Model names in free text ("Qwen 3.8 27B", "whisper large v3") are matched against the names of known repos and resolved to a repo id. Repo ids that come from links but are not known yet are checked against the Hub before they are counted.

If an LLM key is configured, the job also asks a model to write a one-sentence "why it matters" for the top releases, using the start of each model card, and to confirm that each use case really is one. Each use case is reviewed once, and rejections are remembered in `data/rejected.json` so later runs do not judge them again. Without a key everything still runs on rules.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

- **Radar**: a dense, sortable table of releases by period, type, and area. Click a row for linked news, Hacker News threads, Hub discussions, and other builds. News, Daily Papers, and what is trending sit below.
- **Use cases**: filter by area or source, search, or open every use case that mentions one model. Click a row for the quote.
- **Finder**: picks a task, language, hardware budget, and license, then queries the Hub API from the browser and ranks the results. Use-case mentions and discussion counts appear as columns.
- **Playbooks**: situation guides written by hand.

## Setup

The site works as soon as Pages is enabled for the `main` branch. The daily job needs no secrets, but these improve it. Add them under Settings, Secrets and variables, Actions.

| Name | Kind | Purpose |
|---|---|---|
| `HF_TOKEN` | Secret | Raises Hub API rate limits. |
| `LLM_API_KEY` | Secret | Key for any OpenAI-compatible chat API. The model step stays off until this is set. |
| `LLM_BASE_URL` | Variable | Base URL of that API. Default: `https://router.huggingface.co/v1`. |
| `LLM_MODEL` | Variable | Model id. Default: `openai/gpt-oss-20b`. |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Secrets | A free Reddit "script" app, for r/LocalLLaMA and friends. |

Without a Reddit app, Reddit is skipped. There is no free route to X/Twitter.

## Configure

- `config/orgs.txt`: one Hub org per line, case-sensitive. Check with `node scripts/check-orgs.mjs`.
- `config/sources.json`: feeds, news searches, Hacker News queries, Mastodon tags, dev.to tags, GitHub searches.
- `config/tasks.json`: the task list used by the finder and for classifying use cases.

## Write a playbook

Copy `playbooks/_template.json`, fill it in, and set `"status": "published"` once the picks are reviewed. Unreviewed files show a draft warning on the site.

## Run locally

```
node scripts/daily.mjs
python3 -m http.server 8000
```

## Limits

- Hub metadata is self-declared. Models and datasets without language or license tags cannot be filtered on those fields.
- The finder ranks by downloads, likes, trending, and collected mentions. It does not read benchmark scores.
- GitHub disables scheduled workflows in a repository after 60 days without activity. Re-enable the workflow or push a commit if that happens.
- Use-case text is quoted from its source under fair use. Each item links back to the original.
