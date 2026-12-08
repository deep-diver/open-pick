# open-pick

What do people actually do with open models and datasets?

open-pick is a site for browsing real use cases of open AI models and datasets, collected once a day. Each use case has a headline and a one-sentence summary, written by a model from the post and its thread, and opens on how it was run, how it went, and the words of the post.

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
| Illustrate | Takes the picture the post brings and notes where it sits, or asks the model for a prompt and draws from it | The post, the pages it links to, Hub API, Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Write | Merges with the previous day and writes `data/use-cases.json` | Derived |

Each run merges with the previous day, so `firstSeen` is stable. Use cases are kept for 90 days.

With `HF_TOKEN` or `LLM_API_KEY` set, the job asks a model to summarize each use case. It first fetches the discussion behind the item: the parent comments and replies for a Hacker News comment, the README or model card and the top comments for a Hacker News story, the full article for dev.to, the README for a GitHub repository, and the thread for a Mastodon post. The model then writes one sentence of at most 15 words on what the person did with the model and what came of it, or marks the item as not a use when nobody applies a model to get something done. A sentence longer than the two lines it has on a phone is asked for once more. For a use case it also judges how it went: works, mixed, or problems. Marked items stay in the data file so they are not judged again, but the site leaves them out. Each item is summarized once. A failed call is retried on later runs, up to three times. When the brief in `scripts/llm.mjs` changes, bump the version number next to it and every item is summarized again. Without a key, use cases show their title.

After the summary, the same model writes a headline of at most eight words for each use case, in a call with a version number of its own. The headline goes for the most interesting and concrete thing in the use case, such as a number, a piece of hardware, or what came of it. It then judges each use case in short calls that see the summary and an excerpt of the post, each call with a version number of its own, so that a change sorts again without rewriting any summary. It sorts each use case by industry, one of those in `config/industries.json`, or `general`. From the post and its discussion it also takes down the setup, which is the models, tools, hardware, and quantization that the person names, and the outcome, which is what worked, what failed, and the limits. Each is a list of short phrases, and a list stays empty when the post says nothing for it. It names the activity, what the person did with the model in a visitor's words, one of those in `config/activities.json`, such as coding, building something, or speech and sound. And it gives a reason why the use case may be worth a look: an unexpected use, a concrete result, a failure that teaches something, or none. It is told to be strict, about one in ten. A use case that is left out is never sorted or drawn.

The search behind a busy topic returns hundreds of comments a day, so the job follows the result pages instead of taking only the newest ones. One busy discussion can give thirty use cases, and then the page is that discussion, so each Hacker News story keeps at most `perStory` of them, the newest. A post on Mastodon is read on every instance that lists its tag, and kept once, whether it comes in under the number of one instance or of another. Only the start of each post is kept, as a window of up to 700 characters around the first model it names, and the use case records whether that is an excerpt.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

The page is made for browsing rather than for searching. It is white, in one typeface, with one color for what can be clicked, and hierarchy comes from size, weight, and space.

It opens with a title and one sentence, so that the first use cases come into view at once on a phone as on a desktop. Under that comes one row of chips, the kinds of use in the period with what choosing each would leave, which is a way in for someone with nothing in mind. A chip that is on turns off when it is chosen again. A search field and one Filter button sit in the header, out of the way of the content. The Filter panel holds the period, the models, the result, what people did, the industry, and what was added since the last visit, with the models first so that they are in view when it opens. Models and industries are chosen there. Filters that are on show as chips with their way out.

"Worth a look" leads with three use cases that a model gave a reason to, side by side. An unexpected use and a strong result come before a pitfall. Under it comes the rest in a grid, and the other use cases with a reason come first among them. The reason is a tag on the card: `Unexpected use`, `Strong result`, or `Pitfall`. It says why the use case is worth a look, which is a different thing from whether the work succeeded. Whether it succeeded is the colored dot under the sentence, `Worked`, `Mixed`, or `Fell short`, and the two can disagree, as in a hallucination that someone set out to reproduce and did. The order is newest first and one of each kind of use in turn, so that no row runs on with the same thing.

