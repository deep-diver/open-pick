// Pure helpers for the daily update email: pick the posts, build subject / HTML / text.
// No Deno or Node APIs here, so the same file runs in the Edge Function and in a local dry run.

export const SITE = "https://openpick.dev";
export const HF_REPO = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
export const SPAN_MS = 24 * 3600 * 1000;

export type Lang = "ko" | "en";
export interface Post {
  id: string; url: string; author_handle?: string; author_name?: string;
  title_ko?: string; title_en?: string; gist_ko?: string; gist_en?: string;
  first_seen_at?: string; posted_at?: string; score?: number; weak_signal?: boolean;
  media?: { type: string; x_url?: string | null; poster_x_url?: string | null; hf_path?: string | null; poster_hf_path?: string | null }[];
}
export type Manifest = Record<string, unknown>;

export function parsePosts(jsonl: string): Post[] {
  const out: Post[] = [];
  for (const line of jsonl.split("\n")) {
    const t = line.trim(); if (!t) continue;
    try { const p = JSON.parse(t); if (p && p.id) out.push(p); } catch { /* skip a bad line */ }
  }
  return out;
}

// posts first collected in the 24 hours before `now`, strongest first
export function freshPosts(posts: Post[], now: number): Post[] {
  return posts
    .filter((p) => { const t = Date.parse(p.first_seen_at || ""); return t > now - SPAN_MS && t <= now; })
    .sort((a, b) => (Number(!!a.weak_signal) - Number(!!b.weak_signal)) || (Number(b.score || 0) - Number(a.score || 0)));
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const field = (p: Post, base: "title" | "gist", lang: Lang) =>
  String((lang === "en" && (p as any)[base + "_en"]) || (p as any)[base + "_ko"] || "");
export const titleOf = (p: Post, lang: Lang) => field(p, "title", lang) || field(p, "gist", lang);

export function detailUrl(p: Post, lang: Lang, manifest: Manifest): string {
  if (manifest[p.id]) return `${SITE}/p/${p.id}/${lang === "en" ? "en/" : ""}`;
  return `${SITE}/${lang === "en" ? "?lang=en" : ""}#p=${p.id}`;
}

// a small, already-cropped card image when the share page exists, otherwise the X thumbnail
export function thumbUrl(p: Post, manifest: Manifest, lang: Lang): string {
  if (manifest[p.id]) return `${SITE}/p/${p.id}/${lang === "en" ? "og-en.png" : "og.png"}`;
  const m = (p.media || [])[0];
  if (!m) return "";
  const x = m.type === "video" ? m.poster_x_url : m.x_url;
  if (x && /^https:\/\/pbs\.twimg\.com\//.test(x)) return x + (x.includes("?") ? "&" : "?") + "name=small";
  const hf = m.type === "video" ? m.poster_hf_path : m.hf_path;
  return hf ? HF_REPO + hf.split("/").map(encodeURIComponent).join("/") : "";
}

const T = {
  ko: {
    subject: (n: number, first: string) => `오늘의 open-pick: 새 글 ${n}건 · ${first}`,
    pre: (n: number) => `지난 24시간 동안 새로 모은 AI 실사용 사례 ${n}건`,
    h1: (n: number) => `새 글 ${n}건이 올라왔어`,
    lead: "지난 24시간 동안 X에서 반응이 컸던 AI 실사용 사례를 모았어.",
    more: (n: number) => `그 밖에 ${n}건 더 있어`,
    read: "자세히 보기", x: "X 원문", all: "openpick.dev에서 전체 보기",
    why: "open-pick에서 새 글 업데이트 메일을 받겠다고 체크해서 보내는 메일이야.",
    unsub: "수신 거부", settings: "설정은 사이트의 동기화 메뉴에서 바꿀 수 있어.",
  },
  en: {
    subject: (n: number, first: string) => `open-pick today: ${n} new post${n === 1 ? "" : "s"} · ${first}`,
    pre: (n: number) => `${n} new real-world AI build${n === 1 ? "" : "s"} from the last 24 hours`,
    h1: (n: number) => `${n} new post${n === 1 ? "" : "s"} today`,
    lead: "Real things people built with AI that took off on X in the last 24 hours.",
    more: (n: number) => `${n} more on the site`,
    read: "Read more", x: "View on X", all: "See everything on openpick.dev",
    why: "You get this because you opted in to open-pick update emails.",
    unsub: "Unsubscribe", settings: "You can also change this in the site's Sync dialog.",
  },
};

export function unsubscribePageUrl(token: string, lang: Lang) {
  return `${SITE}/unsubscribe/?t=${encodeURIComponent(token)}${lang === "en" ? "&lang=en" : ""}`;
}

export function buildEmail(posts: Post[], lang: Lang, manifest: Manifest, token: string) {
  const L = T[lang];
  const list = posts.slice(0, 12);
  const more = posts.length - list.length;
  const subjFirst = titleOf(list[0], lang).slice(0, 40);
  const subject = L.subject(posts.length, subjFirst);
  const unsub = unsubscribePageUrl(token, lang);
  const home = `${SITE}/${lang === "en" ? "?lang=en" : ""}`;
  const items = list.map((p) => {
    const href = detailUrl(p, lang, manifest), img = thumbUrl(p, manifest, lang);
    const who = p.author_name ? `${esc(p.author_name)} <span style="color:#8a8aa0">@${esc(p.author_handle)}</span>` : `@${esc(p.author_handle)}`;
    return `<tr><td style="padding:0 0 28px 0">
      ${img ? `<a href="${esc(href)}" style="display:block;text-decoration:none"><img src="${esc(img)}" width="100%" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;border-radius:14px;background:#1b1b26"></a>` : ""}
      <p style="margin:14px 0 4px 0;font-size:15px;line-height:1.4;color:#a7a7bd">${who}</p>
      <h2 style="margin:0 0 8px 0;font-size:22px;line-height:1.35;font-weight:800;color:#ffffff"><a href="${esc(href)}" style="color:#ffffff;text-decoration:none">${esc(titleOf(p, lang))}</a></h2>
      <p style="margin:0 0 14px 0;font-size:17px;line-height:1.6;color:#d4d4e4">${esc(field(p, "gist", lang))}</p>
      <a href="${esc(href)}" style="display:inline-block;padding:11px 18px;border-radius:10px;background:#ffffff;color:#0b0b12;font-size:16px;font-weight:700;text-decoration:none">${esc(L.read)}</a>
      <a href="${esc(p.url)}" style="display:inline-block;margin-left:8px;padding:11px 14px;border-radius:10px;border:1px solid #3a3a50;color:#e8e8f4;font-size:16px;font-weight:700;text-decoration:none">${esc(L.x)}</a>
    </td></tr>`;
  }).join("");
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#07070c;font-family:-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Pretendard','Noto Sans KR','Segoe UI',Roboto,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;color:#07070c">${esc(L.pre(posts.length))}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#07070c"><tr><td align="center" style="padding:24px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
  <tr><td style="padding:0 0 22px 0"><a href="${esc(home)}" style="font-size:20px;font-weight:800;color:#ffffff;text-decoration:none">open-pick <span style="display:inline-block;background:#ffffff;color:#000000;border-radius:6px;padding:0 7px">X</span></a></td></tr>
  <tr><td style="padding:0 0 26px 0"><h1 style="margin:0 0 10px 0;font-size:30px;line-height:1.25;font-weight:800;color:#ffffff">${esc(L.h1(posts.length))}</h1>
    <p style="margin:0;font-size:17px;line-height:1.6;color:#c3c3d6">${esc(L.lead)}</p></td></tr>
  ${items}
  ${more > 0 ? `<tr><td style="padding:0 0 18px 0;font-size:18px;font-weight:700;color:#c3c3d6">${esc(L.more(more))}</td></tr>` : ""}
  <tr><td style="padding:4px 0 30px 0"><a href="${esc(home)}" style="display:block;text-align:center;padding:15px 18px;border-radius:12px;background:linear-gradient(120deg,#b9c0ff,#ff9cc8);background-color:#d7b6ff;color:#0b0b12;font-size:17px;font-weight:800;text-decoration:none">${esc(L.all)}</a></td></tr>
  <tr><td style="border-top:1px solid #262636;padding:20px 0 0 0;font-size:14px;line-height:1.65;color:#8a8aa0">
    ${esc(L.why)} ${esc(L.settings)}<br><a href="${esc(unsub)}" style="color:#c9c9dc;text-decoration:underline">${esc(L.unsub)}</a></td></tr>
</table></td></tr></table></body></html>`;
  const text = [L.h1(posts.length), "", L.lead, "",
    ...list.flatMap((p) => [`• ${titleOf(p, lang)} (@${p.author_handle})`, `  ${field(p, "gist", lang)}`, `  ${detailUrl(p, lang, manifest)}`, ""]),
    home, "", L.why, `${L.unsub}: ${unsub}`].join("\n");
  return { subject, html, text };
}
