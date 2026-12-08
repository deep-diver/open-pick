# open-pick

What do people actually do with open models and datasets?

open-pick is a site for browsing real use cases of open AI models and datasets, collected once a day. Each card is a one-sentence summary of what the person did, written by a model from the post and its thread, with what the person did with the model, in plain words, and the industry it was applied in. Click a card for the original quote.

Site: https://deep-diver.github.io/open-pick/

## What counts as a use case

Someone applying a model or dataset to get something done: writing or reviewing code, running an agent, transcribing, answering questions, building an app or product with it, or fine-tuning it for a purpose.

Left out: announcements and releases, questions, opinions, comparisons of benchmark scores, research on the model itself, reports on speed or serving, and provider monitoring.

## How the daily job works

`scripts/daily.mjs` runs once a day in GitHub Actions (Node 22, no dependencies) and commits its output to `data/`.

| Step | What it does | Sources |
|---|---|---|
| Collect | Finds posts that name a specific model | Hacker News stories and comments, tags on several Mastodon instances, dev.to tags, GitHub search, Reddit (optional) |
| Resolve | Turns model names in free text ("Qwen 3.8 27B") into Hub repo ids | Links to the Hub, Hub search for known model families, trending models, models named by earlier use cases |
| Summarize | Fetches the discussion behind each item and asks a model for one sentence | Hub API, Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Headline | Asks the model for a headline of a few words for each use case | Any OpenAI-compatible chat API |
| Sort | Asks the model for the industry where the model was applied | Any OpenAI-compatible chat API |
| Judge | Asks the model what the person did with the model, in a visitor's words, and why the use case may be worth a look | Any OpenAI-compatible chat API |
| Illustrate | Takes the picture the post brings, or asks the model for a prompt and draws from it | The post, the pages it links to, Hub API, Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Write | Merges with the previous day and writes `data/use-cases.json` | Derived |

Each run merges with the previous day, so `firstSeen` is stable. Use cases are kept for 90 days.

With `HF_TOKEN` or `LLM_API_KEY` set, the job asks a model to summarize each use case. It first fetches the discussion behind the item: the parent comments and replies for a Hacker News comment, the README or model card and the top comments for a Hacker News story, the full article for dev.to, the README for a GitHub repository, and the thread for a Mastodon post. The model then writes one sentence on what the person did with the model, or marks the item as not a use when nobody applies a model to get something done. For a use case it also judges how it went: works, mixed, or problems. Marked items stay in the data file so they are not judged again, but the site leaves them out. Each item is summarized once. A failed call is retried on later runs, up to three times. When the brief in `scripts/llm.mjs` changes, bump the version number next to it and every item is summarized again. Without a key, use cases show their title.

After the summary, the same model writes a headline of at most seven words for each use case, in a call with a version number of its own. It then judges each use case in short calls that see the summary and an excerpt of the post, each call with a version number of its own, so that a change sorts again without rewriting any summary. It sorts each use case by industry, one of those in `config/industries.json`, or `general`. It names the activity, what the person did with the model in a visitor's words, one of those in `config/activities.json`, such as coding, building something, or speech and sound. And it gives a reason why the use case may be worth a look: an unexpected use, a concrete result, a failure that teaches something, or none. It is told to be strict, about one in ten. A use case that is left out is never sorted or drawn.

The search behind a busy topic returns hundreds of comments a day, so the job follows the result pages instead of taking only the newest ones. One busy discussion can give thirty use cases, and then the page is that discussion, so each Hacker News story keeps at most `perStory` of them, the newest. A post on Mastodon is read on every instance that lists its tag, and kept once.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

The page is made for browsing rather than for searching, and it follows what a visitor wants to know: what people did with the models, whether it is worth reading, and whether it could work for them. It opens with what it is. Then comes "Worth a look", up to six use cases that a model gave a reason to, each with that reason on the card: an unexpected use and a strong result come first, then what went wrong, each newest first. Then "More use cases", everything else, newest first. Each card shows a headline of a few words first, then the one-sentence summary under it, then what the person did, the industry, the source, and when it was added. The lead is boxed and large, and the rest is a plain list in two columns. A click opens the use case: the quote, a link to the original post, the models it names, and its activity, area, industry, task, and source, each as a filter. A line under the headline and an arrow say that there is more behind the click.

On a second visit the page says how many use cases were added since the last one, and offers to show only those. The time of the last visit is kept in the browser and nowhere else.

