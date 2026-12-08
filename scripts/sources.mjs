import { HUB_URL, expand, hub, htmlToText, http, pool, repoPath, sleep } from './lib.mjs';

const MODEL_FIELDS = expand(['author', 'createdAt', 'likes', 'downloads', 'trendingScore', 'tags', 'pipeline_tag', 'safetensors', 'library_name', 'lastModified']);
const ALGOLIA = 'https://hn.algolia.com/api/v1/search';

// Trending models are not shown; their names help resolve models that a post mentions without a link.
export const trendingModels = () => hub(`/models?sort=trendingScore&limit=100&${MODEL_FIELDS}`);

// A busy query gets hundreds of comments a day, so follow the result pages instead of taking the newest forty.
async function algolia(query, tags, sinceTs, cap = 600) {
  const hits = [];
  for (let page = 0; hits.length < cap; page++) {
    const result = await (
      await http(`${ALGOLIA}?query=${encodeURIComponent(query)}&tags=${tags}&numericFilters=created_at_i%3E${sinceTs}&hitsPerPage=200&page=${page}`)
    ).json();
    hits.push(...result.hits);
    if (page + 1 >= result.nbPages) break;
    await sleep(120);
  }
  return hits.slice(0, cap);
}

const dedupeBy = (items, key) => [...new Map(items.map((item) => [item[key], item])).values()];
const BRIDGED_LINK_BOTS = /lemmy|lemmus|sh\.itjust\.works|feddit|reddthat|programming\.dev|beehaw|piefed|slrpnk|midwest\.social/i;

export async function hackerNews(config, sinceTs) {
  const stories = [];
  const comments = [];
  // Each post remembers the searches that found it, so that it can be seen where the candidates come from.
  const found = new Map();
  const take = (hits, query) => {
    for (const hit of hits) found.set(hit.objectID, [...new Set([...(found.get(hit.objectID) || []), query])]);
    return hits;
  };
  for (const query of config.storyQueries) {
    stories.push(...take(await algolia(query, 'story', sinceTs), query));
    await sleep(120);
  }
  for (const query of config.commentQueries) {
    comments.push(...take(await algolia(query, 'comment', sinceTs), query));
    await sleep(120);
  }
  return {
    stories: dedupeBy(stories, 'objectID').map((s) => ({
      id: s.objectID,
      url: `https://news.ycombinator.com/item?id=${s.objectID}`,
      link: s.url,
      title: s.title || s.story_title || '',
      text: s.title || '',
      createdAt: s.created_at,
      score: Number(s.points) || 0,
      comments: s.num_comments || 0,
      found: found.get(s.objectID) || [],
    })),
    comments: dedupeBy(comments, 'objectID').map((c) => ({
      id: c.objectID,
      url: `https://news.ycombinator.com/item?id=${c.objectID}`,
      link: c.story_url,
      title: c.story_title || '',
      text: htmlToText(c.comment_text || ''),
      createdAt: c.created_at,
      found: found.get(c.objectID) || [],
    })),
  };
}

// Each instance on the list has its own timeline for a tag, and knows the same post by a different number.
// So a post remembers where it was read, in `api`, and is kept once by the address its author gave it.
export async function mastodon({ tags, instances = ['mastodon.social'] }, since) {
  const out = [];
  for (const instance of instances) {
    for (const tag of tags) {
      let maxId = '';
      // Each page holds at most forty posts, so go back until the posts are older than the window.
      for (let page = 0; page < 6; page++) {
        const list = await (await http(`https://${instance}/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=40${maxId ? `&max_id=${maxId}` : ''}`)).json();
        if (!list.length) break;
        out.push(
          ...list
            .filter((status) => !BRIDGED_LINK_BOTS.test(`${status.url || ''} ${status.account?.url || ''}`))
            .map((status) => status.reblog || status)
            .filter((status) => status.created_at >= since)
            .map((status) => ({
              id: `mastodon:${status.id}`,
              url: status.url || `https://${instance}/@${status.account?.username}/${status.id}`,
              api: `https://${instance}/api/v1/statuses/${status.id}`,
              title: (status.card?.title || '').slice(0, 140),
              text: htmlToText(status.content || ''),
              createdAt: status.created_at,
              score: status.favourites_count + status.reblogs_count,
              tags: (status.tags || []).map((t) => t.name),
            }))
        );
        const oldest = list.at(-1);
        if (oldest.created_at < since) break;
        maxId = oldest.id;
        await sleep(200);
      }
      await sleep(200);
    }
  }
  return dedupeBy(out, 'url');
}

