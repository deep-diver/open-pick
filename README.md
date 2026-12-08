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
| Collect | Finds posts that name a specific model, by searches spread over model families, tools, what people did, and fields | Hacker News stories and comments, tags on several Mastodon instances, dev.to tags, GitHub search, Reddit (optional) |
| Resolve | Turns model names in free text ("Qwen 3.8 27B", "Qwen4 35b", "Llama 3.3 70B", "Kimi K3.1") into Hub repo ids | Links to the Hub, Hub search for known model families, trending models, models named by earlier use cases |
| Summarize | Fetches the discussion behind each item and asks a model for one sentence | Hub API, Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Describe | Asks the model for the setup and the outcome of each use case | The same |
| Sort | Asks the model for the industry where the model was applied | Any OpenAI-compatible chat API |
| Judge | Asks the model what the person did with the model, in a visitor's words, and why the use case may be worth a look | Any OpenAI-compatible chat API |
| Read again | Asks a second time whether a post is a use case at all, for the posts that give themselves away and for the ones a reader sees first | Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Headline | Asks the model for a headline of a few words and a new sentence, written together | The same |
| Illustrate | Takes the picture the post brings and notes where it sits, or asks the model for a prompt and draws from it | The post, the pages it links to, Hub API, Hacker News, dev.to, Mastodon, GitHub, any OpenAI-compatible chat API |
| Write | Merges with the previous day and writes `data/use-cases.json` | Derived |

Each run merges with the previous day, so `firstSeen` is stable. Use cases are kept for 90 days. `node scripts/daily.mjs --dry-run` collects and stops there: nothing is read by a model and nothing is written, and the lines it prints say where the candidates come from, by source, by search, by discussion, and by model.

With `HF_TOKEN` or `LLM_API_KEY` set, the job asks a model to summarize each use case. It first fetches the discussion behind the item: the parent comments and replies for a Hacker News comment, the README or model card and the top comments for a Hacker News story, the full article for dev.to, the README for a GitHub repository, and the thread for a Mastodon post. The model then writes one sentence of at most 15 words on what the person did with the model and what came of it, or marks the item as not a use when nobody applies a model to get something done. A sentence longer than the two lines it has on a phone is asked for once more. For a use case it also judges how it went: works, mixed, or problems. Marked items stay in the data file so they are not judged again, but the site leaves them out. Each item is summarized once. A failed call is retried on later runs, up to three times. A post that gets past this is read a second time, with a question that asks only whether it is a use case, when it gives itself away or when a reader will see it first. Three kinds give themselves away in their sentence. One is only about how fast or how large a model is, and the question tells a report on how fast a model runs from a job in which speed is mentioned. Another passes on someone else's work instead of telling what the writer did, and the question tells what the writer did from someone else's work that they pass on. The third only says how well a model scored against another, on a benchmark or a test set, and the question leaves out such a post unless a job of the writer's own is behind the score. In that reading a post is left out also when it is an experiment on the model itself, told for what it says about the model and not for anything the writer needed done. The others that are read again are every use case the judging found worth a look, every one that is only about running or trying a model, and every one filed under no field at all, since those are the ones at the top of the page, the most of one kind, and the ones a reader can do least with. When the brief in `scripts/llm.mjs` changes, bump the version number next to it and every item is summarized again. Without a key, use cases show their title.

After the summary, in short calls that see the summary and an excerpt of the post, each with a version number of its own, the same model judges each use case, so that a change sorts again without rewriting any summary. It sorts each use case by industry, one of those in `config/industries.json`, or `general`. From the post and its discussion it also takes down the setup, which is the models, tools, hardware, and quantization that the person names, and the outcome, which is what worked, what failed, and the limits. Each is a list of short phrases, and a list stays empty when the post says nothing for it. It names the activity, what the person did with the model in a visitor's words, one of those in `config/activities.json`, such as coding, building something, or speech and sound. It also says how it went for the person, again and in place of what the call that wrote the sentence said: by whether the model did what they set out to do and not by whether what they found was pleasant, so that a scan that found something suspicious went well. And it gives a reason why the use case may be worth a look: an unexpected use, which is a use most people would not think of, while coding, building a tool, transcribing, sorting photos, writing, and answering questions are ordinary uses however local or new the model is; a strong result, which is a concrete and notable achievement; a pitfall, which is a limit, a failure, or a lesson from real use; or none. A good benchmark score, a model that did better than another, speed, and ease of running are never a reason, since the list is for ways of using a model and not for good models. It is told to be strict, fewer than one in ten, and to choose none rather than a weak one. A use case that is left out is never sorted or drawn.

