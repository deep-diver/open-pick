# open-pick

What do people actually do with open models and datasets?

open-pick is a site for browsing real use cases of open AI models and datasets, collected once a day. Each row is a one-sentence summary of what the person did, written by a model from the post and its thread. Click a row for the original quote.

Site: https://deep-diver.github.io/open-pick/

## What counts as a use case

Someone applying a model or dataset to get something done: writing or reviewing code, running an agent, transcribing, answering questions, building an app or product with it, or fine-tuning it for a purpose.

Left out: announcements and releases, questions, opinions, comparisons of benchmark scores, research on the model itself, reports on speed or serving, and provider monitoring.

## How the daily job works

`scripts/daily.mjs` runs once a day in GitHub Actions (Node 22, no dependencies) and commits its output to `data/`.

| Step | What it does | Sources |
|---|---|---|
| Collect | Finds posts that name a specific model | Hacker News stories and comments, Mastodon tags, dev.to tags, GitHub search, Reddit (optional) |
| Resolve | Turns model names in free text ("Qwen 3.8 27B") into Hub repo ids | Links to the Hub, Hub search for known model families, trending models, models named by earlier use cases |
| Summarize | Fetches the discussion behind each item and asks a model for one sentence | Hub API, Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Write | Merges with the previous day and writes `data/use-cases.json` | Derived |

Each run merges with the previous day, so `firstSeen` is stable. Use cases are kept for 90 days.

With `HF_TOKEN` or `LLM_API_KEY` set, the job asks a model to summarize each use case. It first fetches the discussion behind the item: the parent comments and replies for a Hacker News comment, the README or model card and the top comments for a Hacker News story, the full article for dev.to, the README for a GitHub repository, and the thread for a Mastodon post. The model then writes one sentence on what the person did with the model, or marks the item as not a use when nobody applies a model to get something done. For a use case it also judges how it went: works, mixed, or problems. Marked items stay in the data file so they are not judged again, but the site leaves them out. Each item is summarized once. A failed call is retried on later runs, up to three times. When the brief in `scripts/llm.mjs` changes, bump the version number next to it and every item is summarized again. Without a key, use cases show their title.

The search behind a busy topic returns hundreds of comments a day, so the job follows the result pages instead of taking only the newest ones.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

A left rail lists results, areas, tasks, models, and sources with counts, and each count reflects the other filters that are on. The toolbar searches the summaries and narrows the list to the last 24 hours, 7 days, or 30 days. Click a model to see every use case that mentions it.

Color carries meaning and nothing else. Each row starts with a sign for how it went, green for works, amber for mixed, and red for problems, always with its label. Model names are highlighted inside the summary, and figures with a share, size, or unit are set in bold. An orange dot marks a use case added in the last 24 hours.

## Sample data

`demo/` holds the same explorer filled with about a hundred sample use cases, so you can see what it looks like when every area and task has content. It lives at `/demo/`, is labelled as sample data, and asks search engines not to index it. The daily job neither reads nor writes it.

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

- `config/sources.json`: Hacker News queries, Mastodon tags, dev.to tags, GitHub searches, Reddit subreddits.
- `config/tasks.json`: areas and tasks, with the keywords used to classify a use case.
- `config/orgs.txt`: well-known Hub orgs, one per line, case-sensitive. Check with `node scripts/check-orgs.mjs`.

## Run locally

```
node scripts/daily.mjs
python3 -m http.server 8000
```

## Limits

- Use cases are found by keyword search on each source, so a post that never names a model is missed.
- A task is assigned by keywords in the post, so most coding and agent use cases land under "Text generation".
- Summaries are written by a model from the post and its thread, so they can be wrong. The original quote is one click away.
- Use-case text is quoted from its source under fair use. Each item links back to the original.
- GitHub disables scheduled workflows in a repository after 60 days without activity. Re-enable the workflow or push a commit if that happens.
