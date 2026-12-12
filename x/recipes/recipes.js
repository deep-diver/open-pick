/* open-pick · /recipes (preview flag "recipes"): post-training (SFT & RL) practical guides.
   Scope is post-training only: which open-source SFT / RL frameworks are mainstream and when to pick which (pick cards carry a
   framework matrix with live GitHub stars / releases), plus hands-on SFT and RL playbooks. Engineers steer coding agents
   (Claude Code, Codex, Cursor) instead of hand-writing ML boilerplate, so every card says when to reach for it, which rules and
   traps to pin for the agent, the documented numbers (with caveats), how to check the agent got it right, and carries a
   paste-ready agent brief (KO / EN).
   Gate: the page checks the signed-in session with the server (public.is_admin) and the "recipes" preview flag; only then does it
   download recipes.json. Everyone else gets a short "coming soon" card and no recipe data.
   Deep link: /recipes/#car=<id> opens the carousel on that recipe. Pure helpers are exported for node tests (x/tests/recipes.test.js). */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.OpenPickRecipes = api;
})(typeof self !== "undefined" ? self : this, function (root) {
  "use strict";
  const DATA_URL = "/recipes/recipes.json?v=2";
  const MARKS_KEY = "openpick-recipes-marks-v1";
  // post-training only: framework pick guides, SFT playbooks, RL / RLVR playbooks
  const CATS = ["pick", "sft", "rl"];
  const CAT_LABEL = { pick: { ko: "프레임워크 선택", en: "Stack Pick" }, sft: { ko: "SFT", en: "SFT" }, rl: { ko: "RL · RLVR", en: "RL · RLVR" } };
  const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const okL = (x) => (x && typeof x === "object" && str(x.ko) && str(x.en) ? { ko: str(x.ko), en: str(x.en) } : null);
  const httpsUrl = (u) => (/^https:\/\/[^\s"'<>]+$/.test(str(u)) ? str(u) : "");
  // pick-card framework matrix: { cols: {ko:[..], en:[..]}, rows: [{ name, url, stars, ver, verDate, skip, cells: {ko:[..], en:[..]} }] }.
  // Anything malformed drops the whole matrix (the card still renders), a bad row is skipped.
  function normMatrix(m) {
    if (!m || typeof m !== "object" || !m.cols) return null;
    const ck = (Array.isArray(m.cols.ko) ? m.cols.ko : []).map(str), ce = (Array.isArray(m.cols.en) ? m.cols.en : []).map(str);
    if (!ck.length || ck.length !== ce.length || ck.some((x) => !x) || ce.some((x) => !x)) return null;
    const rows = (Array.isArray(m.rows) ? m.rows : []).map((r) => {
      if (!r || typeof r !== "object" || !str(r.name) || !httpsUrl(r.url) || !r.cells) return null;
      const ko = (Array.isArray(r.cells.ko) ? r.cells.ko : []).map(str), en = (Array.isArray(r.cells.en) ? r.cells.en : []).map(str);
      if (ko.length !== ck.length || en.length !== ck.length || ko.some((x) => !x) || en.some((x) => !x)) return null;
      const stars = Number.isFinite(r.stars) && r.stars >= 0 ? Math.round(r.stars) : null;
      return { name: str(r.name), url: httpsUrl(r.url), stars, ver: str(r.ver).slice(0, 32), verDate: /^\d{4}-\d\d-\d\d$/.test(str(r.verDate)) ? str(r.verDate) : "", skip: r.skip === true, cells: { ko, en } };
    }).filter(Boolean);
    return rows.length ? { cols: { ko: ck, en: ce }, rows } : null;
  }
  function normRefs(a) {
    return (Array.isArray(a) ? a : []).map((x) => { const l = okL(x), u = httpsUrl(x && x.url); return l && u ? { ko: l.ko, en: l.en, url: u } : null; }).filter(Boolean).slice(0, 6);
  }
  const fmtStars = (n) => (!Number.isFinite(n) ? "" : n >= 1000 ? "★" + (Math.round(n / 100) / 10).toFixed(1).replace(/\.0$/, "") + "k" : "★" + n);
  // one recipe from recipes.json, or null when anything required is missing (a broken entry never reaches the page)
  function normRecipe(r) {
    if (!r || typeof r !== "object" || !ID_RE.test(str(r.id)) || CATS.indexOf(r.cat) < 0) return null;
    const title = okL(r.title), oneLiner = okL(r.oneLiner), heroStat = okL(r.heroStat), when = okL(r.when), delta = okL(r.delta), brief = okL(r.brief);
    const url = httpsUrl(r.url);
    if (!title || !oneLiner || !heroStat || !when || !delta || !brief || !url) return null;
    const kk = r.knobs || {};
    const knobs = { ko: (Array.isArray(kk.ko) ? kk.ko : []).map(str).filter(Boolean), en: (Array.isArray(kk.en) ? kk.en : []).map(str).filter(Boolean) };
    if (!knobs.ko.length || knobs.ko.length !== knobs.en.length) return null;
    const verify = (Array.isArray(r.verify) ? r.verify : []).map((v) => { const l = okL(v); return l ? { ko: l.ko, en: l.en, kind: v.kind === "derived" ? "derived" : "src" } : null; }).filter(Boolean);
    if (!verify.length) return null;
    return { id: str(r.id), cat: r.cat, title, oneLiner, heroStat, when, delta, brief, knobs, verify, caveat: okL(r.caveat),
      source: str(r.source), srcTitle: str(r.srcTitle), author: str(r.author), date: /^\d{4}-\d\d-\d\d$/.test(str(r.date)) ? str(r.date) : "", url, codeUrl: httpsUrl(r.codeUrl),
      matrix: normMatrix(r.matrix), refs: normRefs(r.refs) };
  }
  const docDate = (doc) => (doc && /^\d{4}-\d\d-\d\d$/.test(str(doc.updated)) ? str(doc.updated) : "");
  function normDoc(doc) {
    const list = doc && Array.isArray(doc.recipes) ? doc.recipes : Array.isArray(doc) ? doc : [];
    const seen = {}, out = [];
    for (const r of list) { const n = normRecipe(r); if (n && !seen[n.id]) { seen[n.id] = 1; out.push(n); } }
    return out;
  }
  // marks: { saved: { id: true } } in localStorage (preview: this browser only)
  function normMarks(m) { const s = {}; const src = m && typeof m === "object" && m.saved && typeof m.saved === "object" ? m.saved : {}; for (const k of Object.keys(src)) if (ID_RE.test(k) && src[k]) s[k] = true; return { saved: s }; }
  function toggleSave(m, id) { const n = normMarks(m); if (n.saved[id]) delete n.saved[id]; else if (ID_RE.test(id)) n.saved[id] = true; return n; }
  function filterRecipes(list, cat, marks, savedOnly) {
    const m = normMarks(marks);
    return (list || []).filter((r) => (!cat || r.cat === cat) && (!savedOnly || m.saved[r.id]));
  }
  function catCounts(list, marks, savedOnly) {
    const m = normMarks(marks), c = { all: 0 }; for (const k of CATS) c[k] = 0;
    for (const r of list || []) { if (savedOnly && !m.saved[r.id]) continue; c.all++; c[r.cat]++; }
    return c;
  }
  const savedCount = (list, marks) => { const m = normMarks(marks); return (list || []).filter((r) => m.saved[r.id]).length; };
  const carIdOf = (hash) => { const x = String(hash || "").match(/^#car=([a-z0-9-]{1,64})$/); return x ? x[1] : ""; };
  const carUrl = (id, base) => (base || "https://openpick.dev/recipes/") + "#car=" + id;
  const step = (cur, n, d) => (n > 0 ? (((cur + d) % n) + n) % n : 0);
  const briefOf = (r, lang) => (r && r.brief ? r.brief[lang === "en" ? "en" : "ko"] : "");
  // gate: "wait" until the server answered, then "open" only for an admin with the master switch + the "recipes" flag on
  const gateOf = (checked, flagOn) => (!checked ? "wait" : flagOn ? "open" : "soon");
  function oauthRedirectTo(loc) {
    const p = String((loc && loc.pathname) || "/recipes/");
    return String((loc && loc.origin) || "") + (/^\/recipes(\/|$)/.test(p) ? "/recipes/" : p);
  }
  const safeReturnHash = (h) => (carIdOf(h) ? String(h) : "");
  const fmtDate = (s, lang) => { const m = String(s || "").match(/^(\d{4})-(\d\d)-(\d\d)$/); if (!m) return ""; return lang === "en" ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : m[1] + "." + m[2] + "." + m[3]; };

  const core = { DATA_URL, MARKS_KEY, CATS, CAT_LABEL, normRecipe, normDoc, normMatrix, normRefs, fmtStars, docDate, normMarks, toggleSave, filterRecipes, catCounts, savedCount, carIdOf, carUrl, step, briefOf, gateOf, oauthRedirectTo, safeReturnHash, fmtDate };
  if (!root || !root.document) return core; // node: helpers only

  // ---------- page ----------
  const Flags = root.Flags;
  const LANG_KEY = "openpick-x-lang", VIEW_KEY = "openpick-recipes-view", RET_KEY = "openpick-recipes-return";
  const SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co";
  const SB_KEY = "sb_publishable_jBC_t5VhX4nm-__C1LXF_w_W9Hb2Ifv"; // public publishable key (same as the home page)
  const SB_LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  const SB_SRI = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
  const SB_AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  const I = {
    ko: {
      doc: "레시피 · open-pick", home: "홈",
      eyebrow: "RECIPES · POST-TRAINING PRACTICAL GUIDES", title: "사후학습(SFT·RL) 실전 가이드", tag: "프리뷰",
      sub: (n) => "SFT·RL 사후학습 실전 가이드 " + n + "개. 어떤 오픈소스 프레임워크를 언제 고를지, 에이전트한테 무엇을 못 박고 어떻게 검증할지만 담았어.",
      checked: (d) => "스타·버전·링크 " + d + " 실측",
      all: "전체", saved: (n) => "담은 가이드 (" + n + ")", list: "목록", car: "캐러셀", viewLabel: "보기", catLabel: "분야",
      when: "언제 꺼내 쓰나", knobs: "에이전트에게 못 박을 규칙 · 함정", delta: "근거 수치 · 주의점", verify: "적용 후 검증 체크", caveat: "주의",
      matrix: "한눈에 비교", fw: "프레임워크", refs: "같이 볼 문서", skip: "비추천", rel: (v, d) => v + (d ? " · " + d : ""),
      src: "문서 근거", derived: "추가 점검", srcTip: "링크한 문서가 직접 다루는 지표·설정", derivedTip: "문서의 실패 패턴에서 뽑은 추가 점검 (문서에 직접 나오진 않아)",
      copy: "에이전트 지시문 복사", copied: "복사됨! CC/Codex에 붙여넣어", copyFail: "복사가 막혔어. 미리보기에서 직접 골라 복사해",
      preview: "지시문 미리보기", previewHide: "미리보기 닫기", save: "담기", savedOn: "담김", link: "링크 복사", linkDone: "링크 복사됨", orig: "원문", code: "코드",
      loading: "가이드를 불러오는 중…", err: "가이드를 못 불러왔어.", retry: "다시 시도", none: "이 분야엔 아직 가이드가 없어.",
      noneSaved: "아직 담은 가이드가 없어. 카드의 '담기'를 눌러 모아 봐.", showAll: "전체 가이드 보기",
      prev: "이전 가이드", next: "다음 가이드", of: (i, n) => i + " / " + n, goTo: (i, t) => i + "번째 가이드: " + t,
      soonT: "준비 중이야", soonP: "SFT·RL 사후학습 실전 가이드를 에이전트에게 바로 맡길 수 있게 정리하고 있어. 다 되면 여기서 열게.", soonBtn: "open-pick 홈으로",
      soonAdmin: "관리자 계정이야. 홈의 동기화 창 > 프리뷰 기능에서 마스터 스위치와 ‘레시피 페이지’를 켜면 보여.",
      by: "출처",
    },
    en: {
      doc: "Recipes · open-pick", home: "Home",
      eyebrow: "RECIPES · POST-TRAINING PRACTICAL GUIDES", title: "Post-training (SFT & RL) practical guides", tag: "Preview",
      sub: (n) => n + " practical guides to SFT and RL post-training: which open-source framework to pick and when, what to pin for your coding agent, and how to verify it.",
      checked: (d) => "Stars, versions and links checked " + d,
      all: "All", saved: (n) => "Saved (" + n + ")", list: "List", car: "Carousel", viewLabel: "View", catLabel: "Category",
      when: "When to reach for it", knobs: "Rules & traps to pin for the agent", delta: "Grounded numbers & caveats", verify: "Checks after the agent is done", caveat: "Caveat",
      matrix: "At a glance", fw: "Framework", refs: "Further reading", skip: "Avoid", rel: (v, d) => v + (d ? " · " + d : ""),
      src: "documented", derived: "extra check", srcTip: "A metric or setting the linked docs cover directly", derivedTip: "An extra check built from the docs' failure modes (not stated by the docs)",
      copy: "Copy Agent Brief", copied: "Copied! Paste into CC / Codex", copyFail: "Copy was blocked. Select it in the preview instead",
      preview: "Preview brief", previewHide: "Hide brief", save: "Save", savedOn: "Saved", link: "Copy link", linkDone: "Link copied", orig: "Source", code: "Code",
      loading: "Loading guides…", err: "Couldn't load the guides.", retry: "Try again", none: "No guides in this category yet.",
      noneSaved: "Nothing saved yet. Tap Save on a card to collect it here.", showAll: "Show all guides",
      prev: "Previous guide", next: "Next guide", of: (i, n) => i + " / " + n, goTo: (i, t) => "Guide " + i + ": " + t,
      soonT: "Coming soon", soonP: "We're packaging SFT and RL post-training guides so you can hand them straight to a coding agent. It opens here when it's ready.", soonBtn: "Back to open-pick",
      soonAdmin: "You're an admin. Turn on the master switch and “Recipes page” under Sync > Preview features on the home page to see it.",
      by: "Source",
    },
  };
  const CHROME = {
    ko: {
      bmc: "커피 한 잔 사주기", bmcShort: "커피 한 잔", syncLabel: "동기화", close: "닫기", helpBtn: "사용법 보기",
      syTitle: "기기끼리 이어 보기", syLead: "GitHub나 Google로 로그인하면 홈과 논문의 공감·담기가 기기끼리 이어져. 로그인 안 해도 지금처럼 이 브라우저에서 다 돼.",
      syLeadIn: "로그인돼 있어. 홈·논문과 같은 계정이야.", syRecipes: "가이드 ‘담기’는 프리뷰라 아직 이 브라우저에만 저장돼.",
      stSaved: "담은 가이드", syLogin: "GitHub로 로그인", syLoginGoogle: "Google로 로그인", syWait: "잠깐만…", syLogout: "로그아웃",
      syBye: "로그아웃했어. 이 브라우저의 표시는 그대로 남아 있어.", syNeedNet: "인터넷 연결을 확인하고 다시 눌러줘.", syLoginFail: "로그인을 끝내지 못했어. 잠시 뒤 다시 해봐.",
      syNotReadyGoogle: "Google 로그인이 아직 준비 중이야. 그동안은 GitHub로 로그인해 줘.", syNotReady: "GitHub 로그인이 아직 준비 중이야.",
      hpTitle: "레시피, 이렇게 써", hpLead: "코드는 에이전트가 짜. 사람은 어떤 프레임워크로 갈지, 무엇을 못 박고 어떻게 검증할지만 정하면 돼.",
      hpRows: [
        ["when", "언제 꺼내 쓰나", "지금 상황(GPU 수·모델 크기·데이터)이 카드 첫 블록과 맞는지부터 봐."],
        ["grid", "한눈에 비교", "‘프레임워크 선택’ 카드엔 이럴 때 · 백엔드 · 건너뛸 때 비교표가 있어. 스타·버전은 GitHub에서 실측한 값이야."],
        ["pin", "규칙 · 함정 못 박기", "에이전트가 대충 정하면 틀리는 기본값·템플릿·병렬화·롤아웃 설정만 골라 놨어."],
        ["num", "수치는 문서 그대로", "기본값과 벤치 수치는 공식 문서·메인테이너 가이드에서 그대로 옮겼고, 범위·주의점도 같이 적었어."],
        ["check", "검증 체크", "‘문서 근거’는 링크한 문서가 직접 다루는 지표, ‘추가 점검’은 실패 패턴에서 뽑은 점검이야."],
        ["copy", "에이전트 지시문 복사", "버튼 하나로 목표·비교표·규칙·검증 기준·출처가 담긴 지시문을 복사해서 Claude Code·Codex·Cursor에 붙여넣어."],
        ["keys", "담기 · 공유 · 단축키", "‘담기’로 모으고 ‘링크 복사’로 카드 하나를 공유해. 캐러셀에선 ← → 나 스와이프로 넘겨."],
      ],
    },
    en: {
      bmc: "Buy me a coffee", bmcShort: "Coffee", syncLabel: "Sync", close: "Close", helpBtn: "How to use",
      syTitle: "Pick up on any device", syLead: "Sign in with GitHub or Google and your likes and saves on the home and Papers pages follow you across devices. Without signing in, everything still works in this browser.",
      syLeadIn: "You're signed in, with the same account as the home and Papers pages.", syRecipes: "Guide saves are a preview feature and stay in this browser for now.",
      stSaved: "Saved guides", syLogin: "Sign in with GitHub", syLoginGoogle: "Sign in with Google", syWait: "One moment…", syLogout: "Sign out",
      syBye: "Signed out. The marks in this browser stay put.", syNeedNet: "Check your connection and try again.", syLoginFail: "Couldn't finish signing in. Please try again in a moment.",
      syNotReadyGoogle: "Google sign-in isn't switched on yet. Sign in with GitHub for now.", syNotReady: "GitHub sign-in isn't switched on yet.",
      hpTitle: "How to use Recipes", hpLead: "Your agent writes the code. You decide which framework, what to pin, and how to verify it.",
      hpRows: [
        ["when", "When to reach for it", "Check that your situation (GPU count, model size, data) matches the card's first block."],
        ["grid", "At a glance", "Stack Pick cards carry a when / backend / skip-it matrix. Stars and versions are checked live on GitHub."],
        ["pin", "Pin the rules & traps", "Only the defaults, templates, parallelism and rollout settings an agent gets wrong when left unspecified."],
        ["num", "Numbers as documented", "Defaults and benchmark numbers come straight from official docs and maintainer guides, with scope and caveats."],
        ["check", "Verification checks", "\"Documented\" means the linked docs cover it directly; \"extra check\" is derived from known failure modes."],
        ["copy", "Copy Agent Brief", "One tap copies a brief with goal, matrix, rules, verification criteria and sources, ready for Claude Code, Codex or Cursor."],
        ["keys", "Save · share · keys", "Save guides to collect them, Copy link to share one card. In the carousel use ← → or swipe."],
      ],
    },
  };
  function detectLang() {
    try { const q = new URLSearchParams(location.search).get("lang"); if (q === "ko" || q === "en") return q; } catch (e) { /* ignore */ }
    try { const s = localStorage.getItem(LANG_KEY); if (s === "ko" || s === "en") return s; } catch (e) { /* ignore */ }
    return /^ko/i.test(navigator.language || "") ? "ko" : "en";
  }
  let LANG = detectLang();
  const T = () => I[LANG], CH = () => CHROME[LANG];
  const L = (x) => (x ? x[LANG] || x.en || x.ko || "" : "");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const svg = (b, cls) => '<svg class="' + (cls || "rc-i") + '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + b + "</svg>";
  const IC = {
    flask: svg('<path d="M9.5 3.5h5M10.5 3.5v5.2L5.2 18a1.8 1.8 0 0 0 1.6 2.6h10.4a1.8 1.8 0 0 0 1.6-2.6l-5.3-9.3V3.5"/><path d="M7.6 14.5h8.8"/>'),
    copy: svg('<rect x="8.5" y="8.5" width="11.5" height="11.5" rx="2.5"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>'),
    check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    eye: svg('<path d="M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>'),
    bm: svg('<path d="M7 3.8h10a1 1 0 0 1 1 1V20.2l-6-4-6 4V4.8a1 1 0 0 1 1-1z"/>'),
    link: svg('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>'),
    ext: svg('<path d="M14 4.5h5.5V10M19.5 4.5l-8 8M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>'),
    code: svg('<path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5"/>'),
    back: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    l: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'), r: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
    list: svg('<path d="M8.5 6.5h11M8.5 12h11M8.5 17.5h11M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01"/>'),
    car: svg('<rect x="6" y="5" width="12" height="14" rx="2.5"/><path d="M2.8 8v8M21.2 8v8"/>'),
    when: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    pin: svg('<path d="M9 3.5h6l-1 5 3.5 3.5h-11L10 8.5z"/><path d="M12 12v8.5"/>'),
    num: svg('<path d="M4.5 19.5h15M7 16V11M12 16V6.5M17 16V9"/>'),
    shield: svg('<path d="M12 3.5 5 6v5.5c0 4.2 3 7.6 7 9 4-1.4 7-4.8 7-9V6z"/><path d="m8.8 12 2.3 2.3 4.3-4.6"/>'),
    grid: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M9 9.5v10M14.8 9.5v10"/>'),
    warn: svg('<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.2M12 17v.1"/>'),
  };
  const BLOCK_IC = { when: IC.when, knobs: IC.pin, delta: IC.num, verify: IC.shield, matrix: IC.grid };

  let mk = { saved: {} };
  try { mk = normMarks(JSON.parse(localStorage.getItem(MARKS_KEY) || "{}")); } catch (e) { mk = { saved: {} }; }
  const saveMarks = () => { try { localStorage.setItem(MARKS_KEY, JSON.stringify(mk)); } catch (e) { /* private mode */ } };
  let savedView = "list"; try { savedView = localStorage.getItem(VIEW_KEY) === "car" ? "car" : "list"; } catch (e) { /* ignore */ }
  const st = { gate: "wait", checked: false, rows: null, updated: "", err: "", loading: false, cat: "", box: false, view: savedView, ci: 0, open: {} };
  const $view = () => document.getElementById("view");

  function load() {
    if (st.rows || st.loading || st.gate !== "open") return; // never fetched before the gate is open
    st.loading = true;
    fetch(DATA_URL, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.json(); })
      .then((j) => { st.rows = normDoc(j); st.updated = docDate(j); st.loading = false; applyCarHash(); render(); })
      .catch(() => { st.loading = false; st.err = "load"; render(); });
  }
  const cur = () => filterRecipes(st.rows || [], st.cat, mk, st.box);
  function applyCarHash() {
    const id = carIdOf(location.hash); if (!id || !st.rows) return;
    let i = cur().findIndex((r) => r.id === id);
    if (i < 0 && st.rows.some((r) => r.id === id)) { st.cat = ""; st.box = false; i = cur().findIndex((r) => r.id === id); }
    if (i >= 0) { st.view = "car"; st.ci = i; }
  }
  function syncHash() {
    const want = st.view === "car" && cur().length ? "#car=" + cur()[step(st.ci, cur().length, 0)].id : "";
    if ((location.hash || "") !== want) history.replaceState(history.state, "", location.pathname + location.search + want);
  }

  function headHTML(n) {
    const t = T();
    return '<header class="rc-head"><p class="eyebrow">' + esc(t.eyebrow) + "</p>" +
      "<h1><span class=\"rc-h1t\">" + esc(t.title) + '</span> <span class="rc-tag">' + IC.flask + esc(t.tag) + "</span></h1>" +
      '<p class="rc-sub">' + esc(t.sub(n)) + "</p>" + (st.updated ? '<p class="rc-chk">' + IC.check + "<span>" + esc(t.checked(fmtDate(st.updated, LANG))) + "</span></p>" : "") + "</header>";
  }
  function controlsHTML() {
    const t = T(), all = st.rows || [], c = catCounts(all, mk, st.box), ns = savedCount(all, mk);
    const chip = (v, label, n) => '<button type="button" class="rc-chip' + ((st.cat || "all") === v ? " on" : "") + '" data-rc="cat" data-v="' + v + '" aria-pressed="' + ((st.cat || "all") === v) + '"><span>' + esc(label) + "</span><b>" + n + "</b></button>";
    return '<div class="rc-ctl"><div class="rc-chips" role="group" aria-label="' + esc(t.catLabel) + '">' + chip("all", t.all, c.all) + CATS.map((k) => chip(k, L(CAT_LABEL[k]), c[k])).join("") + "</div>" +
      '<div class="rc-ctl-r"><button type="button" class="rc-chip rc-box' + (st.box ? " on" : "") + '" data-rc="box" aria-pressed="' + st.box + '">' + IC.bm + "<span>" + esc(t.saved(ns)) + "</span></button>" +
      '<div class="rc-seg" role="group" aria-label="' + esc(t.viewLabel) + '"><button type="button" data-rc="view" data-v="list" class="' + (st.view === "list" ? "on" : "") + '" aria-pressed="' + (st.view === "list") + '">' + IC.list + "<span>" + esc(t.list) + '</span></button><button type="button" data-rc="view" data-v="car" class="' + (st.view === "car" ? "on" : "") + '" aria-pressed="' + (st.view === "car") + '">' + IC.car + "<span>" + esc(t.car) + "</span></button></div></div></div>";
  }
  function blockHTML(k, title, inner) {
    return '<section class="rc-blk rc-b-' + k + '"><h3><span class="rc-bi">' + BLOCK_IC[k] + "</span>" + esc(title) + "</h3>" + inner + "</section>";
  }
  function matrixHTML(r) {
    const t = T(), m = r.matrix; if (!m) return "";
    const cols = m.cols[LANG];
    const head = '<div class="rc-mx-h" role="row"><span role="columnheader">' + esc(t.fw) + "</span>" + cols.map((c) => '<span role="columnheader">' + esc(c) + "</span>").join("") + "</div>";
    const rows = m.rows.map((w) => {
      const meta = [fmtStars(w.stars), w.ver].filter(Boolean).join(" · ");
      return '<div class="rc-mx-r' + (w.skip ? " skip" : "") + '" role="row"><div class="rc-mx-n" role="rowheader"><a href="' + esc(w.url) + '" target="_blank" rel="noopener">' + esc(w.name) + IC.ext + "</a>" +
        (meta ? '<span class="rc-mx-m"' + (w.verDate ? ' title="' + esc(t.rel(w.ver, w.verDate)) + '"' : "") + ">" + esc(meta) + "</span>" : "") + (w.skip ? '<em class="rc-mx-x">' + esc(t.skip) + "</em>" : "") + "</div>" +
        w.cells[LANG].map((c, i) => '<div class="rc-mx-c" role="cell"><b class="rc-mx-l">' + esc(cols[i]) + "</b><span>" + esc(c) + "</span></div>").join("") + "</div>";
    }).join("");
    return blockHTML("matrix", t.matrix, '<div class="rc-mx" role="table" aria-label="' + esc(L(r.title)) + '">' + head + rows + "</div>");
  }
  function refsHTML(r) {
    const t = T(); if (!r.refs || !r.refs.length) return "";
    return '<div class="rc-refs"><b>' + esc(t.refs) + "</b><ul>" + r.refs.map((x) => '<li><a href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x[LANG]) + IC.ext + "</a></li>").join("") + "</ul></div>";
  }
  function cardHTML(r) {
    const t = T(), saved = !!mk.saved[r.id], open = !!st.open[r.id];
    const meta = [r.source, fmtDate(r.date, LANG)].filter(Boolean).map(esc).join(" · ");
    const knobs = "<ul class=\"rc-knobs\">" + r.knobs[LANG].map((k) => "<li>" + esc(k) + "</li>").join("") + "</ul>";
    const delta = '<p class="rc-delta">' + esc(L(r.delta)) + "</p>" + (r.caveat ? '<p class="rc-cav"><b>' + IC.warn + esc(t.caveat) + "</b>" + esc(L(r.caveat)) + "</p>" : "") + refsHTML(r);
    const verify = '<ul class="rc-ver">' + r.verify.map((v) => '<li class="rc-v-' + v.kind + '"><span class="rc-vk" aria-hidden="true">' + IC.check + '</span><span class="rc-vt">' + esc(v[LANG]) + ' <em title="' + esc(v.kind === "src" ? t.srcTip : t.derivedTip) + '">' + esc(v.kind === "src" ? t.src : t.derived) + "</em></span></li>").join("") + "</ul>";
    return '<article class="rc-card glass" data-id="' + esc(r.id) + '" data-cat="' + esc(r.cat) + '">' +
      '<header class="rc-ch"><div class="rc-meta"><span class="rc-cat rc-c-' + esc(r.cat) + '">' + esc(L(CAT_LABEL[r.cat])) + '</span><span class="rc-src">' + meta + "</span></div>" +
      '<p class="rc-hero">' + esc(L(r.heroStat)) + "</p>" +
      '<h2 class="rc-title"><a href="' + esc(r.url) + '" target="_blank" rel="noopener">' + esc(L(r.title)) + "</a></h2>" +
      '<p class="rc-one">' + esc(L(r.oneLiner)) + "</p></header>" +
      '<div class="rc-body">' + matrixHTML(r) + blockHTML("when", t.when, '<p class="rc-when">' + esc(L(r.when)) + "</p>") + blockHTML("knobs", t.knobs, knobs) + blockHTML("delta", t.delta, delta) + blockHTML("verify", t.verify, verify) + "</div>" +
      '<div class="rc-act"><button type="button" class="rc-copy" data-rc="copy" data-id="' + esc(r.id) + '">' + IC.copy + '<span>' + esc(t.copy) + "</span></button>" +
      '<button type="button" class="rc-ab rc-pv' + (open ? " on" : "") + '" data-rc="brief" data-id="' + esc(r.id) + '" aria-expanded="' + open + '" aria-controls="rcBrief-' + esc(r.id) + '">' + IC.eye + "<span>" + esc(open ? t.previewHide : t.preview) + "</span></button>" +
      '<button type="button" class="rc-ab rc-save' + (saved ? " on" : "") + '" data-rc="save" data-id="' + esc(r.id) + '" aria-pressed="' + saved + '">' + IC.bm + "<span>" + esc(saved ? t.savedOn : t.save) + "</span></button>" +
      '<button type="button" class="rc-ab" data-rc="link" data-id="' + esc(r.id) + '">' + IC.link + "<span>" + esc(t.link) + "</span></button>" +
      '<a class="rc-ab" href="' + esc(r.url) + '" target="_blank" rel="noopener">' + IC.ext + "<span>" + esc(t.orig) + "</span></a>" +
      (r.codeUrl ? '<a class="rc-ab" href="' + esc(r.codeUrl) + '" target="_blank" rel="noopener">' + IC.code + "<span>" + esc(t.code) + "</span></a>" : "") + "</div>" +
      '<div class="rc-brief" id="rcBrief-' + esc(r.id) + '"' + (open ? "" : " hidden") + '><pre tabindex="0">' + esc(briefOf(r, LANG)) + "</pre></div>" +
      "</article>";
  }
  function emptyHTML() {
    const t = T();
    return '<div class="rc-empty glass"><p>' + esc(st.box ? t.noneSaved : t.none) + '</p><button type="button" class="rc-btn" data-rc="reset">' + esc(t.showAll) + "</button></div>";
  }
  function carHTML(list) {
    const t = T(), n = list.length; st.ci = step(st.ci, n, 0);
    const r = list[st.ci];
    const dots = list.map((q, i) => '<button type="button" class="rc-dot' + (i === st.ci ? " on" : "") + '" data-rc="jump" data-i="' + i + '" aria-label="' + esc(t.goTo(i + 1, L(q.title))) + '"' + (i === st.ci ? ' aria-current="true"' : "") + "></button>").join("");
    return '<div class="rc-car"><div class="rc-nav"><button type="button" class="rc-nb" data-rc="step" data-d="-1" aria-label="' + esc(t.prev) + '"' + (n < 2 ? " disabled" : "") + ">" + IC.l + '</button><span class="rc-cnt">' + esc(t.of(st.ci + 1, n)) + '</span><div class="rc-dots">' + dots + '</div><button type="button" class="rc-nb" data-rc="step" data-d="1" aria-label="' + esc(t.next) + '"' + (n < 2 ? " disabled" : "") + ">" + IC.r + '</button></div><div class="rc-stage" id="rcStage">' + cardHTML(r) + "</div></div>";
  }
  function soonHTML() {
    const t = T(), admin = Flags && Flags.isAdmin();
    return '<section class="rc-soon glass" role="status"><div class="rc-soon-ic" aria-hidden="true">' + IC.flask + '</div><p class="eyebrow">OPEN-PICK · RECIPES</p><h1>' + esc(t.soonT) + '</h1><p class="rc-soon-p">' + esc(t.soonP) + "</p>" +
      (admin ? '<p class="rc-soon-a">' + esc(t.soonAdmin) + "</p>" : "") + '<a class="rc-btn" href="/">' + IC.back + esc(t.soonBtn) + "</a></section>";
  }
  function render(slide) {
    const view = $view(); if (!view) return;
    document.body.dataset.gate = st.gate;
    if (st.gate === "wait") { view.innerHTML = '<div class="rc-view"><div class="rc-wait" aria-hidden="true"><i></i><i></i><i></i></div></div>'; return; }
    if (st.gate === "soon") { view.innerHTML = '<div class="rc-view rc-view-soon">' + soonHTML() + "</div>"; return; }
    load();
    const t = T();
    if (!st.rows) {
      view.innerHTML = '<div class="rc-view">' + headHTML("…") + (st.err ? '<div class="rc-empty glass"><p>' + esc(t.err) + '</p><button type="button" class="rc-btn" data-rc="retry">' + esc(t.retry) + "</button></div>" : '<p class="rc-loading">' + esc(t.loading) + "</p>") + "</div>";
      return;
    }
    const list = cur();
    const body = !list.length ? emptyHTML() : st.view === "car" ? carHTML(list) : '<div class="rc-list">' + list.map(cardHTML).join("") + "</div>";
    view.innerHTML = '<div class="rc-view rc-' + st.view + '-mode">' + headHTML(st.rows.length) + controlsHTML() + body + "</div>";
    if (slide && st.view === "car") { const s = document.getElementById("rcStage"); if (s) { s.classList.add(slide > 0 ? "in-r" : "in-l"); } }
    syncHash();
  }

  // ----- actions -----
  function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).catch(() => fallbackCopy(txt));
    return fallbackCopy(txt);
  }
  function fallbackCopy(txt) {
    return new Promise((res, rej) => {
      const ta = document.createElement("textarea"); ta.value = txt; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0"; ta.style.top = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      ta.remove(); ok ? res() : rej(new Error("copy"));
    });
  }
  function flash(btn, label, ok, ms) {
    const sp = btn.querySelector("span"); if (!sp) return;
    if (!btn.dataset.l) btn.dataset.l = sp.textContent;
    clearTimeout(btn._t); sp.textContent = label; btn.classList.toggle("done", ok); btn.classList.toggle("fail", !ok);
    btn._t = setTimeout(() => { sp.textContent = btn.dataset.l; delete btn.dataset.l; btn.classList.remove("done", "fail"); }, ms || 2000);
  }
  const byId = (id) => (st.rows || []).find((r) => r.id === id);
  function onAction(el) {
    const a = el.dataset.rc, id = el.dataset.id;
    if (a === "cat") { st.cat = el.dataset.v === "all" ? "" : el.dataset.v; st.ci = 0; render(); }
    else if (a === "box") { st.box = !st.box; st.ci = 0; render(); }
    else if (a === "reset") { st.cat = ""; st.box = false; st.ci = 0; render(); }
    else if (a === "view") { st.view = el.dataset.v === "car" ? "car" : "list"; try { localStorage.setItem(VIEW_KEY, st.view); } catch (e) { /* ignore */ } render(); }
    else if (a === "retry") { st.err = ""; load(); render(); }
    else if (a === "step") go(+el.dataset.d);
    else if (a === "jump") { const i = +el.dataset.i; const d = i > st.ci ? 1 : -1; st.ci = i; render(d); }
    else if (a === "copy") { const r = byId(id); if (!r) return; copyText(briefOf(r, LANG)).then(() => flash(el, T().copied, true), () => { flash(el, T().copyFail, false, 3200); st.open[id] = true; const b = document.getElementById("rcBrief-" + id); if (b) b.hidden = false; }); }
    else if (a === "brief") {
      st.open[id] = !st.open[id];
      const b = document.getElementById("rcBrief-" + id), on = st.open[id];
      if (b) b.hidden = !on;
      el.classList.toggle("on", on); el.setAttribute("aria-expanded", String(on));
      const sp = el.querySelector("span"); if (sp) sp.textContent = on ? T().previewHide : T().preview;
      if (on && b && b.scrollIntoView) { const rr = b.getBoundingClientRect(); if (rr.bottom > innerHeight) b.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
    }
    else if (a === "save") {
      mk = toggleSave(mk, id); saveMarks();
      if (st.box && !mk.saved[id]) { render(); return; }
      const on = !!mk.saved[id];
      el.classList.toggle("on", on); el.setAttribute("aria-pressed", String(on));
      const sp = el.querySelector("span"); if (sp) sp.textContent = on ? T().savedOn : T().save;
      const bx = document.querySelector(".rc-box span"); if (bx) bx.textContent = T().saved(savedCount(st.rows, mk));
      if (hd.sync.open) renderSync();
    }
    else if (a === "link") { copyText(carUrl(id, location.origin + "/recipes/")).then(() => flash(el, T().linkDone, true), () => flash(el, T().copyFail, false, 3200)); }
  }
  function go(d) { const n = cur().length; if (n < 2) return; st.ci = step(st.ci, n, d); render(d); }

  // ----- header: Buy Me a Coffee, Sync (lightweight: sign-in state + recipe saves), Help -----
  const hd = { sync: { open: false, msg: "", kind: "", busy: false, provider: "", last: null }, help: { open: false, last: null } };
  const sy = { client: null, user: null };
  const hsvg = (d) => '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>";
  const H_IC = {
    sync: hsvg('<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.2a4.7 4.7 0 0 1-.5 9.3H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9.5 13.5l2.5-2.5 2.5 2.5M12 11v5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'),
    gh: hsvg('<path d="M12 .5a11.5 11.5 0 0 0-3.64 22.4c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z"/>'),
    google: '<svg class="ic" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
    x: hsvg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    help: hsvg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.4 9.6a2.7 2.7 0 0 1 5.2.9c0 1.8-2.6 2.2-2.6 3.9M12 17.2v.1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
  };
  const hAvatar = (u) => { const a = u && u.user_metadata && (u.user_metadata.avatar_url || u.user_metadata.picture); return typeof a === "string" && /^https:\/\//.test(a) ? a : ""; };
  const hLogin = (u) => { const m = (u && u.user_metadata) || {}; return String(m.user_name || m.preferred_username || m.name || (u && u.email) || ""); };
  function hdrPaintButtons() {
    const c = CH(), u = sy.user, av = hAvatar(u);
    const bmc = document.getElementById("bmcBtn");
    if (bmc) { bmc.setAttribute("aria-label", c.bmc); bmc.title = c.bmc; const t = bmc.querySelector(".bmc-t"); if (t) t.textContent = c.bmcShort; }
    const gb = document.getElementById("guideBtn"); if (gb) { gb.setAttribute("aria-label", c.helpBtn); gb.title = c.helpBtn; }
    const b = document.getElementById("syncBtn");
    if (b) {
      b.className = "sync-btn" + (u ? " in" : ""); b.setAttribute("aria-label", c.syncLabel); b.title = c.syncLabel;
      const h = (u && av ? '<img class="sb-av" alt="" referrerpolicy="no-referrer" src="' + esc(av) + '">' : H_IC.sync) + '<span class="sb-t">' + esc(c.syncLabel) + "</span>";
      if (b._h !== h) { b._h = h; b.innerHTML = h; }
    }
  }
  function syncHTML() {
    const c = CH(), u = sy.user, av = hAvatar(u), S = hd.sync, n = savedCount(st.rows || [], mk) || Object.keys(mk.saved).length;
    const body = u
      ? '<div class="sm-user"><span class="sm-av">' + (av ? '<img alt="" referrerpolicy="no-referrer" src="' + esc(av) + '">' : H_IC.gh) + '</span><div class="sm-who"><b>' + esc(hLogin(u)) + "</b></div></div>" +
        '<div class="sm-actions"><button type="button" class="sm-btn ghost danger" data-hd="logout"' + (S.busy ? " disabled" : "") + ">" + esc(c.syLogout) + "</button></div>"
      : '<div class="sm-logins"><button type="button" class="sm-gh" data-hd="login"' + (S.busy ? " disabled" : "") + ">" + H_IC.gh + "<span>" + esc(S.busy && S.provider === "github" ? c.syWait : c.syLogin) + "</span></button>" +
        '<button type="button" class="sm-gh" data-hd="login-google"' + (S.busy ? " disabled" : "") + ">" + H_IC.google + "<span>" + esc(S.busy && S.provider === "google" ? c.syWait : c.syLoginGoogle) + "</span></button></div>";
    return '<div class="sm-back" data-hd="close"></div><div class="sm-card glass" role="dialog" aria-modal="true" aria-labelledby="rcSyTitle">' +
      '<button type="button" class="sm-x" data-hd="close" aria-label="' + esc(c.close) + '">' + H_IC.x + "</button>" +
      '<div class="sm-orb" aria-hidden="true"><i></i>' + H_IC.sync + '</div><h2 id="rcSyTitle">' + esc(c.syTitle) + '</h2><p class="sm-lead">' + esc(u ? c.syLeadIn : c.syLead) + "</p>" +
      '<div class="rcsm-stat"><b>' + n + "</b><span>" + esc(c.stSaved) + "</span><small>" + esc(c.syRecipes) + "</small></div>" + body +
      '<p class="sm-msg ' + esc(S.kind) + '" role="status"' + (S.msg ? "" : " hidden") + ">" + esc(S.msg) + "</p></div>";
  }
  function helpHTML() {
    const c = CH();
    const rows = c.hpRows.map(([k, t, d]) => '<li><span class="sm-ic">' + (IC[k] || IC.copy).replace('class="rc-i"', 'class="ic rc-hpi"') + '</span><span class="rc-hp-t"><b>' + esc(t) + "</b><small>" + esc(d) + "</small></span></li>").join("");
    return '<div class="sm-back" data-hd="close"></div><div class="sm-card glass rc-hp" role="dialog" aria-modal="true" aria-labelledby="rcHpTitle">' +
      '<button type="button" class="sm-x" data-hd="close" aria-label="' + esc(c.close) + '">' + H_IC.x + "</button>" +
      '<div class="sm-orb" aria-hidden="true"><i></i>' + H_IC.help + '</div><h2 id="rcHpTitle">' + esc(c.hpTitle) + '</h2><p class="sm-lead">' + esc(c.hpLead) + '</p><ul class="sm-list">' + rows + "</ul></div>";
  }
  function modal(id, html) {
    let m = document.getElementById(id);
    if (!m) { m = document.createElement("div"); m.id = id; m.className = "sm"; m.hidden = true; m.addEventListener("click", modalClick); document.body.appendChild(m); }
    m.lang = LANG;
    if (m._h !== html) { const c = m.querySelector(".sm-card"), top = c ? c.scrollTop : 0; m._h = html; m.innerHTML = html; const c2 = m.querySelector(".sm-card"); if (c2) c2.scrollTop = top; }
    return m;
  }
  const renderSync = () => modal("rcSyncModal", syncHTML());
  const renderHelp = () => modal("rcHelpModal", helpHTML());
  function hdrOpen(which) {
    const o = which === "sync" ? hd.sync : hd.help;
    hdrClose(which === "sync" ? "help" : "sync");
    o.open = true; o.last = document.activeElement;
    const m = which === "sync" ? renderSync() : renderHelp();
    m.hidden = false; document.body.classList.add("sm-open");
    requestAnimationFrame(() => { m.classList.add("on"); const f = m.querySelector(".sm-gh, [data-hd=logout], .sm-x"); if (f) f.focus({ preventScroll: true }); });
    if (which === "sync") ensureClient().catch(() => { /* shown on sign-in */ });
  }
  function hdrClose(which) {
    const o = which === "sync" ? hd.sync : hd.help;
    if (!o.open) return;
    o.open = false; if (which === "sync") { hd.sync.msg = ""; hd.sync.busy = false; }
    const m = document.getElementById(which === "sync" ? "rcSyncModal" : "rcHelpModal");
    if (m) { m.classList.remove("on"); setTimeout(() => { if (!o.open) m.hidden = true; }, 260); }
    if (!hd.sync.open && !hd.help.open) document.body.classList.remove("sm-open");
    if (o.last && o.last.focus && document.contains(o.last)) { try { o.last.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function modalClick(e) {
    const a = e.target.closest("[data-hd]"); if (!a) return;
    const k = a.dataset.hd;
    if (k === "close") return hdrClose(hd.help.open ? "help" : "sync");
    if (k === "login") signIn("github"); else if (k === "login-google") signIn("google"); else if (k === "logout") signOut();
  }
  function hdrKeys(e) {
    if (!hd.sync.open && !hd.help.open) return;
    const m = document.getElementById(hd.help.open ? "rcHelpModal" : "rcSyncModal");
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); hdrClose(hd.help.open ? "help" : "sync"); }
    else if (e.key === "Tab" && m) {
      const els = [...m.querySelectorAll("button:not([disabled])")]; if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (!m.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    } else if (/^Arrow(Left|Right)$/.test(e.key)) e.stopPropagation(); // the carousel behind the dialog must not move
  }
  let clientP = null;
  function loadLib() {
    if (root.supabase && root.supabase.createClient) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = SB_LIB; s.integrity = SB_SRI; s.crossOrigin = "anonymous"; s.async = true; s.onload = () => res(); s.onerror = () => rej(new Error("lib")); document.head.appendChild(s); });
  }
  function ensureClient() {
    if (sy.client) return Promise.resolve(sy.client);
    if (clientP) return clientP;
    clientP = loadLib().then(() => {
      const c = root.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      sy.client = c;
      c.auth.onAuthStateChange((ev, session) => { setTimeout(() => onSession(session && session.user ? session.user : null), 0); });
      return c;
    }).catch((e) => { clientP = null; throw e; });
    return clientP;
  }
  function onSession(user) {
    const was = sy.user; sy.user = user;
    if (!user && was && Flags) Flags.setAdmin(false);
    if (user && (!was || was.id !== user.id) && st.checked) checkAdmin(user);
    hdrPaintButtons(); if (hd.sync.open) renderSync();
  }
  async function checkAdmin(user) {
    try { const r = await sy.client.rpc("is_admin"); if (!r.error && Flags) Flags.setAdmin(r.data === true, user.id); } catch (e) { /* offline: keep this browser's cached answer */ }
  }
  async function signIn(provider) {
    provider = provider === "google" ? "google" : "github";
    const S = hd.sync, c = CH();
    S.busy = true; S.provider = provider; S.msg = ""; renderSync();
    try {
      if (!navigator.onLine) throw new Error("offline");
      const cl = await ensureClient();
      try { const r = await fetch(SB_URL + "/auth/v1/settings", { headers: { apikey: SB_KEY } }), j = await r.json(); if (j && j.external && j.external[provider] === false) { S.busy = false; S.msg = provider === "google" ? c.syNotReadyGoogle : c.syNotReady; S.kind = "warn"; renderSync(); return; } } catch (e) { /* try anyway */ }
      try { const h = safeReturnHash(location.hash); if (h) sessionStorage.setItem(RET_KEY, h); else sessionStorage.removeItem(RET_KEY); } catch (e) { /* ignore */ }
      const { error } = await cl.auth.signInWithOAuth({ provider, options: { redirectTo: oauthRedirectTo(location) } });
      if (error) throw error;
    } catch (e) {
      S.busy = false; S.kind = "warn"; S.msg = !navigator.onLine || /offline|lib|fetch/i.test(String(e && e.message)) ? c.syNeedNet : c.syLoginFail; renderSync();
    }
  }
  async function signOut() {
    const S = hd.sync; S.busy = true; renderSync();
    try { if (sy.client) await sy.client.auth.signOut(); } catch (e) { /* local sign-out below */ }
    S.busy = false; S.msg = CH().syBye; S.kind = "ok";
    if (sy.user) onSession(null);
    renderSync(); hdrPaintButtons();
  }
  function authReturn() {
    const q = new URLSearchParams(location.search), failed = q.get("error_description") || q.get("error");
    if (!q.has("code") && !failed) return false;
    if (failed) {
      hd.sync.msg = CH().syLoginFail; hd.sync.kind = "warn";
      ["error", "error_description", "error_code"].forEach((k) => q.delete(k));
      history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
      setTimeout(() => hdrOpen("sync"), 600);
    }
    try { const h = safeReturnHash(sessionStorage.getItem(RET_KEY)); sessionStorage.removeItem(RET_KEY); if (h && !location.hash) history.replaceState(history.state, "", location.pathname + location.search + h); } catch (e) { /* ignore */ }
    return q.has("code");
  }

  // ----- gate: wait for the server (public.is_admin) before deciding; no recipe data is fetched before it says admin + flag on -----
  function decide() {
    const g = gateOf(st.checked, !!(Flags && Flags.on("recipes")));
    if (g === st.gate) return;
    st.gate = g; render();
  }
  async function verify(codeBack) {
    let hasSession = false;
    try { hasSession = !!localStorage.getItem(SB_AUTH_KEY); } catch (e) { hasSession = false; }
    if (!hasSession && !codeBack) { if (Flags) Flags.setAdmin(false); st.checked = true; return decide(); }
    try {
      const c = await ensureClient();
      const { data } = await c.auth.getSession();
      if (codeBack) { const u = new URLSearchParams(location.search); if (u.has("code")) { u.delete("code"); history.replaceState(history.state, "", location.pathname + (u.toString() ? "?" + u : "") + location.hash); } }
      const user = data && data.session && data.session.user;
      if (!user) { if (Flags) Flags.setAdmin(false); }
      else { sy.user = user; hdrPaintButtons(); const r = await c.rpc("is_admin"); if (!r.error && Flags) Flags.setAdmin(r.data === true, user.id); }
    } catch (e) { /* offline: this browser's cached answer stays, like the home page */ }
    st.checked = true; decide();
  }

  // ----- chrome: language toggle -----
  function moveLangPill() {
    const bar = document.getElementById("langToggle"); if (!bar) return;
    const on = bar.querySelector("button.on"), pill = bar.querySelector(".lang-ind"); if (!on || !pill) return;
    const br = bar.getBoundingClientRect(), orr = on.getBoundingClientRect();
    pill.style.width = orr.width + "px"; pill.style.transform = "translateX(" + (orr.left - br.left - bar.clientLeft) + "px)";
  }
  function applyLang() {
    document.documentElement.lang = LANG; document.body.dataset.lang = LANG; document.title = T().doc;
    document.querySelectorAll("#langToggle button[data-lang]").forEach((b) => { const on = b.dataset.lang === LANG; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
    const h = document.querySelector("#rcHome span"); if (h) h.textContent = T().home;
    requestAnimationFrame(moveLangPill);
    hdrPaintButtons(); if (hd.sync.open) renderSync(); if (hd.help.open) renderHelp();
  }
  function setLang(l) { if (l !== "ko" && l !== "en") return; LANG = l; try { localStorage.setItem(LANG_KEY, l); } catch (e) { /* ignore */ } applyLang(); render(); }
  function wire() {
    const view = $view();
    view.addEventListener("click", (e) => { const el = e.target.closest("[data-rc]"); if (el && view.contains(el)) onAction(el); });
    document.getElementById("langToggle")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-lang]"); if (b) setLang(b.dataset.lang); });
    document.getElementById("syncBtn")?.addEventListener("click", () => hdrOpen("sync"));
    document.getElementById("guideBtn")?.addEventListener("click", () => hdrOpen("help"));
    document.addEventListener("keydown", hdrKeys, true);
    document.addEventListener("keydown", (e) => {
      if (st.gate !== "open" || st.view !== "car" || e.altKey || e.metaKey || e.ctrlKey || e.target.closest("input, textarea, select, pre")) return;
      if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); } else if (e.key === "ArrowRight") { e.preventDefault(); go(1); }
    });
    let tx = 0, ty = 0, tOn = false;
    view.addEventListener("touchstart", (e) => { if (st.view !== "car" || !e.target.closest("#rcStage") || e.target.closest("pre")) { tOn = false; return; } const p = e.touches[0]; tx = p.clientX; ty = p.clientY; tOn = true; }, { passive: true });
    view.addEventListener("touchend", (e) => { if (!tOn) return; tOn = false; const p = e.changedTouches[0], dx = p.clientX - tx, dy = p.clientY - ty; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1); }, { passive: true });
    root.addEventListener("hashchange", () => { if (!st.rows) return; const id = carIdOf(location.hash); if (id) { applyCarHash(); render(); } });
    root.addEventListener("resize", moveLangPill);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveLangPill);
  }
  function start() {
    if (Flags) Flags.init();
    applyLang(); wire();
    const codeBack = authReturn();
    render(); // a quiet placeholder until the server answers
    if (Flags) Flags.subscribe(() => { if (st.checked) decide(); });
    verify(codeBack);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  return core;
});
