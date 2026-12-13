/* open-pick: which X feed this page shows. One app shell (app.js + app.css) serves two feeds:
 *   built  (/, /en/, /built/)  people showing what they actually built with AI  -> posts.jsonl
 *   news   (/news/, preview)   official AI news + takes from well-known AI people -> news/posts.jsonl (heatmap wall: news.js)
 * A page picks its feed with  <body data-feed="news">  (no attribute = built). Everything that differs between the
 * feeds lives here: data path, localStorage keys (so marks, filters and the guide never collide), themes and their
 * colours, the copy that changes, whether marks sync to the account, and the preview flag that gates the page.
 * Pure data + helpers, no DOM; works in the browser (window.OpenPickFeed) and in node (unit tests). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OpenPickFeed = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var NEWS_THEMES = ["모델·제품 발표", "연구·벤치마크", "연구자 의견·논쟁", "업계 동향"]; // NB-596: official news only ("툴·리소스 모음" retired; still labelled below for old rows)
  var FEEDS = {
    built: {
      id: "built", path: "/", dataPath: "posts.jsonl", flag: "",
      stateKey: "openpick-x-v1", syncKey: "openpick-x-sync-v1", guideKey: "openpick-x-guide",
      remoteSync: true, community: true, shareManifest: true, stat4: "tools",
      themeOrder: ["로컬·오픈소스 추론", "게임·3D·영상 창작", "개발 도구·에이전트", "생활·개인 도구", "트레이딩/홍보성"],
      themeAcc: { "로컬·오픈소스 추론": "#34f5c5", "게임·3D·영상 창작": "#ff5fa2", "개발 도구·에이전트": "#8f98ff", "생활·개인 도구": "#ffbd4a", "트레이딩/홍보성": "#a0a6ba" },
      i18n: null
    },
    news: {
      id: "news", path: "/news/", dataPath: "news/posts.jsonl", flag: "newsFeed",
      stateKey: "openpick-news-v1", syncKey: "openpick-news-sync-v1", guideKey: "openpick-news-guide",
      // news marks stay in this browser while the feed is a preview (the account row public.user_state holds Builds marks only)
      remoteSync: false, community: false, shareManifest: false, stat4: "authors",
      themeOrder: NEWS_THEMES.slice(),
      themeAcc: { "모델·제품 발표": "#8f98ff", "연구·벤치마크": "#34f5c5", "연구자 의견·논쟁": "#ff5fa2", "툴·리소스 모음": "#ffbd4a", "업계 동향": "#7cc8ff" },
      i18n: {
        ko: {
          docTitle: "open-pick News · 반응 터진 AI 소식",
          docDesc: "AI 연구소·기업의 공식 발표와 AI 연구자·공인의 의견 중 X에서 반응이 큰 글을 반응 비례 히트맵으로 6시간마다 모아 보는 프리뷰 페이지.",
          heroH1: '공식 발표와 AI 공인의 말, <span class="grad">반응 크기대로</span> 한 벽에',
          about1: "AI 연구소·기업의 공식 발표(모델·제품, 연구·벤치마크, 업계 동향)와 잘 알려진 AI 연구자·공인의 의견·논쟁만 모았어. 개인이 만든 툴·스킬·데모는 Built로 가. 타일 크기는 반응(좋아요 + 북마크×2)에 비례하고, 6시간마다 채워져. 한 줄 요약은 AI가 썼어.",
          about2: "'안 본 것'은 관심·저장·숨김을 아직 하나도 안 누른 글이야. News 표시는 Built 표시와 따로 이 브라우저(localStorage)에 저장되고, 프리뷰 동안은 기기 간 동기화 없이 이 기기에만 남아. 데이터는 <a href=\"https://huggingface.co/datasets/chansung/open-pick-media/tree/main/news\" target=\"_blank\" rel=\"noopener\">Hugging Face 데이터셋 news</a>에서 바로 불러와.",
          stats: ["소식", "좋아요 합계", "북마크 합계", "출처 계정"],
          tabTip: { carousel: "캐러셀: 소식을 한 장씩 자동으로 넘겨 봐", catchup: "따라잡기: 새 소식을 주제별로 훑어봐", board: "보드: 모든 소식을 카드로 모아 정렬해서 봐", community: "" },
          why: "왜 중요한가",
          doneP: "남은 소식이 없어. 아래 저장함이나 숨긴 항목에서 되돌릴 수 있어.",
          savedEmpty: "북마크한 소식이 여기 모여. 마음에 들면 🔖 눌러봐.",
          boardEmpty: "조건에 맞는 소식이 없어.", cuEmpty: "이 주제에는 아직 소식이 없어.",
          fltEmptyH: "고른 조건에 맞는 소식이 없어",
          guide: { tabs: "탭에서 보기 방식을 바꿔: 캐러셀·따라잡기·보드", sync: "로그인과 프리뷰 설정은 여기서. News 표시는 이 기기에 저장돼" },
          themes: { "모델·제품 발표": "모델·제품 발표", "연구·벤치마크": "연구·벤치마크", "연구자 의견·논쟁": "연구자 의견·논쟁", "툴·리소스 모음": "툴·리소스 모음", "업계 동향": "업계 동향" },
          themeGist: {
            "모델·제품 발표": "새 모델, 새 기능, 새 제품 출시 소식.",
            "연구·벤치마크": "논문, 연구 결과, 새 벤치마크와 평가 방법.",
            "연구자 의견·논쟁": "연구자와 빌더가 던진 주장, 반론, 논쟁.",
            "툴·리소스 모음": "써볼 만한 오픈소스, 스킬, 레시피, 자료 모음.",
            "업계 동향": "정책, 규제, 시장, 사회적 영향 같은 큰 흐름."
          },
          gate: {
            eyebrow: "PREVIEW", title: "News는 아직 프리뷰야",
            body: "AI 연구소·기업의 공식 발표와 AI 연구자·공인의 의견을 반응 크기대로 보여 주는 새 섹션이야. 지금은 프리뷰를 켠 관리자 계정에서만 보여.",
            how: "동기화 창에서 관리자 계정으로 로그인하고 '프리뷰 기능'과 News 피드를 켜면 바로 열려.",
            enable: "프리뷰 켜기", openSync: "동기화 창 열기", back: "Built로 돌아가기"
          }
        },
        en: {
          docTitle: "open-pick News · AI news people are talking about",
          docDesc: "A preview page with official AI lab and company announcements and takes from well-known AI people on X, laid out as a traction heatmap and refreshed every 6 hours.",
          heroH1: 'Official AI news and takes, <span class="grad">sized by traction</span>',
          about1: "Only official announcements from AI labs and companies (launches, research and benchmarks, industry news) and takes and debates from well-known AI researchers and public figures. Things people built themselves live in Built. Each tile's size follows its traction (likes + 2× bookmarks); refreshed every 6 hours. Short summaries are written by AI.",
          about2: "\"Unseen\" means posts you haven't liked, saved or hidden yet. News marks are kept in this browser (localStorage), separately from Built, and stay on this device while News is a preview. The data comes straight from the <a href=\"https://huggingface.co/datasets/chansung/open-pick-media/tree/main/news\" target=\"_blank\" rel=\"noopener\">Hugging Face dataset (news)</a>.",
          stats: ["Stories", "Total likes", "Total bookmarks", "Source accounts"],
          tabTip: { carousel: "Carousel: flip through stories one at a time, automatically", catchup: "Catch up: skim new stories by topic", board: "Board: every story as cards you can sort and filter", community: "" },
          why: "Why it matters",
          doneP: "No stories left. You can bring cards back from Saved or Hidden below.",
          savedEmpty: "Stories you bookmark gather here. Tap 🔖 on one you like.",
          boardEmpty: "No stories match.", cuEmpty: "No stories in this topic yet.",
          fltEmptyH: "No stories match your filter",
          guide: { tabs: "Switch views here: Carousel, Catch up, Board", sync: "Sign-in and preview settings live here. News marks stay on this device" },
          themes: { "모델·제품 발표": "Launches", "연구·벤치마크": "Research & benchmarks", "연구자 의견·논쟁": "Takes & debates", "툴·리소스 모음": "Tools & resources", "업계 동향": "Industry" },
          themeGist: {
            "모델·제품 발표": "New models, features and product launches.",
            "연구·벤치마크": "Papers, research results, new benchmarks and eval methods.",
            "연구자 의견·논쟁": "Claims, pushback and debates from researchers and builders.",
            "툴·리소스 모음": "Open-source tools, skills, guides and resource lists worth trying.",
            "업계 동향": "Policy, regulation, markets and social impact."
          },
          gate: {
            eyebrow: "PREVIEW", title: "News is still a preview",
            body: "A new section with official AI announcements and takes from well-known AI people, sized by traction. Right now it only shows for an admin account with preview on.",
            how: "Sign in with the admin account in the Sync dialog and switch on Preview features and the News feed.",
            enable: "Turn on preview", openSync: "Open Sync", back: "Back to Built"
          }
        }
      }
    }
  };
  function get(id) { return FEEDS[id === "news" ? "news" : "built"]; }
  // may this feed's content be shown? flagOn(name) answers Flags.on(name)
  function allowed(id, flagOn) {
    var f = get(id);
    if (!f.flag) return true;
    return typeof flagOn === "function" && flagOn(f.flag) === true;
  }
  // overlay a feed's copy on the app's strings: nested objects (guide, tabTip, gate) merge, themes / themeGist replace
  function mergeI18n(base, over) {
    if (!over) return base;
    var out = {}, k;
    for (k in base) out[k] = base[k];
    for (k in over) {
      var b = base[k], o = over[k];
      if (k !== "themes" && k !== "themeGist" && b && o && typeof b === "object" && typeof o === "object" && !Array.isArray(o)) {
        var m = {}, j; for (j in b) m[j] = b[j]; for (j in o) m[j] = o[j]; out[k] = m;
      } else out[k] = o;
    }
    return out;
  }
  return { FEEDS: FEEDS, NEWS_THEMES: NEWS_THEMES, get: get, allowed: allowed, mergeI18n: mergeI18n };
});
