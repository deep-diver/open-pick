import { HUB_URL, expand, hub, hubPaged, htmlToText, http, pool, parseFeed, repoPath, sleep } from './lib.mjs';

const MODEL_FIELDS = expand(['author', 'createdAt', 'likes', 'downloads', 'trendingScore', 'tags', 'pipeline_tag', 'safetensors', 'library_name', 'lastModified']);
const DATASET_FIELDS = expand(['author', 'createdAt', 'likes', 'downloads', 'trendingScore', 'tags', 'description', 'lastModified']);
const ALGOLIA = 'https://hn.algolia.com/api/v1/search';

export async function trustedReleases(orgs, since) {
  const byKind = (kind, fields) =>
    pool(orgs, 6, async (org) => {
      const list = await hub(`/${kind}?author=${encodeURIComponent(org)}&sort=createdAt&direction=-1&limit=5&${fields}`);
      return list.filter((x) => x.createdAt >= since);
    });
  const [models, datasets] = await Promise.all([byKind('models', MODEL_FIELDS), byKind('datasets', DATASET_FIELDS)]);
  return { models: models.flat(), datasets: datasets.flat() };
}

export const firehose = (since, maxPages) =>
  hubPaged(`/models?sort=createdAt&direction=-1&limit=1000&${MODEL_FIELDS}`, { maxPages, stopAt: since });

export async function trendingSnapshot() {
  const [models, datasets, spaces] = await Promise.all([
    hub(`/models?sort=trendingScore&limit=100&${MODEL_FIELDS}`),
    hub(`/datasets?sort=trendingScore&limit=40&${DATASET_FIELDS}`),
    hub('/spaces?sort=trendingScore&limit=40'),
  ]);
  return { models, datasets, spaces };
}

export const dailyPapers = async () => {
  const list = await hub('/daily_papers?limit=30');
  return list.map((x) => ({
    id: x.paper?.id,
    title: x.title,
    summary: x.summary,
    upvotes: x.paper?.upvotes || 0,
    publishedAt: x.publishedAt,
    url: `${HUB_URL}/papers/${x.paper?.id}`,
  }));
};

export async function feedItems(feed) {
  const xml = await (await http(feed.url)).text();
  return parseFeed(xml).map((item) => ({ ...item, source: feed.id, name: feed.name }));
}

export async function newsSearch(source) {
  const out = [];
  for (const query of source.queries) {
    const xml = await (await http(source.url.replace('{q}', encodeURIComponent(query)))).text();
    out.push(...parseFeed(xml).map((item) => ({ ...item, source: source.id, name: source.name })));
    await sleep(300);
  }
  return out;
}

const algolia = async (query, tags, sinceTs) =>
  (
    await (
      await http(`${ALGOLIA}?query=${encodeURIComponent(query)}&tags=${tags}&numericFilters=created_at_i%3E${sinceTs}&hitsPerPage=40`)
    ).json()
  ).hits;

const dedupeBy = (items, key) => [...new Map(items.map((item) => [item[key], item])).values()];
const BRIDGED_LINK_BOTS = /lemmy|lemmus|sh\.itjust\.works|feddit|reddthat|programming\.dev|beehaw|piefed|slrpnk|midwest\.social/i;

export async function hackerNews(config, sinceTs) {
  const stories = [];
  const comments = [];
  for (const query of config.storyQueries) {
    stories.push(...(await algolia(query, 'story', sinceTs)));
    await sleep(120);
  }
  for (const query of config.commentQueries) {
    comments.push(...(await algolia(query, 'comment', sinceTs)));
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
    })),
    comments: dedupeBy(comments, 'objectID').map((c) => ({
      id: c.objectID,
      url: `https://news.ycombinator.com/item?id=${c.objectID}`,
      link: c.story_url,
      title: c.story_title || '',
      text: htmlToText(c.comment_text || ''),
      createdAt: c.created_at,
    })),
  };
}

export async function mastodon(tags) {
  const out = [];
  for (const tag of tags) {
    const list = await (await http(`https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=40`)).json();
    out.push(
      ...list
        .filter((status) => !BRIDGED_LINK_BOTS.test(`${status.url || ''} ${status.account?.url || ''}`))
        .map((status) => status.reblog || status)
        .map((status) => ({
          id: `mastodon:${status.id}`,
          url: status.url,
          title: (status.card?.title || '').slice(0, 140),
          text: htmlToText(status.content || ''),
          createdAt: status.created_at,
          score: status.favourites_count + status.reblogs_count,
          tags: (status.tags || []).map((t) => t.name),
        }))
    );
    await sleep(200);
  }
  return dedupeBy(out, 'id');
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

export async function discussionsFor(models, since) {
  const rows = await pool(models, 6, async (id) => {
    try {
      const data = await hub(`/models/${repoPath(id)}/discussions?p=0`);
      return { id, items: (data.discussions || []).filter((d) => !d.isPullRequest && d.createdAt >= since) };
    } catch (err) {
      console.warn(`[warn] discussions for ${id}: ${err.message}`);
      return { id, items: [] };
    }
  });
  return rows.filter((r) => r.items.length);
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

async function githubReadme(repo) {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  try {
    const readme = await (
      await http(`https://api.github.com/repos/${repo}/readme`, { ...loose, headers: { accept: 'application/vnd.github.raw', ...(token ? { authorization: `Bearer ${token}` } : {}) } })
    ).text();
    return prose(readme, 7000);
  } catch {
    return '';
  }
}

async function linkedPage(url) {
  const { protocol, host, pathname } = new URL(url);
  if (protocol !== 'https:' || /^(localhost|127\.|0\.|\[|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return '';
  const repo = pathname.match(/^\/([\w.-]+\/[\w.-]+)/);
  if (host === 'github.com' && repo) return githubReadme(repo[1].replace(/\.git$/, ''));
  const card = pathname.match(/^\/((?:datasets\/|spaces\/)?[\w.-]+\/[\w.-]+)/);
  if (host === 'huggingface.co' && card) {
    try {
      return prose(await (await http(`${HUB_URL}/${card[1]}/raw/main/README.md`, loose)).text(), 7000);
    } catch {
      return '';
    }
  }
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
    const html = Buffer.concat(chunks).toString('utf8').replace(/<(script|style|nav|header|footer|aside|noscript|svg|form)[\s\S]*?<\/\1>/gi, ' ');
    return clip(htmlToText(html), 7000);
  } catch {
    return '';
  }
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
    `The comment itself${self.by ? `, by ${self.by}` : ''}:\n${clip(htmlToText(self.text), 4000)}`,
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
  const readme = await githubReadme(useCase.id.slice(3));
  return [`GitHub repository: ${useCase.title}`, readme].filter(Boolean).join('\n\n');
}

async function mastodonThread(useCase) {
  const { origin, pathname } = new URL(useCase.url);
  const id = pathname.split('/').at(-1);
  const [status, context] = await Promise.all([grab(`${origin}/api/v1/statuses/${id}`), grab(`${origin}/api/v1/statuses/${id}/context`)]);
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
