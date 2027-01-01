# open-pick X

사람들이 상용 AI나 오픈 모델로 직접 만든 것을 보여준 X 글을 모아 한 장씩 넘겨 보는 사이트.

Site: https://openpick.dev/

> **요약 (한국어)** open-pick X는 상용 AI나 오픈 모델로 직접 무언가를 만든 모습을 보여준 X 글만 골라서 캐러셀, 따라잡기, 보드, 커뮤니티 화면으로 보여 주는 정적 사이트야. 글 데이터는 Hugging Face 데이터셋 [chansung/open-pick-media](https://huggingface.co/datasets/chansung/open-pick-media)에서 오고, 6시간마다 새로 채워져. 호스팅은 Cloudflare Workers 정적 에셋을 써. GitHub나 Google로 로그인하면 Supabase가 좋아요·저장·숨김을 기기끼리 맞춰 주고, 동의한 사람에게는 하루 한 번(한국 시간 아침 8시) 새로 들어온 글을 묶은 메일을 보내(Supabase Edge Functions, pg_cron, Resend). 코드는 [MIT 라이선스](LICENSE)야. 다만 모아 둔 X 글, 미디어, 다른 사람이 만든 콘텐츠는 원래 작성자 것이라 MIT 라이선스에 들어가지 않아.

## What it is

[openpick.dev](https://openpick.dev/) collects X posts where people show something they actually built with commercial AI (Claude, Codex, Gemini, Cursor, Grok…) or open models (Qwen, Ollama, llama.cpp…). Most posts have 100+ likes or bookmarks. The site refreshes every 6 hours, and the one-line summaries are written by AI.

The app has four views: **Carousel**, **Catch up**, **Board** and **Community**. The view tabs and a multi-select status filter (Unseen / Liked / Saved / Hidden) live in a floating dock at the bottom of the screen (long-press or hover a button for a short explanation). **Unseen** means no interaction yet: not liked, not saved, not hidden. The filter works across views. The detail page shows the post text and reply highlights translated into the UI language, with a toggle for the original (translations are stored in the dataset as `text_lang` / `text_ko` / `text_en`; the original is used when a translation is missing). The UI is in Korean and English (`/en/` is the English entry point). Each post has a share page with a preview card.

## Architecture

```
 Hugging Face dataset               GitHub Actions                  Cloudflare Workers
 chansung/open-pick-media  ───────► x-share.yml (every 6h)  ─────► static assets from x/
        │                            builds x/p/<id>/ share pages      = https://openpick.dev/
        │                            and card images, commits them
        │ posts.jsonl                              │
        ├──────────────────► browser (x/app.js) ◄──┘ p/manifest.json
        │                          │
        │                          │ supabase-js (GitHub / Google sign-in, PKCE)
        │                          ▼
        │                      Supabase  ── public.user_state (per-user marks, realtime)
        │                        │         public.community_pick_counts() (aggregate likes/saves)
        │                        │         public.email_prefs (daily email opt-in)
        │                        │
        └──────────► Edge Function daily-digest ◄── pg_cron at 23:00 UTC (08:00 KST)
                                   │
                                   └── Resend API ──► email ──► openpick.dev/unsubscribe/
                                                                  └── Edge Function email-unsubscribe
```

- **Site.** `x/` is a static site: HTML, CSS and plain JavaScript, no build step. Cloudflare Workers serves it as static assets. `wrangler.jsonc` sets `assets.directory` to `./x`, so files under `x/` are served from the root of https://openpick.dev/. `x/.assetsignore` keeps `x/tests/` and `x/tools/` off the site. The root `index.html` and `404.html` only redirect the old GitHub Pages addresses (`https://deep-diver.github.io/open-pick/...`) to the same page on openpick.dev.
- **Data.** The browser loads `posts.jsonl` from the public Hugging Face dataset [chansung/open-pick-media](https://huggingface.co/datasets/chansung/open-pick-media). Media files (images and video posters) are served from the same dataset. The collector that fills the dataset is not part of this repository.
- **Share pages.** The workflow `.github/workflows/x-share.yml` runs four times a day (`40 3,9,15,21 * * *` UTC, a little after the collector). It runs `node gen.mjs` in `x/tools/share/` (puppeteer-core and sharp). It builds `x/p/<id>/` (English: `x/p/<id>/en/`) with a card image for link previews, updates `x/p/manifest.json`, and commits only `x/p/` to `main`.
- **Supabase.**
  - **Auth:** GitHub and Google sign-in through Supabase Auth (OAuth, PKCE flow).
  - **Sync:** each signed-in user has one row in `public.user_state` holding a JSON document of likes, saves, hidden and seen posts and preferences. `x/sync-core.js` merges documents from several devices with last-write-wins per field, and un-marks act as tombstones. The client also listens to realtime changes on its own row.
  - **Community picks:** `public.community_pick_counts()` returns aggregate like and save counts per post. No user ids leave the function.
  - **Daily email:** `public.email_prefs` stores the opt-in (off by default, own row only through RLS). After sign-in the site asks once about update emails, and the Sync dialog has a switch to change it later.
- **Email sender.** The `daily-digest` Edge Function is called by `pg_cron` through `pg_net` at 23:00 UTC (08:00 KST). It reads the posts added to the dataset in the last 24 hours and sends at most one bundled email per opted-in user through the [Resend](https://resend.com/) API. If there are no new posts it sends nothing. Until the `RESEND_API_KEY` secret exists, it logs `no key` and sends nothing. Every email carries a one-click unsubscribe link and `List-Unsubscribe` headers. The `email-unsubscribe` Edge Function handles those, and the page at `x/unsubscribe/` shows the result.

## Repository layout

```
.
├── LICENSE                     MIT license (code only, see Content notice)
├── README.md
├── wrangler.jsonc              Cloudflare Workers static assets config (asset root: x/)
├── index.html, 404.html        redirects from old GitHub Pages URLs to openpick.dev
├── .github/workflows/
│   └── x-share.yml             builds x/p/ share pages and card images every 6 hours
├── supabase/
│   ├── migrations/             SQL migrations (email_prefs, digest cron, community picks)
│   └── functions/
│       ├── daily-digest/       Edge Function: builds and sends the daily update email
│       ├── push-subscribe/     Edge Function: registers / removes Web Push subscriptions
│       ├── push-notify/        Edge Function: sends "new posts" pushes (called by pg_cron)
│       └── email-unsubscribe/  Edge Function: one-click opt-out / re-subscribe by token
└── x/                          the site, served at https://openpick.dev/
    ├── index.html              app shell (Korean)
    ├── en/index.html           English entry point
    ├── app.js, app.css         app logic and styles
    ├── card.js                 post card rendering
    ├── sync-core.js            device-to-device merge logic for synced marks and prefs
    ├── sw.js, pwa.js, pwa.css  service worker, install card, push opt-in
    ├── manifest*.webmanifest, icons/, offline.html   PWA manifest, icon set, offline page
    ├── p/                      generated share pages, card images, manifest.json
    ├── privacy/, terms/        privacy policy and terms (Korean and English)
    ├── unsubscribe/            unsubscribe page for the daily email
    ├── papers/                 /papers: agentic AI papers (preview; admins with the "papers" flag, others see "coming soon")
    ├── recap/                  /recap/<date>/: items from that day's 1-minute recap, in video order
    ├── og/                     home page preview images
    ├── tests/sync-core.test.js unit tests for sync-core.js
    ├── tools/share/            share page generator used by the workflow
    └── .assetsignore           excludes tests/ and tools/ from the deployed assets
```

## Run locally

Any static file server works. Serve `x/`, not the repository root:

```sh
cd x
python3 -m http.server 8000
# open http://localhost:8000/
```

or with Wrangler, from the repository root:

```sh
npx wrangler dev
```

Sign-in only works if the address you use (for example `http://localhost:8000/`) is in the redirect URLs of the Supabase project the frontend points to.

## Tests

From the repository root:

```sh
node x/tests/sync-core.test.js
```

These are unit tests for the merge logic in `x/sync-core.js` (13 tests). They use only Node's built-in `assert`, so no install is needed.

To rebuild share pages by hand (needs Chrome; set `CHROME_PATH` if it is not at `/usr/bin/google-chrome`):

```sh
cd x/tools/share
npm ci
node gen.mjs                    # new or changed posts only
node gen.mjs --force            # rebuild every post
node gen.mjs --only <id>,<id>   # rebuild specific posts
```

## Asset cache busting

`x/index.html` loads the CSS and scripts with a `?v=` query string:

```html
<link rel="stylesheet" href="app.css?v=40" />
<script src="sync-core.js?v=18"></script>
<script src="card.js?v=18"></script>
<script src="app.js?v=39"></script>
```

When you change one of these files, raise its `?v=` number in `x/index.html`. Otherwise returning visitors may keep running a cached copy.

## Supabase setup (your own project)

The migrations in `supabase/migrations/` create the sync table `public.user_state`, the community-picks function, the email tables and the cron job.

1. **Create a project** at [supabase.com](https://supabase.com/) and turn on the GitHub and/or Google providers under Authentication. Add your site URL to the redirect URLs.

2. **Create the sync table.** Apply `supabase/migrations/20261209060506_create_user_state.sql`. It creates `public.user_state` with its RLS policies, the `updated_at` trigger and the realtime publication entry, and it is safe to re-run on a database that already has the table.

3. **Apply the migrations** in file-name order, with the Supabase CLI or in the SQL editor:
   - `20261209060506_create_user_state.sql`: `public.user_state`, its RLS policies, the `updated_at` trigger and realtime (idempotent).
   - `20261209074742_community_pick_counts.sql`: `public.community_pick_counts()`.
   - `20261210050000_email_prefs.sql`: `public.email_prefs`, its RLS policies, the vault secret `digest_cron_secret` (generated in the database) and `public.digest_cron_ok()`.
   - `20261210060000_email_digest_cron.sql`: enables `pg_cron` and `pg_net` and schedules `openpick-daily-digest` at `0 23 * * *` (23:00 UTC = 08:00 KST).
   - `20261210061000_digest_cron_ok_fix.sql`: fixes the secret check in `public.digest_cron_ok()`.

   ```sh
   supabase link --project-ref <your-project-ref>
   supabase db push
   ```

4. **Point the cron job at your project.** `20261210060000_email_digest_cron.sql` calls `https://mbubqlrthckqmqmulpfr.supabase.co/functions/v1/daily-digest`. Replace the project ref with yours (`https://<your-project-ref>.supabase.co/functions/v1/daily-digest`). The vault secret is generated by the migration, so you don't need to set it by hand. To check that it exists without showing its value:

   ```sql
   select name from vault.secrets where name = 'digest_cron_secret';
   ```

5. **Deploy the Edge Functions** with JWT verification off. Each one does its own check: a secret header for `daily-digest`, the per-user token for `email-unsubscribe`. This repository has no `supabase/config.toml`, so create one with:

   ```toml
   [functions.daily-digest]
   verify_jwt = false

   [functions.email-unsubscribe]
   verify_jwt = false
   ```

   then deploy:

   ```sh
   supabase functions deploy daily-digest
   supabase functions deploy email-unsubscribe
   ```

6. **Set the email key.** Add a domain and verify it in [Resend](https://resend.com/), then create an API key. Store it as an Edge Function secret named `RESEND_API_KEY` (Dashboard → Edge Functions → Secrets, or the CLI):

   ```sh
   supabase secrets set RESEND_API_KEY=<your-resend-api-key>
   ```

   The sender address is the `FROM` constant at the top of `supabase/functions/daily-digest/index.ts` (`open-pick <updates@openpick.dev>`). Change it to an address on your verified domain. Both functions also have `SITE = "https://openpick.dev"` for links in the email and in the unsubscribe redirect, and the cron job uses the project URL. Update all of these for your own domain and project.

## Frontend configuration

The Supabase project URL and the public publishable key are constants near the Supabase client setup in `x/app.js`:

```js
const SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co";
const SB_KEY = "sb_publishable_..."; // public publishable key, safe to ship
```

To use your own Supabase project, replace both values and raise `app.js?v=` in `x/index.html`. The publishable (anon) key is meant to be public: access is limited by row level security. Never put a service-role or secret key in the frontend. `x/unsubscribe/index.html` calls the `email-unsubscribe` function URL directly, so update that URL as well.

## PWA and push notifications

The site is an installable web app (`x/manifest.webmanifest`, `x/manifest-en.webmanifest`, icons in `x/icons/`, generated from the header logo by `node x/tools/pwa/gen-icons.mjs`).

- **Service worker** (`x/sw.js`, served at `/sw.js`): precaches the shell, loads pages network-first (2.5 s, then the cached copy), serves `?v=` assets cache-first (each version has its own key, older ones are pruned), loads `posts.jsonl` network-first with the last copy as the offline fallback, and never touches Supabase requests. It has no per-deploy version, so a site deploy never needs to change it. `x/pwa.js` checks every 30 minutes (and when the app comes back to the foreground) whether `index.html` names newer assets and offers "update".
- **Install card and Sync-dialog rows** live in `x/pwa.js` and `x/pwa.css`. `app.js` only calls `__opPwa.decorateSyncModal()` after it renders the Sync dialog.
- **Web Push** (opt-in in the Sync dialog, no sign-in needed): `push-subscribe` stores subscriptions in `public.push_subscriptions`; `push-notify` runs from pg_cron at :20 and :50 past 12/18/00/06 KST and sends "새 사례 N개" only when posts were first collected after `push_state.watermark`. The VAPID key pair is created by `push-notify` (`{"action":"init"}`) and kept in Vault; only the public key is in `x/pwa.js` and `x/sw.js`. iOS needs the site added to the Home Screen first (16.4+).

## Deploy

- **Wrangler**, from the repository root (needs `wrangler login` or a `CLOUDFLARE_API_TOKEN`):

  ```sh
  npx wrangler deploy
  ```

- **Cloudflare git integration:** connect the repository to a Workers project that uses `wrangler.jsonc`. Each push to `main` deploys the site, including the `x/p/` commits from the share-page workflow.

## Content notice

The MIT license covers the **source code** in this repository only.

The collected X posts (text, titles, summaries, author names and handles), the images and videos, the generated share pages and card images under `x/p/`, the preview images under `x/og/`, and any other third-party content belong to their original authors and rights holders. They are **not** covered by the MIT license and may not be reused under it. The site links back to each original post on X, and the post data lives in the Hugging Face dataset [chansung/open-pick-media](https://huggingface.co/datasets/chansung/open-pick-media).

## License

The code is released under the [MIT License](LICENSE), Copyright (c) 2026 Chansung Park. See [Content notice](#content-notice) for what the license does not cover.