One row holds the controls: a search over the summaries, menus for the model, the activity, the industry, and the result, and the period, which is the last 7 days unless changed. Each count in a menu reflects the other filters that are on. Area, task, and source are set from inside a use case, and then show in that row as chips, each with its way out. On a phone the search takes one row, the menus and the period the next, and the cards of "Worth a look" pass in a row that swipes sideways.

Color carries meaning and nothing else. How it went is marked by a sign, green for worked, amber for mixed, and red for fell short, always with its label. A model judges it from what the person wrote, and the Result menu says so. The reason from "Worth a look" is written in the brand color above the summary. Model names are set off inside the summary, and figures with a share, size, or unit are set in bold. An orange dot marks a use case added in the last 24 hours.

## Pictures

A use case can carry a picture. One that comes from a post is shown on its card in the lists, and the card says so. One that is drawn is not shown in a list, since forty of them side by side are noise: it waits inside the open use case, with a line that says a model drew it, and the prompt stays one click away.

The picture comes from the post when the post brings one: a picture in a Mastodon post or a dev.to article, a screenshot linked in a comment, or a picture on a page that the post links to, such as the samples in the README of a GitHub repository or a figure on a model card. The daily job looks in that order and saves a copy at most 640 pixels wide under `data/pictures/`. `data/pictures.json` lists each one with the page it sits on and its address. Logos, badges, buttons, and banners are passed over, and so is anything under 320 pixels wide.

Only when the post brings none is a picture drawn. The same model that writes the summary writes the prompt, from the post and its thread. The brief asks for the most concrete thing in the item, such as what was made, fed in, or used. It has to fill the picture and read as a thumbnail, and it is never a scene that fits any use case, such as someone at a laptop. Sound, pictures, and video are shown as themselves: waveforms, pictures, and frames. The prompt is stored on the use case with its own version number, so a change to the brief rewrites the prompts without touching the summaries.

A use case listed under `undrawn` in `config/pictures.json` gets no drawn picture, which is for a picture that was drawn and not wanted. A picture that fails to draw is tried again on a later run and given up after three failures. What does not fit in eight minutes waits for the next run. krea/Krea-2-Turbo on fal charges $0.008 per megapixel, so one picture costs about one cent.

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
| `PYTHON` | Variable | Python that has Pillow, which the job needs to save pictures. Default: `python3`. |

Without Pillow (`pip install pillow`) no picture is saved and nothing else changes.

Without a Reddit app, Reddit is skipped. There is no free route to X/Twitter.

## Configure

- `config/sources.json`: Hacker News queries and the use cases kept per story, Mastodon instances and tags, dev.to tags, GitHub searches, Reddit subreddits.
- `config/tasks.json`: areas and tasks, with the keywords used to classify a use case.
- `config/orgs.txt`: well-known Hub orgs, one per line, case-sensitive. Check with `node scripts/check-orgs.mjs`.
- `config/pictures.json`: the model that draws the pictures that no post brings, the line added to every prompt, and the use cases that get no drawn picture.
- `config/industries.json`: the industries a use case can be sorted into, with the name shown on a card and a line on what belongs there, which the model reads as well.
- `config/activities.json`: what a person can have done with a model, in a visitor's words, with a line on what belongs there, which the model reads as well.

## Run locally

```
pip install pillow
node scripts/daily.mjs
python3 -m http.server 8000
```

## Limits

- Use cases are found by keyword search on each source, so a post that never names a model is missed.
- A task is assigned by keywords in the post, so most coding and agent use cases land under "Text generation".
- An industry is picked by a model from the summary and an excerpt, so it can be wrong, and a use case can belong to more than one.
- Summaries are written by a model from the post and its thread, so they can be wrong. The original quote is one click away.
- What a person did with a model, and whether a use case is worth a look, are judged by a model from the summary and the start of the post, so the lead of the page can be wrong and can miss something.
- A picture from a post is chosen by where it sits, not by what it shows, so a page that offers only a generic preview card gives a generic picture.
- A drawn picture comes from a prompt that a model wrote, so it can show details that are not in the post or miss the point.
- Use-case text is quoted from its source under fair use, and each item links back to the original. A picture from a post is a reduced copy of someone else's image, shown with a link to the page it came from.
- GitHub disables scheduled workflows in a repository after 60 days without activity. Re-enable the workflow or push a commit if that happens.