Last, for each use case that is still one, the same model writes the headline and the sentence together from the post and its thread, in a call with a version number of its own, so that a change rewrites them without touching which posts are use cases. The two share the work. The headline, of at most eight words and sixty characters, says the most interesting and concrete thing about the use case, such as what it was for, a number, a piece of hardware, or what came of it. The sentence, of at most sixteen words and ninety characters, adds what the headline leaves out: how the model was used, where or on what it ran, what it was for, what came of it, and what its limits were. An answer is asked for again, twice at most, when the headline is too long, when the sentence is too long, when either is in the first person, when the sentence repeats half or more of the words of the headline, or when the two name a figure that the item does not give, so that no number is invented. Each sentence is asked to lead with a different side of the use case, by turns, so that they do not all open the same way.

A model is named when the letters and numbers of a post match the name of a model on the Hub, whichever punctuation stands between them, or match the start of its name: "Qwen 3.8 27B", "Qwen4 35b", "Llama 3.3 70B", "Kimi K3.1", and "DeepSeek V4.1 Flash" name one. Models that share a start count as one, and the better known is named, so "Kimi K3.1" names Kimi-K3.1-Pro. The start has to be three letters and numbers deep and has to lead to models of one size only, so "Qwen3", "Llama 3.3", and "Whisper" alone name none, and a name that is two models, as "Cohere Transcribe 2" is with its 2.0 and 2.0 Nano, names none. It may not go on with another number or with a variant that is not known, so "Qwen4.5" is not "Qwen4" and "Qwen 4 Max" names no open model. A Hacker News comment names a model in its own words and links; the title of the discussion it sits under does not count, since most comments under a story about a model are about another model or none. Each comment keeps the searches that found it, in `found`.

The search behind a busy topic returns hundreds of comments a day, so the job follows the result pages instead of taking only the newest ones. One busy discussion can give thirty use cases, and then the page is that discussion, so each Hacker News story keeps at most `perStory` of its comments: those that are use cases, then those not read yet, then the rest, the newest first in each. A post on Mastodon is read on every instance that lists its tag, and kept once, whether it comes in under the number of one instance or of another. Only the start of each post is kept, as a window of up to 700 characters around the first model it names, and the use case records whether that is an excerpt.

## Site

Static HTML and JavaScript in `index.html` and `assets/`. No build step, no server, no tracking. GitHub Pages serves the repository root.

The page is made for browsing rather than for searching, for a reader who skims. It is white, in one typeface, with one color for what can be clicked, and hierarchy comes from size, weight, and space.

It opens with a title and one sentence, so that the list starts high on the first screen. Under it is one row of chips, the kinds of use in the period with what choosing each would leave, at most eight, largest first. A chip that is on goes to the front of the row and turns its filter off when chosen again. A search field, a Model button, and one Filter button sit in the header, the Model button from a tablet in landscape up. The Model button opens the models of the period with what choosing each would leave, so that someone who comes for one model is a click away. The Filter panel holds the period, the models, the result, what people did, the industry, and what was added since the last visit, with the models first.

The list is a feed. Every row has its headline on the first line and the sentence under it, and both start in the same place in every row, so that the eye keeps to one line as it runs down the list. The line of the headline carries nothing else, so that the headlines can be read one after another. The facts sit at the end of the line of the sentence: whether it worked, the source, and when. Below 1180px, where that line would leave too little room for the sentence, and on a tablet and a phone, the facts go under the headline instead and the sentence has the whole width. A headline says the most interesting and concrete thing about the use case. The sentence, of at most sixteen words and ninety characters, adds what the headline leaves out, and is whole on every row. On the narrowest phones, up to 350 pixels wide, it has a third line. A model is written by its short name; the whole id is one hover away and is written in the open use case. The three use cases that a model found most worth a look come first, each with a bar in the margin and its reason written at the end of its line, `Unexpected use`, `Strong result`, or `Pitfall`. When fewer than three are worth a look, fewer are shown, and none takes their place. The others with a reason follow among the rest, without the reason written in the list. The reason says why the use case is worth a look, which is a different thing from whether the work succeeded. Whether it succeeded is the colored dot among the facts, `Worked`, `Mixed`, or `Fell short`, judged by whether the person got their own task done and not by whether what they found was pleasant, so the two can sit side by side, as on a scan that found something suspicious and did what it was meant to do. After them come the rest, newest first and one of each kind of use in turn, with the kinds that are only about having or trying a model after the kinds in which a model was put to a purpose. A use case added since the last visit is marked `New`. Without scrolling, the first screen holds ten rows at 1440×900 and five at 390×844.

