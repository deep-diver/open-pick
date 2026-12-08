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

With `HF_TOKEN` or `LLM_API_KEY` set, the job also asks a model to summarize each use case. It first fetches the discussion behind the item: the parent comments and replies for a Hacker News comment, the README or model card and the top comments for a Hacker News story, the full article for dev.to, the README for a GitHub repository, and the thread for a Mastodon post. The model then writes one sentence on what the person did with the model, or marks the item as not a use when nobody applies a model to get something done, as in announcements, questions, opinions, benchmark comparisons, research on the model itself, reports on speed or serving, or provider monitoring. Marked items stay in the data file so they are not judged again, but the site leaves them out and they do not count as mentions. Each item is summarized once. A failed call is retried on later runs, up to three times. When the brief in `scripts/llm.mjs` changes, bump the version number next to it and every item is summarized again. Without a key, use cases show their title.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

- **Radar**: a dense, sortable table of releases by period, type, and area. Click a row for linked news, Hacker News threads, Hub discussions, and other builds. News, Daily Papers, and what is trending sit below.
- **Use cases**: filter by area or source, search, or open every use case that mentions one model. Each row shows a model-written summary of the post and its thread. Click a row for the original quote.
- **Finder**: picks a task, language, hardware budget, and license, then queries the Hub API from the browser and ranks the results. Use-case mentions and discussion counts appear as columns.
- **Playbooks**: situation guides written by hand.

## Setup

The site works as soon as Pages is enabled for the `main` branch. The daily job needs no secrets, but these improve it. Add them under Settings, Secrets and variables, Actions.

| Name | Kind | Purpose |
|---|---|---|
| `HF_TOKEN` | Secret | Raises Hub API rate limits. When `LLM_API_KEY` is not set, it also lets the model summarize use cases through Hugging Face Inference Providers, which needs credits on the account. |
| `LLM_API_KEY` | Secret | Key for any OpenAI-compatible chat API. Turns on use-case summaries. |
| `LLM_BASE_URL` | Variable | Base URL of that API. Default: `https://router.huggingface.co/v1`. |
| `LLM_MODEL` | Variable | Model id. Default: `Qwen/Qwen4-35B-A3B`. |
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
- Use-case summaries are written by a model from the post and its thread, so they can be wrong. The original quote is one click away.
