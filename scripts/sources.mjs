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
