/* open-pick All (/all/): native slide renderers, copied verbatim from the section views so each
   slide in the All carousel looks exactly like its home view. GENERATED: do not edit by hand.
   - built:  cardHTML / mediaHTML / fitCarouselText from app.js (the / carousel card)
   - news:   tileInner / actsHTML / fitTiles from news.js (the /news/ traction wall tiles)
   - poster: posterArticle / posterOf from papers/papers.js (the /papers/ mini-poster)
   The originals are untouched; regenerate this file when they change. */
(() => {
  "use strict";
  const built = (() => {
    let LANG = "ko"; let S = { liked: {}, saved: {}, hidden: {}, seen: {}, flt: [] };
    const FEED = { id: "built", themeAcc: null, i18n: null, stat4: "tools", themeOrder: null };
    const ui = { mode: "carousel", openId: "" }; const car = { paused: false }; const reco = { why: {} };
  const I18N = {
    ko: {
      docTitle: "open-pick X · 사람들이 AI로 진짜 만든 것",
      docDesc: "X에서 반응 터진 AI 실사용 사례를 6시간마다 모아 한 장씩 넘겨 보는 페이지.",
      heroH1: `사람들이 AI로 <span class="grad">진짜 만든 것</span>만 골랐어`,
      about: "이게 뭐야?",
      about1: "상용 AI(Claude, Codex, Gemini, Cursor, Grok…)나 오픈 모델(Qwen, Ollama, llama.cpp…)로 직접 만든 걸 보여준 X 글만 모았어. 좋아요나 북마크가 100 넘는 글 위주로 6시간마다 채워지고, 한 줄 요약은 AI가 썼어.",
      about2: `'안 본 것'은 관심·북마크·숨김을 아직 하나도 안 누른 글이야. 관심·북마크·숨김 표시는 이 브라우저(localStorage)에 저장되고, 위쪽 동기화에서 GitHub나 Google로 로그인하면 기기끼리 이어져. 마지막 방문 시각은 기기마다 따로야. 데이터는 <a href="https://huggingface.co/datasets/chansung/open-pick-media" target="_blank" rel="noopener">Hugging Face 데이터셋</a>에서 바로 불러와.`,
      loading: "불러오는 중…",
      loadFail: "불러오기 실패",
      loadErr: (m) => `데이터를 못 불러왔어 (${m}). 잠시 뒤 새로고침해줘.`,
      dataNote: (n, t) => `${n}건 · 갱신 ${t}`,
      nextUpd: (t) => `다음 업데이트까지 <b>${t}</b>`,
      nextUpdIn: (h, m) => (h ? `${h}시간` : "") + (h && m ? " " : "") + (m || !h ? `${m}분` : ""),
      nextUpdAt: (t) => `다음 업데이트 ${t} KST`,
      stats: ["사례", "좋아요 합계", "북마크 합계", "등장한 도구"],
      tabs: { carousel: "캐러셀", catchup: "따라잡기", board: "보드", community: "커뮤니티" },
      dockLabel: "보기 방식과 상태 필터",
      tabNavLabel: "보기 방식",
      tabTip: { carousel: "캐러셀: 카드를 한 장씩 자동으로 넘겨 봐", catchup: "따라잡기: 새 글을 주제별로 훑어봐", board: "보드: 모든 글을 카드로 모아 정렬해서 봐", community: "커뮤니티: 다른 사람들이 많이 고른 글" },
      chipUnseen: "안 본 것", chipLiked: "관심", chipSaved: "북마크", chipHidden: "숨김",
      fltTip: { unseen: "안 본 것: 아직 표시 안 한 글만 보기", liked: "관심: 관심 표시한 글만 보기", saved: "북마크: 북마크한 글만 보기", hidden: "숨김: 숨긴 글과, 도착 후 24시간이 지나 자동으로 보관된 안 본 글" },
      speedBtn: "넘김 속도",
      trTranslated: "번역", trOriginal: "원문", trToggle: "번역과 원문 전환", trShowOrig: "원문 보기", trShowTr: "번역 보기", trBadge: "번역됨", trPostLabel: "원문 번역",
      guideBtn: "사용법 보기",
      guide: { title: "사용법 안내", done: "알겠어", next: "다음", tapPrev: "이전", tapMid: "크게 보기", tapNext: "다음",
        tabs: "탭에서 보기 방식을 바꿔: 캐러셀·따라잡기·보드·커뮤니티", media: "좌우 탭은 이전·다음, 가운데는 크게 보기. 꾹 누르면 멈춰!",
        like: "관심: 더 자주 나와", save: "북마크: 나중에 다시 봐", hide: "숨김: 안 볼래", actions: "관심은 더 자주, 북마크는 나중에 다시, 숨김은 목록에서 치워!",
        chips: "안 본 것·관심·북마크·숨김을 골라 봐 (여러 개 가능)", speed: "자동 넘김 속도 5·10·15·20초", chipsRow: "안 본 것(아직 아무 반응 안 한 글)·관심·북마크·숨김을 눌러 골라 봐 (여러 개 가능). 꾹 누르면 설명이 떠. 캐러셀·따라잡기·보드에 똑같이 적용돼",
        sync: "로그인하면 기기끼리 이어져", lang: "언어 바꾸기" },
      settings: "설정", sec: (s) => `${s}초`,
      speedLabel: "넘김 속도",
      speedHelp: "스와이프로 넘기고, 꾹 누르면 멈춰. 미디어 왼쪽·오른쪽 탭은 이전·다음, 가운데는 사진·영상 크게 보기. 자세한 내용은 제목이나 '자세히' 버튼으로 들어가. 키보드 ← → 스페이스도 돼.",
      reco: {
        badge: "추천", badgeX: "탐색", sortForYou: "추천순", sw: "맞춤 추천",
        swOff: "꺼짐: 인기·최신 순서로만 보여줘", swWait: (n) => `관심·북마크·숨김을 3개 이상 누르면 취향을 반영해 (지금 ${n}개)`, swOn: (n) => `관심·북마크·숨김 ${n}개로 취향을 읽는 중. 4장 중 1장쯤은 새로운 걸 섞어줘`,
        boardHint: "관심·북마크·숨김으로 읽은 취향에 인기와 최신을 섞은 순서",
        tool: (l, s) => `${s === "saved" ? "북마크한" : "관심 누른"} ${l} 사례와 비슷해서`,
        author: (l, s) => `${s === "saved" ? "북마크한" : "관심 누른"} @${l}의 다른 글이라서`,
        field: (l, s) => `${s === "saved" ? "북마크한" : "관심 누른"} ‘${l}’ 분야라서`,
        explore: (l) => `다양하게 보라고 ‘${l}’ 글을 섞었어`,
      },
      prev: "이전", next: "다음", pause: "일시정지",
      video: "영상", posted: (d) => `X 게시 ${d}`, postedKst: (d) => `X 게시 ${d} KST`,
      likes: "좋아요", bookmarks: "북마크", reposts: "리포스트", replies: "답글", quotes: "인용",
      detailBtn: "자세히", detailOpen: "자세한 내용 보기", xOriginal: "X 원문",
      like: "관심", bookmark: "북마크", nope: "숨김",
      fltGroup: "상태로 골라 보기 (여러 개 가능)", fltReset: "기본 보기로",
      fltEmptyH: "고른 조건에 맞는 글이 없어", fltEmptyP: "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", fltEmptyPRail: "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.",
      dgFiltered: (n) => `고른 조건에 맞는 글 <em>${n}건</em>`, dgFilteredSub: "아래 상태 필터가 켜져 있어서, 새 글 말고 모든 기간의 글에서 골랐어.",
      doneH: "다 봤어!", doneP: "남은 카드가 없어. 숨긴 글은 숨김 필터에서 다시 볼 수 있어.",
      undo: "되돌리기",
      toastSaved: "북마크했어", toastHidden: "숨겼어", unmarked: "표시를 풀었어",
      agoHours: (n) => `${n}시간`, agoDays: (n) => `${n}일`,
      triSave: "북마크", triSkip: "숨김",
      digestEyebrow: "DIGEST · 따라잡기",
      dgFirst: (n) => `처음 왔네! 전체 <em>${n}건</em>`,
      dgNew: (a, n) => `마지막 확인 후 ${a}, 새 글 <em>${n}건</em>`,
      dgNone: (a) => `마지막 확인 후 ${a} · 새 글 없음`,
      dgPrevVisit: (t) => `지난 방문 ${t}. `, dgNoNew: "새 글이 없어서 전체 목록을 보여줘. ", dgSorted: "중요한 것부터 위에 정리했어.",
      dgSaved: "북마크", dgSkipped: "숨김", dgLeft: "남은 것",
      top3: "꼭 볼 Top 3", top3Sub: "좋아요 + 2×북마크 + 2×리포스트 점수 순.",
      weak: (n) => `더 보기 ${n}건`, weakSub: "반응이 적었던 글도 여기 모아 뒀어.",
      savedTag: "북마크함", likedTag: "관심",
      all: "전체", commercial: "상용 AI", open: "오픈소스·로컬", both: "상용+오픈",
      category: "분류", sortBookmarks: "북마크순", sortLikes: "좋아요순", sortLatest: "최신순", reset: "초기화",
      boardNote: (n, s, h) => `${n}건 표시 · 북마크 ${s} · 숨김 ${h}`, boardEmpty: "조건에 맞는 글이 없어.",
      other: "기타",
      genAlt: "AI가 그린 그림", aiBadge: "AI 생성 이미지", aiTitle: "이 글엔 원본 미디어가 없어서 AI가 그린 그림이야",
      genCaption: (g) => `AI 생성 이미지 · 원본 글에 미디어가 없어서 내용을 보고 그린 그림이야${g ? ` (${g})` : ""}.`,
      repliesLabel: "댓글 하이라이트", linksLabel: "관련 링크",
      asOf: (t) => `${t} 기준 · `, asOfShort: (t) => `${t} 기준`,
      repliesNote: "좋아요 많은 순.",
      back: "돌아가기",
      why: "왜 눈에 띄었나", original: "원문", viewOnX: "X에서 원문 보기", linkInText: "[링크]",
      reactions: "반응", toolsUsed: "쓴 도구", myMarks: "내 표시",
      unlike: "관심 해제", unsave: "북마크 해제", unhide: "숨김 해제", saveBtn: "북마크", hideBtn: "숨김",
      relatedX: "관련 X 글",
      shareLabel: "공유",
      lbOpen: "크게 보기", lbZoomIn: "확대", lbZoomOut: "축소",
      lbHintD: "← → 넘기기 · 휠이나 +/− 확대 · Esc 닫기", lbHintM: "좌우로 밀어서 넘기기 · 두 손가락으로 확대 · 두 번 탭", shTitle: "이 글 공유하기", shMaking: "카드 만드는 중…",
      shNative: "공유하기", shCopy: "링크 복사", shCopied: "복사했어", shX: "X에 공유",
      shSave: "카드 이미지 저장", shSaveP: "세로형 카드 저장", shSaved: "이미지를 저장했어.",
      shFail: "카드를 만들지 못했어. 잠시 뒤 다시 해봐.", shCopyFail: "복사가 안 됐어. 주소창의 링크를 직접 복사해줘.",
      close: "닫기",
      cuNav: "카테고리", cuAll: "전체", cuModelAll: "모든 모델", cuModelsTitle: "모델 페이지", cuFamily: "모델 계열로 걸러보기",
      topics: { open_model: "오픈 모델", open_source_project: "오픈소스 프로젝트" },
      topicGist: { open_model: "오픈 가중치 모델을 직접 돌리거나 써본 글. 계열로 걸러 보고 허깅페이스 모델 페이지로 바로 갈 수 있어.", open_source_project: "공개 저장소가 있는 오픈소스 프로젝트를 소개하거나 만든 글. 칩을 누르면 GitHub로 가." },
      cuCount: (n) => `${n}건`, cuEmpty: "이 카테고리에는 아직 글이 없어.",
      cpEyebrow: "COMMUNITY PICK", cpTitle: "커뮤니티 픽", cpSub: "로그인한 사람들이 관심을 많이 누른 순서야.",
      cpLikes: (n) => `관심 ${n}`, cpSaves: (n) => `북마크 ${n}`, cpXLikes: "X 좋아요", cpMine: "내가 누름",
      cpNote: "로그인한 사람의 관심만 집계돼. 로그인하지 않고 누른 관심은 이 기기에만 남고 순위에는 안 들어가.",
      cpEmptyT: "첫 번째 관심을 기다리는 중", cpEmptyP: "로그인하고 마음에 드는 글에 관심을 눌러줘. 모이는 대로 여기에 순위로 올라와.",
      cpEmptySigned: "이미 로그인했어. 마음에 드는 글에 관심을 누르면 몇 초 뒤 여기에 올라와.",
      cpFew: "아직 표가 적어. 로그인하고 관심을 눌러서 순위를 같이 채워줘.", cpSignIn: "로그인하고 참여하기", cpGo: "글 보러 가기",
      cpErr: "순위를 불러오지 못했어. 잠시 후 다시 시도해줘.", cpRetry: "다시 시도", cpLoading: "순위 불러오는 중…",
      hfLink: "Hugging Face", hfCollection: "Hugging Face 컬렉션", ghLink: "GitHub", refsModels: "오픈 모델", refsProjects: "오픈소스 프로젝트",
      bmcShort: "커피 한 잔", bmc: "커피 한 잔 사주기", bmcLead: "open-pick이 유용했다면", footNav: "사이트 정보", privacy: "개인정보처리방침", terms: "이용약관",
      themes: { "로컬·오픈소스 추론": "로컬·오픈소스 추론", "게임·3D·영상 창작": "게임·3D·영상 창작", "개발 도구·에이전트": "개발 도구·에이전트", "생활·개인 도구": "생활·개인 도구", "트레이딩/홍보성": "트레이딩" },
      themeGist: {
        "로컬·오픈소스 추론": "내 기기에서 오픈 모델을 직접 돌린 사례. 북마크 수요가 높은 편.",
        "게임·3D·영상 창작": "여러 AI 도구를 엮어 결과물을 만든 창작 사례. 영상이나 이미지로 바로 확인돼.",
        "개발 도구·에이전트": "코딩 에이전트를 옮기고, 묶고, 측정하는 워크플로 도구들.",
        "생활·개인 도구": "가족, 집안일 같은 개인 문제를 AI로 푼 이야기.",
        "트레이딩/홍보성": "AI로 만든 트레이딩 봇과 전략 도구.",
      },
      cats: {},
    },
    en: {
      docTitle: "open-pick X · What people actually built with AI",
      docDesc: "Real AI builds from X that people loved, collected every 6 hours and ready to flip through.",
      heroH1: `Only the things people <span class="grad">actually built with AI</span>`,
      about: "What is this?",
      about1: "Only X posts where someone shows what they built with commercial AI (Claude, Codex, Gemini, Cursor, Grok…) or open models (Qwen, Ollama, llama.cpp…). Mostly posts with 100+ likes or bookmarks, refreshed every 6 hours. The one-line summaries are written by AI.",
      about2: `"Unseen" means posts you haven't liked, saved or hidden yet. Your likes, saves and hidden posts are kept in this browser (localStorage), and Sync at the top lets you sign in with GitHub or Google to carry them across devices. Your last visit stays per device. The data comes straight from a <a href="https://huggingface.co/datasets/chansung/open-pick-media" target="_blank" rel="noopener">Hugging Face dataset</a>.`,
      loading: "Loading…",
      loadFail: "Couldn't load",
      loadErr: (m) => `Couldn't load the data (${m}). Please refresh in a moment.`,
      dataNote: (n, t) => `${n} posts · updated ${t}`,
      nextUpd: (t) => `Next update in <b>${t}</b>`,
      nextUpdIn: (h, m) => (h ? `${h}h` : "") + (h && m ? " " : "") + (m || !h ? `${m}m` : ""),
      nextUpdAt: (t) => `Next update ${t} KST`,
      stats: ["Posts", "Total likes", "Total bookmarks", "Tools featured"],
      tabs: { carousel: "Carousel", catchup: "Catch up", board: "Board", community: "Community" },
      dockLabel: "Views and status filters",
      tabNavLabel: "Views",
      tabTip: { carousel: "Carousel: flip through cards one at a time, automatically", catchup: "Catch up: skim new posts by topic", board: "Board: every post as cards you can sort and filter", community: "Community: what other people picked most" },
      chipUnseen: "Unseen", chipLiked: "Liked", chipSaved: "Saved", chipHidden: "Hidden",
      fltTip: { unseen: "Unseen: only posts you haven't marked yet", liked: "Liked: only posts you liked", saved: "Saved: only posts you saved", hidden: "Hidden: posts you hid, plus unseen posts auto-hidden after 24h" },
      speedBtn: "Auto-advance speed",
      trTranslated: "Translated", trOriginal: "Original", trToggle: "Switch between translation and original", trShowOrig: "Show original", trShowTr: "Show translation", trBadge: "Translated", trPostLabel: "Original post, translated",
      guideBtn: "How to use",
      guide: { title: "How to use", done: "Got it", next: "Next", tapPrev: "prev", tapMid: "enlarge", tapNext: "next",
        tabs: "Switch views with the tabs: Carousel, Catch up, Board, Community", media: "Tap the sides for prev / next, the middle to enlarge. Hold to pause!",
        like: "Like: see it more", save: "Save: keep it for later", hide: "Hide: clear it away", actions: "Like shows it more, Save keeps it for later, Hide clears it away!",
        chips: "Pick Unseen, Liked, Saved or Hidden (pick several)", speed: "Auto-advance speed (5, 10, 15 or 20s)", chipsRow: "Tap to pick Unseen (no reaction yet), Liked, Saved, Hidden (several at once). Press and hold for a hint. Applies to Carousel, Catch up and Board",
        sync: "Sign in to sync across devices", lang: "Switch language" },
      settings: "Settings", sec: (s) => `${s}s`,
      speedLabel: "Auto-advance",
      speedHelp: "Swipe to move, press and hold to pause. Tap the left or right of the media for previous or next, the middle to enlarge the photo or video. For details, tap the title or the Details button. Keyboard: ← → and Space.",
      reco: {
        badge: "For you", badgeX: "Explore", sortForYou: "For you", sw: "Personalized picks",
        swOff: "Off: plain popularity and freshness order", swWait: (n) => `Like, save or hide 3+ posts and picks start to follow your taste (now ${n})`, swOn: (n) => `Reading your taste from ${n} likes, saves and hides. About 1 card in 4 is something new`,
        boardHint: "Your taste, blended with popularity and freshness",
        tool: (l, s) => `Similar to ${l} posts you ${s === "saved" ? "saved" : "liked"}`,
        author: (l, s) => `More from @${l}, whose post you ${s === "saved" ? "saved" : "liked"}`,
        field: (l, s) => `You ${s === "saved" ? "saved" : "liked"} posts in “${l}”`,
        explore: (l) => `Mixed in for variety: “${l}”`,
      },
      prev: "Previous", next: "Next", pause: "Pause",
      video: "Video", posted: (d) => `Posted ${d}`, postedKst: (d) => `Posted ${d}`,
      likes: "Likes", bookmarks: "Bookmarks", reposts: "Reposts", replies: "Replies", quotes: "Quotes",
      detailBtn: "Details", detailOpen: "Open details", xOriginal: "View on X",
      like: "Like", bookmark: "Save", nope: "Hide",
      fltGroup: "Filter by status (pick several)", fltReset: "Back to default",
      fltEmptyH: "No posts match this filter", fltEmptyP: "Turn other statuses on or off in the filter below, or go back to the default view.", fltEmptyPRail: "Toggle another status in the left filter, or jump back to the default view.",
      dgFiltered: (n) => `<em>${n} posts</em> match your filter`, dgFilteredSub: "A status filter is on, so this picks from all time, not just what is new.",
      doneH: "You're all caught up!", doneP: "No cards left. Hidden posts are still under the Hidden filter.",
      undo: "Undo",
      toastSaved: "Saved", toastHidden: "Hidden", unmarked: "Mark removed",
      agoHours: (n) => (n === 1 ? "1 hour" : `${n} hours`), agoDays: (n) => (n === 1 ? "1 day" : `${n} days`),
      triSave: "Save", triSkip: "Hide",
      digestEyebrow: "DIGEST · CATCH UP",
      dgFirst: (n) => `First time here! <em>${n} posts</em> in all`,
      dgNew: (a, n) => `<em>${n} new</em> since you last checked, ${a} ago`,
      dgNone: (a) => `Nothing new since you last checked, ${a} ago`,
      dgPrevVisit: (t) => `Last visit ${t}. `, dgNoNew: "No new posts, so here's the full list. ", dgSorted: "Most interesting first.",
      dgSaved: "Saved", dgSkipped: "Hidden", dgLeft: "Left",
      top3: "Top 3 to see", top3Sub: "Ranked by likes + 2×bookmarks + 2×reposts.",
      weak: (n) => `More posts (${n})`, weakSub: "Posts with fewer reactions, gathered here.",
      savedTag: "Saved", likedTag: "Liked",
      all: "All", commercial: "Commercial AI", open: "Open source & local", both: "Commercial + open",
      category: "Category", sortBookmarks: "Most bookmarked", sortLikes: "Most liked", sortLatest: "Newest", reset: "Reset",
      boardNote: (n, s, h) => `Showing ${n} · saved ${s} · hidden ${h}`, boardEmpty: "No posts match these filters.",
      other: "Other",
      genAlt: "Picture drawn by AI", aiBadge: "AI-generated image", aiTitle: "This post had no media, so AI drew a picture for it",
      genCaption: (g) => `AI-generated image · the original post had no media, so this was drawn from its content${g ? ` (${g})` : ""}.`,
      repliesLabel: "Reply highlights", linksLabel: "Related links",
      asOf: (t) => `as of ${t} · `, asOfShort: (t) => `as of ${t}`,
      repliesNote: "Most liked first.",
      back: "Back",
      why: "Why it stood out", original: "Original post", viewOnX: "See the original on X", linkInText: "[link]",
      reactions: "Engagement", toolsUsed: "Tools used", myMarks: "Your marks",
      unlike: "Unlike", unsave: "Unsave", unhide: "Unhide", saveBtn: "Save", hideBtn: "Hide",
      relatedX: "Related X post",
      shareLabel: "Share",
      lbOpen: "View larger", lbZoomIn: "Zoom in", lbZoomOut: "Zoom out",
      lbHintD: "← → to move · wheel or +/− to zoom · Esc to close", lbHintM: "Swipe to move · pinch to zoom · double-tap", shTitle: "Share this post", shMaking: "Making the card…",
      shNative: "Share…", shCopy: "Copy link", shCopied: "Copied", shX: "Share on X",
      shSave: "Save card image", shSaveP: "Save portrait", shSaved: "Image saved.",
      shFail: "Couldn't make the card. Please try again in a moment.", shCopyFail: "Couldn't copy. Please copy the link from the address bar.",
      close: "Close",
      cuNav: "Categories", cuAll: "All", cuModelAll: "All models", cuModelsTitle: "Model pages", cuFamily: "Filter by model family",
      topics: { open_model: "Open models", open_source_project: "Open-source projects" },
      topicGist: { open_model: "Posts where someone runs or tests open-weight models. Filter by family and jump straight to the Hugging Face model page.", open_source_project: "Posts introducing or building an open-source project with a public repo. Tap a chip to open it on GitHub." },
      cuCount: (n) => `${n}`, cuEmpty: "No posts in this category yet.",
      cpEyebrow: "COMMUNITY PICK", cpTitle: "Community Pick", cpSub: "Ranked by how many signed-in people tapped Like.",
      cpLikes: (n) => (n === 1 ? "1 like" : `${n} likes`), cpSaves: (n) => (n === 1 ? "1 save" : `${n} saves`), cpXLikes: "X likes", cpMine: "You liked",
      cpNote: "Only signed-in people's likes are counted. Likes made while signed out stay on this device and aren't in the ranking.",
      cpEmptyT: "Waiting for the first like", cpEmptyP: "Sign in and tap Like on posts you enjoy. They'll show up here, ranked, as votes come in.",
      cpEmptySigned: "You're signed in. Tap Like on a post you enjoy and it will show up here in a few seconds.",
      cpFew: "Only a few votes so far. Sign in and tap Like to help fill the ranking.", cpSignIn: "Sign in to join", cpGo: "Browse posts",
      cpErr: "Couldn't load the ranking. Please try again in a moment.", cpRetry: "Try again", cpLoading: "Loading the ranking…",
      hfLink: "Hugging Face", hfCollection: "Hugging Face collection", ghLink: "GitHub", refsModels: "Open models", refsProjects: "Open-source projects",
      bmcShort: "Coffee", bmc: "Buy me a coffee", bmcLead: "If open-pick helps you", footNav: "Site info", privacy: "Privacy", terms: "Terms",
      themes: { "로컬·오픈소스 추론": "Local & open-source AI", "게임·3D·영상 창작": "Games, 3D & video", "개발 도구·에이전트": "Dev tools & agents", "생활·개인 도구": "Everyday & personal tools", "트레이딩/홍보성": "Trading", "기타": "Other" },
      themeGist: {
        "로컬·오픈소스 추론": "People running open models on their own machines. These get bookmarked a lot.",
        "게임·3D·영상 창작": "Creative builds that chain several AI tools. Easy to judge from the video or image.",
        "개발 도구·에이전트": "Workflow tools for moving, bundling and measuring coding agents.",
        "생활·개인 도구": "Personal problems, like family or housework, solved with AI.",
        "트레이딩/홍보성": "Trading bots and strategy tools built with AI.",
      },
      cats: {
        "3D/그래픽": "3D / graphics", "개발 도구": "Dev tools", "게임 개발": "Game dev", "로컬 추론": "Local AI", "리서치/개인": "Research / personal",
        "생활 앱": "Everyday apps", "영상/모션": "Video / motion", "의료/개인 도구": "Health / personal tools", "이미지 생성": "Image generation", "트레이딩": "Trading",
      },
    },
  };
  let L = I18N[LANG];
  const themeName = (th) => (th ? L.themes[th] || th : "");
  const cf = (p, base) => (LANG === "en" && p[base + "_en"]) || p[base + "_ko"] || "";
  const REPO = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
  const reduceQ = window.matchMedia("(prefers-reduced-motion: reduce)");

  function recoLineHTML(r, small) {
    if (!r || !recoOn()) return "";
    const x = r.kind === "explore";
    return `<div class="rc-line ${x ? "rc-x" : ""} ${small ? "rc-sm" : ""}" ${small ? "" : 'id="rcLine"'}><span class="rc-b">${SPARK}${esc(x ? L.reco.badgeX : L.reco.badge)}</span><span class="rc-t">${esc(recoReasonText(r))}</span></div>`;
  }
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const exact = (v) => { const n = Number(v || 0); return (Number.isFinite(n) ? n : 0).toLocaleString("en-US"); };
  const fmtCompact = (v) => {
    let n = Number(v || 0);
    if (!Number.isFinite(n)) n = 0;
    const sign = n < 0 ? "-" : "";
    let a = Math.abs(n);
    if (Math.round(a) < 1000) return sign + String(Math.round(a));
    const one = (x) => { const r = Math.round(x * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
    for (const [div, suf, next] of [[1e3, "K", 1e6], [1e6, "M", 1e9], [1e9, "B", Infinity]]) {
      if (a < next || next === Infinity) {
        const r = Math.round((a / div) * 10) / 10;
        if (r < 1000 || next === Infinity) return sign + one(a / div) + suf;
        a = r * div; // rounded up into the next unit (e.g. 999,950 -> 1,000K -> 1M)
      }
    }
    return sign + String(a);
  };
  const num = fmtCompact;
  const exactTitle = (v) => (fmtCompact(v) !== exact(v) ? ' title="' + exact(v) + '"' : "");
  const hf = (p) => (p ? REPO + p.split("/").map(encodeURIComponent).join("/") : "");
  const kst = (p) => {
    const s = p.posted_at_kst || p.created_kst || "";
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})/);
    if (!m) return s;
    if (LANG === "ko") return `${+m[2]}월 ${+m[3]}일 ${m[4]}`;
    const e = enDate(ms(p.posted_at));
    if (e) return e + " KST";
    return `${EN_MON[+m[2] - 1]} ${+m[3]} ${m[4]} KST`;
  };
  const EN_MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const enDate = (tms, iso) => {
    const v = tms || (iso ? Date.parse(iso) : 0);
    if (!v) return "";
    const f = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(new Date(v)).map((x) => [x.type, x.value]));
    return `${o.month} ${+o.day}, ${o.hour}:${o.minute}`;
  };
  const fmtTs = (t) => {
    const f = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    const o = Object.fromEntries(f.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
    if (LANG === "en") return `${EN_MON[+o.month - 1]} ${+o.day}, ${o.hour}:${o.minute} KST`;
    return `${o.month}월 ${o.day}일 ${o.hour}:${o.minute} KST`;
  };
  const ms = (iso) => (iso ? Date.parse(iso) : 0);
  const motionOK = () => !reduceQ.matches;

  function visual(p) {
    const m = (p.media || [])[0];
    if (!m) return null;
    if (m.type === "image" || m.type === "generated") return { kind: "image", gen: m.type === "generated", src: hf(m.hf_path) || m.x_url, fb: m.x_url || "" };
    return { kind: "video", src: hf(m.hf_path) || m.x_url, fb: m.x_url,
      poster: hf(m.poster_hf_path) || m.poster_x_url || "", pfb: m.poster_x_url || "" };
  }
  const aiBadge = () => `<span class="ai-badge" title="${esc(L.aiTitle)}">${esc(L.aiBadge)}</span>`;

  const THEME_ACC = FEED.themeAcc || { "로컬·오픈소스 추론": "#34f5c5", "게임·3D·영상 창작": "#ff5fa2", "개발 도구·에이전트": "#8f98ff", "생활·개인 도구": "#ffbd4a", "트레이딩/홍보성": "#a0a6ba" };
  const acc = (p) => THEME_ACC[p.theme] || "#8f98ff";
  const svg = (d, extra) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" ${extra || ""}>${d}</svg>`;
  const ICON = {
    heart: svg('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bookmark: svg('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    prev: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>'),
    pause: svg('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>'),
    expand: svg('<path d="M4 10V4h6M20 14v6h-6M4 4l6.5 6.5M20 20l-6.5-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    back: svg('<path d="M19 12H5M11 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    gear: svg('<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zm8.4 4.6l1.6 1.2-1.8 3.1-1.9-.7a7.6 7.6 0 0 1-1.9 1.1l-.3 2h-3.6l-.3-2a7.6 7.6 0 0 1-1.9-1.1l-1.9.7-1.8-3.1 1.6-1.2a7.4 7.4 0 0 1 0-2.2L2.6 9.7l1.8-3.1 1.9.7a7.6 7.6 0 0 1 1.9-1.1l.3-2h3.6l.3 2a7.6 7.6 0 0 1 1.9 1.1l1.9-.7 1.8 3.1-1.6 1.2a7.4 7.4 0 0 1 0 2.2z" fill="none" stroke="currentColor" stroke-width="1.8"/>'),
    globe: svg('<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 12h18M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z" fill="none" stroke="currentColor" stroke-width="2"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    repost: svg('<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5M4 12V9.5A2.5 2.5 0 0 1 6.5 7M20 12v2.5A2.5 2.5 0 0 1 17.5 17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'),
    reply: svg('<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>'),
    quote: svg('<path d="M5 17c0-4 1.5-7 5-9l1 1.5c-2 1.3-3 2.8-3 4.5h3v5H5zm8 0c0-4 1.5-7 5-9l1 1.5c-2 1.3-3 2.8-3 4.5h3v5h-6z"/>'),
  };
  const vAR = (p) => { const m = (p.media || [])[0] || {}; const w = m.clip_width || m.width, h = m.clip_height || m.height; return w && h ? (w / h).toFixed(4) : "1.7778"; };
  const lineH = (el) => { const cs = getComputedStyle(el); const lh = parseFloat(cs.lineHeight); return lh > 0 ? lh : parseFloat(cs.fontSize) * 1.2; };
  function naturalLines(el) {
    const prev = el.style.getPropertyValue("-webkit-line-clamp");
    el.style.setProperty("-webkit-line-clamp", "unset");
    const n = Math.max(1, Math.round(el.scrollHeight / lineH(el)));
    if (prev) el.style.setProperty("-webkit-line-clamp", prev); else el.style.removeProperty("-webkit-line-clamp");
    return n;
  }
  function setClamp(el, n) {
    if (n <= 0) { el.style.display = "none"; return; }
    el.style.removeProperty("display");
    el.style.setProperty("-webkit-line-clamp", String(n));
  }
  const isShown = (el) => getComputedStyle(el).display !== "none";
  function fitCarouselText() {
    const card = document.querySelector("#card");
    const text = card && card.querySelector(".car-text");
    if (!text || ui.mode !== "carousel" || ui.openId) return;
    const title = text.querySelector(".car-title");
    const gist = text.querySelector(".car-gist");
    if (!title) return;
    const extras = [".car-stack", ".lchips", ".car-links-row"].map((q) => text.querySelector(q)).filter(Boolean);
    // start from the stylesheet's own clamps
    for (const el of [title, gist, ...extras]) { if (!el) continue; el.style.removeProperty("-webkit-line-clamp"); el.style.removeProperty("display"); el.style.removeProperty("max-height"); }
    text.classList.remove("car-tight");
    const kids = () => [...text.children].filter(isShown);
    const contentH = () => {
      const cs = getComputedStyle(text); // read live: the car-tight class changes padding and gap
      const pad = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      const gap = parseFloat(cs.rowGap) || 0;
      const k = kids(); return k.reduce((s, el) => s + el.offsetHeight, 0) + gap * Math.max(0, k.length - 1) + pad;
    };
    // the text block has a fixed box on every layout now (desktop column, stacked fixed-share row), so compare with it
    const overflow = () => contentH() - text.clientHeight;
    const tMax = Math.min(naturalLines(title), parseInt(getComputedStyle(title).webkitLineClamp, 10) || 4);
    const gMax = gist && isShown(gist) ? Math.min(naturalLines(gist), parseInt(getComputedStyle(gist).webkitLineClamp, 10) || 4) : 0;
    let t = tMax, g = gMax;
    setClamp(title, t); if (gist && gMax) setClamp(gist, g);
    if (overflow() <= 0.5) return;
    // Too tall. Give up space in this order, re-checking after every step:
    //  1) tighten the gaps and padding of the text column
    //  2) gist down to 2 lines
    //  3) drop the link chips, then trim the stack pills to one row, then drop the stack
    //  4) gist down to 1 line
    //  5) drop the Details / View on X row
    //  6) title down to 2 lines; last resort: hide the gist, then a one-line title
    const oneRow = (q) => {
      const el = extras.filter((e) => e.matches(q))[0];
      if (!el || !isShown(el) || !el.firstElementChild) return;
      const row = el.firstElementChild.offsetHeight;
      if (row > 0 && el.offsetHeight > row + 2) el.style.maxHeight = row + "px";
    };
    const drop = (q) => { const el = extras.filter((e) => e.matches(q))[0]; if (el && isShown(el)) el.style.display = "none"; };
    const steps = [
      () => text.classList.add("car-tight"),
      () => { if (g > 2) setClamp(gist, --g); },
      () => drop(".lchips"),
      () => oneRow(".car-stack"),
      () => drop(".car-stack"),
      () => { if (g > 1) setClamp(gist, --g); },
      () => drop(".car-links-row"),
      () => { if (t > 2) setClamp(title, --t); },
      () => { if (gist && g > 0) setClamp(gist, (g = 0)); },
      () => { if (t > 1) setClamp(title, --t); },
    ];
    const decrementSteps = new Set([steps[1], steps[5], steps[7], steps[9]]);
    for (const step of steps) {
      let guard = 0;
      const repeat = decrementSteps.has(step);
      do { step(); } while (repeat && overflow() > 0.5 && guard++ < 6);
      if (overflow() <= 0.5) return;
    }
  }
  const title = (p) => cf(p, "title") || cf(p, "gist");
  // Round 14: link chips. Show x.com (never twitter.com), name the author of a related X post when the URL carries a
  // real handle, and give every link one canonical key so the same destination is listed once.
  const LINK_TRACKING = /^(utm_[a-z_]*|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|ref_src|ref_url|si|_hs[a-z]*|yclid)$/i;
  const isXHost = (h) => /^(www\.|mobile\.)?(x|twitter)\.com$/.test(String(h || "").toLowerCase());
  function normHost(h) {
    h = String(h || "").trim().toLowerCase().replace(/^www\./, "");
    return h === "twitter.com" || h === "mobile.twitter.com" || h === "mobile.x.com" ? "x.com" : h;
  }
  function linkHost(u) { try { return normHost(new URL(String(u).trim()).hostname); } catch (e) { return ""; } }
  // host printed on a chip: the stored domain, read as x.com when it is twitter.com
  const chipHost = (l) => {
    const d = normHost(l && l.domain);
    return d || linkHost(l && l.url);
  };
  // shared canonical key: scheme dropped (http == https), host lowercased, www./mobile. stripped, twitter.com -> x.com,
  // trailing slashes, #hash and tracking parameters removed, remaining parameters sorted
  function canonLink(u) {
    try {
      const x = new URL(String(u).trim());
      const q = [];
      x.searchParams.forEach((v, k) => { if (!LINK_TRACKING.test(k)) q.push(k + "=" + v); });
      q.sort();
      return normHost(x.hostname) + (x.pathname.replace(/\/+$/, "") || "") + (q.length ? "?" + q.join("&") : "");
    } catch (e) { return String(u || "").trim().replace(/[#?].*$/, "").replace(/\/+$/, "").toLowerCase(); }
  }
  // { handle } for an X status URL; handle "" when the path has no real author handle
  // (/i/status, /i/web/status, a numeric segment, or a segment longer than 15 characters)
  function xStatusOf(u) {
    try {
      const x = new URL(String(u).trim());
      if (!isXHost(x.hostname)) return null;
      const m = x.pathname.replace(/^\/i\/web\/status\//, "/i/status/").match(/^\/([^/]+)\/status(?:es)?\/(\d+)/);
      if (!m) return null;
      const h = m[1];
      const real = /^[A-Za-z0-9_]{1,15}$/.test(h) && !/^(i|web)$/i.test(h) && !/^\d+$/.test(h);
      return { handle: real ? h : "" };
    } catch (e) { return null; }
  }
  const isGenericXLabel = (t) => /^(관련 X 글|related x posts?)$/i.test(String(t || "").trim());
  const isRawXLabel = (t) => /^(https?:\/\/)?(www\.|mobile\.)?(x|twitter)\.com(\/|$)/i.test(String(t || "").trim());
  // label for a link whose (localized) stored title is t; generic or raw-URL labels on X status links become
  // "@handle · <related>" (or plain <related> when the URL has no real handle). Other titles are kept.
  function xChipLabel(u, t, related) {
    const s = xStatusOf(u);
    if (!s) return t;
    const tt = String(t || "").trim();
    if (tt && !isGenericXLabel(tt) && !isRawXLabel(tt)) return t;
    return s.handle ? "@" + s.handle + " · " + related : related;
  }
  // collapse links that point to the same destination; keep the first slot and prefer an https URL
  function dedupeLinks(list) {
    const out = [], at = new Map();
    for (const l of list || []) {
      const u = typeof l === "string" ? l : l && l.url;
      if (!u) continue;
      const k = canonLink(u);
      if (!at.has(k)) { at.set(k, out.length); out.push(typeof l === "string" ? l : Object.assign({}, l)); continue; }
      if (typeof l !== "string") {
        const cur = out[at.get(k)];
        if (/^http:\/\//i.test(cur.url) && /^https:\/\//i.test(l.url)) cur.url = l.url;
      }
    }
    return out;
  }
  const chipLabel = (l) => { let t = (l.title || "").replace(/^GitHub - /, "").split(":")[0].trim(); if (t === "관련 X 글") t = L.relatedX; const x = xChipLabel(l.url, t, L.relatedX); if (x !== t) return x; const h = chipHost(l); return t && t !== l.domain && t !== h && normHost(t) !== h ? (t.length > 28 ? t.slice(0, 27) + "…" : t) : ""; };
  const asOfOf = (p) => ms(p.metrics_as_of) || ms(p.metrics_updated_at) || 0;
  const asOfText = (p) => (asOfOf(p) ? L.asOfShort(fmtTs(asOfOf(p))) : "");
  const asOfTag = (p, cls) => (asOfOf(p) ? `<span class="${cls || "asof"}" title="${esc(L.reactions)}">${esc(asOfText(p))}</span>` : "");
  // Round 14: one chip per destination, x.com host, @handle labels
  const linkChips = (p, max, skip) => {
    let ls = dedupeLinks(p.links || []);
    if (skip && skip.size) ls = ls.filter((l) => !skip.has(canonLink(l.url)));
    ls = ls.slice(0, max || 99);
    return ls.map((l) => { const lab = chipLabel(l); const tip = xChipLabel(l.url, (l.title === "관련 X 글" ? L.relatedX : l.title) || "", L.relatedX) || l.url; return `<a class="lchip" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(tip)}"><b>${esc(chipHost(l))}</b>${lab ? ` <span>${esc(lab)}</span>` : ""}</a>`; }).join("");
  };
  function mediaHTML(p) {
    const v = visual(p);
    const n = (p.media || []).length;
    const taps = `<div class="car-tap l" data-a="tap-prev"></div><div class="car-tap m" data-a="zoom" data-id="${p.id}" data-i="0"></div><div class="car-tap r" data-a="tap-next"></div>`;
    const hud = `<div class="car-hud">
        <button class="hud-btn zoom" data-a="zoom" data-id="${p.id}" data-i="0" aria-label="${esc(L.lbOpen)}" title="${esc(L.lbOpen)}">${ICON.expand}</button>
        <button class="hud-btn" data-a="prev" aria-label="${esc(L.prev)}">${ICON.prev}</button>
        <button class="hud-btn ring" data-a="pause" id="pauseBtn" aria-label="${esc(L.pause)}"><svg class="ring-svg" viewBox="0 0 44 44"><circle class="ring-bg" cx="22" cy="22" r="19"/><circle class="ring-fg" id="ring" cx="22" cy="22" r="19"/></svg><span id="pauseIco">${car.paused ? ICON.play : ICON.pause}</span></button>
        <button class="hud-btn" data-a="next" aria-label="${esc(L.next)}">${ICON.next}</button></div>`;
    const prog = `<div class="car-prog"><i id="prog"></i></div>`;
    if (!v) return `<div class="car-media text-only"><div class="to">${esc(title(p))}</div>${prog}<div class="car-speed" id="settings"></div>${taps}${hud}</div>`;
    const inner = v.kind === "image"
      ? `<img class="bg" alt="" aria-hidden="true" src="${esc(v.src)}" data-fb="${esc(v.fb)}"><img class="fg kb" alt="" src="${esc(v.src)}" data-fb="${esc(v.fb)}">`
      : `${v.poster ? `<img class="bg" alt="" aria-hidden="true" src="${esc(v.poster)}" data-fb="${esc(v.pfb)}">` : ""}<div class="vbox"><video class="fg" style="--ar:${vAR(p)}" src="${esc(v.src)}" data-fb="${esc(v.fb)}" poster="${esc(v.poster)}" muted loop playsinline autoplay preload="metadata"></video></div>`;
    return `<div class="car-media">${inner}<div class="media-shade"></div>${prog}
      <div class="media-tags"><span class="tag-theme">${esc(themeName(p.theme) || clsLabel(p.class))}</span>${v.kind === "video" ? `<span class="tag-kind">${ICON.play}${esc(L.video)}</span>` : ""}${n > 1 ? `<span class="tag-kind">+${n - 1}</span>` : ""}</div>
      ${v.gen ? aiBadge() : ""}<div class="car-speed" id="settings"></div>${taps}${hud}</div>`;
  }
  function cardHTML(p, kind) {
    const liked = !!S.liked[p.id];
    const stack = p.stack || [];
    const m = p.metrics || {};
    const mar = visual(p) ? Number(vAR(p)) : 0; // media shape: wide media stack above the text on portrait-ish tablets
    return `<article class="car-card ${visual(p) ? (mar >= 1.15 ? "m-wide" : "m-tall") : "textonly"} ${motionOK() && kind ? "car-in-" + kind : ""}" id="card" data-id="${p.id}" style="--acc:${acc(p)}${mar ? ";--mar:" + mar : ""}">
      ${mediaHTML(p)}
      <div class="car-text">
        <div class="car-meta"><span class="who-wrap"><span class="who">@${esc(p.author_handle)}</span><span class="when">${esc(L.posted(kst(p)))}</span></span>
          <span class="meta-acts"><span id="likeBadge">${liked ? `<span class="pill like car-badge">${ICON.heart}${esc(L.likedTag)}</span>` : ""}</span>
          <button class="share-ico" data-a="share" data-id="${p.id}" aria-label="${esc(L.shareLabel)}" title="${esc(L.shareLabel)}">${SHARE_ICON}<span>${esc(L.shareLabel)}</span></button></span></div>
        ${recoLineHTML(reco.why[p.id])}
        <h2 class="car-title" data-a="open">${esc(title(p))}</h2>
        <p class="car-gist" data-a="open">${esc(cf(p, "gist"))}</p>
        <div class="car-stats">
          <div class="st"><b data-count="${m.likes || 0}"${exactTitle(m.likes)}>${num(m.likes)}</b><span>${esc(L.likes)}</span></div>
          <div class="st"><b data-count="${m.bookmarks || 0}"${exactTitle(m.bookmarks)}>${num(m.bookmarks)}</b><span>${esc(L.bookmarks)}</span></div>
          <div class="st"><b data-count="${m.reposts || 0}"${exactTitle(m.reposts)}>${num(m.reposts)}</b><span>${esc(L.reposts)}</span></div>
          ${asOfTag(p, "asof st-asof")}
          <button class="car-detail-chip" data-a="open" aria-label="${esc(L.detailOpen)}" title="${esc(L.detailOpen)}">${DETAIL_ICON}<span>${esc(L.detailBtn)}</span><i aria-hidden="true">›</i></button>
        </div>
        <div class="car-stack">${(window.OPMake && window.OPMake.cardTools(p)) || stack.slice(0, 5).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>
        ${(p.links || []).length ? `<div class="lchips">${linkChips(p, 4)}</div>` : ""}
        <div class="car-links-row">
          <button class="ghost-btn" data-a="open">${ICON.expand}${esc(L.detailBtn)}</button>
          <a class="ghost-btn" href="${esc(p.url)}" target="_blank" rel="noopener">${ICON.ext}${esc(L.xOriginal)}</a>
        </div>
        <div class="car-actions">
          <div class="car-act" id="actLike"><button class="act like ${liked ? "on" : ""}" data-a="like">${ICON.heart}<span>${esc(L.like)}</span></button></div>
          <div class="car-act" id="actSave"><button class="act save ${S.saved[p.id] ? "on" : ""}" data-a="save">${ICON.bookmark}<span>${esc(L.bookmark)}</span></button></div>
          <div class="car-act" id="actHide"><button class="act hide ${S.hidden[p.id] ? "on" : ""}" data-a="hide">${ICON.x}<span>${esc(S.hidden[p.id] ? L.unhide : L.nope)}</span></button></div>
        </div>
      </div>
    </article>`;
  }
  const DETAIL_ICON = svg('<rect x="4.5" y="3.5" width="15" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
  const SHARE_ICON = svg('<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
    return { cardHTML, visual, hf, kst, fitText: fitCarouselText, set(lang, s) { LANG = lang === "en" ? "en" : "ko"; L = I18N[LANG]; S = s; } };
  })();
  const news = (() => {
    let api = null; const root = window;
  var THEME_ACC = { "모델·제품 발표": "#8f98ff", "연구·벤치마크": "#34f5c5", "연구자 의견·논쟁": "#ff5fa2", "업계 동향": "#7cc8ff", "툴·리소스 모음": "#ffbd4a" };

  function exact(v) { var n = Number(v || 0); return (isFinite(n) ? n : 0).toLocaleString("en-US"); }
  function fmtCompact(v) {
    var n = Number(v || 0);
    if (!isFinite(n)) n = 0;
    var sign = n < 0 ? "-" : "", a = Math.abs(n);
    if (Math.round(a) < 1000) return sign + String(Math.round(a));
    var one = function (x) { var r = Math.round(x * 10) / 10; return r % 1 === 0 ? String(r) : r.toFixed(1); };
    var units = [[1e3, "K", 1e6], [1e6, "M", 1e9], [1e9, "B", Infinity]];
    for (var i = 0; i < units.length; i++) {
      var div = units[i][0], suf = units[i][1], next = units[i][2];
      if (a < next || next === Infinity) {
        var r = Math.round((a / div) * 10) / 10;
        if (r < 1000 || next === Infinity) return sign + one(a / div) + suf;
        a = r * div;
      }
    }
    return sign + String(a);
  }
  function exactTitle(v) { return fmtCompact(v) !== exact(v) ? ' title="' + exact(v) + '"' : ""; }

  function metricsOf(p) { var m = (p && p.metrics) || {}; return { likes: +m.likes || 0, bookmarks: +m.bookmarks || 0, reposts: +m.reposts || 0, replies: +m.replies || 0, quotes: +m.quotes || 0 }; }
  function agoText(ms, now, lang, compact) {
    if (!ms) return "";
    var h = Math.max(0, Math.round((now - ms) / 3600e3)), d = Math.round(h / 24);
    if (lang === "ko") return h < 1 ? "방금" : h < 24 ? h + "시간" + (compact ? "" : " 전") : d + "일" + (compact ? "" : " 전");
    return h < 1 ? (compact ? "now" : "just now") : h < 24 ? h + "h" + (compact ? "" : " ago") : d + "d" + (compact ? "" : " ago");
  }
  function densityPlan(sz, narrow, short) {
    var big = sz === "hero" || sz === "xl" || sz === "l";
    return { big: big, reposts: big && !narrow, tags: sz === "hero" || sz === "xl" ? 4 : sz === "l" ? 3 : sz === "m" ? 2 : 0, compactAgo: sz === "s", rankInTopic: sz === "s", pillInline: !!short && !narrow };
  }
  function tagsOf(p, max) {
    var out = [], seen = {};
    [].concat((p && p.stack) || [], (p && p.open_models) || [], (p && p.open_source_projects) || []).forEach(function (x) {
      var v = String(x == null ? "" : x).trim(), k = v.toLowerCase();
      if (v && v.length <= 26 && !seen[k]) { seen[k] = 1; out.push(v); }
    });
    return out.slice(0, Math.max(0, max || 0));
  }

  function markOf(S, p) { return { liked: !!(S && S.liked && S.liked[p.id]), saved: !!(S && S.saved && S.saved[p.id]), hidden: !!(S && S.hidden && S.hidden[p.id]) }; }
  function postedMs(p) { return p && p.posted_at ? Date.parse(p.posted_at) || 0 : 0; }
  var I18N = {
    ko: {
      all: "전체", themes: { "모델·제품 발표": "모델·제품 발표", "연구·벤치마크": "연구·벤치마크", "연구자 의견·논쟁": "연구자 의견·논쟁", "업계 동향": "업계 동향", "툴·리소스 모음": "툴·리소스" },
      sortL: "정렬", sortHeat: "반응 비례", sortNew: "최신순", markL: "표시", marks: { "": "전체", unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" },
      hot: "HOT", mid: "MID", quiet: "QUIET", mixed: "여러 주제", count: function (n) { return n + "건"; }, slide: function (i, n) { return i + " / " + n + " 슬라이드"; },
      slides: "슬라이드 이동", prevSlide: "이전 슬라이드", nextSlide: "다음 슬라이드",
      tLike: "관심", tSave: "북마크", tHide: "숨김", triage: "바로 분류", hideToast: "숨겼어", undoT: "되돌리기",
      secs: function (n) { return n + "초"; }, paused: "일시정지", autoPause: "자동넘김 일시정지 (Space)", autoPlay: "자동넘김 재생 (Space)",
      emptyH: "고른 조건에 맞는 소식이 없어", emptyP: "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", emptyPRail: "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", emptyReset: "기본 보기로",
      likes: "좋아요", bookmarks: "북마크", reposts: "리포스트", replies: "답글",
      why: "왜 중요해", orig: "원문 X 포스트 펼치기", srcs: "원문·출처", xPost: "원문 X 포스트", tShare: "공유", orig0: "원문 보기", xOpen: "X 원문", share: "공유", copied: "링크를 복사했어", close: "닫기", prev: "이전 소식", next: "다음 소식",
      like: "관심", save: "북마크", hide: "숨김", unhide: "숨김 해제", liked: "관심 표시했어", saved: "북마크했어", hiddenT: "숨겼어", undo: "되돌리기",
      dockL: "News 탐색", markDock: "표시 필터", fltBtn: "주제·정렬", fltTitle: "주제와 정렬", themeL: "주제", reset: "기본 보기로",
      markTip: { unseen: "안 본 것: 아직 표시 안 한 소식만 보기", liked: "관심: 관심 표시한 소식만 보기", saved: "북마크: 북마크한 소식만 보기", hidden: "숨김: 숨긴 소식과, 도착 후 24시간이 지나 자동으로 보관된 안 본 소식" }, findS: "검색",
      find: "News 검색", findPh: "제목, @계정, 주제로 검색", findHint: "↑↓ 이동 · Enter 열기 · Esc 닫기", noRes: "검색 결과가 없어", kbd: "/",
      rank: function (n) { return "#" + n; }, video: "영상", gen: "AI 일러스트",
      guide: {
        wall: "반응이 큰 소식일수록 큰 칸을 차지해. 누르면 원문·영상·요약이 열려",
        nav: "한 슬라이드에 같은 주제 1~4건. 점·화살표·스와이프·←/→ 로 넘겨",
        auto: "1~4건씩 슬라이드. 자동으로 넘어가고 마우스를 올리면 멈춰. ⏸/▶ 또는 Space, 점·화살표·스와이프로 직접도",
        autoM: "1~4건씩 슬라이드. 자동으로 넘어가. ⏸/▶ 버튼으로 멈추거나, 점·스와이프로 직접 넘겨",
        triage: "타일에서 바로 관심 · 북마크 · 숨김 · 공유. 원문을 안 열어도 돼",
        themes: "주제(발표·연구·의견·업계)와 반응 비례 ↔ 최신순 정렬은 이 버튼에서",
        controls: "안 본 것 · 관심 · 북마크 · 숨김을 골라 봐 (여러 개 가능). 숫자는 개수",
        find: "검색은 여기 (키보드 /)",
        tools: "위: 주제(발표·연구·의견·업계)와 반응 비례 ↔ 최신순 정렬 · 아래: 검색 (키보드 /)",
        dockAll: "아래 독: 안 본 것·관심·북마크·숨김 (여러 개 가능), 주제·정렬, 검색",
        sync: "로그인과 프리뷰 설정은 여기. News 표시는 이 기기에 저장돼",
        lang: "한국어 / English 전환",
        syncLang: "왼쪽: 로그인·프리뷰 설정 (News 표시는 이 기기에 저장) · 오른쪽: 한국어 / English 전환"
      }
    },
    en: {
      all: "All", themes: { "모델·제품 발표": "Launches", "연구·벤치마크": "Research", "연구자 의견·논쟁": "Takes & debates", "업계 동향": "Industry", "툴·리소스 모음": "Tools" },
      sortL: "Sort", sortHeat: "By traction", sortNew: "Newest", markL: "Show", marks: { "": "All", unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      hot: "HOT", mid: "MID", quiet: "QUIET", mixed: "Mixed", count: function (n) { return n + (n === 1 ? " story" : " stories"); }, slide: function (i, n) { return "Slide " + i + " of " + n; },
      slides: "Jump to a slide", prevSlide: "Previous slide", nextSlide: "Next slide",
      tLike: "Like", tSave: "Save", tHide: "Hide", triage: "Quick actions", hideToast: "Hidden", undoT: "Undo",
      secs: function (n) { return n + "s"; }, paused: "Paused", autoPause: "Pause auto-advance (Space)", autoPlay: "Play auto-advance (Space)",
      emptyH: "No stories match this filter", emptyP: "Turn other statuses on or off in the filter below, or go back to the default view.", emptyPRail: "Toggle another status in the left filter, or jump back to the default view.", emptyReset: "Back to default",
      likes: "Likes", bookmarks: "Bookmarks", reposts: "Reposts", replies: "Replies",
      why: "Why it matters", orig: "Show the original X post", srcs: "Original & sources", xPost: "Original X post", tShare: "Share", orig0: "Original post", xOpen: "Open on X", share: "Share", copied: "Link copied", close: "Close", prev: "Previous story", next: "Next story",
      like: "Like", save: "Save", hide: "Hide", unhide: "Unhide", liked: "Liked", saved: "Saved", hiddenT: "Hidden", undo: "Undo",
      dockL: "News navigation", markDock: "Status filters", fltBtn: "Topic · sort", fltTitle: "Topic and sort", themeL: "Topic", reset: "Back to default",
      markTip: { unseen: "Unseen: only stories you haven't marked yet", liked: "Liked: only stories you liked", saved: "Saved: only stories you saved", hidden: "Hidden: stories you hid, plus unseen stories auto-hidden after 24h" }, findS: "Search",
      find: "Search News", findPh: "Search titles, @accounts, topics", findHint: "↑↓ move · Enter open · Esc close", noRes: "No results", kbd: "/",
      rank: function (n) { return "#" + n; }, video: "Video", gen: "AI illustration",
      guide: {
        wall: "The more traction, the bigger the tile. Tap one for the post, media and summary",
        nav: "1-4 stories of one topic per slide. Flip with dots, arrows, swipe or ←/→",
        auto: "1-4 stories per slide. They advance on their own and pause on hover. ⏸/▶ or Space; dots, arrows, swipe work too",
        autoM: "1-4 stories per slide. They advance on their own. Pause with ⏸/▶, or flip with the dots and swipes",
        triage: "Like, save, hide or share right on a tile, no need to open it",
        themes: "Topic (launches, research, takes, industry) and traction ↔ newest sort live here",
        controls: "Pick Unseen, Liked, Saved or Hidden (pick several). Numbers are counts",
        find: "Search lives here (press /)",
        tools: "Top: topic (launches, research, takes, industry) and traction ↔ newest sort · Bottom: search (press /)",
        dockAll: "The dock: Unseen, Liked, Saved, Hidden (pick several) · topic & sort · search",
        sync: "Sign-in and preview settings. News marks stay on this device",
        lang: "Switch Korean / English",
        syncLang: "Left: sign-in and preview settings (News marks stay on this device) · Right: Korean / English"
      }
    }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function LANG() { return api && api.lang() === "en" ? "en" : "ko"; }
  function T() { return I18N[LANG()]; }
  function cf(p, base) { return (LANG() === "en" && p[base + "_en"]) || p[base + "_ko"] || p[base + "_en"] || ""; }
  function S() { return api.S; }
  function themeLabel(th) { return T().themes[th] || th || ""; }
  function acc(p) { return THEME_ACC[p.theme] || "#8f98ff"; }
  var svg = function (d, cls) { return '<svg class="' + (cls || "nw-ic") + '" viewBox="0 0 24 24" aria-hidden="true">' + d + "</svg>"; };
  var IC = {
    heart: svg('<path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.6 4.5 7.1 4.5c2 0 3.5 1.1 4.9 2.9 1.4-1.8 2.9-2.9 4.9-2.9 3.5 0 5.7 3.5 4.4 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/>'),
    bm: svg('<path d="M6.5 3.5h11a1 1 0 0 1 1 1v16l-6.5-4.2-6.5 4.2v-16a1 1 0 0 1 1-1z"/>'),
    rp: svg('<path d="M7 7h10l-2.5-2.5M17 17H7l2.5 2.5M4 12V9.5A2.5 2.5 0 0 1 6.5 7M20 12v2.5A2.5 2.5 0 0 1 17.5 17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>'),
    reply: svg('<path d="M4 5h16v11H9l-5 4z" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round"/>'),
    hide: svg('<path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0 1 12 6c5 0 8.5 4.2 9.5 6-.4.8-1.3 2.1-2.6 3.3M6.4 7.6C4.6 8.9 3.1 10.7 2.5 12c1 1.8 4.5 6 9.5 6 1.5 0 2.9-.4 4.1-1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    prev: svg('<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    next: svg('<path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'),
    ext: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    share: svg('<path d="M12 15V4M8 8l4-4 4 4M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4.3-4.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    play: svg('<path d="M8 5.5v13l11-6.5z"/>'),
    pause: svg('<path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/>'),
    funnel: '<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    dsearch: '<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/></svg>',
    flame: svg('<path d="M12 2.5c.6 3.2 4.8 5.4 4.8 10.2A4.8 4.8 0 0 1 12 17.5a4.8 4.8 0 0 1-4.8-4.8c0-2 1-3.3 2-4.4.2 1.6 1 2.6 2 3-.6-3 .2-6.2.8-8.8z"/>')
  };

  function metricHTML(icon, v, cls) { return '<span class="' + (cls || "nw-mt") + '"' + exactTitle(v) + ">" + icon + "<b>" + fmtCompact(v) + "</b></span>"; }
  function visualOf(p) { try { return api && api.visual ? api.visual(p) : null; } catch (e) { return null; } }
  function bgSrc(p) { var v = visualOf(p); if (!v) return null; return v.kind === "image" ? { src: v.src, fb: v.fb, video: false, gen: !!v.gen } : v.poster ? { src: v.poster, fb: v.pfb, video: true } : null; }
  function ago(p, compact) { return agoText(postedMs(p), Date.now(), LANG(), compact); }

  function hasBg(bg) { return !!(bg && bg.src); }
  function tileInner(p, info, sz, narrow, short) {
    var t = T(), m = metricsOf(p), bg = bgSrc(p), pl = densityPlan(sz, narrow, short);
    var why = cf(p, "why"), gist = cf(p, "gist"), tags = tagsOf(p, pl.tags);
    var rank = info.tier === "hot" ? '<span class="nw-rank">' + IC.flame + esc(t.rank(info.rank)) + "</span>" : "";
    // NB-597: every post with media gets its scrimmed picture, whatever the tile size / heat tier (small phone tiles used to drop it)
    var topic = '<span class="nw-tr"><span class="nw-pill" style="--tacc:' + acc(p) + '">' + esc(themeLabel(p.theme)) + "</span>" + (bg && bg.video ? '<span class="nw-vid" title="' + esc(t.video) + '">' + IC.play + "</span>" : "") + (pl.rankInTopic ? rank : "") + "</span>";
    return (hasBg(bg) ? '<span class="nw-bg" aria-hidden="true"><img alt="" decoding="async" src="' + esc(bg.src) + '"' + (bg.fb ? ' data-fb="' + esc(bg.fb) + '"' : "") + "></span>" : "") +
      '<span class="nw-tt">' +
        '<span class="nw-src"><b>@' + esc(p.author_handle || "") + "</b>" + (postedMs(p) ? '<span class="nw-ago">' + esc(ago(p, pl.compactAgo)) + "</span>" : "") + "</span>" +
        (pl.pillInline ? topic : "") +
        (pl.rankInTopic ? "" : rank) +
      "</span>" +
      (pl.pillInline ? "" : topic) +
      '<span class="nw-h">' + esc(cf(p, "title")) + "</span>" +
      (gist ? '<span class="nw-g">' + esc(gist) + "</span>" : "") +
      (why ? '<span class="nw-wy"><span class="nw-wyl">' + esc(t.why) + '</span><span class="nw-wyt">' + esc(why) + "</span></span>" : "") +
      (tags.length ? '<span class="nw-tags">' + tags.map(function (x) { return '<span class="nw-tg">' + esc(x) + "</span>"; }).join("") + "</span>" : "") +
      '<span class="nw-ft"><span class="nw-ms">' + metricHTML(IC.heart, m.likes) + metricHTML(IC.bm, m.bookmarks) + (pl.reposts ? metricHTML(IC.rp, m.reposts) : "") + "</span></span>" +
      '<span class="nw-heatbar" aria-hidden="true"><i style="width:' + Math.max(4, Math.round(info.share * 100)) + '%"></i></span>';
  }
  function actsHTML(p) {
    var t = T(), mk = markOf(S(), p);
    var b = function (kind, cls, icon, label, on) { return '<button type="button" class="nw-a ' + cls + (on ? " on" : "") + '" data-nw-act="' + kind + '" data-nw-pid="' + p.id + '" aria-pressed="' + on + '" title="' + esc(label) + '" aria-label="' + esc(label) + '">' + icon + "</button>"; };
    var sh = '<button type="button" class="nw-a sh" data-nw-tshare="' + p.id + '" title="' + esc(t.tShare) + '" aria-label="' + esc(t.tShare) + '">' + IC.share + "</button>";
    return '<span class="nw-acts3" role="group" aria-label="' + esc(t.triage) + '">' + b("liked", "l", IC.heart, t.tLike, mk.liked) + b("saved", "s", IC.bm, t.tSave, mk.saved) + b("hidden", "h", IC.x, mk.hidden ? t.unhide : t.tHide, mk.hidden) + sh + "</span>";
  }
  function fitTiles(root) {
    root.querySelectorAll(".nw-tile").forEach(function (el) {
      var main = el.querySelector(".nw-main"), ft = el.querySelector(".nw-ft");
      var fits = function () {
        if (el.scrollHeight > el.clientHeight + 1) return false;
        if (!main || !ft) return true;
        var cs = getComputedStyle(main), ts = getComputedStyle(el);
        return ft.getBoundingClientRect().bottom <= el.getBoundingClientRect().bottom - (parseFloat(cs.paddingBottom) || 0) - (parseFloat(ts.paddingBottom) || 0) - (parseFloat(getComputedStyle(ft).marginBottom) || 0) + 1;
      };
      // product tags never wrap or get cut mid-chip: drop the chips that do not fit on the row
      var tg0 = el.querySelector(".nw-tags");
      if (tg0) { var lim = tg0.getBoundingClientRect().right + 0.5, ch = tg0.children; for (var ci = ch.length - 1; ci >= 0; ci--) if (ch[ci].getBoundingClientRect().right > lim) ch[ci].remove(); if (!tg0.children.length) tg0.remove(); }
      if (fits()) return;
      var g = el.querySelector(".nw-g"), h = el.querySelector(".nw-h"), ago_ = el.querySelector(".nw-ago"), wy = el.querySelector(".nw-wy"), wt = el.querySelector(".nw-wyt"), tg = el.querySelector(".nw-tags");
      var clamp = function (n, to, min) { var c = parseInt(getComputedStyle(n).webkitLineClamp, 10) || 2; while (!fits() && c > min && c > to) { c--; n.style.webkitLineClamp = c; } };
      if (tg) tg.remove();
      if (g) clamp(g, 2, 2);
      if (!fits() && wt) clamp(wt, 2, 2);
      if (!fits() && g) clamp(g, 1, 1);
      if (!fits() && wt) { clamp(wt, 1, 1); if (!fits()) { var wl = el.querySelector(".nw-wyl"); if (wl) wl.remove(); } }
      if (!fits() && h) { var hl = parseInt(getComputedStyle(h).webkitLineClamp, 10) || 3; while (!fits() && hl > 2) { hl--; h.style.webkitLineClamp = hl; } }
      if (!fits() && g) g.remove();
      if (!fits() && h) { var fs = parseFloat(getComputedStyle(h).fontSize); while (!fits() && fs > 13) { fs -= 1; h.style.fontSize = fs + "px"; } }
      if (!fits() && wy) wy.remove();
      if (!fits() && ago_) ago_.remove();
      if (!fits()) { var pill = el.querySelector(".nw-pill"); if (pill) pill.remove(); }
    });
  }
    return { tileInner, actsHTML, fitTiles, set(a) { api = a; } };
  })();
  const poster = (() => {
    let LANG = "ko"; const st = { ps: 0 }; const root = window;
  function headRepro(rp) {
    const items = rp && rp.items ? rp.items : [], out = [];
    for (const k of ["code", "data", "weights"]) { const it = items.find((x) => x.k === k); if (it && (it.status === "public" || it.status === "promised")) out.push(it); }
    return out;
  }
  const ASSET = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/papers/assets/";
  const isAsset = (u, id) => typeof u === "string" && u.indexOf(ASSET + id + "/") === 0 && !/[\s"'<>]/.test(u);
  const okRect = (r) => Array.isArray(r) && r.length === 4 && r.every((n) => typeof n === "number" && n >= 0 && n <= 1) && r[0] < r[2] && r[1] < r[3];
  function normEvidence(e, id) {
    if (!e || typeof e.quote !== "string" || !e.quote.trim()) return null;
    const page = Number(e.page), w = Number(e.w), h = Number(e.h);
    if (!(page >= 1) || page % 1 || !(w > 0) || !(h > 0) || !isAsset(e.img, id)) return null;
    return { quote: e.quote.trim(), ko: typeof e.ko === "string" ? e.ko.trim() : "", page, section: typeof e.section === "string" ? e.section : "",
      part: PARTS.indexOf(e.part) >= 0 ? e.part : "other", secTitle: typeof e.sec_title === "string" ? e.sec_title.trim().slice(0, 80) : "",
      img: e.img, w, h, rects: (Array.isArray(e.rects) ? e.rects : []).filter(okRect), interp: interpOf(e) };
  }
  function interpOf(e) {
    const en = e && typeof e.interp_en === "string" ? e.interp_en.trim().slice(0, 400) : "", ko = e && typeof e.interp_ko === "string" ? e.interp_ko.trim().slice(0, 260) : "";
    return en || ko ? { en: en || ko, ko: ko || en } : null;
  }
  const PARTS = ["abstract", "intro", "related", "method", "results", "discussion", "other"];
  function claimsOf(p) {
    const out = [];
    for (const c of (p && Array.isArray(p.claims) ? p.claims : [])) {
      if (!c || !/^[sk]\d+$/.test(c.key || "") || c.type !== c.key[0] || typeof c.en !== "string" || !c.en.trim()) continue;
      const ev = (Array.isArray(c.evidence) ? c.evidence : []).map((e) => normEvidence(e, p.id)).filter(Boolean);
      if (!ev.length) continue;
      out.push({ key: c.key, type: c.type, en: c.en.trim(), ko: typeof c.ko === "string" && c.ko.trim() ? c.ko.trim() : c.en.trim(), evidence: ev });
    }
    return out;
  }
  const pdfPage = (p, page) => { const u = (p && p.links && p.links.pdf) || ""; return /^https:\/\/arxiv\.org\/pdf\/[\w.\-]+$/.test(u) && page >= 1 ? `${u}#page=${page}` : ""; };
  const SCOPES = {
    model: { ko: "모델 단독", en: "Model only", hko: "모델 자체(학습·가중치)를 바꿔서 얻은 점수야.", hen: "The score comes from changing the model itself (training or weights)." },
    harness: { ko: "하네스 단독", en: "Harness only", hko: "모델은 그대로 두고 감싸는 하네스·프롬프트·도구를 바꾼 점수야.", hen: "The model is unchanged; the score comes from the harness, prompts or tools around it." },
    both: { ko: "모델 + 하네스", en: "Model + harness", hko: "모델과 하네스를 함께 바꿔서, 점수는 시스템 전체 성능이야.", hen: "Both the model and the harness changed, so the score reflects the whole system." },
    benchmark: { ko: "벤치마크", en: "Benchmark", hko: "새 벤치마크를 만들어 기존 모델들을 잰 논문이야.", hen: "The paper builds a benchmark and measures existing models on it." },
    survey: { ko: "서베이", en: "Survey", hko: "새 실험 대신 기존 연구를 정리한 논문이야.", hen: "The paper reviews prior work rather than reporting a new headline experiment." },
    study: { ko: "실증 연구", en: "Empirical study", hko: "기존 시스템이나 방법을 분석한 실증 연구야.", hen: "An empirical study that analyzes existing systems or methods." },
  };
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const pgOk = (v) => (Number.isInteger(v) && v >= 1 ? v : null);
  function normRepro(p) {
    const r = p && p.repro; if (!r || typeof r !== "object") return null;
    const items = [];
    for (const k of ["code", "weights", "data"]) {
      const v = r[k]; if (!v || (v.status !== "public" && v.status !== "promised")) continue;
      const url = /^https:\/\/[^\s"'<>]+$/.test(str(v.url)) ? str(v.url) : "";
      items.push({ k, status: v.status, url, page: pgOk(v.page) });
    }
    const ce = str(r.compute_en), ck = str(r.compute_ko);
    const compute = ce && ck ? { en: ce, ko: ck, page: pgOk(r.compute_page) } : null;
    const missing = ["code", "weights", "data"].filter((k) => !items.some((x) => x.k === k));
    return { items, compute, missing };
  }
  function normEvalCheck(p) {
    const e = p && p.eval_check; if (!e || !SCOPES[e.scope]) return null;
    const he = str(e.headline_en), hk = str(e.headline_ko), se = str(e.setup_en), sk = str(e.setup_ko);
    if (!he || !hk) return null;
    return { scope: e.scope, label: { ko: SCOPES[e.scope].ko, en: SCOPES[e.scope].en }, hint: { ko: SCOPES[e.scope].hko, en: SCOPES[e.scope].hen },
      headline: { en: he, ko: hk }, setup: se && sk ? { en: se, ko: sk } : null, pages: (Array.isArray(e.page) ? e.page : []).map(pgOk).filter(Boolean).slice(0, 4) };
  }
  function normLimits(p) {
    const l = p && p.limitations; if (!l || typeof l !== "object") return null;
    const items = (Array.isArray(l.items) ? l.items : []).map((x) => (x && str(x.en) && str(x.ko) ? { en: str(x.en), ko: str(x.ko), page: pgOk(x.page) } : null)).filter(Boolean).slice(0, 3);
    return { items, noneStated: !items.length };
  }
  const PB_TYPES = ["summary", "flow", "tiles", "split", "bars", "scale", "claims", "bullets", "eval", "lims", "repro", "two"];
  const okL = (x) => (x && typeof x === "object" && str(x.ko) && str(x.en) ? { ko: str(x.ko), en: str(x.en) } : null);
  const okLab = (x) => (typeof x === "string" ? (str(x) ? str(x).slice(0, 60) : null) : okL(x));
  const okNum = (v) => typeof v === "number" && isFinite(v);
  const arr = (v) => (Array.isArray(v) ? v : []);
  function normBlock(b, depth) {
    if (!b || typeof b !== "object" || PB_TYPES.indexOf(b.t) < 0) return null;
    const o = { t: b.t, title: okL(b.title), page: pgOk(b.page), cap: okL(b.cap), capPage: pgOk(b.capPage) };
    if (b.t === "flow") {
      const s = arr(b.steps).map((x) => (x && okL(x.a) && okL(x.b) ? { a: okL(x.a), b: okL(x.b) } : null)).filter(Boolean);
      if (s.length !== 3) return null; o.steps = s;
    } else if (b.t === "tiles") {
      const it = arr(b.items).map((x) => (x && str(x.v) && okL(x.l) ? { v: str(x.v).slice(0, 12), l: okL(x.l), page: pgOk(x.page) } : null)).filter(Boolean).slice(0, 4);
      if (it.length < 2) return null; o.items = it;
    } else if (b.t === "split") {
      const sg = arr(b.segs).map((x) => (x && okNum(x.n) && x.n > 0 && okL(x.l) ? { n: x.n, l: okL(x.l) } : null)).filter(Boolean).slice(0, 3);
      if (sg.length < 2 || !o.title) return null; o.segs = sg;
    } else if (b.t === "bars") {
      const mx = Number(b.max); if (!(mx > 0) || !o.title) return null;
      const it = arr(b.items).map((x) => (x && okNum(x.v) && x.v >= 0 && x.v <= mx && okLab(x.l) ? { l: okLab(x.l), sub: x.sub != null ? okLab(x.sub) : null, v: x.v, d: str(x.d).slice(0, 12), hi: x.hi === true } : null)).filter(Boolean).slice(0, 8);
      if (it.length < 2) return null;
      Object.assign(o, { items: it, max: mx, style: b.style === "plain" ? "plain" : "rank", cols: b.cols === 2 ? 2 : 1, num: b.num === true,
        dp: Number.isInteger(b.dp) && b.dp >= 0 && b.dp <= 3 ? b.dp : null, prefix: str(b.prefix).slice(0, 3), unit: okL(b.unit), pageLabel: okL(b.pageLabel),
        ref: b.ref && okNum(b.ref.v) && b.ref.v >= 0 && b.ref.v <= mx && okL(b.ref.l) ? { v: b.ref.v, l: okL(b.ref.l) } : null });
    } else if (b.t === "scale") {
      const mn = Number(b.min), mx = Number(b.max); if (!(isFinite(mn) && isFinite(mx) && mn < mx) || !o.title) return null;
      const mk = arr(b.marks).filter((x) => x && (x.k === "best" || x.k === "ref") && okNum(x.v) && x.v >= mn && x.v <= mx && okL(x.l)).slice(0, 2).map((x) => ({ k: x.k, v: x.v, l: okL(x.l) }));
      if (!mk.length || (mk.length === 2 && mk[0].k === mk[1].k)) return null;
      Object.assign(o, { min: mn, max: mx, marks: mk, lo: okL(b.lo), hi: okL(b.hi) });
    } else if (b.t === "bullets") {
      const it = arr(b.items).map((x) => (x && okL(x.t) ? { t: okL(x.t), page: pgOk(x.page) } : null)).filter(Boolean).slice(0, 4);
      if (!it.length) return null; o.items = it;
    } else if (b.t === "two") {
      if (depth) return null;
      const bs = arr(b.blocks).map((x) => normBlock(x, 1)).filter(Boolean);
      if (!bs.length) return null; if (bs.length === 1) return bs[0]; o.blocks = bs.slice(0, 2);
    }
    return o;
  }
  function normPoster(p) {
    const P = p && p.poster; if (!P || typeof P !== "object" || P.v !== 1 || !Array.isArray(P.sections) || P.sections.length !== 4) return null;
    const one = okL(P.oneliner); if (!one) return null;
    const sections = P.sections.map((s, i) => {
      const x = s && typeof s === "object" ? s : {};
      const blocks = arr(x.blocks).map((b) => normBlock(b, 0)).filter(Boolean);
      const ev = i < 3 ? arr(x.ev).filter((k) => typeof k === "string" && /^[sk]\d+$/.test(k)).slice(0, 8) : [];
      const evidence = i === 3 ? arr(x.evidence).map((e) => { const n = normEvidence(e, p.id), c = e && okL(e.claim); return n && c ? Object.assign(n, { claim: c }) : null; }).filter(Boolean).slice(0, 6) : [];
      return { n: i + 1, title: okL(x.title), blocks, ev, evidence };
    });
    if (sections.some((s) => !s.title || !s.blocks.length)) return null;
    const guides = Array.isArray(P.guides) && P.guides.length === 4 && P.guides.every(okL) ? P.guides.map(okL) : null;
    return { oneliner: one, guides, computePill: okL(P.compute_pill), computeShort: okL(P.compute_short), sections };
  }
  function barVal(b, x, lang) {
    if (x.d) return x.d;
    const dp = b.dp != null ? b.dp : Number.isInteger(x.v) ? 0 : 1;
    return (b.prefix || "") + x.v.toFixed(dp) + (b.unit ? b.unit[lang === "en" ? "en" : "ko"] : "");
  }
  const I = {
    ko: {
      doc: "논문 · open-pick",
      eyebrow: "PAPERS · AGENTIC AI", title: "에이전틱 AI 논문", tag: "논문",
      sub: (n, d) => `Hugging Face Daily Papers, arXiv, X에서 모은 에이전트 연구 ${n}편${d ? ` · ${d} 업데이트` : ""}`,
      trending: "트렌딩", newest: "최신", all: "전체", sortLabel: "정렬", fltLabel: "큐레이션 축",
      loading: "논문을 불러오는 중…", err: "논문 목록을 못 불러왔어.", retry: "다시 시도", none: "이 주제의 논문이 아직 없어.",
      authors: (a, n) => (n > a.length ? `${a.join(", ")} 외 ${n - a.length}명` : a.join(", ")),
      hf: "HF 추천", xl: "X 좋아요", code: "코드", back: "목록으로", summary: "한눈에 보기",
      kp: "핵심 포인트", abs: "초록 (원문)", links: "링크", xposts: "X에서 나온 이야기", noX: "아직 눈에 띄는 X 글이 없어.",
      hfOrg: "HF 조직", published: "arXiv 공개", openX: "X에서 보기", fromHF: "HF Daily", fromX: "X 발굴",
      pdf: "PDF", arxiv: "arXiv", hfPage: "Hugging Face", project: "프로젝트", note: "요약 문장과 핵심 포인트마다 논문 PDF의 원문 근거를 달았어. 근거를 못 찾은 주장은 고쳐 쓰거나 뺐어.",
      viewList: "목록", viewCar: "캐러셀", viewLabel: "보기 방식", tabTip: { list: "목록: 논문을 카드 목록으로 훑어보기", car: "캐러셀: 논문을 하나씩 포스터로 넘겨보기", trend: "트렌딩: 반응이 큰 순서로 보기", new: "최신: 새로 나온 순서로 보기" }, details: "자세히", posterView: "포스터 보기", readL: "논문 원문", prevS: "이전", nextS: "다음",
      mConcept: "개념 일러스트", mFig1: "Figure 1", mConceptS: "컨셉", mFig1S: "Fig 1", mediaLabel: "그림",
      figs: "그림으로 보기", conceptLab: "개념 일러스트 (AI 생성)", conceptBy: "논문 본문을 바탕으로 이미지 생성 모델이 그린 그림", fig1Lab: "논문 Figure 1", fig1By: "논문에 실린 그림",
      credit: (a, id) => `출처: ${a}, arXiv ${id} (Figure 1)`, openPaper: "논문 보기", enlarge: "크게 보기", close: "닫기",
      ev: "근거", evT: "근거 · 논문 원문", evClaim: (k) => (k === "s" ? "요약 문장" : "핵심 포인트"), evPdf: (n) => `PDF ${n}쪽 열기`, tr: "번역", orig: "원문", qView: "번역·원문 보기", interp: "해석", cardOf: (i, n) => `${i} / ${n}`, prevC: "이전 근거", nextC: "다음 근거", cardsL: "근거 카드", goCard: (l) => `${l} 근거로 이동`, zoomC: "원문 조각 크게 보기", tapNext: "카드를 누르거나 밀어서 넘기기",
      evNote: "논문 PDF 페이지를 잘라 형광펜을 칠했어. 인용문은 PDF 원문 그대로야.",
      rpT: "재현성·자원", rpK: { code: "코드", weights: "가중치", data: "데이터" }, rpPub: "공개", rpProm: "공개 예정", rpComp: "자원",
      rpMiss: (ks) => `명시 없음: ${ks.join("·")}`, rpBadge: (k, s) => `${k} ${s}`,
      ecT: "평가 조건 해부", ecHead: "헤드라인 숫자가 재는 것", ecSetup: "설정·조건", ecPages: "근거 쪽",
      lmT: "저자가 인정한 한계", lmNone: "저자가 별도 한계 섹션을 명시하지 않았음", pgPill: (n) => `p.${n}`, pgOpen: (n) => `PDF ${n}쪽 열기`,
      spT: "근거 분포", spSub: (d, b, q) => `인용 ${q}개가 본문 ${b}쪽 가운데 ${d}쪽에서 나왔어`, spClaim: (d, q) => `이 문장의 근거 ${q}개 · ${d}개 쪽`,
      spG: { intro: "초록·서론", method: "방법", results: "실험·결과", disc: "논의·한계", other: "기타 본문" },
      partL: { abstract: "초록", intro: "서론", related: "관련 연구", method: "방법", results: "실험·결과", discussion: "논의·한계", other: "본문" },
      pageN: (n) => `${n}쪽`, spPage: (n, g) => `${n}쪽: ${g}`, spNone: "근거 없음", evBtn: (l) => `근거 보기, ${l}`, etal: (a) => `${a} 외`,
      more: "펼치기", less: "접기", prevP: "이전 논문", nextP: "다음 논문",
      actsL: "논문 반응", like: "관심", save: "북마크", saveOn: "북마크됨", hide: "숨김", hideOn: "숨김 해제",
      fLbl: { unseen: "안 본 것", liked: "관심", saved: "북마크", hidden: "숨김" },
      fTip: { unseen: "안 본 것: 아직 표시 안 한 논문만 보기", liked: "관심: 관심 표시한 논문만 보기", saved: "북마크: 북마크한 논문만 보기", hidden: "숨김: 숨긴 논문과, 도착 후 24시간이 지나 자동으로 보관된 안 본 논문" },
      fltL: "상태 필터", fltOpen: "상태 필터 열기", fltClose: "상태 필터 닫기", fltReset: "기본 보기로", fltAll: "필터 풀기",
      fltNote: (n, l) => `${l} 논문 ${n}편`,
      ubShare: "리딩 리스트 공유", ubBib: "BibTeX 복사", ubMd: "Markdown 복사", copied: "복사됨", copyFail: "복사 실패", ubL: "북마크한 논문 내보내기",
      lbT: (n) => `공유된 리딩 리스트 · ${n}편`, lbSave: "모두 북마크하기", lbSaved: (n) => `북마크했어 (${n}편)`, lbAll: "전체 논문 보기", lbL: "공유된 리딩 리스트",
      toastSaved: "북마크했어", toastUnsaved: "북마크를 풀었어", toastHidden: "숨겼어", toastRestored: "숨김을 풀었어", undo: "되돌리기",
      feH: "고른 조건에 맞는 논문이 없어", feP: "아래 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", fePRail: "왼쪽 필터에서 다른 상태를 켜거나 꺼 봐. 아니면 기본 보기로 돌아갈 수도 있어.", feBtn: "기본 보기로",
      emUnseenT: "다 봤어! 새로 안 본 논문이 없어", emUnseenP: "새 논문이 올라오면 여기에 먼저 떠. 관심·북마크·숨김으로 정리한 논문은 각 필터에서 볼 수 있어.", emLikedT: "아직 관심 표시한 논문이 없어", emLikedP: "관심을 누르면 여기에 모여.", emFltT: "이 조합에 맞는 논문이 없어", emFltP: "필터를 바꾸거나 풀어 봐.",
      emSavedT: "아직 북마크한 논문이 없어", emSavedP: "논문에서 북마크를 누르면 여기에 모여.", emHiddenT: "숨긴 논문이 없어", emHiddenP: "숨김을 누른 논문이 여기에 쌓여. 언제든 되돌릴 수 있어.",
      emAllHiddenT: "이 주제의 논문을 모두 숨겼어", emAllHiddenP: "숨긴 논문을 다시 보거나 다른 주제로 넘어가 봐.", viewHidden: (n) => `숨긴 논문 보기 (${n})`, allTopics: "전체 주제 보기",
      syLocal: "이 브라우저에만 저장돼", syBusy: "동기화 중…", syDone: "기기 간 동기화됨", syOff: "오프라인 · 연결되면 동기화돼", syErr: "동기화 실패 · 다시 시도할게",
    },
    en: {
      doc: "Papers · open-pick",
      eyebrow: "PAPERS · AGENTIC AI", title: "Agentic AI papers", tag: "Papers",
      sub: (n, d) => `${n} agent research papers from Hugging Face Daily Papers, arXiv and X${d ? ` · updated ${d}` : ""}`,
      trending: "Trending", newest: "Newest", all: "All", sortLabel: "Sort", fltLabel: "Curation axis",
      loading: "Loading papers…", err: "Couldn't load the papers.", retry: "Try again", none: "No papers on this topic yet.",
      authors: (a, n) => (n > a.length ? `${a.join(", ")} +${n - a.length} more` : a.join(", ")),
      hf: "HF upvotes", xl: "X likes", code: "Code", back: "Back to list", summary: "In short",
      kp: "Key points", abs: "Abstract (original)", links: "Links", xposts: "What people said on X", noX: "No notable X posts yet.",
      hfOrg: "HF org", published: "On arXiv", openX: "View on X", fromHF: "HF Daily", fromX: "Found on X",
      pdf: "PDF", arxiv: "arXiv", hfPage: "Hugging Face", project: "Project", note: "Every summary sentence and key point links to its source text in the paper's PDF. Claims we couldn't ground were rewritten or dropped.",
      viewList: "List", viewCar: "Carousel", viewLabel: "View", tabTip: { list: "List: skim the papers as cards", car: "Carousel: flip through the papers one poster at a time", trend: "Trending: most traction first", new: "Newest: most recent first" }, details: "Details", posterView: "View poster", readL: "Read the paper", prevS: "Previous", nextS: "Next",
      mConcept: "Concept illustration", mFig1: "Figure 1", mConceptS: "Concept", mFig1S: "Fig 1", mediaLabel: "Figure",
      figs: "Figures", conceptLab: "Concept illustration (AI-generated)", conceptBy: "Made by an image model from the main body of the paper", fig1Lab: "Figure 1 · From the paper", fig1By: "As printed in the paper",
      credit: (a, id) => `Credit: ${a}, arXiv ${id} (Figure 1)`, openPaper: "Open paper", enlarge: "Enlarge", close: "Close",
      ev: "Evidence", evT: "Evidence · from the paper", evClaim: (k) => (k === "s" ? "Summary sentence" : "Key point"), evPdf: (n) => `Open PDF at p. ${n}`, tr: "Translation", orig: "Original", qView: "Translation or original", interp: "Interpretation", cardOf: (i, n) => `${i} / ${n}`, prevC: "Previous evidence", nextC: "Next evidence", cardsL: "Evidence cards", goCard: (l) => `Go to evidence at ${l}`, zoomC: "Enlarge the page crop", tapNext: "Tap or swipe the card to see the next one",
      evNote: "Cropped from the paper's PDF page and highlighted; the quote is verbatim.",
      rpT: "Reproducibility & resources", rpK: { code: "Code", weights: "Weights", data: "Data" }, rpPub: "public", rpProm: "promised", rpComp: "Compute",
      rpMiss: (ks) => `Not stated: ${ks.join(", ").toLowerCase()}`, rpBadge: (k, s) => `${k} ${s}`,
      ecT: "Eval Reality Check", ecHead: "What the headline number measures", ecSetup: "Setup & conditions", ecPages: "Pages",
      lmT: "Author-Stated Limitations", lmNone: "No limitations section stated by the authors", pgPill: (n) => `p.${n}`, pgOpen: (n) => `Open PDF page ${n}`,
      spT: "Where the evidence comes from", spSub: (d, b, q) => `${q} quotes from ${d} of ${b} main-body pages`, spClaim: (d, q) => `${q} quotes for this sentence · ${d} pages`,
      spG: { intro: "Abstract · intro", method: "Method", results: "Experiments · results", disc: "Discussion · limits", other: "Other body text" },
      partL: { abstract: "Abstract", intro: "Introduction", related: "Related work", method: "Method", results: "Results", discussion: "Discussion", other: "Body" },
      pageN: (n) => `p. ${n}`, spPage: (n, g) => `p. ${n}: ${g}`, spNone: "no evidence", evBtn: (l) => `Show evidence, ${l}`, etal: (a) => `${a} et al.`,
      more: "Show", less: "Hide", prevP: "Previous paper", nextP: "Next paper",
      actsL: "Paper reactions", like: "Like", save: "Save", saveOn: "Saved", hide: "Hide", hideOn: "Unhide",
      fLbl: { unseen: "Unseen", liked: "Liked", saved: "Saved", hidden: "Hidden" },
      fTip: { unseen: "Unseen: only papers you haven't marked yet", liked: "Liked: only papers you liked", saved: "Saved: only papers you saved", hidden: "Hidden: papers you hid, plus unseen papers auto-hidden after 24h" },
      fltL: "Status filter", fltOpen: "Open status filter", fltClose: "Close status filter", fltReset: "Back to default", fltAll: "Clear filters",
      fltNote: (n, l) => `${n} paper${n === 1 ? "" : "s"} · ${l}`,
      ubShare: "Share list", ubBib: "Copy BibTeX", ubMd: "Copy Markdown", copied: "Copied", copyFail: "Copy failed", ubL: "Export saved papers",
      lbT: (n) => `Shared reading list · ${n} paper${n === 1 ? "" : "s"}`, lbSave: "Save all to my list", lbSaved: (n) => `Saved (${n})`, lbAll: "Show all papers", lbL: "Shared reading list",
      toastSaved: "Saved", toastUnsaved: "Removed from saved", toastHidden: "Hidden", toastRestored: "Unhidden", undo: "Undo",
      feH: "No papers match this filter", feP: "Turn other statuses on or off in the filter below, or go back to the default view.", fePRail: "Toggle another status in the left filter, or jump back to the default view.", feBtn: "Back to default",
      emUnseenT: "All caught up", emUnseenP: "New papers land here first. The ones you liked, saved or hid live under their own filters.", emLikedT: "No liked papers yet", emLikedP: "Tap Like on a paper and it shows up here.", emFltT: "No papers match this mix", emFltP: "Change or clear the filters.",
      emSavedT: "No saved papers yet", emSavedP: "Tap Save on a paper and it shows up here.", emHiddenT: "No hidden papers", emHiddenP: "Papers you hide pile up here. You can restore them any time.",
      emAllHiddenT: "You hid every paper in this topic", emAllHiddenP: "View the hidden papers again, or switch to another topic.", viewHidden: (n) => `View hidden (${n})`, allTopics: "Show all topics",
      syLocal: "Saved in this browser only", syBusy: "Syncing…", syDone: "Synced across devices", syOff: "Offline · syncs when you're back", syErr: "Sync failed · will retry",
    },
  };
  const T = () => I[LANG];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = (u) => (/^https:\/\//.test(String(u || "")) ? String(u) : "");
  const svg = (b) => `<svg class="pp-i" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${b}</svg>`;
  const IC = {
    up: svg('<path d="M12 5l7 8h-4.5v6h-5v-6H5z"/>'), heart: svg('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    rp: svg('<path d="M4 9l3-3 3 3M7 6v9a3 3 0 0 0 3 3h5M20 15l-3 3-3-3M17 18V9a3 3 0 0 0-3-3H9"/>'),
    code: svg('<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>'), back: svg('<path d="M14.5 5.5L8 12l6.5 6.5"/>'),
    ext: svg('<path d="M14 4.5h5.5V10M19.5 4.5L11 13M17.5 14v4.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1H10"/>'),
    doc: svg('<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>'), flask: svg('<path d="M9 3.5h6M10 3.5v5.2L5.2 17a2.4 2.4 0 0 0 2.1 3.5h9.4a2.4 2.4 0 0 0 2.1-3.5L14 8.7V3.5"/>'),
    cube: svg('<path d="M12 3.5l7.5 4.2v8.6L12 20.5l-7.5-4.2V7.7z"/><path d="M4.5 7.7L12 12l7.5-4.3M12 12v8.5"/>'),
    db: svg('<ellipse cx="12" cy="6.5" rx="7" ry="2.8"/><path d="M5 6.5v11c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-11M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8"/>'),
    chip: svg('<rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5"/>'),
    scope: svg('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/>'),
    warn: svg('<path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.2v.3"/>'),
    chev: svg('<path d="M9.5 5.5L16 12l-6.5 6.5"/>'),
    up: svg('<path d="M12 14.5V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 12.5v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/>'), img: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M20.5 16l-5-5-8.5 8.5"/>'),
    share: svg('<path d="M10 14a3.6 3.6 0 0 0 5.1 0l3.4-3.4a3.6 3.6 0 0 0-5.1-5.1l-1 1"/><path d="M14 10a3.6 3.6 0 0 0-5.1 0l-3.4 3.4a3.6 3.6 0 0 0 5.1 5.1l1-1"/>'), check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18"/>'), zoom: svg('<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/>'),
    ev: svg('<path d="M4 5.5h10M4 10h7"/><path d="M13.5 13.5l2.2-6.5 6 6-6.5 2.2z" fill="currentColor" stroke-width="1.2"/><path d="M4 14.5h5M4 19h11"/>'),
    grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>'),
    layers: svg('<path d="M12 3.8l8.5 4.4L12 12.6 3.5 8.2z"/><path d="M3.5 12.4L12 16.8l8.5-4.4M3.5 16.4L12 20.8l8.5-4.4"/>'),
    spark: svg('<path d="M12 3.5l2.4 5.8 5.9.6-4.5 3.9 1.4 5.8L12 16.6l-5.2 3 1.4-5.8-4.5-3.9 5.9-.6z"/>'),
    shield: svg('<path d="M12 3.5l7.5 2.8v5.4c0 4.4-3.1 7.6-7.5 9-4.4-1.4-7.5-4.6-7.5-9V6.3z"/><path d="M8.6 12.2l2.5 2.5 4.4-4.9"/>'),
    list: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'), car: svg('<rect x="6" y="5" width="12" height="14" rx="2.5"/><path d="M2.5 8v8M21.5 8v8"/>'),
  };
  const PS = {
    ko: {
      evAria: (ti, n) => `${ti} 근거 ${n}개 보기`, evSec: (n, ti) => `${["①", "②", "③", "④"][n - 1]} ${ti}의 근거`, evLim: "저자가 밝힌 한계",
      steps: ["전체 보기", "① 구성", "② 주장", "③ 평가", "④ 한계"], stepsS: ["전체", "구성", "주장", "평가", "한계"],
      jumpT: "논문 바로가기", jumpOpen: "논문 목록 열기", jumpClose: "닫기", goP: (i, ti) => `${i}번 논문 · ${ti}`, prevTo: "이전", nextTo: "다음",
      prevP: "이전 논문", nextP: "다음 논문", shareL: "공유", shareMenuL: "공유 옵션", shareT: "공유하기", xT: "X에 공유", xS: "미리보기 카드와 함께 게시", ogAlt: (t) => `링크 미리보기 카드: ${t}`, linkT: "링크 복사", linkS: "미리보기 카드가 붙는 링크", posterT: "포스터 전체 공유", posterS: "포스터 전체 · 고해상도 PNG", copied: "복사됨", saved: "저장됨", shared: "공유됨", loadingImg: "이미지 불러오는 중…", imgFail: "불러오기 실패 · 다시 시도", tapAgain: "준비됨 · 한 번 더 누르기", copyFail: "복사 실패", papersL: "논문 이동", stepsLabel: "포스터 섹션",
      cnt: (i, n) => `논문 ${i} / ${n}`, limT: "저자가 밝힌 한계", wkPause: "자동 읽기 일시정지", wkPlay: "자동 읽기 재생", wkPauseS: "정지", wkPlayS: "재생", dkOpen: (l) => `현재 섹션: ${l} · 섹션 메뉴 열기`, dkClose: "섹션 메뉴 닫기",
      rpT: "재현성 체크", rpYes: "공개", rpProm: "공개 예정", rpNo: "명시 없음",
    },
    en: {
      evAria: (ti, n) => `Show ${n} pieces of evidence for ${ti}`, evSec: (n, ti) => `Evidence for ${["①", "②", "③", "④"][n - 1]} ${ti}`, evLim: "Author-stated limitation",
      steps: ["Overview", "① Setup", "② Claims", "③ Eval", "④ Limits"], stepsS: ["All", "Setup", "Claims", "Eval", "Limits"],
      jumpT: "Jump to a paper", jumpOpen: "Open the paper list", jumpClose: "Close", goP: (i, ti) => `Paper ${i} · ${ti}`, prevTo: "Prev", nextTo: "Next",
      prevP: "Previous paper", nextP: "Next paper", shareL: "Share", shareMenuL: "Share options", shareT: "Share", xT: "Post on X", xS: "Post it with the preview card", ogAlt: (t) => `Link preview card: ${t}`, linkT: "Copy link", linkS: "Link with a preview card", posterT: "Share full poster", posterS: "Whole poster · high-res PNG", copied: "Copied", saved: "Saved", shared: "Shared", loadingImg: "Loading image…", imgFail: "Couldn't load · try again", tapAgain: "Ready · tap again", copyFail: "Copy failed", papersL: "Paper navigation", stepsLabel: "Poster sections",
      cnt: (i, n) => `Paper ${i} of ${n}`, limT: "Author-stated limitations", wkPause: "Pause walkthrough", wkPlay: "Play walkthrough", wkPauseS: "Pause", wkPlayS: "Play", dkOpen: (l) => `Section: ${l} · open section menu`, dkClose: "Close section menu",
      rpT: "Reproducibility checklist", rpYes: "Public", rpProm: "Promised", rpNo: "Not stated",
    },
  };
  const PS_DT = [{ ko: "핵심 아이디어 & 구성", en: "Core Idea & Setup" }, { ko: "핵심 주장", en: "Key Claims" }, { ko: "평가 현실 체크", en: "Eval Reality Check" }, { ko: "한계 & 재현성", en: "Limitations & Reproducibility" }];
  const pst = () => PS[LANG === "en" ? "en" : "ko"];
  const lt = (x) => (typeof x === "string" ? x : x ? x[LANG === "en" ? "en" : "ko"] || x.en || x.ko || "" : "");
  function autoPoster(p) {
    const cl = claimsOf(p);
    return { oneliner: null, guides: null, computePill: null, computeShort: null, sections: [
      { n: 1, title: PS_DT[0], blocks: [{ t: "summary" }], ev: cl.filter((c) => c.type === "s").map((c) => c.key), evidence: [] },
      { n: 2, title: PS_DT[1], blocks: [{ t: "claims" }], ev: cl.filter((c) => c.type === "k").map((c) => c.key), evidence: [] },
      { n: 3, title: PS_DT[2], blocks: [{ t: "eval" }], ev: [], evidence: [] },
      { n: 4, title: PS_DT[3], blocks: [{ t: "lims" }, { t: "repro" }], ev: [], evidence: [] }] };
  }
  const posterOf = (p) => normPoster(p) || autoPoster(p);
  const pgLink = (p, n, label) => { const u = pdfPage(p, n); const l = label || T().pgPill(n); return u ? `<a class="ps-pg" href="${esc(u)}" target="_blank" rel="noopener" aria-label="${esc(T().pgOpen(n))}">${esc(l)}</a>` : `<span class="ps-pg">${esc(l)}</span>`; };
  function psEvidence(p, P, n) {
    if (n === 4) return P.sections[3].evidence.map((e) => Object.assign({}, e, { ctext: e.claim, ctype: "l" }));
    const cl = claimsOf(p), items = [], seen = new Set();
    for (const k of P.sections[n - 1].ev) {
      const c = cl.find((x) => x.key === k); if (!c) continue;
      for (const e of c.evidence) { if (seen.has(e.img)) continue; seen.add(e.img); items.push(Object.assign({}, e, { ctype: c.type, ctext: { en: c.en, ko: c.ko } })); }
    }
    return items;
  }
  function blockHead(p, b, extra) {
    const pg = b.page ? pgLink(p, b.page, b.pageLabel ? lt(b.pageLabel) : "") : "";
    if (!b.title && !pg && !extra) return "";
    return `<div class="ps-bt"><span>${esc(lt(b.title))}</span>${extra || ""}${pg}</div>`;
  }
  const capHTML = (p, b) => (b.cap ? `<p class="ps-cap">${esc(lt(b.cap))}${b.capPage ? " " + pgLink(p, b.capPage) : ""}</p>` : "");
  const TILE_EM = { " ": 0.25, ",": 0.3, ".": 0.3, ":": 0.3, "·": 0.36, "/": 0.4, "−": 0.5, "-": 0.4, "–": 0.55, "~": 0.6, "×": 0.6, "+": 0.62, "<": 0.62, ">": 0.62, "≤": 0.62, "≥": 0.62, "%": 0.8 };
  function tileUnits(v) {
    let u = 0;
    for (const ch of String(v == null ? "" : v).trim()) {
      if (/[0-9]/.test(ch)) u += 0.6;
      else if (TILE_EM[ch] != null) u += TILE_EM[ch];
      else if (/[A-Z]/.test(ch)) u += 0.72;
      else if (/[a-z]/.test(ch)) u += 0.58;
      else u += 0.95;
    }
    return Math.max(1, Math.ceil((u / 0.6) * 10) / 10);
  }
  function blockHTML(p, P, b) {
    const t = T(), s = pst();
    switch (b.t) {
      case "summary": return `<p class="ps-sum">${esc((p.summary || {})[LANG] || "")}</p>`;
      case "flow": {
        const head = b.title || b.page ? `<div class="ps-bt ps-flowh"><span>${esc(lt(b.title))}</span>${b.page ? pgLink(p, b.page) : ""}</div>` : "";
        return `${head}<ol class="ps-flow">${b.steps.map((x, i) => `<li class="ps-fl"><b>${esc(lt(x.a))}</b><small>${esc(lt(x.b))}</small>${i < 2 ? `<span class="ps-arr" aria-hidden="true"></span>` : ""}</li>`).join("")}</ol>`;
      }
      case "tiles": {
        const tiles = `<div class="ps-tiles n-${b.items.length}">${b.items.map((x) => `<div class="ps-tile"><b style="--vn:${tileUnits(x.v)}">${esc(x.v)}</b><span>${esc(lt(x.l))}</span>${x.page ? `<em class="ps-tilepg">${pgLink(p, x.page)}</em>` : ""}</div>`).join("")}</div>`;
        if (b.title) return `<div class="ps-blk">${blockHead(p, b)}${tiles}</div>`;
        return `<div class="ps-tilewrap">${tiles}${b.page ? `<p class="ps-src">${pgLink(p, b.page)}</p>` : ""}</div>`;
      }
      case "split": {
        const tot = b.segs.reduce((a, x) => a + x.n, 0);
        const pc = (x) => (x.n / tot) * 100;
        return `<div class="ps-blk">${blockHead(p, b)}
          <div class="ps-stack" role="img" aria-label="${esc(b.segs.map((x) => `${lt(x.l)} ${x.n} (${pc(x).toFixed(1)}%)`).join(", "))}">${b.segs.map((x, i) => `<i class="sg-${i}${pc(x) < 12 ? " ps-sm" : ""}" style="width:${pc(x).toFixed(2)}%"><b>${esc(x.n.toLocaleString("en-US"))}</b></i>`).join("")}</div>
          <div class="ps-leg">${b.segs.map((x, i) => `<span><i class="sg-${i}"></i>${esc(lt(x.l))} <b>${esc(x.n.toLocaleString("en-US"))}</b> · ${pc(x).toFixed(1)}%</span>`).join("")}</div>${capHTML(p, b)}</div>`;
      }
      case "bars": {
        const w = (v) => ((v / b.max) * 100).toFixed(2);
        if (b.style === "plain") {
          return `<div class="ps-blk">${blockHead(p, b)}<ul class="ps-hbars ${b.cols === 2 ? "ps-dom" : ""}">${b.items.map((x) => `<li class="${x.hi ? "hi" : ""}"><span class="ps-hl">${esc(lt(x.l))}</span><span class="ps-ht"><i style="width:${w(x.v)}%"></i></span><b class="ps-hv">${esc(barVal(b, x, LANG))}</b></li>`).join("")}</ul>${capHTML(p, b)}</div>`;
        }
        const vals = b.items.map((x) => barVal(b, x, LANG)), lw = Math.max(40, Math.max(...vals.map((v) => v.length)) * 10 + 6);
        const key = b.ref ? `<span class="ps-refkey"><i></i>${esc(lt(b.ref.l))}</span>` : "";
        return `<div class="ps-blk ps-lbblk">${blockHead(p, b, key)}
          <ol class="ps-lb ${b.num ? "" : "nonum"}" style="--lv:${lw}px">${b.items.map((x, i) => `<li class="${x.hi ? "top" : ""}">${b.num ? `<span class="ps-rk">${i + 1}</span>` : ""}<span class="ps-nm"><b>${esc(lt(x.l))}</b>${x.sub ? `<small>${esc(lt(x.sub))}</small>` : ""}</span>
            <span class="ps-lt"><i style="width:${w(x.v)}%"></i>${b.ref ? `<em class="ps-ref" style="left:${w(b.ref.v)}%" aria-hidden="true"></em>` : ""}</span><b class="ps-lv">${esc(vals[i])}</b></li>`).join("")}</ol>${capHTML(p, b)}</div>`;
      }
      case "scale": {
        const pos = (v) => (((v - b.min) / (b.max - b.min)) * 100);
        const best = b.marks.find((m) => m.k === "best"), ref = b.marks.find((m) => m.k === "ref");
        const lab = (m) => `<span class="ps-lab ${m.k}" style="left:${Math.min(90, Math.max(10, pos(m.v))).toFixed(2)}%"><b>${m.v}</b><small>${esc(lt(m.l))}</small></span>`;
        const aria = [`${b.min}${b.lo ? " " + lt(b.lo) : ""}`].concat(b.marks.map((m) => `${m.v} ${lt(m.l)}`), [`${b.max}${b.hi ? " " + lt(b.hi) : ""}`]).join(", ");
        return `<div class="ps-blk ps-scaleblk">${blockHead(p, b)}
          <div class="ps-scale" role="img" aria-label="${esc(aria)}">
            <div class="ps-sc-top">${best ? lab(best) : ""}${ref ? lab(ref) : ""}</div>
            <div class="ps-sc-track">${best ? `<i class="ps-sc-fill" style="width:${pos(best.v).toFixed(2)}%"></i>` : ""}<i class="ps-sc-m zero" style="left:0%"></i>${best ? `<i class="ps-sc-m best" style="left:${pos(best.v).toFixed(2)}%"></i>` : ""}${ref ? `<i class="ps-sc-m ref" style="left:${pos(ref.v).toFixed(2)}%"></i>` : ""}<i class="ps-sc-m end" style="left:100%"></i></div>
            <div class="ps-sc-bot"><span class="ps-lab0"><b>${b.min}</b>${b.lo ? `<small>${esc(lt(b.lo))}</small>` : ""}</span><span class="ps-lab100"><b>${b.max}</b>${b.hi ? `<small>${esc(lt(b.hi))}</small>` : ""}</span></div>
          </div>${capHTML(p, b)}</div>`;
      }
      case "claims": {
        const cl = claimsOf(p).filter((c) => c.type === "k");
        const kps = cl.length ? cl.map((c) => ({ text: c[LANG], pages: [...new Set(c.evidence.map((e) => e.page))].sort((a, z) => a - z) }))
          : ((p.key_points || {})[LANG] || []).map((k) => ({ text: k, pages: [] }));
        if (!kps.length) return "";
        return `<ol class="ps-claims">${kps.slice(0, 3).map((k, i) => `<li><span class="ps-ci" aria-hidden="true">${i + 1}</span><p>${esc(k.text)}</p><span class="ps-pgs">${k.pages.slice(0, 3).map((n) => pgLink(p, n)).join("")}</span></li>`).join("")}</ol>`;
      }
      case "bullets":
        return `<div class="ps-blk">${blockHead(p, b)}<ul class="ps-buls">${b.items.map((x) => `<li><p>${esc(lt(x.t))}</p>${x.page ? pgLink(p, x.page) : ""}</li>`).join("")}</ul>${capHTML(p, b)}</div>`;
      case "eval": {
        const ec = normEvalCheck(p); if (!ec) return "";
        return `<div class="ps-ev">
          <div class="ps-scoperow"><span class="pp-spill">${esc(ec.label[LANG])}</span><span class="ps-hint">${esc(ec.hint[LANG])}</span></div>
          <p class="ps-ehead">${esc(ec.headline[LANG])}</p>
          ${ec.setup ? `<p class="ps-esetup">${esc(ec.setup[LANG])}</p>` : ""}
          ${ec.pages.length ? `<span class="ps-pgs">${ec.pages.map((n) => pgLink(p, n)).join("")}</span>` : ""}</div>`;
      }
      case "lims": {
        const lm = normLimits(p);
        const inner = lm && lm.items.length ? `<ul class="ps-lims">${lm.items.map((x) => `<li><p>${esc(x[LANG])}</p>${x.page ? pgLink(p, x.page) : ""}</li>`).join("")}</ul>`
          : `<p class="ps-lmnone">${esc(t.lmNone)}</p>`;
        return `<div class="ps-blk ps-limblk"><div class="ps-bt"><span>${esc(s.limT)}</span></div>${inner}</div>`;
      }
      case "repro": {
        const rp = normRepro(p), chk = [];
        for (const k of ["code", "weights", "data"]) {
          const it = rp && rp.items.find((x) => x.k === k);
          const ok = !!it && it.status === "public", prom = !!it && it.status === "promised";
          const inner = `<i class="ps-ck ${ok ? "ok" : prom ? "prom" : "no"}" aria-hidden="true">${ok ? "✓" : prom ? "…" : "–"}</i><span class="ps-ckk">${esc(t.rpK[k])}</span><b class="ps-ckv">${esc(ok ? s.rpYes : prom ? s.rpProm : s.rpNo)}</b>`;
          chk.push(it && it.url ? `<li><a class="ps-ckr" href="${esc(it.url)}" target="_blank" rel="noopener">${inner}${IC.ext}</a></li>` : `<li><span class="ps-ckr">${inner}${it && it.page ? pgLink(p, it.page) : ""}</span></li>`);
        }
        const cv = P.computeShort ? lt(P.computeShort) : rp && rp.compute ? rp.compute[LANG] : "";
        chk.push(`<li class="ps-ckc"><span class="ps-ckr"><i class="ps-ck ${cv ? "info" : "no"}" aria-hidden="true">${cv ? "◷" : "–"}</i><span class="ps-ckk">${esc(t.rpComp)}</span><b class="ps-ckv">${esc(cv || s.rpNo)}</b>${rp && rp.compute && rp.compute.page ? pgLink(p, rp.compute.page) : ""}</span></li>`);
        return `<div class="ps-blk"><div class="ps-bt"><span>${esc(s.rpT)}</span></div><ul class="ps-chks">${chk.join("")}</ul></div>`;
      }
      case "two": return `<div class="ps-two ${b.blocks[0].t === "eval" ? "ps-ev2" : ""}">${b.blocks.map((x) => blockHTML(p, P, x)).join("")}</div>`;
    }
    return "";
  }
  function psSecHTML(p, P, sec) {
    const s = pst(), t = T(), n = sec.n, ti = lt(sec.title), cnt = psEvidence(p, P, n).length;
    const btn = cnt ? `<button type="button" class="ps-evb" data-pp="psev" data-s="${n}" aria-haspopup="dialog" aria-label="${esc(s.evAria(ti, cnt))}">${IC.ev}<span>${esc(t.ev)}</span><b>${cnt}</b></button>` : "";
    return `<section class="ps-sec ps-s${n}" data-ps-sec="${n}" data-step="${n}" aria-label="${esc(ti)}"><div class="ps-sh"><h3 class="ps-h"><span class="ps-n" aria-hidden="true">${["①", "②", "③", "④"][n - 1]}</span><span>${esc(ti)}</span></h3>${btn}</div>${sec.blocks.map((b) => blockHTML(p, P, b)).join("")}</section>`;
  }
  function posterArticle(p, P) {
    const t = T(), s = pst(), ec = normEvalCheck(p), rp = normRepro(p), lk = p.links || {};
    const uArxiv = safeUrl(lk.arxiv), uPdf = safeUrl(lk.pdf), uRead = uArxiv || uPdf;
    const affs = (p.affiliations || []).join(" · ");
    const ic = { code: IC.code, weights: IC.cube, data: IC.db }, pills = [];
    for (const it of headRepro(rp)) {
      const k = it.k;
      if (it.status === "public") pills.push(it.url ? `<a class="ps-rp ok" href="${esc(it.url)}" target="_blank" rel="noopener">${ic[k]}<span>${esc(t.rpK[k])} ${esc(s.rpYes)}</span>${IC.ext}</a>` : `<span class="ps-rp ok">${ic[k]}<span>${esc(t.rpK[k])} ${esc(s.rpYes)}</span></span>`);
      else pills.push(`<span class="ps-rp prom">${ic[k]}<span>${esc(t.rpK[k])} ${esc(s.rpProm)}</span></span>`);
    }
    // direct reading links first: arXiv · PDF · Hugging Face · Project (only the ones the paper has)
    const reads = [["arxiv", uArxiv, t.arxiv], ["pdf", uPdf, t.pdf], ["hf", safeUrl(lk.hf), t.hfPage], ["project", safeUrl(lk.project), t.project]]
      .filter((x) => x[1]).map(([k, u, l]) => `<a class="ps-rd ps-rd-${k}" href="${esc(u)}" target="_blank" rel="noopener">${k === "hf" ? IC.up : k === "project" ? IC.ext : IC.doc}<span>${esc(l)}</span>${k === "hf" || k === "project" ? "" : IC.ext}</a>`);
    if (reads.length) pills.unshift(`<span class="ps-rds" role="group" aria-label="${esc(t.readL)}">${reads.join("")}</span>`);
    const cp = P.computePill ? lt(P.computePill) : rp && rp.compute ? rp.compute[LANG] : "";
    if (cp) pills.push(`<span class="ps-rp comp">${IC.chip}<span>${esc(t.rpComp)} · ${esc(cp)}</span></span>`);
    return `<article class="ps-poster glass" data-id="${esc(p.id)}" data-focus="${st.ps}" role="group" aria-roledescription="slide" aria-label="${esc(p.title)}">
          <header class="ps-head">
            <div class="ps-htop"><span class="ps-scope">${IC.scope}<span>${esc(ec ? ec.label[LANG] : t.tag)}</span></span>
              ${uArxiv ? `<a class="ps-id ps-idl" href="${esc(uArxiv)}" target="_blank" rel="noopener" aria-label="arXiv ${esc(p.id)}">arXiv ${esc(p.id)} · ${esc(p.published)}${IC.ext}</a>` : `<span class="ps-id">arXiv ${esc(p.id)} · ${esc(p.published)}</span>`}</div>
            <h2 class="ps-title">${uRead ? `<a href="${esc(uRead)}" target="_blank" rel="noopener">${esc(p.title)}</a>` : esc(p.title)}</h2>
            ${P.oneliner ? `<p class="ps-oneliner"><span>${esc(lt(P.oneliner))}</span></p>` : ""}
            <p class="ps-by"><span>${esc(t.authors(p.authors, p.author_count || p.authors.length))}</span>${affs ? `<span class="ps-aff">${esc(affs)}</span>` : ""}</p>
            <div class="ps-hbot"><div class="ps-rps">${pills.join("")}</div></div>
          </header>
          <div class="ps-grid">${P.sections.map((x) => psSecHTML(p, P, x)).join("")}</div>
        </article>`;
  }
    return { render(p, lang) { LANG = lang === "en" ? "en" : "ko"; return posterArticle(p, posterOf(p)); }, steps(lang) { return PS[lang === "en" ? "en" : "ko"].steps; } };
  })();
  window.OpenPickAllNative = { built, news, poster };
})();