export async function devto(tags) {
  const out = [];
  for (const tag of tags) {
    for (const period of ['top=1&', '']) {
      try {
        const list = await (await http(`https://dev.to/api/articles?tag=${encodeURIComponent(tag)}&${period}per_page=30`)).json();
        out.push(
          ...list.map((a) => ({
            id: `devto:${a.id}`,
            url: a.url,
            title: a.title,
            text: a.description || '',
            createdAt: a.published_at,
            score: a.public_reactions_count || 0,
            tags: a.tag_list || [],
          }))
        );
      } catch {
        // unknown tags return a non-list body; skip them
      }
    }
  }
  return dedupeBy(out, 'id');
}

export async function githubProjects(config, since) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const out = [];
  for (const query of config.queries) {
    const q = `${query} created:>${since} stars:>=${config.minStars}`;
    const res = await http(`https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&sort=stars&order=desc&per_page=30`, { headers });
    out.push(
      ...(await res.json()).items.map((r) => ({
        id: `gh:${r.full_name}`,
        url: r.html_url,
        title: r.description ? `${r.full_name}: ${r.description}` : r.full_name,
        text: [r.description, ...(r.topics || [])].join(' '),
        createdAt: r.created_at,
        score: r.stargazers_count,
        tags: r.topics || [],
      }))
    );
    await sleep(token ? 2_200 : 7_000);
  }
  return out;
}