Any picture, in a row or in the open use case, is a button that shows it at its full size over a dark ground, with where it comes from, the prompt when a model drew it, where it sits, and a way on to its use case. A click on the dark around it, its close button, or Escape shuts it, and the click that opens it opens no use case. A picture only helps a row and is never its point. It sits in a column of its own at the right, so that a row with one starts no differently and is no taller. One that shows the thing itself, from the post, a README, or a link in it, comes first. Where the post brings none, one that a model drew is shown instead. Both fill the same box, of the same size, shape, and place: 96×60 pixels on a desktop and 64×64 on a tablet and a phone, where it stands beside the headline and the facts. That one was drawn by a model is said by a small `AI` on the picture and nowhere else in the row. The preview card of a linked page is left out of the list, since it is often made to sell the page. A use case with no picture at all gets no placeholder.

A click opens a use case in a panel on the right. The list stays where it is, and closing the panel returns to the same place. A click anywhere outside the panel shuts it, a click on another row opens that one in its place, and so does Escape. No link in the list carries a use case that is open, so a chip or a model name never opens one, not even after the page was loaded with one open. The panel answers in the order a reader asks: the headline, with the picture of the use case beside it; the sentence, with the post one click under it, and that is the one link to the post in the panel; the outcome of what worked, what failed, and the limits; the setup of the models, tools, hardware, and quantization that the post names, each one a tag; each model on the Hub; the use cases before and after it by their headlines, so that the reading can go on without a way back to the list; and related use cases, by the same model, the same kind of use, or the same industry, in groups with what ties them written once over each. Kept for the end are the words of the post under "In their own words", without their addresses, the tags of Mastodon and Reddit, and the handles a post ends with, in at most four lines with the whole excerpt one click away; the preview card of a linked page; and the groups the use case was filed under. A part is left out when the post says nothing for it. Nothing is filled in. A use case can be stepped through with the arrows at the top of the panel or with the arrow keys.

## Pictures

A use case carries a picture. The job notes where a picture sits: in the post itself, in the README of a repository, as a link, or as the preview card of a linked page. The list shows such a picture first, at the right of its row, in the same box whatever its shape, and where the post brings none it shows the one that a model drew in that box, marked `AI`. The open use case shows the same picture, larger, beside the headline. That it was drawn is said by the `AI` on the picture, and the prompt is one click away in its large view. The preview card of a linked page is kept small at the end of the open use case, and is a button that shows it large as well.

The picture comes from the post when the post brings one: a picture in a Mastodon post or a dev.to article, a screenshot linked in a comment, or a picture on a page that the post links to, such as the samples in the README of a GitHub repository or a figure on a model card. The daily job looks in that order and saves a copy at most 640 pixels wide under `data/pictures/`. `data/pictures.json` lists each one with the page it sits on, its address, and where it sits. Logos, badges, buttons, and banners are passed over, and so is anything under 320 pixels wide.

Only when the post brings none is a picture drawn. The same model that writes the summary writes the prompt, from the post and its thread. The brief asks for the most concrete thing in the item, such as what was made, fed in, or used. It has to fill the picture and read as a thumbnail, and it is never a scene that fits any use case, such as someone at a laptop. Sound, pictures, and video are shown as themselves: waveforms, pictures, and frames. The prompt is stored on the use case with its own version number, so a change to the brief rewrites the prompts without touching the summaries.

A use case listed under `undrawn` in `config/pictures.json` gets no drawn picture, which is for a picture that was drawn and not wanted. A picture that fails to draw is tried again on a later run and given up after three failures. What does not fit in eight minutes waits for the next run. krea/Krea-2-Turbo on fal charges $0.008 per megapixel, so one picture costs about one cent.

## Sample data

`demo/` holds the same explorer filled with about a hundred sample use cases, so you can see what it looks like when every area and task has content. Every row carries a picture: the pictures drawn for or taken from real use cases that the row resembles, kept as copies in `demo/pictures/` and `demo/pictures.json`, so that they stay put when the real list changes. Some are used by more than one row. A row shows a picture from a real post when it has one that is not a preview card, and otherwise its drawn one. It lives at `/demo/`, is labelled as sample data, and asks search engines not to index it. The daily job neither reads nor writes it.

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
- A model is named by its own name or by a start of it that leads to one size, so a post that names only a family, as "Whisper" or "Qwen3", or a model that is not on the list of known ones, is missed as well. That favors the models whose names people write out in full, and the list leans towards whatever a source is talking about that week.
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
