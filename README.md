# open-pick

What do people actually do with open models and datasets?

open-pick is a site for browsing real use cases of open AI models and datasets, collected once a day. Each row is a one-sentence summary of what the person did, written by a model from the post and its thread, with the area of the model and the industry where it was applied. Click a row for the original quote.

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
| Sort | Asks the model for the industry where the model was applied | Any OpenAI-compatible chat API |
| Illustrate | Asks the model what to draw to show the use case | Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Write | Merges with the previous day and writes `data/use-cases.json` | Derived |

Each run merges with the previous day, so `firstSeen` is stable. Use cases are kept for 90 days.

With `HF_TOKEN` or `LLM_API_KEY` set, the job asks a model to summarize each use case. It first fetches the discussion behind the item: the parent comments and replies for a Hacker News comment, the README or model card and the top comments for a Hacker News story, the full article for dev.to, the README for a GitHub repository, and the thread for a Mastodon post. The model then writes one sentence on what the person did with the model, or marks the item as not a use when nobody applies a model to get something done. For a use case it also judges how it went: works, mixed, or problems. Marked items stay in the data file so they are not judged again, but the site leaves them out. Each item is summarized once. A failed call is retried on later runs, up to three times. When the brief in `scripts/llm.mjs` changes, bump the version number next to it and every item is summarized again. Without a key, use cases show their title.

The same model then sorts each use case by industry, in a second, short call that sees the summary and an excerpt of the post. It picks one of the industries in `config/industries.json`, or `general` when the use is not tied to any field. This call has its own version number, so a change to the list classifies again without rewriting any summary. The model then writes the prompt for the picture of each use case, from the thread it read for the summary, in a call with a version number of its own. A use case that is left out is never sorted or drawn.

The search behind a busy topic returns hundreds of comments a day, so the job follows the result pages instead of taking only the newest ones.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

Two rows of tabs along the top narrow the list to one area, such as Image or Audio & speech, and to one industry, such as Healthcare or Finance. A left rail lists results, tasks, models, and sources. Each count reflects the other filters that are on, and each row shows its area and its industry, both as links. The source is named in the open row. The toolbar searches the summaries and narrows the list to the last 24 hours, 7 days, or 30 days. Click a model to see every use case that mentions it.

Color carries meaning and nothing else. Each row starts with a sign for how it went, green for works, amber for mixed, and red for problems, always with its label. Every area has a dot. A violet one marks an area about pictures or video, which is Multimodal, Image, and Video & 3D, an aqua one marks Audio & speech, and the rest are gray. Labels always stay in the text color next to their dot. Model names are highlighted inside the summary, and figures with a share, size, or unit are set in bold. An orange dot marks a use case added in the last 24 hours.

## Pictures

A use case can carry a picture that shows what the person did. In the list it is a small thumbnail to the left of the summary, and an open row shows it in full next to the quote, with the prompt it was drawn from.

The same model that writes the summary also writes the prompt, from the post and its thread. The brief asks for the most concrete thing in the item, such as what was made, fed in, or used. It has to fill the picture and read as a thumbnail, and it is never a scene that fits any use case, such as someone at a laptop. Sound, pictures, and video are shown as themselves: waveforms, pictures, and frames. The prompt is stored on the use case with its own version number, so a change to the brief rewrites the prompts without touching the summaries.

`scripts/pictures.mjs` draws the pictures through Hugging Face Inference Providers with `krea/Krea-2-Turbo` on fal. It draws the use cases listed under `draw` in `config/pictures.json`, saves each one under `data/pictures/`, and lists it in `data/pictures.json`, which the site reads. A use case that already has a picture is skipped, so a second run costs nothing.

For now two are drawn, as a sample: a 32-pixel sprite model and meeting speaker diarization. Every other use case already has its prompt, so drawing all of them is a change to the list. The workflow has to be started by hand and only uploads the pictures as an artifact, so they can be looked at, resized, and committed on their own:

```
gh workflow run pictures.yml                  # one picture per use case
gh workflow run pictures.yml -f variants=3    # three per use case, to choose from
```

Variants are saved as `<id>-<n>` and not listed. fal charges $0.008 per megapixel for this model, so one picture costs about one cent.

## Sample data

`demo/` holds the same explorer filled with about a hundred sample use cases, so you can see what it looks like when every area and task has content. Two of the rows carry the pictures drawn for the real use cases they resemble. It lives at `/demo/`, is labelled as sample data, and asks search engines not to index it. The daily job neither reads nor writes it.

## Setup

The site works as soon as Pages is enabled for the `main` branch. The daily job needs no secrets, but these improve it. Add them under Settings, Secrets and variables, Actions.

| Name | Kind | Purpose |
|---|---|---|
| `HF_TOKEN` | Secret | Raises Hub API rate limits. When `LLM_API_KEY` is not set, it also lets the model summarize use cases through Hugging Face Inference Providers, which needs credits on the account. It also lets the picture workflow draw. |
| `LLM_API_KEY` | Secret | Key for any OpenAI-compatible chat API. Turns on use-case summaries. |
| `LLM_BASE_URL` | Variable | Base URL of that API. Default: `https://router.huggingface.co/v1`. |
| `LLM_MODEL` | Variable | Model id. Default: `Qwen/Qwen4-35B-A3B`. |
| `IMAGE_MODEL` | Variable | Model for pictures, a text-to-image model that fal serves on Inference Providers. Default: `krea/Krea-2-Turbo`. |
| `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET` | Secrets | A free Reddit "script" app, for r/LocalLLaMA and friends. |

Without a Reddit app, Reddit is skipped. There is no free route to X/Twitter.

## Configure

- `config/sources.json`: Hacker News queries, Mastodon tags, dev.to tags, GitHub searches, Reddit subreddits.
- `config/tasks.json`: areas and tasks, with the keywords used to classify a use case.
- `config/orgs.txt`: well-known Hub orgs, one per line, case-sensitive. Check with `node scripts/check-orgs.mjs`.
- `config/pictures.json`: the model that draws the pictures, the line added to every prompt, and the use cases to draw.
- `config/industries.json`: the industries a use case can be sorted into, with the name shown in a row and a line on what belongs there, which the model reads as well.

## Run locally

```
node scripts/daily.mjs
python3 -m http.server 8000
```

## Limits

- Use cases are found by keyword search on each source, so a post that never names a model is missed.
- A task is assigned by keywords in the post, so most coding and agent use cases land under "Text generation".
- An industry is picked by a model from the summary and an excerpt, so it can be wrong, and a use case can belong to more than one.
- Summaries are written by a model from the post and its thread, so they can be wrong. The original quote is one click away.
- A picture is drawn by a model from a prompt that another model wrote, so it can show details that are not in the post or miss the point.
- Use-case text is quoted from its source under fair use. Each item links back to the original.
- GitHub disables scheduled workflows in a repository after 60 days without activity. Re-enable the workflow or push a commit if that happens.