export async function reddit(config) {
  const { REDDIT_CLIENT_ID: id, REDDIT_CLIENT_SECRET: secret } = process.env;
  if (!id || !secret) return { skipped: 'REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET not set', posts: [] };
  const userAgent = process.env.REDDIT_USER_AGENT || 'open-pick/0.1 (by /u/open-pick-bot)';
  const auth = await (
    await http('https://www.reddit.com/api/v1/access_token', {
      method: 'POST',
      headers: { authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
      userAgent,
    })
  ).json();
  const headers = { authorization: `Bearer ${auth.access_token}` };
  const posts = [];
  for (const sub of config.subreddits) {
    const listing = await (await http(`https://oauth.reddit.com/r/${sub}/new?limit=50`, { headers, userAgent })).json();
    posts.push(
      ...(listing.data?.children || []).map(({ data: d }) => ({
        id: `reddit:${d.id}`,
        url: `https://www.reddit.com${d.permalink}`,
        link: d.url,
        title: d.title,
        text: `${d.title}. ${d.selftext || ''} ${d.url || ''}`,
        createdAt: new Date(d.created_utc * 1000).toISOString(),
        score: d.score,
        comments: d.num_comments,
        tags: [sub],
      }))
    );
    await sleep(1_200);
  }
  return { posts };
}

const clip = (text, max) => {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};
const loose = { retries: 1, timeout: 15_000 };
const grab = async (url, options = {}) => {
  try {
    return await (await http(url, { ...loose, ...options })).json();
  } catch {
    return null;
  }
};
const prose = (markdown, max) =>
  clip(
    htmlToText(
      markdown
        .replace(/^---[\s\S]*?\n---/, ' ')
        .replace(/```[\s\S]*?```/g, ' ')
        .replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, ' ')
        .split('\n')
        .filter((line) => !/^\s*(>|<!\[|\[!|<!--|---|\|)/.test(line))
        .join('\n')
    )
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[#>*`|]/g, ' '),
    max
  );
const postText = (html) =>
  String(html || '')
    .replace(/<span class="invisible">[\s\S]*?<\/span>/g, '')
    .replace(/<a\b[^>]*class="[^"]*\bmention\b[^"]*"[^>]*>([\s\S]*?)<\/a>/g, (_, inner) => inner.replace(/<[^>]+>/g, ''));

const HN_API = 'https://hacker-news.firebaseio.com/v0';
const hnItem = (id) => grab(`${HN_API}/item/${id}.json`);
const hnLine = (item, max) => clip(htmlToText(item.text), max);

// The README of a GitHub repository as written, or '' when it cannot be read.
async function githubReadme(repo) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  try {
    return await (
      await http(`https://api.github.com/repos/${repo}/readme`, { ...loose, headers: { accept: 'application/vnd.github.raw', ...(token ? { authorization: `Bearer ${token}` } : {}) } })
    ).text();
  } catch {
    return '';
  }
}

// The model or dataset card of a repository on the Hub as written, or '' when it cannot be read.
async function hubReadme(repo) {
  try {
    return await (await http(`${HUB_URL}/${repo}/raw/main/README.md`, loose)).text();
  } catch {
    return '';
  }
}

// Up to two megabytes of a page as it came, or '' when it is not a page or not on the public web.
async function pageHtml(url) {
  const { protocol, host } = new URL(url);
  if (protocol !== 'https:' || /^(localhost|127\.|0\.|\[|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return '';
  try {
    const res = await http(url, { ...loose, retries: 0, headers: { accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,text/markdown;q=0.8' } });
    if (!/^text\/(html|plain|markdown)/.test(res.headers.get('content-type') || '')) {
      await res.body?.cancel();
      return '';
    }
    const reader = res.body.getReader();
    const chunks = [];
    for (let size = 0; size < 2_000_000; ) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      size += value.length;
    }
    await reader.cancel().catch(() => {});
    return Buffer.concat(chunks).toString('utf8');
  } catch {
    return '';
  }
}

async function linkedPage(url) {
  const { host, pathname } = new URL(url);
  const repo = pathname.match(/^\/([\w.-]+\/[\w.-]+)/);
  if (host === 'github.com' && repo) return prose(await githubReadme(repo[1].replace(/\.git$/, '')), 7000);
  const card = pathname.match(/^\/((?:datasets\/|spaces\/)?[\w.-]+\/[\w.-]+)/);
  if (host === 'huggingface.co' && card) return prose(await hubReadme(card[1]), 7000);
  return clip(htmlToText((await pageHtml(url)).replace(/<(script|style|nav|header|footer|aside|noscript|svg|form)[\s\S]*?<\/\1>/gi, ' ')), 7000);
}

// Pictures that a use case can bring: in its own post, and on the pages that the post links to.
const DECORATION = /\.(svg|ico)([?#]|$)|badge|shield|button|logo|icon|avatar|emoji|favicon|gravatar|spinner|spacer|banner|hero|header|wallpaper|unsplash|\/buttons?\/|cdn-thumbnails|social-thumbnails/i;
const NOT_A_PAGE = /\/\/(?:news\.ycombinator\.com|x\.com|twitter\.com|reddit\.com|linkedin\.com|youtube\.com|youtu\.be)\//;
const IMAGE_FILE = /\.(png|jpe?g|gif|webp)([?#]|$)/i;
const attribute = (tag, name) => String(tag || '').match(new RegExp(`\\b${name}="([^"]*)"`, 'i'))?.[1]?.replace(/&amp;/g, '&') || '';
const resolve = (base, url) => {
  try {
    return new URL(url, base).href;
  } catch {
    return '';
  }
};
// A picture that a page on GitHub or on the Hub shows from inside a repository is fetched from the repository itself.
const raw = (url) =>
  url
    .replace(/^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/(?:blob|raw)\/([^/]+)\/(.+)$/, 'https://raw.githubusercontent.com/$1/$2/$3')
    .replace(/^https?:\/\/huggingface\.co\/((?:datasets\/|spaces\/)?[\w.-]+\/[\w.-]+)\/blob\/([^/]+)\/(.+)$/, `${HUB_URL}/$1/resolve/$2/$3`);

// The pictures that a README names, in order, each with the text that describes it. `via` says where a picture sits, and so how much it says about the use case.
const readmePictures = (markdown, base, via = 'readme') =>
  [...markdown.matchAll(/<img\b[^>]*>|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/gi)]
    .map((match) => (match[0].startsWith('<') ? { url: attribute(match[0], 'src'), alt: attribute(match[0], 'alt') } : { url: match[2], alt: match[1] }))
    .map((picture) => ({ url: picture.url ? raw(resolve(base, picture.url)) : '', alt: picture.alt, via }));

// The pictures that a page puts forward: the one it announces for previews first, then the ones it shows, from the top.
async function pagePictures(url) {
  const html = await pageHtml(url);
  const announced = (names) => {
    for (const name of names) {
      const content = attribute(html.match(new RegExp(`<meta\\b[^>]*(?:property|name)=["']${name}["'][^>]*>`, 'i'))?.[0], 'content');
      if (content) return content;
    }
    return '';
  };
  const shown = [...html.matchAll(/<img\b[^>]*>/gi)].map((tag) => ({ url: attribute(tag, 'src') || attribute(tag, 'data-src'), alt: attribute(tag, 'alt') }));
  return [{ url: announced(['og:image', 'twitter:image']), alt: announced(['og:image:alt', 'twitter:image:alt']), via: 'preview' }, ...shown.map((picture) => ({ ...picture, via: 'body' }))]
    .map((picture) => ({ url: picture.url ? raw(resolve(url, picture.url)) : '', alt: picture.alt, via: picture.via }));
}

// The links in a Hacker News comment, each with its text. The stored text cuts a long address short, so the comment is read again.
async function commentLinks(id) {
  const unescape = (text) =>
    text.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(Number.parseInt(code, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const self = await hnItem(id);
  return self
    ? [...String(self.text || '').matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((match) => ({ url: unescape(match[1]), text: unescape(match[2].replace(/<[^>]+>/g, '')) }))
    : [];
}

// Where a use case can get its picture, best first: the post itself, then each page the post links to, in the order of the links.
export async function pictureCandidates(useCase) {
  const own = [];
  const links = [];
  const on = (page) => (picture) => ({ ...picture, page });
  if (useCase.source === 'mastodon') {
    const status = await grab(mastodonApi(useCase));
    for (const media of status?.media_attachments || []) {
      if (media.type === 'image') own.push({ url: media.url || media.preview_url, alt: media.description || '', page: useCase.url, via: 'attachment' });
    }
    if (status?.card?.image) own.push({ url: status.card.image, alt: status.card.title || '', page: status.card.url || useCase.url, via: 'preview' });
  }
  if (useCase.source === 'devto') {
    const article = await grab(`https://dev.to/api/articles/${useCase.id.slice(6)}`);
    if (article?.body_markdown) own.push(...readmePictures(article.body_markdown, useCase.url).map(on(useCase.url)));
    if (article?.cover_image) own.push({ url: article.cover_image, alt: article.title || '', page: useCase.url, via: 'preview' });
  }
  if (useCase.source === 'gh') {
    const repo = useCase.id.slice(3);
    own.push(...readmePictures(await githubReadme(repo), `https://github.com/${repo}/blob/HEAD/README.md`).map(on(useCase.url)));
  }
  if (useCase.source === 'hn') {
    const story = await hnItem(useCase.id);
    if (story?.url) own.push(...(await pagePictures(story.url)).map(on(story.url)));
  }
  // A comment or a short post can carry a picture as a link, and it can link to pages that carry one.
  // The stored text of a comment is only its start, so its links are read from the comment itself.
  const linked = useCase.source === 'hn-comment' ? await commentLinks(useCase.id) : [];
  if (!['hn', 'gh', 'devto', 'hn-comment'].includes(useCase.source)) {
    for (const found of String(useCase.text || '').match(/https?:\/\/[^\s<>"')\]]+/g) || []) linked.push({ url: found.replace(/[.,;:]+$/, ''), text: '' });
  }
  for (const { url, text } of linked) {
    if (/\/tags?\//.test(url) || NOT_A_PAGE.test(url)) continue;
    const picture = raw(url);
    // The text of a link is no description when it is only the address.
    if (IMAGE_FILE.test(picture)) own.push({ url: picture, alt: /^https?:\/\//.test(text) ? '' : text, page: useCase.url, via: 'link' });
    else links.push(picture);
  }
  for (const url of [...new Set(links)].slice(0, 6)) {
    const github = url.match(/^https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)/);
    const card = url.match(/^https?:\/\/huggingface\.co\/((?:datasets\/|spaces\/)?[\w.-]+\/[\w.-]+)/);
    if (github) {
      const page = `https://github.com/${github[1]}`;
      own.push(...readmePictures(await githubReadme(github[1]), `${page}/blob/HEAD/README.md`).map(on(page)));
    } else if (card) {
      own.push(...readmePictures(await hubReadme(card[1]), `${HUB_URL}/${card[1]}/raw/main/README.md`).map(on(`https://huggingface.co/${card[1]}`)));
    }
    own.push(...(await pagePictures(url)).map(on(url)));
  }
  // A file name is no description either.
  return [...new Map(own.filter((picture) => /^https?:\/\//.test(picture.url) && !DECORATION.test(picture.url)).map((picture) => [picture.url, { ...picture, alt: /^\S+\.(png|jpe?g|gif|webp)$/i.test(picture.alt) ? '' : clip(picture.alt, 200) }])).values()].slice(0, 12);
}

async function hnComment(useCase) {
  const self = await hnItem(useCase.id);
  if (!self) return null;
  const elders = [];
  let top = self;
  while (top.parent && elders.length < 5) {
    top = (await hnItem(top.parent)) || {};
    elders.unshift(top);
  }
  const story = top.type && top.type !== 'comment' ? top : {};
  const replies = (await pool((self.kids || []).slice(0, 6), 6, hnItem)).filter((item) => item?.text && !item.deleted);
  return [
    `Discussion on Hacker News: ${story.title || useCase.title}${story.url ? ` (${story.url})` : ''}`,
    story.text ? `Text of the story: ${clip(htmlToText(story.text), 1500)}` : '',
    elders.some((item) => item.text && !item.deleted) ? `Earlier comments in the discussion, oldest first:\n${elders.filter((item) => item.text && !item.deleted).map((item) => `- ${item.by}: ${hnLine(item, 900)}`).join('\n')}` : '',
    `The comment itself:\n${clip(htmlToText(self.text), 4000)}`,
    replies.length ? `Replies to the comment:\n${replies.map((item) => `- ${item.by}: ${hnLine(item, 700)}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function hnStory(useCase) {
  const story = await hnItem(useCase.id);
  if (!story) return null;
  const [page, comments] = await Promise.all([story.url ? linkedPage(story.url).catch(() => '') : '', pool((story.kids || []).slice(0, 8), 4, hnItem)]);
  return [
    `Hacker News post: ${story.title || useCase.title}`,
    story.url ? `It links to: ${story.url}` : '',
    story.text ? `Text of the post: ${clip(htmlToText(story.text), 4000)}` : '',
    page ? `Text of the linked page:\n${page}` : '',
    comments.some((item) => item?.text && !item.deleted) ? `Top comments on Hacker News:\n${comments.filter((item) => item?.text && !item.deleted).map((item) => `- ${item.by}: ${hnLine(item, 700)}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function devtoArticle(useCase) {
  const id = useCase.id.slice(6);
  const [article, comments] = await Promise.all([grab(`https://dev.to/api/articles/${id}`), grab(`https://dev.to/api/comments?a_id=${id}`)]);
  if (!article) return null;
  return [
    `dev.to article: ${article.title || useCase.title}`,
    prose(article.body_markdown, 9000),
    Array.isArray(comments) && comments.length ? `Comments on the article:\n${comments.slice(0, 5).map((c) => `- ${clip(htmlToText(c.body_html), 500)}`).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function githubRepo(useCase) {
  return [`GitHub repository: ${useCase.title}`, prose(await githubReadme(useCase.id.slice(3)), 7000)].filter(Boolean).join('\n\n');
}

// The thread of a Mastodon post is read where the post was found, or on its own instance for the older ones.
const mastodonApi = (useCase) => useCase.api || `${new URL(useCase.url).origin}/api/v1/statuses/${new URL(useCase.url).pathname.split('/').at(-1)}`;

async function mastodonThread(useCase) {
  const api = mastodonApi(useCase);
  const [status, context] = await Promise.all([grab(api), grab(`${api}/context`)]);
  if (!status && !context) return null;
  const line = (item) => `- ${clip(htmlToText(postText(item.content)), 700)}`;
  return [
    status ? `The post itself:\n${clip(htmlToText(postText(status.content)), 4000)}` : `The post itself:\n${useCase.text}`,
    context?.ancestors?.length ? `Earlier posts in the thread, oldest first:\n${context.ancestors.slice(-4).map(line).join('\n')}` : '',
    context?.descendants?.length ? `Replies:\n${context.descendants.slice(0, 8).map(line).join('\n')}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

const CONTEXT_BUILDERS = { 'hn-comment': hnComment, hn: hnStory, devto: devtoArticle, gh: githubRepo, mastodon: mastodonThread };

export async function useCaseContext(useCase) {
  const build = CONTEXT_BUILDERS[useCase.source];
  if (!build) return `The post itself:\n${useCase.title}\n${useCase.text}`;
  try {
    return await build(useCase);
  } catch {
    return null;
  }
}