A card takes one of three shapes by its picture. A picture from the post is the thing itself, so it is large, as wide as the card. One that a model drew only stands for the use case, so it is a small square, 112 pixels. A use case with no picture stands on its words, which are set larger in its place. Every card then has the reason when there is one, the headline, the whole sentence with model names as links, and whether it worked, what the person did, the source, and when. On a narrow screen the three worth a look scroll sideways, one card at a time, with a dot under the heading for each place the row stops. On a phone the rest is a list of small items with the picture on the left, where a drawn picture is smaller than one from the post.

A click opens a use case in a panel on the right. The list stays where it is, so another use case is one click away, and closing the panel returns to the same place. The panel reads as one use case: the headline, the sentence, a button to the post right under the sentence, a setup of the models, tools, hardware, and quantization that the post names, each one a tag, an outcome of what worked, what failed, and the limits, the words of the post in a block, a link to the post again and to each model on the Hub, and related use cases, by the same model, the same kind of use, or the same industry. A part is left out when the post says nothing for it. The words of the post are marked as such and set apart from what the model wrote. When only an excerpt was collected, the panel says so. A use case can be stepped through with the arrows at its top or with the arrow keys.

## Pictures

A use case carries a picture. The job notes where a picture sits: in the post itself, in the README of a repository, as a link, or as the preview card of a linked page. The card of a use case shows the picture from the post when the post brings one, and otherwise the one that was drawn. Where it comes from is written with the picture in the list, as "From the post" or "AI illustration". A use case with no picture at all, which is one listed under `undrawn`, has a card of words alone. The open use case shows a picture from the post in full with a line on where it comes from. A drawn picture is a small illustration there, marked as drawn by AI, with the prompt one click away.

The picture comes from the post when the post brings one: a picture in a Mastodon post or a dev.to article, a screenshot linked in a comment, or a picture on a page that the post links to, such as the samples in the README of a GitHub repository or a figure on a model card. The daily job looks in that order and saves a copy at most 640 pixels wide under `data/pictures/`. `data/pictures.json` lists each one with the page it sits on, its address, and where it sits. Logos, badges, buttons, and banners are passed over, and so is anything under 320 pixels wide.

Only when the post brings none is a picture drawn. The same model that writes the summary writes the prompt, from the post and its thread. The brief asks for the most concrete thing in the item, such as what was made, fed in, or used. It has to fill the picture and read as a thumbnail, and it is never a scene that fits any use case, such as someone at a laptop. Sound, pictures, and video are shown as themselves: waveforms, pictures, and frames. The prompt is stored on the use case with its own version number, so a change to the brief rewrites the prompts without touching the summaries.

A use case listed under `undrawn` in `config/pictures.json` gets no drawn picture, which is for a picture that was drawn and not wanted. A picture that fails to draw is tried again on a later run and given up after three failures. What does not fit in eight minutes waits for the next run. krea/Krea-2-Turbo on fal charges $0.008 per megapixel, so one picture costs about one cent.

## Sample data

`demo/` holds the same explorer filled with about a hundred sample use cases, so you can see what it looks like when every area and task has content. Every row carries a picture: the pictures drawn for or taken from real use cases that the row resembles, kept as copies in `demo/pictures/` and `demo/pictures.json`, so that they stay put when the real list changes. Some are used by more than one row, and a picture from a real post says so on the card. It lives at `/demo/`, is labelled as sample data, and asks search engines not to index it. The daily job neither reads nor writes it.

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
- `config/industries.json`: the industries a use case can be sorted into, with the name shown in a list and a line on what belongs there, which the model reads as well.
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
- The setup and the outcome are taken down by a model, so they can miss what the post says or take a comparison for a fact. They are checked against figures, not read line by line.
- Only an excerpt of each post is kept, so the open use case can show less than the whole of it. It says so.
- A picture from a post is chosen by where it sits, not by what it shows, so a page that offers only a generic preview card gives a generic picture.
- A drawn picture comes from a prompt that a model wrote, so it can show details that are not in the post or miss the point.
- Use-case text is quoted from its source under fair use, and each item links back to the original. A picture from a post is a reduced copy of someone else's image, shown with a link to the page it came from.
- GitHub disables scheduled workflows in a repository after 60 days without activity. Re-enable the workflow or push a commit if that happens.
