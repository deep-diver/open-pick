# open-pick X

사람들이 상용 AI나 오픈 모델로 직접 만든 것을 보여준 X 글을 모아 한 장씩 넘겨 보는 사이트.

Site: https://openpick.dev/

- The site lives in `x/` and is served at https://openpick.dev/ by Cloudflare Workers static assets (`wrangler.jsonc`, asset root `x/`), so `x/p/<id>/` is at https://openpick.dev/p/<id>/. The old GitHub Pages addresses (`https://deep-diver.github.io/open-pick/` and `.../open-pick/x/...`) redirect to the same page on openpick.dev.
- Posts come from the public Hugging Face dataset [chansung/open-pick-media](https://huggingface.co/datasets/chansung/open-pick-media), refreshed every 6 hours.
- Each post has a share page at `x/p/<id>/` (English: `x/p/<id>/en/`) with a card image for link previews. The workflow `.github/workflows/x-share.yml` builds them from the dataset every 6 hours, a little after the collector, and only for new or changed posts.
- Signing in with GitHub (Sync) keeps likes, bookmarks and hidden posts in step across devices through Supabase.
