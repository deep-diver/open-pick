/* open-pick X: AI use-case browser. Plain JS, no build step. Data: Hugging Face dataset.
   One shell, two feeds (feed.js): Builds on /, /en/ and /built/; the preview News feed on /news/ (<body data-feed="news">). */
(() => {
  "use strict";
  // which feed this page shows (feed.js); without feed.js the page is the Builds feed exactly as before
  const FEED = (window.OpenPickFeed && window.OpenPickFeed.get(document.body && document.body.dataset.feed)) || {
    id: "built", path: "/", dataPath: "posts.jsonl", flag: "", stateKey: "openpick-x-v1", syncKey: "openpick-x-sync-v1", guideKey: "openpick-x-guide",
    remoteSync: true, community: true, shareManifest: true, stat4: "tools", themeOrder: null, themeAcc: null, i18n: null };
  document.body.classList.add("feed-" + FEED.id);
  // News (/news/) draws its own traction heatmap wall (news.js); this shell keeps the header, gate, sync and guide
  const WALL = FEED.id === "news" && window.OpenPickNewsWall && window.OpenPickNewsWall.mount ? window.OpenPickNewsWall : null;
  if (WALL) document.body.classList.add("nw-page");
  // ---------- language (ko / en) ----------
  // Priority: ?lang= in the URL (also remembered) > choice saved in localStorage > auto-detect
  // (Korean when the time zone is Asia/Seoul or a browser language starts with "ko").
  const LANG_KEY = "openpick-x-lang";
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
      hidNote: "도착 후 24시간이 지난 안 본 글은 자동으로 여기 보관돼요. 관심·북마크한 글은 그대로 유지돼요.",
      speedBtn: "넘김 속도",
      guideBtn: "사용법 보기",
      guide: { title: "사용법 안내", done: "알겠어", next: "다음", tapPrev: "이전", tapMid: "크게 보기", tapNext: "다음",
        tabs: "탭에서 보기 방식을 바꿔: 캐러셀·따라잡기·보드·커뮤니티", media: "좌우 탭은 이전·다음, 가운데는 크게 보기. 꾹 누르면 멈춰!", mediaD: "좌우 탭은 이전·다음, 가운데는 크게 보기. 키보드 j/k(←/→) 이동 · o 열기 · l/s/x 분류 · z 되돌리기",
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
      doneH: "지금은 볼 게 없어", doneP: "새 글이 오면 여기 뜰 거야. 숨긴 글은 숨김 필터에서 다시 볼 수 있어.", viewHidden: (n) => "숨긴 글 보기 (" + n + ")",
      undo: "되돌리기",
      huBtn: "안 본 것 모두 숨김", huNone: "숨길 안 본 글이 없어", huDone: (n) => "안 본 글 " + n + "개를 숨겼어",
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
      linksLabel: "관련 링크",
      asOf: (t) => `${t} 기준 · `, asOfShort: (t) => `${t} 기준`,
      back: "돌아가기",
      why: "왜 눈에 띄었나", saidLabel: "원문 각색", viewOnX: "X에서 원문 보기",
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
      hidNote: "Unseen items older than 24h move here automatically. Liked and saved items stay.",
      speedBtn: "Auto-advance speed",
      guideBtn: "How to use",
      guide: { title: "How to use", done: "Got it", next: "Next", tapPrev: "prev", tapMid: "enlarge", tapNext: "next",
        tabs: "Switch views with the tabs: Carousel, Catch up, Board, Community", media: "Tap the sides for prev / next, the middle to enlarge. Hold to pause!", mediaD: "Tap sides for prev/next, middle to enlarge. Keys: j/k (←/→) move · o open · l/s/x triage · z undo",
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
      doneH: "Nothing to see right now", doneP: "New posts will show up here. Hidden ones stay under the Hidden filter.", viewHidden: (n) => "View hidden (" + n + ")",
      undo: "Undo",
      huBtn: "Hide all unseen", huNone: "Nothing unseen to hide", huDone: (n) => "Hid " + n + " unseen " + (n === 1 ? "post" : "posts"),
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
      linksLabel: "Related links",
      asOf: (t) => `as of ${t} · `, asOfShort: (t) => `as of ${t}`,
      back: "Back",
      why: "Why it stood out", saidLabel: "Adapted from the original post", viewOnX: "See the original on X",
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
  // the Sync button + dialog copy (sy*, ml*, pv*) lives in sync-ui.js, shared with /papers so the two pages never drift
  const SyncUI = window.OpenPickSyncUI;
  for (const k of ["ko", "en"]) Object.assign(I18N[k], SyncUI.STR[k], { close: I18N[k].close });
  // the feed's own copy (News: titles, hero, themes, empty states, guide notes, preview gate) on top
  if (FEED.i18n && window.OpenPickFeed) for (const k of ["ko", "en"]) I18N[k] = window.OpenPickFeed.mergeI18n(I18N[k], FEED.i18n[k]);
  function detectLang() {
    try {
      const q = new URLSearchParams(location.search).get("lang");
      if (q === "ko" || q === "en") { try { localStorage.setItem(LANG_KEY, q); } catch (e) { /* ignore */ } return q; }
    } catch (e) { /* ignore */ }
    try { const s = localStorage.getItem(LANG_KEY); if (s === "ko" || s === "en") return s; } catch (e) { /* ignore */ }
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* ignore */ }
    const langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    return tz === "Asia/Seoul" || langs.some((l) => /^ko\b/i.test(l || "")) ? "ko" : "en";
  }
  let LANG = detectLang();
  let L = I18N[LANG];
  const t = (k, ...a) => { const v = L[k]; return typeof v === "function" ? v(...a) : v; };
  const themeName = (th) => (th ? L.themes[th] || th : "");
  // Round 15: Built Board "분류" groups. The collector writes free-text categories (69 distinct labels on the 405 live
  // Built posts: "3D/시뮬레이션", "영상/애니", "웹 디자인" ...), so the dropdown lists a fixed set of canonical groups instead,
  // each with a Korean and an English label, and the board filters by group.
  const CAT_GROUPS = [
    { id: "3d", ko: "3D/그래픽", en: "3D / graphics" },
    { id: "video", ko: "영상/모션", en: "Video / motion" },
    { id: "game", ko: "게임 개발", en: "Game dev" },
    { id: "image", ko: "이미지 생성", en: "Image generation" },
    { id: "design", ko: "디자인/UI", en: "Design / UI" },
    { id: "audio", ko: "오디오/음악", en: "Audio / music" },
    { id: "dev", ko: "개발 도구", en: "Dev tools" },
    { id: "local", ko: "로컬 추론", en: "Local AI" },
    { id: "life", ko: "생활 앱", en: "Everyday apps" },
    { id: "research", ko: "리서치/과학", en: "Research / science" },
    { id: "trading", ko: "트레이딩", en: "Trading" },
    { id: "other", ko: "기타", en: "Other" },
  ];
  const CAT_GROUP_MEMBERS = {
    "3d": ["3D/그래픽", "3D/영상", "3D/인터랙티브", "3D/CAD", "3D/시뮬레이션", "3D/비교", "3D 시뮬레이션·코드", "3D 웹·영상", "3D/캐릭터", "3D 게임·웹", "원샷 코딩·3D", "시뮬레이션"],
    video: ["영상/모션", "영상/애니", "영상/애니메이션", "영상 생성", "영상/광고", "영상/뮤직비디오", "영상/보정", "영상 생성·프롬프트", "VFX·영상"],
    game: ["게임 개발", "게임/시뮬레이션", "게임/에이전트"],
    image: ["이미지 생성"],
    design: ["디자인/UI", "디자인/폰트", "웹/디자인", "웹/UI", "웹 디자인", "웹 디자인·3D", "UI/인터랙션", "웹 데모"],
    audio: ["오디오/음악", "음악/오디오", "음악/영상"],
    dev: ["개발 도구", "GPU 커널·벤치마크", "GPU 커널·최적화", "에이전트/자동화", "에이전트 워크플로", "보안·에이전트", "데이터/SQL", "프로그래밍 언어·벤치마크", "저수준 최적화·어셈블리", "앱 개발", "모바일 앱", "마케팅/SEO", "음성·프롬프트 워크플로"],
    local: ["로컬 추론", "로컬/오픈소스", "로컬 추론·에이전트", "모델 학습", "학습/파인튜닝", "모델 비교", "로보틱스·자율 제어"],
    life: ["생활 앱", "생산성/워크플로", "대시보드/자동화", "의료/개인 도구", "하드웨어/IoT", "하드웨어·원격 제어", "비즈니스 자동화"],
    research: ["리서치/개인", "과학/연구", "과학·바이오 에이전트", "리서치/과학", "하드웨어/공학"],
    trading: ["트레이딩"],
  };
  const CAT_GROUP_OF = {};
  for (const [g, members] of Object.entries(CAT_GROUP_MEMBERS)) for (const c of members) CAT_GROUP_OF[c] = g;
  // a category the collector coins later: keyword rules first, then the post's broad theme, then "other"
  const CAT_GROUP_RULES = [
    ["3d", /3D|시뮬/i], ["game", /게임|game/i], ["video", /영상|애니|VFX|모션|비디오/i], ["audio", /음악|오디오|사운드|뮤직/i],
    ["image", /이미지/], ["design", /디자인|웹|UI|UX|폰트|랜딩/i], ["trading", /트레이딩|투자|주식/],
    ["research", /리서치|과학|연구|바이오/], ["local", /로컬|오픈소스|추론|파인튜닝|학습|모델/],
    ["life", /생활|생산성|의료|건강|하드웨어|IoT|개인/i], ["dev", /개발|에이전트|코딩|코드|GPU|앱|자동화|프로그래밍|보안|데이터/i],
  ];
  const THEME_GROUP = { "개발 도구·에이전트": "dev", "로컬·오픈소스 추론": "local", "생활·개인 도구": "life", "트레이딩/홍보성": "trading" };
  const catKey = (c) => String(c || "").replace(/\s+/g, " ").trim();
  function catGroupId(p) {
    const c = catKey(p && p.category);
    if (CAT_GROUP_OF[c]) return CAT_GROUP_OF[c];
    for (const [g, re] of CAT_GROUP_RULES) if (c && re.test(c)) return g;
    return THEME_GROUP[p && p.theme] || (p && p.theme === "게임·3D·영상 창작" ? "video" : "other");
  }
  const catGroupById = (id) => CAT_GROUPS.find((g) => g.id === id) || null;
  const catGroupLabel = (id, lang) => { const g = catGroupById(id); return g ? (lang === "en" ? g.en : g.ko) : ""; };
  // a stored board selection may be a group id or an older raw category; both resolve to a group id
  function boardGroupOf(v) {
    if (!v || v === "*") return "*";
    if (catGroupById(v)) return v;
    return CAT_GROUP_OF[catKey(v)] || "*";
  }
  // groups with at least one post in the current board scope, in fixed order, with live counts
  function boardGroups(scope) {
    const n = new Map();
    for (const p of scope) { const g = catGroupId(p); n.set(g, (n.get(g) || 0) + 1); }
    return CAT_GROUPS.filter((g) => n.get(g.id) > 0).map((g) => ({ id: g.id, n: n.get(g.id) }));
  }
  const catName = (c) => {
    if (!c) return "";
    if (FEED.id !== "news") { const g = catGroupById(c) ? c : CAT_GROUP_OF[catKey(c)]; if (g) return catGroupLabel(g, LANG); if (/[\uac00-\ud7a3]/.test(c) && LANG === "en") return catGroupLabel("other", LANG); }
    return L.cats[c] || c;
  };
  // "Theme · Category", but only once when both read the same in the current language ("Trading · Trading")
  const kickerOf = (p) => {
    const th = themeName(p.theme), ct = FEED.id !== "news" && p.category ? catGroupLabel(catGroupId(p), LANG) : catName(p.category);
    if (!ct || ct.trim().toLowerCase() === th.trim().toLowerCase()) return th;
    return th ? `${th} · ${ct}` : ct;
  };
  // content fields: English mode prefers *_en and falls back to *_ko; Korean mode uses *_ko
  const cf = (p, base) => (LANG === "en" && p[base + "_en"]) || p[base + "_ko"] || "";
  function applyLangChrome() {
    document.documentElement.lang = LANG;
    document.title = L.docTitle;
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute("content", L.docDesc);
    document.body.dataset.lang = LANG;
    const set = (sel, html) => { const el = $(sel); if (el) el.innerHTML = html; };
    set(".hero h1", L.heroH1);
    set(".desc summary", esc(L.about));
    const ps = document.querySelectorAll(".desc p");
    if (ps[0]) ps[0].innerHTML = L.about1;
    if (ps[1]) ps[1].innerHTML = L.about2;
    document.querySelectorAll("#modebar button[data-mode]").forEach((b) => {
      const m = b.dataset.mode, l = b.querySelector(".dk-l");
      if (l) l.textContent = L.tabs[m];
      b.setAttribute("aria-label", L.tabTip[m]); b.setAttribute("data-tip", L.tabTip[m]);
    });
    const dk = $("#dock"), mb = $("#modebar"), cb = $("#chips");
    if (dk) dk.setAttribute("aria-label", L.dockLabel);
    if (mb) mb.setAttribute("aria-label", L.tabNavLabel);
    if (cb) cb.setAttribute("aria-label", L.fltGroup);
    document.querySelectorAll("#langToggle button").forEach((b) => { b.classList.toggle("on", b.dataset.lang === LANG); b.setAttribute("aria-pressed", String(b.dataset.lang === LANG)); });
    moveLangInd();
    renderSyncBtn();
    if (syncUI.open) renderSyncModal();
    const gb = $("#guideBtn");
    if (gb) { gb.setAttribute("aria-label", L.guideBtn); gb.title = L.guideBtn; }
    const bmc = $("#bmcBtn");
    if (bmc) { bmc.setAttribute("aria-label", L.bmc); bmc.title = L.bmc; }
    set("#bmcBtn .bmc-t", esc(L.bmcShort));
    set(".sf-lead", esc(L.bmcLead));
    set(".bmc-foot span", esc(L.bmc));
    const nav = $(".sf-links"); if (nav) nav.setAttribute("aria-label", L.footNav);
    set('.sf-links a[href$="privacy/"]', esc(L.privacy)); // privacy/ on /, /privacy/ on /built/ and /news/
    set('.sf-links a[href$="terms/"]', esc(L.terms));
    renderNextUpd();
    updateChips();
    moveTabInd(); syncDockH();
  }
  function setLang(lang) {
    if (lang !== "ko" && lang !== "en") return;
    try { localStorage.setItem(LANG_KEY, lang); } catch (e) { /* ignore */ }
    noteLocalChange();
    try {
      const u = new URL(location.href);
      if (u.searchParams.has("lang")) { u.searchParams.set("lang", lang); history.replaceState(history.state, "", u.pathname + u.search + u.hash); }
    } catch (e) { /* ignore */ }
    if (lang === LANG) return;
    closeShare();
    LANG = lang; L = I18N[lang];
    applyLangChrome();
    mailLangChanged();
    applyFlags();
    if (LAST_UPD !== undefined) renderDataNote();
    // same data, new language: settle any count-up still running and draw the final numbers without re-animating from 0
    document.querySelectorAll("[data-count]").forEach(stopCount);
    countStill = true;
    try {
      renderStats();
      if (!POSTS.length) { const ld = $(".loading"); if (ld) ld.textContent = L.loading; return; }
      render();
    } finally { countStill = false; }
  }
  function moveLangInd() {
    const bar = $("#langToggle"); if (!bar) return;
    const on = bar.querySelector("button.on"), ind = bar.querySelector(".lang-ind");
    if (!on || !ind) return;
    // measure with rects: offsetLeft is rounded to whole pixels and drifts on fractional layouts (mobile DPR)
    const br = bar.getBoundingClientRect(), orr = on.getBoundingClientRect();
    ind.style.width = `${orr.width}px`;
    ind.style.transform = `translateX(${orr.left - br.left - bar.clientLeft}px)`;
  }
  // ---------- next-update countdown ----------
  // New posts are collected at 00:00, 06:00, 12:00 and 18:00 KST (UTC+9, no DST). Always computed in KST.
  const KST_OFFSET = 9 * 3600e3;
  const UPD_SLOT = 6 * 3600e3;
  let nextUpdTimer = 0;
  function nextUpdateInfo(now = Date.now()) {
    const kst = now + KST_OFFSET;
    const into = ((kst % UPD_SLOT) + UPD_SLOT) % UPD_SLOT;
    const remain = UPD_SLOT - into; // exactly on a slot -> the following slot
    const totalMin = Math.max(1, Math.ceil(remain / 60e3));
    const slot = new Date(kst + remain).getUTCHours(); // shifted clock: UTC fields read as KST
    return { hours: Math.floor(totalMin / 60), mins: totalMin % 60, slot: `${String(slot).padStart(2, "0")}:00` };
  }
  function renderNextUpd() {
    const el = $("#nextUpd"), txt = $("#nextUpdText");
    if (!el || !txt) return;
    const n = nextUpdateInfo();
    txt.innerHTML = L.nextUpd(L.nextUpdIn(n.hours, n.mins));
    el.title = L.nextUpdAt(n.slot);
  }
  function placeNextUpd() {
    const row = $("#nextUpdRow"), top = $(".hero-top"), right = $(".top-right");
    if (!row || !top || !right) return;
    if (window.matchMedia("(min-width: 1150px)").matches) { if (row.parentElement !== top) top.insertBefore(row, right); }
    else if (row.previousElementSibling !== top) top.after(row);
  }
  function scheduleNextUpd() {
    clearTimeout(nextUpdTimer);
    const wait = 60e3 - (Date.now() % 60e3) + 50; // wake just after the next whole minute
    nextUpdTimer = setTimeout(() => { renderNextUpd(); scheduleNextUpd(); }, wait);
  }
  function initNextUpd() {
    if (!$("#nextUpd")) return;
    placeNextUpd();
    renderNextUpd();
    scheduleNextUpd();
    const q = window.matchMedia("(min-width: 1150px)");
    if (q.addEventListener) q.addEventListener("change", placeNextUpd); else if (q.addListener) q.addListener(placeNextUpd);
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { renderNextUpd(); scheduleNextUpd(); } });
  }

  let LAST_UPD;
  function renderDataNote() {
    const el = $("#dataNote"); if (!el) return;
    const ts = LAST_UPD ? fmtTs(LAST_UPD) : "-";
    const full = L.dataNote(POSTS.length, ts);
    const i = full.indexOf(" · ");
    // two parts so mid-width screens can drop "· updated …" (kept in the pill's tooltip)
    el.innerHTML = i < 0 ? esc(full) : `<span class="ln-n">${esc(full.slice(0, i))}</span><span class="ln-u">${esc(full.slice(i))}</span>`;
    const live = el.closest(".live"); if (live) live.title = full;
  }
  const REPO = "https://huggingface.co/datasets/chansung/open-pick-media/resolve/main/";
  const DATA_URL = REPO + FEED.dataPath;
  const KEY = FEED.stateKey; // per feed, so News marks / filters never mix with Builds
  const THEME_ORDER = FEED.themeOrder || ["로컬·오픈소스 추론", "게임·3D·영상 창작", "개발 도구·에이전트", "생활·개인 도구", "트레이딩/홍보성"];
  const SPEEDS = ["5", "10", "15", "20"]; // the shared presets (advance.js); 10 is the default
  const Back = (typeof window !== "undefined" && window.OpenPickBack) || { open() {}, closed() {}, back() { history.back(); }, after(f) { f(); }, seed() { return false; }, depth() { return 0; } }; // back-button stack (backstack.js): every overlay owns one history entry
  const Adv = window.OpenPickAdvance || null; // this view's own auto-advance pace (advance.js, one stored value per view)
  // "5" saved before this date was the old default, not a choice; those settle on the new 10s default
  const SPEED_CUTOFF = Date.parse("2026-12-09T23:40:00Z");
  const mobileQ = window.matchMedia("(max-width: 600px)");
  const reduceQ = window.matchMedia("(prefers-reduced-motion: reduce)");

  // ---------- state ----------
  // status filter: any of these, OR-ed; an empty list is the default view of each screen
  const FKEYS = ["unseen", "liked", "saved", "hidden"];
  const parseFlt = (v) => { const a = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : []; return FKEYS.filter((k) => a.includes(k)); };
  let POSTS = [];
  let BY = {};
  const S = loadState();
  // Each view keeps its own pace (advance.js). Home (/) is the only one tied to the cloud-synced speed: Home's pace is S.speed, and a speed
  // arriving from sync sets Home's pace. Built (/built/) runs the same code but keeps its own pace and leaves S.speed (and so the sync) alone.
  const ADV_HOME = !!Adv && Adv.VIEW === "home";
  if (Adv && !WALL) {
    if (ADV_HOME) {
      if (!Adv.isSet() && S.spdAt) Adv.set(S.speed, { quiet: true });
      else if (Adv.isSet() && String(Adv.get()) !== S.speed) { S.speed = String(Adv.get()); S.spdAt = Date.now(); }
      Adv.on((n) => { S.speed = String(n); S.spdAt = Date.now(); persist(); car.elapsed = 0; renderSettings(); }); // from the chip here or another Home tab
    } else {
      // Built does not seed from S.speed: that value is shared with Home and changes with Home, so it would leak Home's pace into Built
      Adv.on(() => { car.elapsed = 0; renderSettings(); });
    }
  }
  const ui = { mode: "carousel", openId: "", weakOpen: false, settingsOpen: false,
    board: { cls: "all", cat: "*", sort: "bookmarks" },
    cu: { cat: "*", model: "*" } }; // catch-up: selected category (theme name, "topic:<key>" or "*") and open-model family
  const car = { stick: "", keep: "", curId: "", history: [], step: 0, elapsed: 0, paused: false, holding: false, hover: false, exiting: "", lastGone: "", lastTs: 0, swipe: null, hush: false };

  // ---------- taste-based ordering (logic lives in reco.js) ----------
  const Reco = window.OpenPickReco || null;
  const reco = { n: 0, last: "", recent: [], why: {}, now: Date.now(), seed: "" };
  try { reco.seed = sessionStorage.getItem("openpick-x-seed") || ""; if (!reco.seed) { reco.seed = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("openpick-x-seed", reco.seed); } } catch (e) { reco.seed = reco.seed || "s"; }
  const recoOn = () => !!Reco && S.reco !== "off";
  // the carousel follows taste unless the user is browsing one of their own lists (liked / saved / hidden)
  const recoPickOn = () => recoOn() && (!S.flt.length || (S.flt.length === 1 && S.flt[0] === "unseen"));
  const recoSignals = () => (Reco ? Reco.countSignals(POSTS, S) : 0);
  function recoReasonText(r) {
    if (!r) return "";
    const R = L.reco;
    if (r.kind === "tool") return R.tool(r.label, r.src);
    if (r.kind === "author") return R.author(r.label, r.src);
    if (r.kind === "explore") return R.explore(themeName(r.label) || catName(r.label));
    return R.field(r.kind === "theme" ? themeName(r.label) : catName(r.label), r.src);
  }
  const SPARK = '<svg class="rc-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.1 5.7 5.7 2.1-5.7 2.1L12 18.1l-2.1-5.7-5.7-2.1 5.7-2.1z" fill="currentColor"/><path d="M19 15.5l.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z" fill="currentColor" opacity=".75"/></svg>';
  function recoLineHTML(r, small) {
    if (!r || !recoOn()) return "";
    const x = r.kind === "explore";
    return `<div class="rc-line ${x ? "rc-x" : ""} ${small ? "rc-sm" : ""}" ${small ? "" : 'id="rcLine"'}><span class="rc-b">${SPARK}${esc(x ? L.reco.badgeX : L.reco.badge)}</span><span class="rc-t">${esc(recoReasonText(r))}</span></div>`;
  }
  // next card for the carousel: the top of the taste ranking among the cards not seen yet (slot number = cards shown so far)
  function recoTop(fresh) {
    const r = Reco.rank(fresh, S, { seed: reco.seed, offset: reco.n, recent: reco.recent, now: reco.now, profilePosts: POSTS });
    const top = r[0];
    if (top.reason) reco.why[top.p.id] = top.reason; else delete reco.why[top.p.id];
    return top.p.id;
  }
  function recoShown(p) {
    if (reco.last === p.id) return;
    reco.last = p.id; reco.n++; reco.recent.push(p.theme);
    if (reco.recent.length > 24) reco.recent.shift();
  }
  function updateRecoLine() {
    const old = $("#rcLine");
    const p = curPost();
    const html = p ? recoLineHTML(reco.why[p.id]) : "";
    if (!html) { if (old) old.remove(); return; }
    const tpl = document.createElement("template"); tpl.innerHTML = html;
    if (old) old.replaceWith(tpl.content.firstChild);
    else { const m = $("#card .car-meta"); if (m) m.after(tpl.content.firstChild); }
    fitCarouselText();
  }
  function toggleReco() {
    S.reco = S.reco === "off" ? "on" : "off";
    S.recoAt = Date.now();
    persist();
    renderSettings();
    updateRecoLine();
    if (ui.mode === "board") render();
  }

  function loadState() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch (e) { s = {}; }
    for (const k of ["liked", "saved", "hidden", "seen"]) if (!s[k] || typeof s[k] !== "object") s[k] = {};
    s.flt = parseFlt(s.flt);
    s.reco = s.reco === "off" ? "off" : "on"; // taste-based ordering; "on" until the user switches it off
    if (!SPEEDS.includes(s.speed) || (s.speed === "5" && !s.spdAt)) s.speed = "10";
    const now = Date.now();
    const v = s.visit || {};
    if (!v.current) { v.previous = null; }
    else if (now - v.current > 30 * 60 * 1000) { v.previous = v.current; }
    v.current = now;
    s.visit = v;
    return s;
  }
  let saveTimer = 0, syncReady = false; // syncReady: the sync state below is initialised (persist runs once earlier, at startup)
  function persist() {
    clearTimeout(saveTimer);
    if (syncReady) noteLocalChange(); // stamp the change into the sync document right now, so a pull that lands inside the debounce can't revert it
    saveTimer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* quota or private mode */ }
      noteLocalChange();
    }, 150);
  }
  persist();

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const exact = (v) => { const n = Number(v || 0); return (Number.isFinite(n) ? n : 0).toLocaleString("en-US"); };
  // compact counts: < 1000 exact; 1K.. up to one decimal, ".0" trimmed; promotes on rounding (999,950 -> 1M, 999,950,000 -> 1B)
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
  // title with the exact count, only when the compact form differs (hover / long-press reveals it)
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
  const clsLabel = (c) => (c === "open_source" ? L.open : c === "both" ? L.both : L.commercial);
  const isOpen = (p) => p.class === "open_source" || p.class === "both";
  const isComm = (p) => p.class === "commercial" || p.class === "both";
  const byScore = (a, b) => (b.score || 0) - (a.score || 0);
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

  // ---------- look & feel helpers ----------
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
  const RING_C = 2 * Math.PI * 19;
  // one running count-up per element, so a re-render can cancel it instead of leaving two loops writing the same node
  const countRaf = new WeakMap();
  function stopCount(el) { const id = countRaf.get(el); if (id) cancelAnimationFrame(id); countRaf.delete(el); }
  // Round 4: a language switch re-draws already-loaded numbers; they must show their final value at once, never restart from 0
  let countStill = false;
  function countUp(root, still = countStill) {
    root.querySelectorAll("[data-count]").forEach((el) => {
      stopCount(el);
      const to = Number(el.dataset.count) || 0;
      if (fmtCompact(to) !== exact(to)) el.title = exact(to); else el.removeAttribute("title");
      if (still || !motionOK() || to < 10) { el.textContent = num(to); return; }
      const t0 = performance.now(), dur = 1000 + Math.min(600, Math.log10(to) * 120);
      el.textContent = "0";
      const step = (t) => {
        if (!el.isConnected) { countRaf.delete(el); return; }
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        el.textContent = num(Math.round(to * e));
        if (k < 1) countRaf.set(el, requestAnimationFrame(step)); else countRaf.delete(el);
      };
      countRaf.set(el, requestAnimationFrame(step));
    });
  }
  // blurred, colour-matched backdrop behind the current card / article
  let ambFlip = false, ambUrl = null;
  function setAmbient(url, color) {
    document.documentElement.style.setProperty("--amb", color || "#7c5cff");
    if (url === ambUrl) return;
    ambUrl = url;
    const a = $("#ambA"), b = $("#ambB");
    if (!a || !b) return;
    const show = ambFlip ? a : b, hide = ambFlip ? b : a;
    ambFlip = !ambFlip;
    if (url) { show.style.backgroundImage = `url("${String(url).replace(/"/g, "%22")}")`; show.classList.add("on"); } else show.classList.remove("on");
    hide.classList.remove("on");
  }
  // the carousel card fills exactly the rest of the viewport (no dead space, nothing below the fold)
  function fitStage() {
    const st = $("#stage");
    if (!st || ui.mode !== "carousel" || ui.openId) return;
    const top = st.getBoundingClientRect().top + window.scrollY;
    const vh = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    const min = mobileQ.matches ? 520 : 540, max = mobileQ.matches ? 980 : 860;
    // the card ends above the floating dock, so its Like / Save / Skip buttons are never covered.
    // on short screens the minimum gives way: the stage never runs past the dock (fitCarouselText then compacts the text)
    const avail = vh - top - dockReserve() - (mobileQ.matches ? 4 : 8);
    const h = Math.max(Math.min(min, avail), Math.min(max, avail));
    st.style.setProperty("--stage-h", h + "px");
  }
  window.addEventListener("resize", () => { syncDockH(); refitCarousel(); moveTabInd(); moveLangInd(); hideDockTip(true); });
  // ---------- carousel text: only whole lines ----------
  // The card is as tall as the rest of the viewport. When the title, gist and the blocks under them need more
  // room than that, the gist gives up lines first, then the blocks under the metrics (stack, links), and only
  // then the title. Each clamp is a whole number of lines, so the cut line ends with an ellipsis.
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
  const refitCarousel = () => { fitStage(); fitCarouselText(); };

  function moveTabInd() {
    const bar = $("#modebar"), on = bar && bar.querySelector("button.on"), ind = $("#tabInd");
    if (!on || !ind) return;
    if (railOn()) { ind.style.height = on.offsetHeight + "px"; ind.style.transform = `translateY(${on.offsetTop}px)`; return; }
    ind.style.width = on.offsetWidth + "px";
    ind.style.transform = `translateX(${on.offsetLeft}px)`;
  }
  function renderStats() {
    const likes = POSTS.reduce((s, p) => s + ((p.metrics || {}).likes || 0), 0);
    const bms = POSTS.reduce((s, p) => s + ((p.metrics || {}).bookmarks || 0), 0);
    // distinct tools from the curated `tools` field (shared with the By-tool finder); the old free-text stack only
    // counts for a post that has no tools yet
    const tools = FEED.stat4 === "authors" ? new Set(POSTS.map((p) => (p.author_handle || "").toLowerCase()).filter(Boolean)).size // News: distinct source accounts
      : new Set(POSTS.flatMap((p) => (Array.isArray(p.tools) && p.tools.length
      ? p.tools.filter((t) => t && t.key).map((t) => "k:" + t.key)
      : (p.stack || []).map((x) => "s:" + x)))).size;
    $("#stats").innerHTML = L.stats.map((l, i) => [l, [POSTS.length, likes, bms, tools][i]])
      .map(([l, v]) => `<div class="hstat"><b data-count="${v}"${exactTitle(v)}>${num(v)}</b><span>${l}</span></div>`).join("");
    // Round 11: News header totals are read as facts; draw the loaded numbers at once instead of a 0 -> N count-up
    // whose ease-out lingers on readable partial totals (242 / 1.8M / 577.4K) before the real 243 / 1.9M / 588.4K.
    countUp($("#stats"), FEED.id === "news" ? true : countStill);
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
  // when the like/bookmark/repost numbers were counted (metrics_as_of; old name metrics_updated_at)
  const asOfOf = (p) => ms(p.metrics_as_of) || ms(p.metrics_updated_at) || 0;
  const asOfText = (p) => (asOfOf(p) ? L.asOfShort(fmtTs(asOfOf(p))) : "");
  const asOfTag = (p, cls) => (asOfOf(p) ? `<span class="${cls || "asof"}" title="${esc(L.reactions)}">${esc(asOfText(p))}</span>` : "");
  const TOPIC_ACC = { open_model: "#5ee0ff", open_source_project: "#b6f35c" };
  const topicList = (p) => (p.topics || []).filter((k) => TOPIC_ACC[k]);
  const hasTopic = (p, k) => (p.topics || []).includes(k);
  // open-model chips link to the Hugging Face page when a verified repo or collection is stored; otherwise a plain name chip
  const modelChip = (m) => m.hf_url
    ? `<a class="lchip ref hf" href="${esc(m.hf_url)}" target="_blank" rel="noopener" title="${esc(m.hf_repo || m.hf_url)}"><b>${esc(m.name)}</b> <span>${esc(m.hf_repo ? m.hf_repo : L.hfCollection)}</span></a>`
    : `<span class="lchip ref static"><b>${esc(m.name)}</b></span>`;
  const projectChip = (r) => r.repo_url
    ? `<a class="lchip ref gh" href="${esc(r.repo_url)}" target="_blank" rel="noopener" title="${esc(r.repo_url)}"><b>${esc(r.name)}</b> <span>${esc(r.repo_url.replace(/^https?:\/\/github\.com\//, ""))}</span></a>`
    : `<span class="lchip ref static"><b>${esc(r.name)}</b></span>`;
  const refChips = (p, linkedOnly, max) => {
    const out = [...(p.open_models || []).filter((m) => !linkedOnly || m.hf_url).map(modelChip), ...(p.open_source_projects || []).filter((r) => !linkedOnly || r.repo_url).map(projectChip)];
    return out.slice(0, max || 99).join("");
  };
  const topicPills = (p) => topicList(p).map((k) => `<span class="pill tpill" style="--tacc:${TOPIC_ACC[k]}">${esc(L.topics[k])}</span>`).join("");
  // Round 14: one chip per destination, x.com host, @handle labels; skip = destinations already shown above on the Built detail page
  const linkChips = (p, max, skip) => {
    let ls = dedupeLinks(p.links || []);
    if (skip && skip.size) ls = ls.filter((l) => !skip.has(canonLink(l.url)));
    ls = ls.slice(0, max || 99);
    return ls.map((l) => { const lab = chipLabel(l); const tip = xChipLabel(l.url, (l.title === "관련 X 글" ? L.relatedX : l.title) || "", L.relatedX) || l.url; return `<a class="lchip" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(tip)}"><b>${esc(chipHost(l))}</b>${lab ? ` <span>${esc(lab)}</span>` : ""}</a>`; }).join("");
  };
  const isGen = (p) => !!p.generated_media || (p.media || []).some((m) => m.type === "generated");
  function thumbImg(p) {
    const v = visual(p);
    if (!v) return "";
    if (v.kind === "image") return `<img loading="lazy" alt="" src="${esc(v.src)}" data-fb="${esc(v.fb)}">`;
    return v.poster ? `<img loading="lazy" alt="" src="${esc(v.poster)}" data-fb="${esc(v.pfb)}">` : "";
  }
  // fall back to the X URL once when the HF copy fails
  document.addEventListener("error", (e) => {
    const el = e.target;
    if (!(el instanceof HTMLImageElement || el instanceof HTMLVideoElement)) return;
    const fb = el.getAttribute("data-fb");
    if (fb && el.getAttribute("src") !== fb) { el.removeAttribute("data-fb"); el.setAttribute("src", fb); }
  }, true);

  // ---------- what the author says (detail view) ----------
  // said_ko / said_en: our own third-person restatement of the post (the original text and the replies are not stored).
  // The block is left out when a row has no restatement, so no empty heading appears.
  function saidOf(p) { return (LANG === "en" ? p.said_en : p.said_ko) || p.said_ko || p.said_en || ""; }
  function saidHTML(p) {
    const t = saidOf(p);
    return t ? `<div class="tr-box"><div class="tr-head"><h3 class="sec-label">${esc(L.saidLabel)}</h3></div><div class="orig">${esc(t)}</div></div>` : "";
  }


  // ---------- load ----------
  // NB-623: a reload (browser refresh, pull-down refresh, update reload) starts the carousel again at #1. Built / News write
  // #p= / #n= only while a detail is open, so on a reload that detail hash is dropped. A fresh open of a shared link is a
  // "navigate" (not a reload) and still opens its item; Back / Forward keep the URL as it was.
  function isReload() {
    try { const n = performance.getEntriesByType && performance.getEntriesByType("navigation")[0]; if (n && n.type) return n.type === "reload"; } catch (e) { /* old API below */ }
    try { return !!(performance.navigation && performance.navigation.type === 1); } catch (e) { return false; }
  }
  function dropHashOnReload(re) {
    if (!location.hash || !re.test(location.hash) || !isReload()) return;
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* ignore */ }
  }
  async function boot() {
    dropHashOnReload(WALL ? /^#[np]=\d+/ : /^#p=\d+/);
    bindStatic();
    // Controls Round 2: horizontal two-finger trackpad swipe flips exactly one carousel card (shared swipe.js)
    if (!WALL && window.OPSwipe && window.OPSwipe.bindWheel) window.OPSwipe.bindWheel({
      blocked: () => ui.mode !== "carousel" || !!ui.openId || guide.open || lb.open || shareUI.open || syncUI.open || ui.settingsOpen || !!(window.OPMake && window.OPMake.isOpen()) || !!document.querySelector("#brandSwMenu:not([hidden])"),
      step: (d) => { if (d > 0) goNext(); else goPrev(); }
    });
    // Controls Round 3, 4 & 5: j/k move, l like, s save, x hide, o / Enter open (carousel) + j/k/l/s/x inside detail + z/u undo
    if (!WALL && window.OPSwipe && window.OPSwipe.bindKeys) window.OPSwipe.bindKeys({
      ctx: () => {
        const free = !gated && !guide.open && !lb.open && !shareUI.open && !syncUI.open && !ui.settingsOpen && !(window.OPMake && window.OPMake.isOpen()) && !document.querySelector("#brandSwMenu:not([hidden])");
        const toastEl = $("#toast");
        return {
          active: free && ui.mode === "carousel" && !!car.curId && !!$("#card") && !ui.openId,
          detail: free && !!ui.openId,
          canUndo: free && !!(toastEl && !toastEl.hidden && toastEl.querySelector("[data-a=undo]")),
        };
      },
      run: (a) => {
        if (a === "undo") { if (huUndo) undoHideAllUnseen(); else undoGone(); return; }
        if (ui.openId) {
          if (a === "next") $("[data-a=d-next]")?.click();
          else if (a === "prev") $("[data-a=d-prev]")?.click();
          else if (a === "like") $("[data-a=d-like]")?.click();
          else if (a === "save") $("[data-a=d-save]")?.click();
          else if (a === "hide") $("[data-a=d-hide]")?.click();
          return;
        }
        if (a === "next") goNext();
        else if (a === "prev") goPrev();
        else if (a === "like") toggleLike();
        else if (a === "save") { if (fActive() || S.saved[car.curId]) markInPlace("save"); else removeCur("save"); }
        else if (a === "hide") { if (fActive() || S.hidden[car.curId]) markInPlace("hide"); else removeCur("hide"); }
        else if (a === "open" && car.curId) openDetail(car.curId);
      }
    });
    applyLangChrome();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { moveTabInd(); moveLangInd(); syncDockH(); fitCarouselText(); });
    try { history.scrollRestoration = "manual"; } catch (e) { /* ignore */ }
    window.scrollTo(0, 0);
    // a preview feed (News) is shown only while its flag is on; otherwise a gate card, and the feed opens as soon as the flag turns on
    if (!feedAllowed()) { showGate(); return; }
    gateWatch();
    await loadFeed();
  }
  const feedAllowed = () => !FEED.flag || (window.OpenPickFeed ? window.OpenPickFeed.allowed(FEED.id, (n) => Flags.on(n)) : Flags.on(FEED.flag));
  let gated = false, gateWatching = false;
  function gateWatch() {
    if (!FEED.flag || gateWatching) return;
    gateWatching = true;
    Flags.subscribe(() => {
      if (gated && feedAllowed()) { gated = false; document.body.classList.remove("feed-gated"); loadFeed(); }
      else if (gated) { const b = $(".feed-gate .fg-on"), G = L.gate || {}, admin = Flags.isAdmin(); if (b && b.dataset.fg !== (admin ? "enable" : "sync")) { b.dataset.fg = admin ? "enable" : "sync"; b.textContent = admin ? G.enable : G.openSync; } }
      else if (!gated && !feedAllowed()) location.reload(); // preview switched off while the feed is open: start over at the gate
    });
  }
  function gateHTML() {
    const G = L.gate || {}, admin = Flags.isAdmin();
    return `<section class="feed-gate glass" role="region" aria-labelledby="fgTitle">
      <p class="fg-eye"><i aria-hidden="true"></i>${esc(G.eyebrow || "PREVIEW")}</p>
      <h2 id="fgTitle">${esc(G.title || "")}</h2>
      <p class="fg-body">${esc(G.body || "")}</p>
      <p class="fg-how">${esc(G.how || "")}</p>
      <div class="fg-acts"><button type="button" class="fg-on" data-fg="${admin ? "enable" : "sync"}">${esc(admin ? G.enable : G.openSync)}</button><a class="fg-back" href="/">${esc(G.back || "")}</a></div>
    </section>`;
  }
  function showGate() {
    gated = true;
    document.body.classList.add("feed-gated");
    $("#view").innerHTML = gateHTML();
    const dn = $("#dataNote"); if (dn) dn.textContent = "Preview";
    $("#stats").innerHTML = "";
    gateWatch();
  }
  // gate buttons: an admin switches preview + the feed flag on right here; everyone else gets the Sync dialog (sign in, preview panel)
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-fg]"); if (!b) return;
    if (b.dataset.fg === "enable" && Flags.isAdmin()) { Flags.setMaster(true); Flags.setFlag(FEED.flag, true); }
    else openSyncModal();
  });
  async function loadFeed() {
    try {
      const r = await fetch(DATA_URL, { cache: "no-cache" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const txt = await r.text();
      POSTS = txt.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));
    } catch (e) {
      $("#view").innerHTML = `<p class="empty glass">${esc(L.loadErr(e.message))}</p>`;
      $("#dataNote").textContent = L.loadFail;
      return;
    }
    POSTS.sort(byScore);
    BY = Object.fromEntries(POSTS.map((p) => [p.id, p]));
    LAST_UPD = Math.max(...POSTS.map((p) => asOfOf(p) || ms(p.last_seen_at) || 0));
    renderDataNote();
    renderStats();
    document.body.classList.add("ready");
    car.curId = pick(pool(), "");
    if (!WALL) { if (Back.seed(/^#p=\d+/)) ui.pushed = true; readHash(); } // a deep link to a detail gets the bare view behind it, so Back returns to the view
    // make.js (따라 만들기, search, browse by tool) reads the app through this
    window.OPApp = { get posts() { return POSTS; }, get by() { return BY; }, get S() { return S; }, get lang() { return LANG; },
      fMatch: (p) => fMatch(p), fActive: () => fActive(), visual, openDetail, rerender: () => render() };
    ahStart();
    if (WALL) WALL.mount({ posts: () => POSTS, lang: () => LANG, S, persist, toast, visual, hf, kst, share: (id) => openShare(id), // NB-602: News uses /'s share sheet
      blocked: () => guide.open || syncUI.open || shareUI.open || lb.open });
    render();
    requestAnimationFrame(() => { syncDockH(); requestAnimationFrame(syncDockH); }); // re-place the desktop rail against the rendered feed (not the gate card it replaced)
    if (window.OPMake) window.OPMake.init();
    if (!WALL) requestAnimationFrame(tick);
    if (!guideSeen() && !ui.openId) setTimeout(() => { if (!guideSeen()) openGuide(true); }, 1100);
  }

  function bindStatic() {
    bindDock();
    document.addEventListener("click", (e) => { if (ui.settingsOpen && !e.composedPath().some((n) => n.id === "settings")) { ui.settingsOpen = false; Back.closed("settings"); renderSettings(); } });
    window.addEventListener("hashchange", () => { if (WALL) { if (!gated && POSTS.length) WALL.onHash(); return; } const prev = ui.openId; readHash(); if (!ui.openId) ui.pushed = false; if (prev !== ui.openId) { render(); fadeDetailOut(); } });
    $("#langToggle")?.addEventListener("click", (e) => { const b = e.target.closest("button[data-lang]"); if (b) setLang(b.dataset.lang); });
    document.addEventListener("keydown", onKey);
    $("#guideBtn")?.addEventListener("click", () => openGuide(false));
    document.addEventListener("visibilitychange", () => { car.lastTs = 0; });
    if (WALL) return; // the wall binds its own #view handlers
    $("#view").addEventListener("click", onClick);
    $("#view").addEventListener("change", onChange);
    $("#view").addEventListener("pointerdown", onDown);
    $("#view").addEventListener("pointerup", onUp);
    $("#view").addEventListener("pointercancel", onCancel);
    $("#view").addEventListener("pointerleave", onCancel);
    $("#view").addEventListener("touchstart", onTouchStart, { passive: true });
    $("#view").addEventListener("touchmove", onTouchMove, { passive: false });
    $("#view").addEventListener("touchend", onTouchEnd);
    $("#view").addEventListener("touchcancel", onTouchCancel);
    // the click that ends a horizontal swipe never triggers a card action (like, save, share, ...)
    $("#view").addEventListener("click", (e) => { if (tsw.swiped && e.target.closest && e.target.closest(".car-card")) { e.preventDefault(); e.stopPropagation(); } }, true);
    $("#view").addEventListener("contextmenu", (e) => { if (e.target.closest(".car-card")) e.preventDefault(); });
    // mouse hover pauses auto-advance on the carousel card (same as News / All); coarse pointers skip this so a tap never sticks the timer
    var canHover = true; try { canHover = !matchMedia("(pointer: coarse)").matches; } catch (e) { /* ignore */ }
    if (canHover) {
      $("#view").addEventListener("mouseover", (e) => { if (e.target.closest && e.target.closest("#card, .car-card")) car.hover = true; });
      $("#view").addEventListener("mouseout", (e) => { if (car.hover && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest("#card, .car-card"))) car.hover = false; });
    }
  }

  function readHash() {
    const m = location.hash.match(/^#p=(\d+)/);
    ui.openId = m && BY[m[1]] ? m[1] : "";
    // #liked is kept as a link: it means "liked only" in the board, where the posts read as a list
    if (location.hash === "#liked") {
      history.replaceState(null, "", location.pathname + location.search);
      ui.openId = ""; ui.mode = "board";
      S.flt = ["liked"]; S.fltAt = Date.now(); car.stick = ""; persist();
    }
  }
  function openDetail(id) {
    car.holding = false;
    if (!BY[id]) return;
    ui.openId = id;
    if (location.hash !== "#p=" + id) {
      ui.pushed = true;
      try { history.pushState({ opDetail: id }, "", location.pathname + location.search + "#p=" + id); }
      catch (e) { location.hash = "p=" + id; }
    }
    render();
  }
  // Controls Round 4: close the detail view synchronously so a single Escape / Back always closes it immediately
  // even if history.back() is delayed or no-ops; Back.after cleans up any leftover #p= hash.
  function closeDetail(fromHash) {
    if (!ui.openId) return;
    ui.openId = "";
    const pushed = ui.pushed;
    ui.pushed = false;
    if (!fromHash && /^#p=/.test(location.hash)) {
      if (pushed) {
        Back.back();
        Back.after(() => { if (!ui.openId && /^#p=/.test(location.hash)) { try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ } } });
      } else {
        history.replaceState(null, "", location.pathname + location.search);
      }
    }
    render();
    fadeDetailOut();
  }

  // ---------- render ----------
  // catch-up / board: posts that stopped matching the active filter stay one render longer, fading out, then drop
  let fadingOut = new Set();
  const fadeCls = (p) => (fadingOut.has(p.id) ? "flt-out" : "");
  function dropFaded() {
    if (!fadingOut.size) return;
    fadingOut = new Set();
    if ((ui.mode === "catchup" || ui.mode === "board") && !ui.openId) render();
  }
  // a mark inside the detail view: the post leaves the list behind it with a fade once the detail closes
  const detailOut = new Set();
  function noteDetailOut(id) {
    const p = BY[id];
    if (p && (fActive() ? !fMatch(p) : listHidesByDefault() && !!S.hidden[p.id])) detailOut.add(id); else detailOut.delete(id);
  }
  function fadeDetailOut() {
    if (!detailOut.size || ui.openId) return;
    const listMode = ui.mode === "catchup" || ui.mode === "board";
    for (const id of detailOut) {
      const p = BY[id];
      if (listMode && p && (fActive() ? !fMatch(p) : !!S.hidden[p.id]) && motionOK()) fadingOut.add(id);
    }
    detailOut.clear();
    if (fadingOut.size) { render(); setTimeout(dropFaded, 340); }
  }
  function render() {
    if (gated) { $("#view").innerHTML = gateHTML(); return; } // News preview gate: language changes re-draw the card, nothing else
    if (WALL) return WALL.render(); // News heatmap wall
    document.body.classList.remove("mode-carousel", "mode-catchup", "mode-board", "mode-community", "is-detail");
    document.body.classList.add("mode-" + ui.mode);
    if (ui.openId) document.body.classList.add("is-detail");
    if (window.OPMake) window.OPMake.onRender();
    document.querySelectorAll("#modebar button").forEach((b) => { const on = b.dataset.mode === ui.mode; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); });
    moveTabInd();
    updateChips();
    syncDockH();
    if (ui.openId) return renderDetail();
    if (ui.mode !== "carousel") setAmbient("");
    let out;
    if (ui.mode === "carousel") out = renderCarousel();
    else if (ui.mode === "catchup") out = renderCatchup();
    else if (ui.mode === "community") out = renderCommunity();
    else out = renderBoard();
    syncHidNote();
    if (ui.mode === "board" || ui.mode === "catchup") scanVideoThumbs();
    return out;
  }
  // Round 7: while the Hidden filter is on, a compact note above the view explains the 24h auto-hide of unseen posts
  function syncHidNote() {
    const view = $("#view"); if (!view) return;
    const on = !gated && S.flt.includes("hidden");
    let el = document.getElementById("hidNote");
    if (!on) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement("p"); el.id = "hidNote"; el.className = "hid-note"; el.setAttribute("role", "note"); }
    if (el.textContent !== L.hidNote) el.textContent = L.hidNote;
    if (view.firstElementChild !== el) view.insertBefore(el, view.firstChild);
    if (ui.mode === "carousel" && !ui.openId) refitCarousel();
  }

  // ===== carousel =====
  // carousel order: strong posts by score first, weak or promo-suspect ones at the end
  const pool = () => POSTS.filter((p) => (fActive() ? fMatch(p) : !S.saved[p.id] && !S.hidden[p.id])).sort((a, b) => byNewest(a, b));
  // NB-623: newest post first; posts with the same time fall back to the score
  function byNewest(a, b) { return (ms(b.posted_at) - ms(a.posted_at)) || byScore(a, b); }
  // NB-623: the carousel walks its newest-first order in sequence. It starts at #1 on every load / refresh (seen posts are no
  // longer skipped and taste-based picking no longer reorders it). fromId "" = start; otherwise the item after fromId, wrapping.
  function pick(list, fromId) {
    if (!list.length) return "";
    if (!fromId) return list[0].id;
    const i = list.findIndex((p) => p.id === fromId);
    if (i >= 0) return list[(i + 1) % list.length].id;
    // fromId left the pool (saved / hidden): the next item after it in the full newest-first order
    const full = POSTS.slice().sort(byNewest), j = full.findIndex((p) => p.id === fromId);
    if (j >= 0) for (let k = 1; k <= full.length; k++) { const c = full[(j + k) % full.length]; if (list.some((p) => p.id === c.id)) return c.id; }
    return list[0].id;
  }
  // ---- status filter (shared by carousel, catch-up and board) ----
  const fActive = () => S.flt.length > 0;
  // a hidden post shows only when Hidden is on; the other statuses match when any selected one applies
  function fMatch(p, sel) {
    sel = sel || S.flt;
    if (S.hidden[p.id]) return sel.includes("hidden");
    // "unseen" = no reaction yet: not liked, not saved, not hidden (hidden posts were handled above)
    return (sel.includes("unseen") && !S.liked[p.id] && !S.saved[p.id]) || (sel.includes("liked") && !!S.liked[p.id]) || (sel.includes("saved") && !!S.saved[p.id]);
  }
  // the post the open detail belongs to always stays in the list, so prev/next don't vanish when its mark changes there
  const fShow = (p) => fMatch(p) || p.id === ui.openId || fadingOut.has(p.id);
  // with no status filter, lists leave hidden posts out, except the open detail and a row that is fading out
  const fDefaultShow = (p) => !S.hidden[p.id] || p.id === ui.openId || fadingOut.has(p.id);
  // in the list modes a hidden post is never listed without the Hidden filter, so a hide there fades the row out
  const listHidesByDefault = () => !fActive() && (ui.mode === "catchup" || ui.mode === "board");
  function fCounts() {
    const c = { unseen: 0, liked: 0, saved: 0, hidden: 0 };
    for (const p of POSTS) {
      if (S.hidden[p.id]) { c.hidden++; continue; }
      if (!S.liked[p.id] && !S.saved[p.id]) c.unseen++;
      if (S.liked[p.id]) c.liked++;
      if (S.saved[p.id]) c.saved++;
    }
    return c;
  }
  const fKeeps = (k) => S.flt.includes(k);
  function setFilter(sel, fromUrl) {
    S.flt = parseFlt(sel);
    S.fltAt = Date.now();
    persist();
    car.stick = "";
    if (ui.openId) return;
    if (ui.mode === "carousel") {
      if (!curPost()) car.curId = pick(pool(), "");
      car.history = [];
    }
    render();
  }
  function toggleFilter(k) {
    setFilter(S.flt.includes(k) ? S.flt.filter((x) => x !== k) : [...S.flt, k]);
  }
  // Round 12: the Unseen view (default, or the Unseen filter alone) ran out while hidden posts exist: offer a one-tap jump to Hidden
  function hiddenJumpHTML() {
    const unseenView = !fActive() || (S.flt.length === 1 && S.flt[0] === "unseen");
    const n = unseenView ? fCounts().hidden : 0;
    return n ? `<button type="button" class="fe-go" data-a="flt-hidden">${esc(L.viewHidden(n))}</button>` : "";
  }
  function filterEmptyHTML() {
    const jump = hiddenJumpHTML();
    return `<div class="flt-empty glass"><div class="es-ico">${ICON.check}</div><h3>${esc(L.fltEmptyH)}</h3><p>${esc(railOn() ? L.fltEmptyPRail : L.fltEmptyP)}</p><div class="fe-btns">${jump}<button class="ghost-btn${jump ? " fe-alt" : ""}" data-a="flt-reset">${esc(L.fltReset)}</button></div></div>`;
  }
  function doneEmptyHTML() {
    return `<div class="empty-state glass"><div class="es-ico">${ICON.check}</div><h3>${esc(L.doneH)}</h3><p>${esc(L.doneP)}</p>${hiddenJumpHTML()}</div>`;
  }
  const curPost = () => {
    const p = car.curId ? BY[car.curId] : null;
    if (!p) return null;
    // with a filter on, the card on screen stays as long as it matches; car.keep holds it only while its slide-away plays
    if (fActive()) return fMatch(p) || car.keep === p.id ? p : null;
    return !S.saved[p.id] && !S.hidden[p.id] ? p : null;
  };
  const limit = () => (Adv ? Adv.ms() : Number(S.speed) * 1000);
  const running = () => !(window.OPMake && window.OPMake.isOpen()) && !guide.open && !lb.open && !syncUI.open && !shareUI.open && ui.mode === "carousel" && !ui.openId && !car.paused && !car.holding && !car.hover && !ui.settingsOpen && !car.exiting && !!curPost() && document.visibilityState === "visible";

  // ---------- floating dock: view tabs + status filters ----------
  const dsvg = (body) => `<svg class="dk-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const DOCK_IC = {
    unseen: dsvg('<path d="M11 3.6l1.9 5.4 5.4 1.9-5.4 1.9L11 18.2l-1.9-5.4L3.7 10.9 9.1 9z"/><path d="M19 15.3l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7z"/>'),
    liked: dsvg('<path d="M12 20.3s-7.3-4.5-9.1-9C1.7 8.2 3.8 4.8 7.2 4.8c1.9 0 3.4 1 4.8 2.8 1.4-1.8 2.9-2.8 4.8-2.8 3.4 0 5.5 3.4 4.3 6.5-1.8 4.5-9.1 9-9.1 9z"/>'),
    saved: dsvg('<path d="M6.8 3.8h10.4a1 1 0 0 1 1 1v15.6l-6.2-4-6.2 4V4.8a1 1 0 0 1 1-1z"/>'),
    hidden: dsvg('<path d="M3.5 3.5l17 17"/><path d="M10.4 6.1A9.6 9.6 0 0 1 12 6c5 0 8.4 4 9.5 6-.5 1-1.4 2.3-2.7 3.5M6.4 7.7C4.5 9 3.1 10.8 2.5 12c1.1 2 4.5 6 9.5 6 1.4 0 2.7-.3 3.8-.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>'),
  };
  function chipsHTML() {
    const c = fCounts();
    const ids = { unseen: "cNew", liked: "cLike", saved: "cSave", hidden: "cHide" };
    const lab = { unseen: L.chipUnseen, liked: L.chipLiked, saved: L.chipSaved, hidden: L.chipHidden };
    const btns = FKEYS.map((k) => { const on = fKeeps(k), tip = L.fltTip[k];
      return `<button type="button" class="dk dk-f f-${k} ${on ? "on" : ""}" data-a="flt" data-k="${k}" aria-pressed="${on}" aria-label="${esc(`${tip} (${c[k]})`)}" data-tip="${esc(tip)}">${DOCK_IC[k]}<span class="dk-l">${esc(lab[k])}</span><b class="dk-n" id="${ids[k]}">${c[k]}</b></button>`; }).join("");
    return btns + huBtnHTML() + (fActive() ? `<button type="button" class="dk-reset" data-a="flt-reset" data-tip="${esc(L.fltReset)}" aria-label="${esc(L.fltReset)}">${ICON.x}</button>` : "");
  }
  // 24h auto-hide: an unseen post (not liked, saved or hidden) that reached open-pick 24h ago or earlier (first_seen_at) gets the usual
  // hidden mark, so it moves to the Hidden filter like a manual hide. A post the user un-hid by hand when it was already older than 24h
  // stays visible (sync-core keptBack reads that unhide from this feed's sync document). Signed in on Built, it waits for the first
  // sync of this visit, so likes / saves made on another device protect their posts first. News marks never sync, so News runs at once.
  const AH_SYNCED = FEED.remoteSync !== false;
  let ahHold = false, ahTimer = 0;
  function autoHideOld() {
    if (ahHold || !Core || !Core.autoHideIds || !POSTS.length) return 0;
    const ids = Core.autoHideIds(POSTS, S, sync.doc, Date.now(), FEED.id);
    if (!ids.length) return 0;
    const now = Date.now();
    ids.forEach((id) => { S.hidden[id] = FEED.id === "news" ? now : true; });
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* quota or private mode */ }
    persist(); // stamps the new hidden marks into the sync document and schedules the upload when signed in
    if (!WALL && car.curId && S.hidden[car.curId] && !(fActive() && S.flt.includes("hidden"))) { car.curId = pick(pool(), ""); car.stick = ""; }
    render();
    return ids.length;
  }
  function ahRelease() { if (!ahHold) return; ahHold = false; autoHideOld(); }
  function ahStart() {
    if (!ahTimer) ahTimer = setInterval(autoHideOld, 60 * 1000); // a page left open still hides posts as they pass 24h
    autoHideOld();
  }

  // "hide all unseen": an extra button at the end of the status pill. "Unseen" = no reaction yet (not liked, saved or hidden), the same bucket as the unseen filter.
  const HU_IC = '<svg class="dk-svg hu-svg" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5h16"/><path d="M6 12h8"/><path d="M7.5 17.5h5"/><path d="M15.5 15.5l5 5M20.5 15.5l-5 5"/></svg>';
  const huUnseen = (p) => !S.hidden[p.id] && !S.liked[p.id] && !S.saved[p.id];
  function huBtnHTML() {
    const n = POSTS.filter(huUnseen).length, tip = L.huBtn + ' (' + n + ')'; // Round 9: the tooltip shows how many unseen posts the sweep would hide
    return '<button type="button" class="dk hu-btn ' + (n ? '' : 'hu-none') + '" data-a="hu" aria-label="' + esc(tip) + '" data-tip="' + esc(tip) + '"' + (n ? ' title="' + esc(tip) + '"' : '') + '>' + HU_IC + '</button>'; // Round 12: no native title at 0, so no stray "(0)" browser tooltip
  }
  let huUndo = null; // ids hidden by the last sweep, so Undo only brings those back
  function hideAllUnseen() {
    const ids = POSTS.filter(huUnseen).map((p) => p.id);
    if (!ids.length) { huUndo = null; toast(L.huNone, false); return; }
    ids.forEach((id) => { S.hidden[id] = true; });
    persist();
    huUndo = ids;
    car.curId = ""; car.history = []; car.stick = "";
    render();
    toast(L.huDone(ids.length), true, 6000);
  }
  function undoHideAllUnseen() {
    if (!huUndo) return;
    huUndo.forEach((id) => { delete S.hidden[id]; });
    huUndo = null;
    persist();
    hideToast();
    car.curId = ""; car.history = []; car.stick = "";
    render();
  }
  // carousel auto-advance speed: a small chip floating over the top right of the card
  function recoSwitchHTML() {
    if (!Reco) return "";
    const n = recoSignals(), on = S.reco !== "off";
    const sub = !on ? L.reco.swOff : n < Reco.MIN_SIGNALS ? L.reco.swWait(n) : L.reco.swOn(n);
    return `<button type="button" class="rc-switch" role="switch" aria-checked="${on}" data-a="reco-toggle"><span class="rc-sl"><b>${SPARK}${esc(L.reco.sw)}</b><small>${esc(sub)}</small></span><span class="rc-sw" aria-hidden="true"><i></i></span></button>`;
  }
  function speedHTML() {
    return `<button type="button" class="speed-btn ${ui.settingsOpen ? "on" : ""}" id="speedBtn" data-a="settings" aria-expanded="${ui.settingsOpen}" aria-label="${esc(L.speedBtn)}" title="${esc(L.speedBtn)}">${ICON.gear}<span>${esc(L.sec(Adv && !ADV_HOME ? String(Adv.get()) : S.speed))}</span></button>` +
      (ui.settingsOpen ? `<div class="settings glass speed-pop"><span class="set-l">${esc(L.speedLabel)}</span>
      <div class="seg">${SPEEDS.map((s) => `<button data-a="speed" data-v="${s}" class="${(Adv && !ADV_HOME ? String(Adv.get()) : S.speed) === s ? "on" : ""}">${esc(L.sec(s))}</button>`).join("")}</div>
      <span class="set-help">${esc(L.speedHelp)}</span>${recoSwitchHTML()}</div>` : "");
  }
  function dockReserve() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-h")) || 84; }
  // keeps --dock-h = dock height + its bottom offset, so content, the card and toasts clear the floating dock
  const railQ = window.matchMedia("(min-width: 1180px) and (not (any-pointer: coarse))");
  const railOn = () => railQ.matches;
  function syncDockH() {
    const d = $("#dock"), inn = d && d.querySelector(".dock-in");
    if (!inn) return;
    if (railOn()) { document.documentElement.style.setProperty("--dock-h", "0px"); syncRail(); return; }
    const bottom = parseFloat(getComputedStyle(d).bottom) || 0;
    document.documentElement.style.setProperty("--dock-h", Math.ceil(inn.getBoundingClientRect().height + bottom + 12) + "px");
  }
  // desktop rail: put it just left of the content column (small gap), top-aligned with the content and pinned while scrolling.
  // when the free side margin is too small for the rail, the content shifts right by exactly what is missing, so the column stays centered on wide screens
  const RAIL_GAP = 20, RAIL_EDGE = 12, RAIL_TOP = 24;
  let railShift = 0;
  function setShift(px) {
    railShift = px;
    for (const sel of [".hero", "main", ".site-foot"]) { const el = $(sel); if (el) { if (px > 0) el.style.marginLeft = px + "px"; else el.style.marginLeft = ""; } }
  }
  function syncRail() {
    const dock = $("#dock"), inn = dock && dock.querySelector(".dock-in");
    if (!inn) return;
    const root = document.documentElement;
    if (!railOn() || ui.openId) { // the detail view hides the rail, so the content goes back to its normal centered place
      if (railShift) setShift(0);
      root.style.removeProperty("--rail-left"); root.style.removeProperty("--rail-top");
      return;
    }
    const kids = [...$("#view").children].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; });
    const stage = document.querySelector("#view .car-stage");
    const content = stage || kids[0] || $("#view");
    const cr = content.getBoundingClientRect();
    // left edge: the leftmost of the view's blocks (they share the column), so the rail never overlaps a wider block
    let left0 = cr.left;
    for (const e of kids) left0 = Math.min(left0, e.getBoundingClientRect().left);
    if (!cr.width) return;
    const naturalLeft = left0 + window.scrollX - railShift;
    const railW = Math.ceil(inn.getBoundingClientRect().width);
    const shift = Math.ceil(Math.max(0, RAIL_EDGE + railW + RAIL_GAP - naturalLeft));
    if (shift !== railShift) setShift(shift);
    const left = Math.max(RAIL_EDGE, naturalLeft + shift - RAIL_GAP - railW);
    root.style.setProperty("--rail-left", Math.round(left) + "px");
    // top: level with the content column's top, never above RAIL_TOP, never below what fits the rail on screen
    const colTop = cr.top + window.scrollY;
    const railH = inn.getBoundingClientRect().height;
    let top = Math.max(RAIL_TOP, colTop - window.scrollY);
    top = Math.min(top, Math.max(RAIL_TOP, window.innerHeight - railH - 16));
    root.style.setProperty("--rail-top", Math.round(top) + "px");
  }
  const dockTip = { hideTimer: 0, showTimer: 0, pressTimer: 0, pressed: false, swallowUntil: 0, sx: 0, sy: 0 };
  function showDockTip(btn) {
    const el = $("#dockTip"), text = btn && btn.getAttribute("data-tip");
    if (!el || !text) return;
    if (btn.classList.contains("hu-none")) return; // Round 12: "Hide all unseen (0)" never floats over the empty card
    clearTimeout(dockTip.hideTimer); clearTimeout(dockTip.showTimer);
    el.textContent = text; el.hidden = false; el.classList.remove("on");
    const r = btn.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight;
    const w = el.offsetWidth, cx = r.left + r.width / 2;
    if (railOn()) {
      const h = el.offsetHeight, cy = r.top + r.height / 2;
      el.classList.add("side");
      el.style.left = Math.round(r.right + 12) + "px";
      el.style.bottom = "auto";
      el.style.top = Math.round(Math.max(8, Math.min(vh - h - 8, cy - h / 2))) + "px";
      el.style.setProperty("--ay", Math.round(cy - parseFloat(el.style.top)) + "px");
      requestAnimationFrame(() => el.classList.add("on"));
      return;
    }
    el.classList.remove("side");
    el.style.top = "";
    const left = Math.max(8, Math.min(vw - w - 8, cx - w / 2));
    el.style.left = left + "px";
    el.style.bottom = Math.round(vh - r.top + 10) + "px";
    el.style.setProperty("--ax", Math.max(14, Math.min(w - 14, cx - left)) + "px");
    requestAnimationFrame(() => el.classList.add("on"));
  }
  function hideDockTip(now) {
    const el = $("#dockTip");
    clearTimeout(dockTip.hideTimer); clearTimeout(dockTip.showTimer); clearTimeout(dockTip.pressTimer);
    if (!el || el.hidden) return;
    el.classList.remove("on");
    if (now) el.hidden = true; else dockTip.hideTimer = setTimeout(() => { el.hidden = true; }, 160);
  }
  function gotoMode(m) {
    if (m === "community" && !FEED.community) m = "carousel";
    ui.mode = m;
    if (ui.openId) { history.replaceState(null, "", location.pathname + location.search); ui.openId = ""; }
    render();
  }
  function bindDock() {
    const dock = $("#dock");
    if (!dock) return;
    dock.addEventListener("click", (e) => {
      if (performance.now() < dockTip.swallowUntil) { e.preventDefault(); e.stopPropagation(); return; } // the click that ends a long press does nothing
      hideDockTip(true);
      const tab = e.target.closest("button[data-mode]");
      if (tab) { gotoMode(tab.dataset.mode); return; }
      if (e.target.closest("[data-a]")) onClick(e);
    });
    // touch: press and hold about 450ms shows what the button does, without toggling it
    dock.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-tip]");
      if (!b || e.pointerType === "mouse") return;
      dockTip.sx = e.clientX; dockTip.sy = e.clientY; dockTip.pressed = false;
      clearTimeout(dockTip.pressTimer);
      dockTip.pressTimer = setTimeout(() => {
        dockTip.pressed = true; dockTip.swallowUntil = performance.now() + 60000;
        showDockTip(b);
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (err) { /* ignore */ }
      }, 450);
    });
    dock.addEventListener("pointermove", (e) => {
      if (dockTip.pressTimer && !dockTip.pressed && Math.hypot(e.clientX - dockTip.sx, e.clientY - dockTip.sy) > 10) clearTimeout(dockTip.pressTimer);
    });
    const endPress = () => {
      clearTimeout(dockTip.pressTimer);
      if (dockTip.pressed) {
        dockTip.pressed = false;
        dockTip.swallowUntil = performance.now() + 500;
        clearTimeout(dockTip.hideTimer); dockTip.hideTimer = setTimeout(() => hideDockTip(), 2400);
      }
    };
    dock.addEventListener("pointerup", endPress);
    dock.addEventListener("pointercancel", endPress);
    dock.addEventListener("contextmenu", (e) => e.preventDefault());
    // mouse: hover; keyboard: focus
    dock.addEventListener("pointerover", (e) => {
      if (e.pointerType !== "mouse") return;
      const b = e.target.closest("[data-tip]");
      if (!b) return;
      clearTimeout(dockTip.showTimer); dockTip.showTimer = setTimeout(() => showDockTip(b), 320);
    });
    dock.addEventListener("pointerout", (e) => {
      if (e.pointerType !== "mouse") return;
      const b = e.target.closest("[data-tip]");
      if (b && !b.contains(e.relatedTarget)) hideDockTip();
    });
    dock.addEventListener("focusin", (e) => { const b = e.target.closest("[data-tip]"); if (b && b.matches(":focus-visible")) showDockTip(b); });
    dock.addEventListener("focusout", () => hideDockTip());
    document.addEventListener("pointerdown", (e) => { if (!e.target.closest("#dock")) hideDockTip(true); }, true);
    window.addEventListener("scroll", () => { hideDockTip(true); syncRail(); }, { passive: true });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hideDockTip(true); });
  }
  function renderCarousel() {
    const v = $("#view");
    v.innerHTML = `<div class="car-stage" id="stage"></div>`;
    renderCard("rise");
    refitCarousel();
  }
  function renderSettings() {
    const el = $("#settings");
    if (!el) return;
    el.innerHTML = speedHTML();
  }
  function updateChips(bump) {
    const c = $("#chips");
    if (!c) return;
    c.innerHTML = chipsHTML();
    // Round 12: the chips re-render replaces the clicked "Hide all unseen" button; drop focus and any tooltip it left behind once it is hu-none
    const hu0 = c.querySelector(".hu-btn.hu-none");
    if (hu0) { if (document.activeElement === hu0) hu0.blur(); const tip = $("#dockTip"); if (tip && !tip.hidden && tip.textContent === hu0.getAttribute("data-tip")) hideDockTip(true); }
    if (bump && motionOK()) { const b = $("#" + bump); if (b) b.classList.add("car-bump"); }
  }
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
  function old0(st) { return st.querySelector(":scope > #card"); }
  function renderCard(kind) {
    const st = $("#stage");
    if (!st) return;
    let p = curPost();
    if (!p) { car.curId = pick(pool(), ""); p = curPost(); }
    if (!p && fActive()) {
      setAmbient(""); car.stick = "";
      const oldCard = st.querySelector(":scope > .car-card:not(.car-leaving)");
      if (oldCard && (kind === "next" || kind === "prev")) retireCard(oldCard, kind);
      else if (oldCard) oldCard.remove();
      st.querySelectorAll(":scope > .empty-state").forEach((n) => n.remove());
      st.insertAdjacentHTML("beforeend", filterEmptyHTML());
      updateChips();
      return;
    }
    if (!p) { setAmbient(""); st.innerHTML = doneEmptyHTML(); return; }
    recoShown(p);
    // next / prev: the old card stays on the stage and slides out while the new one slides in beside it (transform only),
    // so the stage is never empty between two cards. Anything else replaces the card in place.
    const slide = (kind === "next" || kind === "prev") && !!old0(st);
    const old = st.querySelector(":scope > #card");
    if (slide && old) retireCard(old, kind);
    else st.querySelectorAll(":scope > .car-card, :scope > .empty-state").forEach((n) => n.remove());
    const tpl = document.createElement("template");
    tpl.innerHTML = cardHTML(p, slide && old ? "" : kind);
    const fresh = tpl.content.firstElementChild;
    if (slide && old) fresh.classList.add(kind === "prev" ? "car-rise-in" : "car-cover-in");
    if (slide && old) { st.classList.add("car-anim"); clearTimeout(car.animT); car.animT = setTimeout(() => { if (!st.querySelector(":scope > .car-leaving")) st.classList.remove("car-anim"); }, SLIDE_MS + 320); }
    st.appendChild(fresh);
    renderSettings();
    car.stick = p.id;
    car.elapsed = 0;
    if (!S.seen[p.id]) { S.seen[p.id] = true; persist(); }
    const v = visual(p);
    setAmbient(v ? (v.kind === "image" ? v.src : v.poster) : "", acc(p));
    if (!(slide && old)) countUp(fresh); // no 0 → N count-up while the card slides in
    const vid = fresh.querySelector("video");
    if (vid) { const pr = vid.play(); if (pr && pr.catch) pr.catch(() => {}); }
    fitCarouselText();
    warmNextMedia();
  }
  // the card that is leaving: strip its ids (the new card owns #card, #prog, #settings ...), make it inert and slide it out
  const SLIDE_MS = 440;
  function retireCard(old, kind) {
    // a card still sliding out from an earlier, faster change goes at once
    dropStaleCards(old.parentElement, old);
    old.removeAttribute("id");
    old.querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
    // a card that already played its save / hide exit stays as it ended (invisible); it is not slid out again
    const exited = old.classList.contains("car-exit-save") || old.classList.contains("car-exit-hide");
    // where the card is right now (it may still be sliding in from a quick second tap): continue from there, no snap
    const from = getComputedStyle(old).transform;
    const fromOp = getComputedStyle(old).opacity;
    old.classList.remove("car-in-next", "car-in-prev", "car-in-rise", "car-slide-in-next", "car-slide-in-prev", "car-cover-in", "car-rise-in");
    old.getAnimations().forEach((a) => { try { a.cancel(); } catch (e) { /* ignore */ } });
    old.classList.add("car-leaving");
    old.classList.toggle("car-leave-prev", kind === "prev");
    if (!exited) {
      const cs = getComputedStyle(old);
      let start = { transform: "none", opacity: 1 };
      if (from && from !== "none") start.transform = from;
      const op = parseFloat(fromOp); if (isFinite(op)) start.opacity = op;
      // continue from where the card is (it may still be moving in from a quick second press), no snap
      let moved = 0;
      try { const m = new DOMMatrixReadOnly(start.transform === "none" ? undefined : start.transform); moved = Math.abs(m.m42) / Math.max(1, old.offsetHeight); } catch (e) { moved = 0; }
      const dur = Math.round(SLIDE_MS * Math.max(0.35, 1 - moved));
      const ease = "cubic-bezier(.25, .9, .3, 1)";
      if (!motionOK()) old.animate([{ opacity: start.opacity }, { opacity: 0 }], { duration: 300, easing: "ease", fill: "forwards" });
      else if (kind === "prev") old.animate([start, { transform: "translate3d(0, -100%, 0)", opacity: 0 }], { duration: dur, easing: ease, fill: "forwards" });
      else old.animate([start, { transform: "translate3d(0, 14%, 0) scale(.94)", opacity: 0 }], { duration: dur, easing: ease, fill: "forwards" });
    }
    old.setAttribute("aria-hidden", "true");
    old.inert = true;
    old.querySelectorAll("video").forEach((v) => { try { v.pause(); } catch (e) { /* ignore */ } });
    let gone = false;
    const done = () => { if (gone) return; gone = true; old.remove(); };
    old.addEventListener("animationend", (e) => { if (e.target === old) done(); });
    setTimeout(done, SLIDE_MS + 260);
  }
  function dropStaleCards(st, keep) {
    if (!st) return;
    st.querySelectorAll(":scope > .car-leaving, :scope > .empty-state").forEach((n) => { if (n !== keep) n.remove(); });
  }
  // warm the browser cache with the poster / image of the cards most likely to come next
  const warmed = new Set();
  function warmNextMedia() {
    const list = pool();
    const fresh = list.filter((q) => !S.seen[q.id] && q.id !== car.curId).slice(0, 2);
    for (const q of fresh) {
      const v = visual(q);
      const url = v ? (v.kind === "image" ? v.src : v.poster) : "";
      if (!url || warmed.has(url)) continue;
      warmed.add(url);
      const img = new Image();
      img.decoding = "async";
      img.src = url;
    }
  }
  function goNext() {
    if (car.exiting) return;
    const id = pick(pool(), car.curId);
    if (id && id !== car.curId) {
      car.history = [...car.history.slice(-49), car.curId];
      car.curId = id;
      renderCard("next");
      updateChips();
    } else if (fActive() && !id) { car.curId = ""; car.stick = ""; renderCard("next"); }
    else car.elapsed = 0;
  }
  function goPrev() {
    if (car.exiting) return;
    while (car.history.length) {
      const id = car.history.pop();
      if (BY[id] && (fActive() ? fMatch(BY[id]) : !S.saved[id] && !S.hidden[id])) { car.curId = id; renderCard("prev"); return; }
    }
    car.elapsed = 0;
  }
  function toggleLike() {
    const p = curPost();
    if (!p) return;
    S.liked[p.id] = !S.liked[p.id];
    persist();
    car.elapsed = 0;
    const btn = $("#actLike button");
    btn.classList.toggle("on", !!S.liked[p.id]);
    $("#likeBadge").innerHTML = S.liked[p.id] ? `<span class="pill like car-badge">${ICON.heart}${esc(L.likedTag)}</span>` : "";
    if (S.liked[p.id] && motionOK()) {
      restartAnim(btn, "car-pop");
      const b = document.createElement("span");
      b.className = "car-burst";
      b.innerHTML = "<i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><b>♥</b>";
      $("#actLike").appendChild(b);
      setTimeout(() => b.remove(), 700);
    }
    updateChips(S.liked[p.id] ? "cLike" : "");
    if (fActive() && !fMatch(p)) leaveCur("like");
  }
  // show the current like state on the card, chips and badge without touching the media or the timer
  function refreshLikes() {
    const p = curPost();
    if (!p) return;
    const on = !!S.liked[p.id];
    const btn = $("#actLike button");
    if (btn) btn.classList.toggle("on", on);
    const badge = $("#likeBadge");
    if (badge) badge.innerHTML = on ? `<span class="pill like car-badge">${ICON.heart}${esc(L.likedTag)}</span>` : "";
    const sb = $("#actSave button"), hb = $("#actHide button");
    if (sb) sb.classList.toggle("on", !!S.saved[p.id]);
    if (hb) { hb.classList.toggle("on", !!S.hidden[p.id]); const hs = hb.querySelector("span"); if (hs) hs.textContent = S.hidden[p.id] ? L.unhide : L.nope; }
    updateChips();
  }
  // save and skip toggle their mark; when a filter is on and the card no longer matches it, the card slides away to the next match
  function markInPlace(which) {
    const p = curPost();
    if (!p) return;
    const on = which === "save" ? !S.saved[p.id] : !S.hidden[p.id];
    if (which === "save") { if (on) { S.saved[p.id] = true; delete S.hidden[p.id]; } else delete S.saved[p.id]; }
    else if (on) { S.hidden[p.id] = true; delete S.saved[p.id]; } else delete S.hidden[p.id];
    car.stick = p.id;
    persist();
    refreshLikes();
    toast(on ? (which === "save" ? L.toastSaved : L.toastHidden) : L.unmarked, false);
    if (fActive() && !fMatch(p)) leaveCur(which);
  }
  // the current card stopped matching the active filter: slide it away (normal exit animation) and show the next match, or the empty state
  function leaveCur(which) {
    const p = car.curId ? BY[car.curId] : null;
    if (!p || car.exiting) return;
    car.exiting = which;
    car.keep = p.id;
    car.elapsed = 0;
    const card = $("#card");
    if (!motionOK() || !card) return commitLeave();
    card.classList.remove("car-in-next", "car-in-prev", "car-in-rise");
    card.classList.add(which === "save" ? "car-exit-save" : "car-exit-hide");
    setTimeout(commitLeave, which === "save" ? 300 : 320);
  }
  function commitLeave() {
    const gone = car.curId;
    car.keep = "";
    car.exiting = "";
    car.history = car.history.filter((x) => x !== gone);
    car.curId = pick(pool(), gone);
    renderCard("next");
    updateChips();
  }
  function restartAnim(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function removeCur(which) {
    const p = curPost();
    if (!p || car.exiting) return;
    car.exiting = which;
    car.elapsed = 0;
    const card = $("#card");
    const btn = $(which === "save" ? "#actSave button" : "#actHide button");
    if (motionOK()) restartAnim(btn, "car-pop");
    if (which === "save" && motionOK()) {
      const from = btn.getBoundingClientRect();
      const to = ($("#chipSave") || btn).getBoundingClientRect();
      const chip = document.createElement("span");
      chip.className = "car-chip";
      chip.innerHTML = `${ICON.bookmark}${esc(L.savedTag)}`;
      chip.style.left = from.left + from.width / 2 - 34 + "px";
      chip.style.top = from.top + "px";
      chip.style.setProperty("--cx", to.left + to.width / 2 - (from.left + from.width / 2) + "px");
      chip.style.setProperty("--cy", to.top - from.top + "px");
      document.body.appendChild(chip);
      setTimeout(() => chip.remove(), 700);
    }
    if (!motionOK()) return commitRemove(which);
    card.classList.remove("car-in-next", "car-in-prev", "car-in-rise");
    card.classList.add(which === "save" ? "car-exit-save" : "car-exit-hide");
    setTimeout(() => commitRemove(which), which === "save" ? 300 : 320);
  }
  function commitRemove(which) {
    const gone = car.curId;
    if (which === "save") S.saved[gone] = true; else S.hidden[gone] = true;
    persist();
    car.lastGone = gone;
    car.history = car.history.filter((x) => x !== gone);
    car.exiting = "";
    car.curId = pick(pool(), gone);
    renderCard("next");
    updateChips(which === "save" ? "cSave" : "cHide");
    if (which === "save") toast(L.toastSaved, true); else toast(L.toastHidden, true);
  }
  function undoGone() {
    const id = car.lastGone;
    if (!id) return;
    delete S.saved[id]; delete S.hidden[id];
    persist();
    car.lastGone = "";
    hideToast();
    if (ui.mode === "carousel" && !ui.openId) {
      if (car.curId) car.history.push(car.curId);
      car.curId = id; car.stick = id;
      renderCard("prev");
      updateChips();
    } else render();
  }
  let toastTimer = 0;
  function toast(text, undo, ms) {
    if (!ms) huUndo = null; // any other toast takes over the Undo button
    const t = $("#toast");
    t.innerHTML = `<span class="t-ico">${undo ? ICON.x : ICON.check}</span><span>${esc(text)}</span>${undo ? `<button data-a="undo">${esc(L.undo)}</button>` : ""}`;
    t.hidden = false;
    restartAnim(t, "toast");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undo ? (ms || 4000) : 2400);
  }
  function hideToast() { $("#toast").hidden = true; }
  $("#toast").addEventListener("click", (e) => { if (e.target.closest("[data-a=undo]")) { if (huUndo) undoHideAllUnseen(); else undoGone(); } });

  function tick(ts) {
    if (running()) {
      if (car.lastTs) car.elapsed += Math.min(ts - car.lastTs, 250);
      const k = Math.min(1, car.elapsed / limit());
      const bar = $("#prog");
      if (bar) bar.style.transform = `scaleX(${k})`;
      const ring = $("#ring");
      if (ring) ring.style.strokeDashoffset = String(RING_C * (1 - k));
      if (car.elapsed >= limit()) goNext();
    }
    car.lastTs = ts;
    requestAnimationFrame(tick);
  }

  // ===== catch-up =====
  function catchupData() {
    const prev = S.visit.previous;
    const fresh = prev ? POSTS.filter((p) => ms(p.first_seen_at) > prev) : POSTS.slice();
    let list = fresh.length ? fresh : POSTS.slice();
    // no status filter: hidden posts stay out of Catch up (they come back with the Hidden filter)
    if (fActive()) list = POSTS.filter(fShow); // with a status filter on, pick from all time, not only what is new
    else list = list.filter(fDefaultShow);
    const base = fresh.length ? fresh : POSTS;
    const poolLen = fActive() ? list.length : base.filter((p) => !S.hidden[p.id]).length;
    const freshLen = fresh.filter((p) => !S.hidden[p.id]).length;
    list.sort(byScore);
    const top = list.filter((p) => !p.promo_suspect).slice(0, 3);
    const topIds = new Set(top.map((p) => p.id));
    const weak = list.filter((p) => !topIds.has(p.id) && p.weak_signal);
    const rest = list.filter((p) => !topIds.has(p.id) && !p.weak_signal);
    const themes = [...THEME_ORDER, ...new Set(rest.map((p) => p.theme).filter((t) => !THEME_ORDER.includes(t)))];
    const groups = themes.map((t) => ({ theme: t, items: rest.filter((p) => (p.theme || "기타") === t) })).filter((g) => g.items.length);
    const other = rest.filter((p) => !themes.includes(p.theme || "기타"));
    if (other.length) groups.push({ theme: "기타", items: other });
    // category tabs: each theme that has posts, then the two topic categories
    const inCat = (p, key) => (key === "*" ? true : key.startsWith("topic:") ? hasTopic(p, key.slice(6)) : (p.theme || "기타") === key);
    const catKeys = [...themes, "기타", "topic:open_model", "topic:open_source_project"];
    const cats = catKeys.map((key) => ({ key, n: list.filter((p) => inCat(p, key)).length })).filter((c) => c.n);
    let cat = ui.cu.cat;
    if (cat !== "*" && !cats.some((c) => c.key === cat)) cat = ui.cu.cat = "*";
    let filtered = null, families = [];
    if (cat !== "*") {
      filtered = list.filter((p) => inCat(p, cat)).sort((a, b) => (a.weak_signal - b.weak_signal) || byScore(a, b));
      if (cat === "topic:open_model") {
        const fam = new Map();
        filtered.forEach((p) => new Set((p.open_models || []).map((m) => m.family || m.name)).forEach((f) => fam.set(f, (fam.get(f) || 0) + 1)));
        families = [...fam].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
        if (ui.cu.model !== "*" && !families.some((f) => f.name === ui.cu.model)) ui.cu.model = "*";
        if (ui.cu.model !== "*") filtered = filtered.filter((p) => (p.open_models || []).some((m) => (m.family || m.name) === ui.cu.model));
      }
    }
    return { prev, freshCount: fresh.length, list, top, weak, groups, cats, cat, filtered, families,
      poolLen, freshLen,
      order: (filtered ? filtered : [...top, ...groups.flatMap((g) => g.items), ...weak]).map((p) => p.id) };
  }
  const catLabel = (key) => (key === "*" ? L.cuAll : key.startsWith("topic:") ? L.topics[key.slice(6)] : key === "기타" ? L.other : themeName(key));
  const catAcc = (key) => (key.startsWith("topic:") ? TOPIC_ACC[key.slice(6)] : THEME_ACC[key] || "#8b93ff");
  function catTabsHTML(d) {
    const all = { key: "*", n: d.list.length };
    return `<nav class="cu-tabs glass" id="cuTabs" aria-label="${esc(L.cuNav)}"><div class="cu-scroll">${[all, ...d.cats].map((c) => `<button type="button" class="cu-chip ${d.cat === c.key ? "on" : ""}" data-a="cu-cat" data-v="${esc(c.key)}" style="--cacc:${catAcc(c.key)}" aria-pressed="${d.cat === c.key}"><i class="cu-dot"></i><span>${esc(catLabel(c.key))}</span><em>${c.n}</em></button>`).join("")}</div></nav>`;
  }
  function filteredViewHTML(d) {
    const key = d.cat, topic = key.startsWith("topic:") ? key.slice(6) : "";
    const gist = topic ? L.topicGist[topic] : L.themeGist[key] || "";
    const famBar = d.families.length ? `<div class="cu-fam" role="group" aria-label="${esc(L.cuFamily)}"><button type="button" class="cu-chip mini ${ui.cu.model === "*" ? "on" : ""}" data-a="cu-model" data-v="*" style="--cacc:${TOPIC_ACC.open_model}"><span>${esc(L.cuModelAll)}</span></button>${d.families.map((f) => `<button type="button" class="cu-chip mini ${ui.cu.model === f.name ? "on" : ""}" data-a="cu-model" data-v="${esc(f.name)}" style="--cacc:${TOPIC_ACC.open_model}"><span>${esc(f.name)}</span><em>${f.n}</em></button>`).join("")}</div>` : "";
    // models in view, each linking to its Hugging Face page when verified
    let modelStrip = "";
    if (topic === "open_model") {
      const seen = new Map();
      d.filtered.forEach((p) => (p.open_models || []).forEach((m) => { if ((ui.cu.model === "*" || (m.family || m.name) === ui.cu.model) && !seen.has(m.name)) seen.set(m.name, m); }));
      const ms_ = [...seen.values()].filter((m) => m.hf_url);
      if (ms_.length) modelStrip = `<div class="cu-models"><span class="cu-mt">${esc(L.cuModelsTitle)}</span><div class="lchips wrap">${ms_.map(modelChip).join("")}</div></div>`;
    }
    return `<section class="sec theme cu-view" style="--acc:${catAcc(key)}"><div class="sec-h"><h2><i class="tdot"></i>${esc(catLabel(key))}<span class="count">${d.filtered.length}</span></h2>${gist ? `<p>${esc(gist)}</p>` : ""}</div>
        ${famBar}${modelStrip}
        <div class="rows glass">${d.filtered.map(rowHTML).join("") || `<p class="empty">${esc(L.cuEmpty)}</p>`}</div></section>`;
  }
  function ago(prev) {
    const h = (Date.now() - prev) / 3600000;
    return h < 24 ? L.agoHours(Math.max(1, Math.round(h))) : L.agoDays(Math.round(h / 24));
  }
  function triBtns(p) {
    return `<span class="tri"><button data-a="tri-save" data-id="${p.id}" class="${S.saved[p.id] ? "on" : ""}">${esc(L.triSave)}</button><button data-a="tri-skip" data-id="${p.id}" class="${S.hidden[p.id] ? "on" : ""}">${esc(S.hidden[p.id] ? L.unhide : L.triSkip)}</button></span>`;
  }
  function rowHTML(p) {
    const t = thumbImg(p);
    const v = visual(p);
    return `<div class="row ${S.hidden[p.id] ? "dim" : ""} ${fadeCls(p)}" data-a="open-id" data-id="${p.id}" style="--acc:${acc(p)}">
      <div class="rt ${t ? "" : "text-only"}">${t}${v && v.kind === "video" ? `<span class="rt-play">${ICON.play}</span>` : ""}${isGen(p) ? `<span class="ai-badge mini">AI</span>` : ""}</div>
      <div class="rx"><div class="rg">${esc(title(p))}</div><div class="rs">@${esc(p.author_handle)} · ${esc(kst(p))}</div>
        <div class="rn"><span${exactTitle(p.metrics.likes)}>${ICON.heart}${num(p.metrics.likes)}</span><span${exactTitle(p.metrics.bookmarks)}>${ICON.bookmark}${num(p.metrics.bookmarks)}</span>${asOfTag(p, "asof row-asof")}</div>${topicList(p).length || (p.open_models || []).length || (p.open_source_projects || []).length ? `<div class="rrefs">${topicPills(p)}${refChips(p, false, 6)}</div>` : ""}</div>
      ${triBtns(p)}</div>`;
  }
  // Round 16: Built Board card badge = the same canonical group label as the "분류" dropdown (KO/EN), so filtering by a
  // group shows cards whose badge reads exactly like that group. News board cards and the catch-up top 3 keep the theme badge.
  function boardCardBadge(p, ranked) {
    if (FEED.id !== "news" && !ranked) return catGroupLabel(catGroupId(p), LANG) || themeName(p.theme) || clsLabel(p.class);
    return themeName(p.theme) || clsLabel(p.class);
  }
  // Round 17: video length shown on the board play badge ("1:12"), so a dark opening frame still reads as a video
  function durLabel(sec) {
    const s = Math.round(Number(sec) || 0);
    if (!(s > 0)) return "";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
  }
  function cardSmall(p, rank) {
    const v = visual(p);
    const t = thumbImg(p);
    const md = (p.media || [])[0] || {};
    let ar = md.width && md.height ? md.width / md.height : 1.6;
    ar = Math.max(0.8, Math.min(1.9, ar));
    const isVid = !!(v && v.kind === "video" && t);
    const dur = isVid ? durLabel(md.duration_s) : "";
    // Round 17: video thumbs carry the clip URL so a near-black poster can be replaced by a brighter later frame
    const vattr = isVid && v.src ? ` data-vsrc="${esc(v.src)}" data-pid="${esc(p.id)}"` : "";
    return `<article class="bcard ${S.hidden[p.id] ? "dim" : ""} ${fadeCls(p)}" data-a="open-id" data-id="${p.id}" style="--acc:${acc(p)}">
      <div class="bthumb ${t ? "" : "text-only"}${isVid ? " is-video" : ""}" style="aspect-ratio:${ar.toFixed(3)}"${vattr}${t ? ` data-a="zoom" data-id="${p.id}" data-i="0" aria-label="${esc(L.lbOpen)}"` : ""}>${t || `<span>${esc(title(p))}</span>`}${isVid ? `<span class="bplay" aria-hidden="true">${ICON.play}${dur ? `<b>${esc(dur)}</b>` : ""}</span>` : ""}
        <div class="media-tags"><span class="tag-theme">${esc(boardCardBadge(p, rank))}</span>${v && v.kind === "video" ? `<span class="tag-kind">${ICON.play}${esc(L.video)}</span>` : ""}</div>${v && v.gen ? aiBadge() : ""}
        <button class="share-fab" data-a="share" data-id="${p.id}" aria-label="${esc(L.shareLabel)}" title="${esc(L.shareLabel)}">${SHARE_ICON}</button>
        ${rank ? `<span class="rank">${rank}</span>` : ""}</div>
      <div class="bbody">
        <div class="bmeta">@${esc(p.author_handle)} · ${esc(kst(p))}${S.saved[p.id] ? ` · <em class="saved">${esc(L.savedTag)}</em>` : ""}${S.liked[p.id] ? ` · <em class="liked">${esc(L.likedTag)}</em>` : ""}</div>
        ${ui.board.sort === "foryou" && ui.mode === "board" ? recoLineHTML((ui.board.why || {})[p.id], true) : ""}
        <h3 class="g">${esc(title(p))}</h3><p class="gs">${esc(cf(p, "gist"))}</p>
        <div class="bfoot"><span${exactTitle(p.metrics.likes)}>${ICON.heart}<b>${num(p.metrics.likes)}</b></span><span${exactTitle(p.metrics.bookmarks)}>${ICON.bookmark}<b>${num(p.metrics.bookmarks)}</b></span><span${exactTitle(p.metrics.reposts)}>${ICON.repost}<b>${num(p.metrics.reposts)}</b></span><span class="bdetail">${esc(L.detailBtn)}<i aria-hidden="true">›</i></span>${asOfTag(p, "asof")}</div>
      </div>
    </article>`;
  }
  // Round 17: many X video posters are the black opening frame, which on the board looks like a broken image.
  // For video thumbs near the viewport whose poster is near-black, sample a few later frames of the (≈20 s, ~0.6 MB)
  // HF clip on a detached <video> and swap in the brightest one when it is clearly brighter. One clip at a time,
  // results cached per post (including "keep the poster"), skipped on Save-Data / 2G, and any failure keeps the poster.
  const lift = { cache: new Map(), queued: new Set(), q: [], busy: false, io: null };
  const LIFT_DARK = 34, LIFT_TIMES = [1.5, 3, 5, 8];
  function frameLuma(src) {
    const c = frameLuma.c || (frameLuma.c = document.createElement("canvas"));
    c.width = 48; c.height = 27;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(src, 0, 0, 48, 27);
    const d = ctx.getImageData(0, 0, 48, 27).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return sum / (d.length / 4);
  }
  const liftAllowed = () => {
    const c = navigator.connection;
    return !(c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || "")));
  };
  function applyLift(thumb, url) {
    const img = thumb.querySelector("img:not(.bg)") || thumb.querySelector("img");
    if (img && url) { img.removeAttribute("data-fb"); img.src = url; thumb.classList.add("lifted"); }
  }
  function liftPosterLuma(img) {
    return new Promise((resolve) => {
      const probe = new Image();
      probe.crossOrigin = "anonymous";
      probe.onload = () => { try { resolve(frameLuma(probe)); } catch (e) { resolve(null); } };
      probe.onerror = () => resolve(null);
      probe.src = img.currentSrc || img.src;
    });
  }
  function liftFromVideo(src) {
    return new Promise((resolve) => {
      const vid = document.createElement("video");
      let best = null, i = 0, done = false;
      const finish = () => {
        if (done) return; done = true; clearTimeout(timer);
        try { vid.removeAttribute("src"); vid.load(); } catch (e) { /* ignore */ }
        vid.remove();
        resolve(best);
      };
      // a detached <video> can hand the canvas a stale frame after seeking (seen in Chrome: 1.5 s read as the black
      // opening frame), so keep it in the document, invisible and out of the way, while sampling
      vid.setAttribute("aria-hidden", "true"); vid.tabIndex = -1;
      vid.style.cssText = "position:fixed;left:-4px;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;z-index:-1";
      document.body.appendChild(vid);
      const timer = setTimeout(finish, 9000);
      const next = () => {
        if (done) return;
        if (best && best.luma >= 60) return finish();
        if (i >= LIFT_TIMES.length) return finish();
        const t = LIFT_TIMES[i++];
        if (vid.duration && t >= vid.duration - 0.1) return finish();
        vid.currentTime = t;
      };
      vid.muted = true; vid.playsInline = true; vid.preload = "auto"; vid.crossOrigin = "anonymous";
      vid.addEventListener("loadeddata", next, { once: true });
      vid.addEventListener("seeked", () => {
        if (done) return;
        try {
          const luma = frameLuma(vid);
          if (!best || luma > best.luma) {
            const c = document.createElement("canvas");
            const w = vid.videoWidth || 640, h = vid.videoHeight || 360;
            const k = Math.min(1, 640 / w);
            c.width = Math.round(w * k); c.height = Math.round(h * k);
            c.getContext("2d").drawImage(vid, 0, 0, c.width, c.height);
            best = { luma, url: c.toDataURL("image/jpeg", 0.82) };
          }
        } catch (e) { return finish(); }
        next();
      });
      vid.addEventListener("error", finish, { once: true });
      vid.src = src;
    });
  }
  async function liftOne(thumb) {
    const pid = thumb.dataset.pid, src = thumb.dataset.vsrc;
    const img = thumb.querySelector("img:not(.bg)") || thumb.querySelector("img");
    if (!pid || !src || !img) return;
    if (lift.cache.has(pid)) { applyLift(thumb, lift.cache.get(pid)); return; }
    // lazy posters often have not started loading when the thumb first comes near the viewport; wait for them
    for (let tries = 0; !img.naturalWidth && tries < 3; tries++) {
      await new Promise((res) => { img.addEventListener("load", res, { once: true }); img.addEventListener("error", res, { once: true }); setTimeout(res, 5000); });
    }
    if (!img.naturalWidth) {
      // give up on a broken poster, otherwise retry shortly while the thumb is still on the page
      if (!img.complete && thumb.isConnected) setTimeout(() => { if (thumb.isConnected && !lift.cache.has(pid)) { lift.q.push(thumb); liftPump(); } }, 2500);
      return;
    }
    const poster = await liftPosterLuma(img);
    if (poster == null) { lift.cache.set(pid, ""); return; } // unreadable pixels (CORS): keep poster, badge still marks it as video
    if (poster >= LIFT_DARK) { lift.cache.set(pid, ""); return; }
    const best = await liftFromVideo(src);
    const url = best && best.luma >= poster + 14 && best.luma >= 26 ? best.url : "";
    lift.cache.set(pid, url);
    document.querySelectorAll(`.bthumb[data-pid="${CSS.escape(pid)}"]`).forEach((el) => applyLift(el, url));
  }
  function liftPump() {
    if (lift.busy) return;
    const thumb = lift.q.shift();
    if (!thumb) return;
    lift.busy = true;
    Promise.resolve().then(() => (thumb.isConnected ? liftOne(thumb) : null)).catch(() => {}).then(() => { lift.busy = false; liftPump(); });
  }
  function scanVideoThumbs() {
    if (!("IntersectionObserver" in window) || !liftAllowed()) return;
    const thumbs = document.querySelectorAll(".bthumb.is-video[data-vsrc]");
    if (!thumbs.length) return;
    if (!lift.io) lift.io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        lift.io.unobserve(en.target);
        const pid = en.target.dataset.pid;
        if (lift.cache.has(pid)) { applyLift(en.target, lift.cache.get(pid)); continue; }
        lift.q.push(en.target); liftPump();
      }
    }, { rootMargin: "300px 0px" });
    thumbs.forEach((th) => {
      const pid = th.dataset.pid;
      if (lift.cache.has(pid)) { applyLift(th, lift.cache.get(pid)); return; }
      lift.io.observe(th);
    });
  }

  function renderCatchup() {
    const d = catchupData();
    const saved = d.list.filter((p) => S.saved[p.id]).length;
    // hidden posts are not listed by default, so count them over the same posts the list was picked from
    const skipped = (fActive() ? d.list : d.freshCount ? POSTS.filter((p) => ms(p.first_seen_at) > d.prev) : POSTS).filter((p) => S.hidden[p.id]).length;
    const left = Math.max(0, d.list.length - saved - (fActive() ? skipped : 0));
    const head = fActive() ? L.dgFiltered(d.list.length) : !d.prev ? L.dgFirst(d.poolLen) : d.freshCount ? L.dgNew(ago(d.prev), d.freshLen) : L.dgNone(ago(d.prev));
    if (fActive() && !d.list.length) { $("#view").innerHTML = filterEmptyHTML(); return; }
    if (d.filtered) {
      $("#view").innerHTML = catTabsHTML(d) + filteredViewHTML(d);
      centerActiveChip();
      return;
    }
    $("#view").innerHTML = catTabsHTML(d) + `<section class="digest glass">
        <p class="eyebrow">${esc(L.digestEyebrow)}</p>
        <h2 class="dg-title">${head}</h2>
        <p class="dg-sub">${fActive() ? esc(L.dgFilteredSub) + " " : `${d.prev ? esc(L.dgPrevVisit(fmtTs(d.prev))) : ""}${d.prev && !d.freshCount ? esc(L.dgNoNew) : ""}`}${esc(L.dgSorted)}</p>
        <div class="dg-stats"><div><b data-count="${saved}">${saved}</b><span>${esc(L.dgSaved)}</span></div><div><b data-count="${skipped}">${skipped}</b><span>${esc(L.dgSkipped)}</span></div><div><b data-count="${left}">${left}</b><span>${esc(L.dgLeft)}</span></div></div>
      </section>
      <section class="sec"><div class="sec-h"><h2>${esc(L.top3)}</h2><p>${esc(L.top3Sub)}</p></div>
        <div class="top3">${d.top.map((p, i) => cardSmall(p, String(i + 1).padStart(2, "0"))).join("")}</div></section>
      ${d.groups.map((g) => `<section class="sec theme" style="--acc:${THEME_ACC[g.theme] || "#8b93ff"}"><div class="sec-h"><h2><i class="tdot"></i>${esc(themeName(g.theme))}<span class="count">${g.items.length}</span></h2>${L.themeGist[g.theme] ? `<p>${esc(L.themeGist[g.theme])}</p>` : ""}</div><div class="rows glass">${g.items.map(rowHTML).join("")}</div></section>`).join("")}
      ${d.weak.length ? `<section class="sec"><button class="toggle-btn" data-a="weak-toggle">${esc(L.weak(d.weak.length))} ${ui.weakOpen ? "▴" : "▾"}</button>
        ${ui.weakOpen ? `<p class="muted" style="margin:10px 0">${esc(L.weakSub)}</p><div class="rows glass">${d.weak.map(rowHTML).join("")}</div>` : ""}</section>` : ""}`;
    countUp($("#view"));
    centerActiveChip();
  }
  // keep the selected category visible in the horizontally scrolling tab row
  function centerActiveChip() {
    const bar = $("#cuTabs .cu-scroll"), on = bar && bar.querySelector(".cu-chip.on");
    if (on && (on.offsetLeft < bar.scrollLeft || on.offsetLeft + on.offsetWidth > bar.scrollLeft + bar.clientWidth)) bar.scrollLeft = Math.max(0, on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2);
  }
  function pickCategory(key) {
    ui.cu.cat = key; ui.cu.model = "*";
    const keep = $("#cuTabs") ? $("#cuTabs .cu-scroll").scrollLeft : 0;
    render();
    const bar = $("#cuTabs .cu-scroll"); if (bar) bar.scrollLeft = keep;
    centerActiveChip();
    const top = $("#view").getBoundingClientRect().top + window.scrollY - 8;
    if (window.scrollY > top) window.scrollTo({ top, behavior: "auto" });
  }

  // ===== community pick =====
  // Per-post like totals from signed-in users, read through a public aggregate-only RPC (no per-user data exists in the answer).
  const cp = { rows: null, at: 0, loading: false, err: false };
  const CP_TTL = 60000;
  async function cpLoad(force) {
    if (cp.loading) return;
    if (!force && cp.rows && Date.now() - cp.at < CP_TTL) return;
    cp.loading = true;
    const ctl = typeof AbortController === "function" ? new AbortController() : null;
    const to = setTimeout(() => ctl && ctl.abort(), 9000);
    let changed = false;
    try {
      const r = await fetch(SB_URL + "/rest/v1/rpc/community_pick_counts", { method: "POST", headers: { apikey: SB_KEY, "Content-Type": "application/json" }, body: "{}", signal: ctl ? ctl.signal : undefined });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const j = await r.json();
      if (!Array.isArray(j)) throw new Error("shape");
      const rows = j.filter((x) => x && typeof x.post_id === "string" && Number(x.likes) > 0).map((x) => ({ id: x.post_id, likes: Number(x.likes) | 0, saves: Number(x.saves) | 0 }));
      changed = JSON.stringify(rows) !== JSON.stringify(cp.rows) || cp.err;
      cp.rows = rows; cp.err = false; cp.at = Date.now();
    } catch (e) {
      if (!cp.rows) { cp.err = true; changed = true; }
      cp.at = Date.now() - CP_TTL + 8000; // keep showing the last answer, try again soon
    } finally { clearTimeout(to); cp.loading = false; }
    if (changed && ui.mode === "community" && !ui.openId && !syncUI.open && document.visibilityState !== "hidden") render();
  }
  function cpInvalidate() {
    if (!FEED.community) return;
    cp.at = 0;
    if (ui.mode === "community") cpLoad(true);
  }
  // ranked list: community likes first, X likes break ties
  function cpList() {
    return (cp.rows || []).filter((r) => BY[r.id]).map((r) => ({ p: BY[r.id], likes: r.likes, saves: r.saves }))
      .sort((a, b) => (b.likes - a.likes) || (num2(b.p.metrics.likes) - num2(a.p.metrics.likes)) || byScore(a.p, b.p));
  }
  const num2 = (v) => Number(v || 0);
  function cpRowHTML(r, i) {
    const p = r.p, t = thumbImg(p), v = visual(p);
    return `<div class="row cp-row ${i < 3 ? "top" : ""}" data-a="open-id" data-id="${p.id}" style="--acc:${acc(p)}">
      <div class="rt ${t ? "" : "text-only"}">${t}${v && v.kind === "video" ? `<span class="rt-play">${ICON.play}</span>` : ""}<span class="cp-rank r${i + 1}">${i + 1}</span></div>
      <div class="rx"><div class="rg">${esc(title(p))}</div><div class="rs">@${esc(p.author_handle)} · ${esc(kst(p))}</div>
        <div class="rn cp-n"><span class="cp-likes">${ICON.heart}${esc(L.cpLikes(r.likes))}</span>${r.saves ? `<span>${ICON.bookmark}${esc(L.cpSaves(r.saves))}</span>` : ""}<span class="cp-x" title="${esc(L.cpXLikes)}${fmtCompact(p.metrics.likes) !== exact(p.metrics.likes) ? " · " + exact(p.metrics.likes) : ""}">X ${ICON.heart}${num(p.metrics.likes)}</span>${S.liked[p.id] ? `<span class="cp-mine">${esc(L.cpMine)}</span>` : ""}</div></div></div>`;
  }
  function renderCommunity() {
    if (!cp.err) cpLoad(false); // after a failure the retry button asks again, so a down server can't cause a request loop
    const head = `<header class="cp-head"><p class="eyebrow">${esc(L.cpEyebrow)}</p><h2>${esc(L.cpTitle)}</h2><p class="cp-sub">${esc(L.cpSub)}</p></header>`;
    const note = `<p class="cp-note">${esc(L.cpNote)}</p>`;
    let body;
    if (!cp.rows) {
      body = cp.err
        ? `<div class="cp-empty glass"><p>${esc(L.cpErr)}</p><button class="cp-btn" data-a="cp-retry">${esc(L.cpRetry)}</button></div>`
        : `<div class="cp-empty glass"><p class="muted">${esc(L.cpLoading)}</p></div>`;
    } else {
      const list = cpList();
      if (!list.length) {
        body = `<div class="cp-empty glass"><div class="cp-heart" aria-hidden="true">${ICON.heart}</div><h3>${esc(L.cpEmptyT)}</h3><p>${esc(sync.user ? L.cpEmptySigned : L.cpEmptyP)}</p>
          <button class="cp-btn" data-a="${sync.user ? "cp-go" : "cp-signin"}">${esc(sync.user ? L.cpGo : L.cpSignIn)}</button></div>`;
      } else {
        body = `<div class="rows glass cp-rows">${list.slice(0, 50).map(cpRowHTML).join("")}</div>
          ${list.length < 3 ? `<div class="cp-few glass"><p>${esc(L.cpFew)}</p>${sync.user ? "" : `<button class="cp-btn" data-a="cp-signin">${esc(L.cpSignIn)}</button>`}</div>` : ""}`;
      }
    }
    $("#view").innerHTML = `<div class="cp-view">${head}${body}${note}</div>`;
  }

  // ===== board =====
  function boardList() {
    const b = ui.board;
    const cat = FEED.id !== "news" ? boardGroupOf(b.cat) : b.cat;
    const list = POSTS.filter((p) => (fActive() ? fShow(p) : fDefaultShow(p)) && (b.cls === "all" || (b.cls === "commercial" ? isComm(p) : isOpen(p))) && (cat === "*" || (FEED.id !== "news" ? catGroupId(p) === cat : p.category === cat)));
    if (b.sort === "foryou" && recoOn()) {
      const r = Reco.rank(list, S, { seed: reco.seed, now: reco.now, explore: 0, profilePosts: POSTS });
      b.why = Object.fromEntries(r.filter((e) => e.reason).map((e) => [e.p.id, e.reason]));
      return r.map((e) => e.p);
    }
    b.why = {};
    const key = (p) => (b.sort === "likes" ? p.metrics.likes : p.metrics.bookmarks);
    return list.sort((x, y) => (b.sort === "latest" ? (y.posted_at || "").localeCompare(x.posted_at || "") : key(y) - key(x)));
  }
  function renderBoard() {
    const b = ui.board;
    let catOpts;
    if (FEED.id !== "news") {
      // Round 15: canonical groups that have >= 1 post in the current scope (status filter + class), with live counts
      const scope = POSTS.filter((p) => (fActive() ? fShow(p) : fDefaultShow(p)) && (b.cls === "all" || (b.cls === "commercial" ? isComm(p) : isOpen(p))));
      const groups = boardGroups(scope);
      let sel = boardGroupOf(b.cat);
      if (sel !== "*" && !groups.some((g) => g.id === sel)) sel = "*";
      b.cat = sel;
      catOpts = [["*", L.all + " (" + scope.length + ")"], ...groups.map((g) => [g.id, catGroupLabel(g.id, LANG) + " (" + g.n + ")"])];
    } else {
      catOpts = ["*", ...new Set(POSTS.map((p) => p.category).filter(Boolean))].map((c) => [c, c === "*" ? L.all : catName(c)]);
    }
    const shown = boardList();
    const seg = (name, opts, val) => `<div class="seg">${opts.map(([v, l]) => `<button data-a="board" data-k="${name}" data-v="${v}" class="${val === v ? "on" : ""}">${l}</button>`).join("")}</div>`;
    $("#view").innerHTML = `<div class="filters glass">
        ${seg("cls", (() => { const base = POSTS.filter((p) => (fActive() ? fMatch(p) : !S.hidden[p.id])); return [["all", `${esc(L.all)}<span class="cnt">${base.length}</span>`], ["commercial", `${esc(L.commercial)}<span class="cnt">${base.filter(isComm).length}</span>`], ["open", `${esc(L.open)}<span class="cnt">${base.filter(isOpen).length}</span>`]]; })(), b.cls)}
        <label class="sel"><select id="catSel" aria-label="${esc(L.category)}">${catOpts.map(([c, l]) => `<option value="${esc(c)}" ${c === b.cat ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
        ${seg("sort", [["bookmarks", esc(L.sortBookmarks)], ["likes", esc(L.sortLikes)], ["latest", esc(L.sortLatest)], ...(recoOn() ? [["foryou", `${SPARK}${esc(L.reco.sortForYou)}`]] : [])], b.sort === "foryou" && !recoOn() ? "bookmarks" : b.sort)}
        <button class="ghost-btn" data-a="board-reset">${esc(L.reset)}</button></div>
      <p class="muted board-note">${esc(L.boardNote(shown.length, POSTS.filter((p) => S.saved[p.id]).length, POSTS.filter((p) => S.hidden[p.id]).length))}</p>
      <div class="masonry">${shown.map((p) => cardSmall(p)).join("") || (fActive() ? filterEmptyHTML() : (() => { const jump = hiddenJumpHTML(); return jump ? `<div class="flt-empty glass"><p class="empty">${esc(L.boardEmpty)}</p>${jump}</div>` : `<p class="empty">${esc(L.boardEmpty)}</p>`; })())}</div>`;
  }

  // ===== detail =====
  function detailOrder() {
    if (ui.mode === "catchup") return catchupData().order;
    if (ui.mode === "community") return cpList().map((r) => r.p.id);
    if (ui.mode === "board") return boardList().map((p) => p.id);
    // carousel detail: with no status filter, hidden posts are out of the order too (as in the carousel itself)
    return POSTS.filter((p) => (fActive() ? fShow(p) : !S.hidden[p.id] || p.id === ui.openId)).sort(byNewest).map((p) => p.id);
  }
  // Desktop detail: two real columns (flex), so the left one stacks media (sticky) + links + replies without row gaps.
  // The original text goes under the main text on the right, or under the left column when the right would run much longer.
  // Mobile (<=860px) is one column in DOM order: media, main, links, original, replies.
  const desktopQ = window.matchMedia("(min-width: 861px)");
  function layoutDetail() { /* magazine layout is pure CSS now */ }
  // sticky only when the media fits on screen; a tall media column scrolls normally
  function fitSticky() {
    const m = document.querySelector(".mag-side");
    if (!m) return;
    m.classList.toggle("nostick", m.offsetHeight > window.innerHeight - 100);
  }
  window.addEventListener("resize", () => { if (ui.openId) fitSticky(); });
  function renderDetail() {
    const p = BY[ui.openId];
    if (!p) { ui.openId = ""; return render(); }
    const order = detailOrder();
    const i = order.indexOf(p.id);
    const mediaArr = p.media || [];
    const media = mediaArr.map((m, mi) => {
      const za = ` data-a="zoom" data-id="${p.id}" data-i="${mi}" role="button" tabindex="0" aria-label="${esc(L.lbOpen)}"`;
      if (m.type === "generated") return `<div class="gen-wrap"${za}><img alt="${esc(L.genAlt)}" src="${esc(hf(m.hf_path))}">${aiBadge()}</div>`;
      if (m.type === "image") return `<img alt="" loading="lazy"${za} src="${esc(hf(m.hf_path) || m.x_url)}" data-fb="${esc(m.x_url)}">`;
      return `<video controls playsinline muted loop autoplay preload="metadata" src="${esc(hf(m.hf_path) || m.x_url)}" data-fb="${esc(m.x_url || "")}" poster="${esc(hf(m.poster_hf_path) || m.poster_x_url || "")}"></video><button class="vid-zoom" data-a="zoom" data-id="${p.id}" data-i="${mi}" aria-label="${esc(L.lbOpen)}" title="${esc(L.lbOpen)}">${ICON.expand}</button>`;
    });
    const gen = mediaArr.find((m) => m.type === "generated");
    const mt = p.metrics || {};
    const v = visual(p);
    setAmbient(v ? (v.kind === "image" ? v.src : v.poster) : "", acc(p));
    // Round 14: Built detail lists each destination once, in page order: 따라 만들기 links -> 참고한 곳 -> 오픈 모델 /
    // 오픈소스 프로젝트 -> 관련 링크. Later sections drop anything an earlier section already shows (same canonical key,
    // so http/https, www., trailing slash, #hash and tracking params do not make a repeat look new).
    const mkPlan = window.OPMake && window.OPMake.detailLinks ? window.OPMake.detailLinks(p) : null;
    const seenDetail = new Set(mkPlan ? mkPlan.keys : []);
    const freshRefs = (list, urlOf) => { const out = []; for (const r of list || []) { const u = r && urlOf(r); if (u) { const k = canonLink(u); if (seenDetail.has(k)) continue; seenDetail.add(k); } out.push(r); } return out; };
    const dModels = freshRefs(p.open_models, (m) => m.hf_url);
    const dProjects = freshRefs(p.open_source_projects, (r) => r.repo_url);
    const refsHTML = dModels.length || dProjects.length
      ? `<section class="mag-sec">${dModels.length ? `<h3 class="sec-label">${esc(L.refsModels)}</h3><div class="lchips wrap">${dModels.map(modelChip).join("")}</div>` : ""}${dProjects.length ? `<h3 class="sec-label" ${dModels.length ? 'style="margin-top:16px"' : ""}>${esc(L.refsProjects)}</h3><div class="lchips wrap">${dProjects.map(projectChip).join("")}</div>` : ""}</section>` : "";
    const detailChips = linkChips(p, 99, seenDetail);
    const linksHTML = detailChips ? `<section class="mag-sec"><h3 class="sec-label">${esc(L.linksLabel)}</h3><div class="lchips wrap">${detailChips}</div></section>` : "";
    $("#view").innerHTML = `<nav class="dnav glass">
        <button class="ghost-btn" data-a="back" aria-label="${esc(L.back)}">${ICON.back}<span>${esc(L.back)}</span></button>
        <span class="pos">${i >= 0 ? `<b>${i + 1}</b> / ${order.length}` : ""}</span>
        <button class="ghost-btn" data-a="share">${SHARE_ICON}<span>${esc(L.shareLabel)}</span></button>
        <button class="ghost-btn" data-a="d-prev" ${i <= 0 ? "disabled" : ""}>${ICON.prev}<span>${esc(L.prev)}</span></button>
        <button class="ghost-btn" data-a="d-next" ${i < 0 || i >= order.length - 1 ? "disabled" : ""}><span>${esc(L.next)}</span>${ICON.next}</button></nav>
      <article class="mag ${media.length ? "" : "nomedia"}" style="--acc:${acc(p)}">
        <header class="mag-head">
          <div class="kicker"><i class="tdot"></i>${esc(kickerOf(p))}</div>
          <h1 class="mag-title">${esc(title(p))}</h1>
          <p class="mag-lede">${esc(cf(p, "gist"))}</p>
          <div class="byline"><span class="by-who"><span class="avatar">${esc((p.author_name || p.author_handle || "?").slice(0, 1).toUpperCase())}</span><span><b>${esc(p.author_name || "")}</b> @${esc(p.author_handle)}</span></span><span class="dotsep">${esc(L.postedKst(kst(p)))}</span>
            <span class="by-pills"><span class="pill">${clsLabel(p.class)}</span>${S.liked[p.id] ? `<span class="pill like">${ICON.heart}${esc(L.likedTag)}</span>` : ""}</span></div>
        </header>
        ${media.length ? `<figure class="mag-media ${media.length > 1 ? "gallery" : ""}">${media.length > 1 ? `<div class="imgs">${media.join("")}</div>` : media.join("")}${gen ? `<figcaption>${esc(L.genCaption(gen.generator))}</figcaption>` : ""}</figure>` : ""}
        <div class="mag-body">
          <div class="mag-main">
            <blockquote class="pull"><span class="sec-label">${esc(L.why)}</span><p>${esc(cf(p, "why"))}</p></blockquote>
            ${window.OPMake ? window.OPMake.detailHTML(p) : ""}
            ${refsHTML}
            ${linksHTML}
            <section class="mag-sec">${saidHTML(p)}
              <a class="big-link" href="${esc(p.url)}" target="_blank" rel="noopener">${esc(L.viewOnX)} ${ICON.ext}</a></section>
          </div>
          <aside class="mag-side">
            <div class="side-card glass">
              <h3 class="sec-label">${esc(L.reactions)} <span class="muted">${esc(asOfText(p))}</span></h3>
              <div class="metrics">${[[L.likes, mt.likes, "heart"], [L.bookmarks, mt.bookmarks, "bookmark"], [L.reposts, mt.reposts, "repost"], [L.replies, mt.replies, "reply"], [L.quotes, mt.quotes, "quote"]].map(([l, val, ic]) => `<div class="metric"><span class="mi">${ICON[ic]}</span><b data-count="${val || 0}"${exactTitle(val)}>${num(val)}</b><span>${l}</span></div>`).join("")}</div>
            </div>
            <div class="side-card glass share-card">
              <button class="big-share" data-a="share">${SHARE_ICON}<span>${esc(L.shTitle)}</span></button>
            </div>
            <div class="side-card glass">
              <h3 class="sec-label">${esc(L.toolsUsed)}</h3>
              ${(window.OPMake && window.OPMake.sideTools(p)) || `<div class="stack">${(p.stack || []).map((s) => `<span class="pill gray">${esc(s)}</span>`).join("")}</div>`}
            </div>
            <div class="side-card glass">
              <h3 class="sec-label">${esc(L.myMarks)}</h3>
              <div class="mark-btns">
                <button class="act like ${S.liked[p.id] ? "on" : ""}" data-a="d-like">${ICON.heart}<span>${esc(S.liked[p.id] ? L.unlike : L.like)}</span></button>
                <button class="act save ${S.saved[p.id] ? "on" : ""}" data-a="d-save">${ICON.bookmark}<span>${esc(S.saved[p.id] ? L.unsave : L.saveBtn)}</span></button>
                <button class="act hide ${S.hidden[p.id] ? "on" : ""}" data-a="d-hide">${ICON.x}<span>${esc(S.hidden[p.id] ? L.unhide : L.hideBtn)}</span></button>
              </div>
            </div>
          </aside>
        </div>
      </article>`;
    // Round 11: the detail's reaction numbers must match the carousel / board / All card the reader just saw,
    // so draw them final at once (a count-up from 0 showed e.g. 13 / 34 while the card said 18 / 47).
    countUp($("#view"), true);
    fitSticky();
    window.scrollTo(0, 0);
  }

  // ---------- events ----------
  function onClick(e) {
    const el = e.target.closest("[data-a]");
    if (!el) return;
    const a = el.dataset.a;
    const id = el.dataset.id;
    if ((a.startsWith("tap-") || a === "open") && car.hush) return; // a swipe or a long press on the title is not a tap
    switch (a) {
      case "zoom": e.stopPropagation(); { const z = el; openLightbox(z.dataset.id, Number(z.dataset.i) || 0); } break;
      case "share": e.stopPropagation(); openShare(id || ui.openId || car.curId); break;
      case "settings": ui.settingsOpen = !ui.settingsOpen; if (ui.settingsOpen) Back.open("settings", () => { ui.settingsOpen = false; renderSettings(); updateChips(); }); else Back.closed("settings"); renderSettings(); updateChips(); break;
      case "reco-toggle": e.stopPropagation(); toggleReco(); break;
      case "speed": if (Adv) Adv.set(el.dataset.v); else { S.speed = el.dataset.v; S.spdAt = Date.now(); persist(); car.elapsed = 0; renderSettings(); } break;
      case "prev": case "tap-prev": goPrev(); break;
      case "next": case "tap-next": goNext(); break;
      case "pause": car.paused = !car.paused; $("#pauseIco").innerHTML = car.paused ? ICON.play : ICON.pause; el.classList.toggle("paused", car.paused); break;
      case "open": case "tap-open": if (car.curId) openDetail(car.curId); break;
      case "like": toggleLike(); break;
      case "save": if (fActive() || S.saved[car.curId]) markInPlace("save"); else removeCur("save"); break;
      case "hide": if (fActive() || S.hidden[car.curId]) markInPlace("hide"); else removeCur("hide"); break;
      case "flt": toggleFilter(el.dataset.k); break;
      case "hu": hideAllUnseen(); break;
      case "flt-reset": setFilter([]); break;
      case "flt-hidden": setFilter(["hidden"]); break;
      case "open-id": if (!e.target.closest(".tri, a")) openDetail(id); break;
      case "tri-save": e.stopPropagation(); S.saved[id] ? delete S.saved[id] : (S.saved[id] = true, delete S.hidden[id]); persist(); if (BY[id] && (fActive() ? !fMatch(BY[id]) : listHidesByDefault() && !!S.hidden[id]) && motionOK()) { fadingOut.add(id); render(); setTimeout(dropFaded, 340); } else render(); break;
      case "tri-skip": e.stopPropagation(); S.hidden[id] ? delete S.hidden[id] : (S.hidden[id] = true, delete S.saved[id]); persist(); if (BY[id] && (fActive() ? !fMatch(BY[id]) : listHidesByDefault() && !!S.hidden[id]) && motionOK()) { fadingOut.add(id); render(); setTimeout(dropFaded, 340); } else render(); break;
      case "weak-toggle": ui.weakOpen = !ui.weakOpen; render(); break;
      case "cu-cat": pickCategory(el.dataset.v); break;
      case "cu-model": { const bar = $("#cuTabs .cu-scroll"), keep = bar ? bar.scrollLeft : 0; ui.cu.model = el.dataset.v; render(); const nb = $("#cuTabs .cu-scroll"); if (nb) nb.scrollLeft = keep; break; }
      case "cp-signin": openSyncModal(); break;
      case "cp-go": ui.mode = "carousel"; render(); break;
      case "cp-retry": cp.err = false; cpLoad(true); render(); break;
      case "board": ui.board[el.dataset.k] = el.dataset.v; render(); break;
      case "board-reset": ui.board = { cls: "all", cat: "*", sort: "bookmarks" }; render(); break;
      case "back": closeDetail(); break;
      case "d-prev": case "d-next": {
        const order = detailOrder(); const i = order.indexOf(ui.openId);
        const j = a === "d-prev" ? i - 1 : i + 1;
        if (order[j]) {
          ui.openId = order[j];
          try { history.replaceState(ui.pushed ? { opDetail: order[j] } : null, "", location.pathname + location.search + "#p=" + order[j]); }
          catch (e) { location.replace("#p=" + order[j]); }
          render();
        }
        break;
      }
      case "d-like": S.liked[ui.openId] ? delete S.liked[ui.openId] : (S.liked[ui.openId] = true); persist(); noteDetailOut(ui.openId); render(); break;
      case "d-save": S.saved[ui.openId] ? delete S.saved[ui.openId] : (S.saved[ui.openId] = true, delete S.hidden[ui.openId]); persist(); noteDetailOut(ui.openId); render(); break;
      case "d-hide": { const on = !S.hidden[ui.openId]; if (on) { S.hidden[ui.openId] = true; delete S.saved[ui.openId]; car.lastGone = ui.openId; } else { delete S.hidden[ui.openId]; } persist(); noteDetailOut(ui.openId); render(); toast(on ? L.toastHidden : L.unmarked, on); break; }
      default: break;
    }
  }
  function onChange(e) {
    if (e.target.id === "catSel") { ui.board.cat = e.target.value; render(); }
  }
  function onDown(e) {
    if (e.pointerType === "touch") return; // touch swipes are handled by the touch listeners below
    const card = e.target.closest(".car-card");
    if (!card || e.target.closest("button, a")) return;
    car.swipe = { x: e.clientX, y: e.clientY, t: Date.now() };
    car.holding = true;
  }
  function onUp(e) {
    if (e.pointerType === "touch") return;
    if (!car.swipe) return;
    const s = car.swipe;
    car.swipe = null;
    car.holding = false;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Date.now() - s.t > 450) { car.hush = true; setTimeout(() => { car.hush = false; }, 350); return; }
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      car.hush = true;
      setTimeout(() => { car.hush = false; }, 350);
      if (dx < 0) goNext(); else goPrev();
    }
  }
  function onCancel() { if (car.swipe) { car.swipe = null; car.holding = false; } }

  // ---------- horizontal touch swipe on the carousel card (phones, foldables, tablets) ----------
  // touchstart / touchmove / touchend / touchcancel, one finger only. Once the finger has moved ~11px the gesture is
  // locked: mostly vertical -> the page scrolls as usual; clearly horizontal -> the card follows the finger a little,
  // and on release a swipe past 48px (or a quick flick) calls goNext / goPrev, the same as the arrows and ← →.
  const tsw = { s: null, swiped: false };
  const TSW_LOCK = 11, TSW_DIST = 48, TSW_FLICK = 32;
  function tswBlocked() {
    return ui.mode !== "carousel" || !!ui.openId || guide.open || lb.open || shareUI.open || syncUI.open || ui.settingsOpen || !!(window.OPMake && window.OPMake.isOpen());
  }
  // an inner box that can still scroll sideways in the swipe direction keeps the gesture (dx < 0: finger moves left)
  function tswInnerScrolls(target, card, dx) {
    for (let el = target; el && el !== card && el.nodeType === 1; el = el.parentElement) {
      if (el.scrollWidth > el.clientWidth + 1) {
        const ox = getComputedStyle(el).overflowX;
        if (ox === "auto" || ox === "scroll") {
          const max = el.scrollWidth - el.clientWidth;
          if (dx < 0 ? el.scrollLeft < max - 1 : el.scrollLeft > 1) return true;
        }
      }
    }
    return false;
  }
  function tswClear(card, animate) {
    if (!card) return;
    if (animate && card.isConnected && motionOK()) {
      card.style.transition = "translate .2s cubic-bezier(.2,.8,.2,1), opacity .2s ease";
      card.style.translate = ""; card.style.opacity = "";
      clearTimeout(card._tswT);
      card._tswT = setTimeout(() => { card.style.transition = ""; card.style.translate = ""; card.style.opacity = ""; }, 240);
    } else {
      clearTimeout(card._tswT);
      card.style.transition = ""; card.style.translate = ""; card.style.opacity = "";
    }
  }
  function tswAbort() {
    const s = tsw.s; tsw.s = null;
    if (!s) return;
    car.holding = false;
    if (s.moved) tswClear(s.card, true);
  }
  function onTouchStart(e) {
    if (tsw.s) { tswAbort(); return; } // a second finger (pinch) ends the gesture
    if (e.touches.length !== 1 || tswBlocked()) return;
    const t = e.target;
    const card = t.closest && t.closest("#card");
    if (!card || (t.closest && t.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"))) return;
    const p = e.touches[0];
    tsw.s = { id: p.identifier, x: p.clientX, y: p.clientY, t: performance.now(), card, target: t, lock: "", moved: false };
    car.holding = true; // press and hold pauses auto-advance, as before
  }
  function onTouchMove(e) {
    const s = tsw.s;
    if (!s) return;
    if (e.touches.length !== 1) { tswAbort(); return; }
    const p = e.touches[0];
    if (p.identifier !== s.id) return;
    const dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (!s.lock) {
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (Math.max(ax, ay) < TSW_LOCK) return;
      if (ay >= ax) s.lock = "v";
      else if (ax > ay * 1.25) s.lock = tswInnerScrolls(s.target, s.card, dx) ? "inner" : "h";
      else if (Math.max(ax, ay) > 26) s.lock = "v"; // diagonal: leave it to the page
      else return;
    }
    if (s.lock !== "h") return;
    if (e.cancelable) e.preventDefault();
    const card = s.card;
    if (!card.isConnected) return;
    if (!s.moved) { clearTimeout(card._tswT); card.style.transition = ""; }
    s.moved = true;
    const follow = Math.max(-64, Math.min(64, dx * 0.32));
    card.style.translate = `${follow.toFixed(1)}px 0`;
    card.style.opacity = String(1 - Math.min(0.16, Math.abs(dx) / 1000));
  }
  function onTouchEnd(e) {
    const s = tsw.s;
    if (!s) return;
    tsw.s = null;
    car.holding = false;
    const p = [...e.changedTouches].find((c) => c.identifier === s.id) || e.changedTouches[0];
    const dx = p ? p.clientX - s.x : 0, dy = p ? p.clientY - s.y : 0;
    const dt = performance.now() - s.t;
    const ax = Math.abs(dx), ay = Math.abs(dy);
    let lock = s.lock;
    if (!lock && Math.max(ax, ay) >= TSW_LOCK) lock = ax > ay * 1.25 ? (tswInnerScrolls(s.target, s.card, dx) ? "inner" : "h") : "v";
    // quick flick: short and fast on average (touchmove events can be coalesced, so no per-move velocity)
    const flick = dt <= 280 && ax >= TSW_FLICK && ax / Math.max(dt, 1) >= 0.3;
    const go = lock === "h" && (ax >= TSW_DIST || flick) && ax > ay * 1.25 && !tswBlocked();
    if (go) {
      tswClear(s.card, false);
      tsw.swiped = true; car.hush = true;
      setTimeout(() => { tsw.swiped = false; car.hush = false; }, 400);
      if (dx < 0) goNext(); else goPrev();
      return;
    }
    if (s.moved) tswClear(s.card, true);
    if (dt > 450) { car.hush = true; setTimeout(() => { car.hush = false; }, 350); } // a long press on the title is not a tap
  }
  function onTouchCancel() { tswAbort(); }
  function onKey(e) {
    if (gated || WALL) return; // the News wall handles its own keys
    if (guide.open || (window.OPMake && window.OPMake.isOpen())) return;
    if (syncUI.open || shareUI.open || lb.open) return;
    if (e.target.closest && e.target.closest("input, select, textarea")) return;
    if (ui.openId) {
      if (e.key === "Escape") { e.preventDefault(); closeDetail(); }
      else if (e.key === "ArrowLeft" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); $("[data-a=d-prev]")?.click(); }
      else if (e.key === "ArrowRight" && !e.metaKey && !e.ctrlKey && !e.altKey && !(e.target.closest && e.target.closest("video"))) { e.preventDefault(); $("[data-a=d-next]")?.click(); }
      return;
    }
    if (ui.mode !== "carousel") return;
    if (e.key === "ArrowRight") goNext();
    else if (e.key === "ArrowLeft") goPrev();
    else if (e.key === " ") { e.preventDefault(); $("#pauseBtn")?.click(); }
  }

  // ======================================================================
  // ---------- lightbox: full-screen focused viewer for a post's media ----------
  // Opens from the carousel media (middle tap zone or the expand button), a board thumbnail, or detail media.
  // Shows every media item of that post uncropped; arrows, keyboard and swipe move between them.
  // It pushes one history entry so the phone back button closes it without leaving the detail route.
  // ======================================================================
    const lb = { open: false, id: "", i: 0, list: [], scale: 1, tx: 0, ty: 0, pts: new Map(), pinch: null, drag: null, swipe: null, lastTap: 0, pushed: false, wasPaused: false, moved: false };
  function lbItems(p) {
    return (p.media || []).map((m) => {
      if (m.type === "video") return { type: "video", src: hf(m.hf_path) || m.x_url, fb: m.x_url || "", poster: hf(m.poster_hf_path) || m.poster_x_url || "" };
      return { type: "image", gen: m.type === "generated", src: hf(m.hf_path) || m.x_url, fb: m.x_url || "" };
    });
  }
  function ensureLightbox() {
    let el = $("#lb");
    if (el) return el;
    el = document.createElement("div");
    el.id = "lb"; el.className = "lb"; el.hidden = true;
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
    document.body.appendChild(el);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-lb]");
      if (lb.moved) { lb.moved = false; if (b) return; }
      if (b) {
        if (b.dataset.lb === "close") closeLightbox();
        else if (b.dataset.lb === "prev") lbGo(-1);
        else if (b.dataset.lb === "next") lbGo(1);
        else if (b.dataset.lb === "zin") lbZoomBy(1.6);
        else if (b.dataset.lb === "zout") lbZoomBy(1 / 1.6);
        return;
      }
      if (e.target === el.querySelector(".lb-stage") || e.target.classList.contains("lb-wrap")) closeLightbox();
    });
    const st = () => el.querySelector(".lb-stage");
    el.addEventListener("pointerdown", (e) => {
      if (!lb.open || e.target.closest("[data-lb], video")) return;
      lb.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const ps = [...lb.pts.values()];
      if (ps.length === 2) lb.pinch = { d: Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y), s: lb.scale };
      else if (ps.length === 1) { lb.drag = { x: e.clientX, y: e.clientY, tx: lb.tx, ty: lb.ty }; lb.swipe = { x: e.clientX, y: e.clientY, t: Date.now() }; }
      try { st().setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    el.addEventListener("pointermove", (e) => {
      if (!lb.open || !lb.pts.has(e.pointerId)) return;
      lb.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const ps = [...lb.pts.values()];
      if (lb.pinch && ps.length === 2) {
        const d = Math.hypot(ps[0].x - ps[1].x, ps[0].y - ps[1].y);
        lbSetScale(lb.pinch.s * d / Math.max(1, lb.pinch.d), (ps[0].x + ps[1].x) / 2, (ps[0].y + ps[1].y) / 2);
        lb.moved = true;
      } else if (lb.drag && ps.length === 1 && lb.scale > 1) {
        lb.tx = lb.drag.tx + (e.clientX - lb.drag.x); lb.ty = lb.drag.ty + (e.clientY - lb.drag.y);
        lb.moved = true; lbApply();
      }
    });
    const end = (e) => {
      if (!lb.open) return;
      lb.pts.delete(e.pointerId);
      if (lb.pts.size < 2) lb.pinch = null;
      if (lb.pts.size === 0) {
        const sw = lb.swipe; lb.swipe = null; lb.drag = null;
        if (!sw) return;
        const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = Date.now() - sw.t;
        if (lb.scale <= 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 700) { lb.moved = true; lbGo(dx < 0 ? 1 : -1); return; }
        // double tap / double click toggles zoom
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && dt < 300) {
          const now = Date.now();
          if (now - lb.lastTap < 320) { lb.lastTap = 0; if (lb.scale > 1) lbReset(); else lbSetScale(2.5, e.clientX, e.clientY); lb.moved = true; }
          else lb.lastTap = now;
        }
      }
    };
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", (e) => { lb.pts.delete(e.pointerId); lb.pinch = null; lb.drag = null; lb.swipe = null; });
    el.addEventListener("wheel", (e) => {
      if (!lb.open || (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 1)) return;
      e.preventDefault();
      lbSetScale(lb.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY);
    }, { passive: false });
    return el;
  }
  function lbReset() { lb.scale = 1; lb.tx = 0; lb.ty = 0; lbApply(); }
  function lbSetScale(s, cx, cy) {
    s = Math.max(1, Math.min(5, s));
    const stage = $("#lb .lb-stage"); if (!stage) return;
    const r = stage.getBoundingClientRect();
    const ox = (cx ?? r.left + r.width / 2) - (r.left + r.width / 2), oy = (cy ?? r.top + r.height / 2) - (r.top + r.height / 2);
    const k = s / lb.scale;
    lb.tx = ox - (ox - lb.tx) * k; lb.ty = oy - (oy - lb.ty) * k;
    lb.scale = s;
    if (s === 1) { lb.tx = 0; lb.ty = 0; }
    lbApply();
  }
  function lbZoomBy(k) { lbSetScale(lb.scale * k); }
  function lbApply() {
    const w = $("#lb .lb-wrap"); if (!w) return;
    w.style.transform = `translate(${lb.tx}px, ${lb.ty}px) scale(${lb.scale})`;
    $("#lb").classList.toggle("zoomed", lb.scale > 1);
    const z = $("#lb .lb-z"); if (z) z.textContent = `${Math.round(lb.scale * 100)}%`;
  }
  function renderLightbox() {
    const el = ensureLightbox();
    const p = BY[lb.id]; if (!p) return;
    const it = lb.list[lb.i];
    const n = lb.list.length;
    const media = it.type === "video"
      ? `<video class="lb-media" src="${esc(it.src)}" data-fb="${esc(it.fb)}" poster="${esc(it.poster)}" controls autoplay muted playsinline></video>`
      : `<img class="lb-media" alt="${esc(it.gen ? L.genAlt : "")}" src="${esc(it.src)}" data-fb="${esc(it.fb)}" draggable="false">`;
    el.style.setProperty("--acc", acc(p));
    el.innerHTML = `<div class="lb-bg" ${it.src || it.poster ? `style="background-image:url('${esc((it.type === "video" ? it.poster : it.src) || "")}')"` : ""}></div>
      <div class="lb-top">
        <div class="lb-count" aria-live="polite"><b>${lb.i + 1}</b><span>/ ${n}</span></div>
        <div class="lb-tools">
          <button class="lb-btn" data-lb="zout" aria-label="${esc(L.lbZoomOut)}">−</button><span class="lb-z">100%</span><button class="lb-btn" data-lb="zin" aria-label="${esc(L.lbZoomIn)}">+</button>
          <button class="lb-btn lb-x" data-lb="close" aria-label="${esc(L.close)}">${ICON.x}</button>
        </div>
      </div>
      ${n > 1 ? `<button class="lb-nav prev" data-lb="prev" aria-label="${esc(L.prev)}">${ICON.prev}</button><button class="lb-nav next" data-lb="next" aria-label="${esc(L.next)}">${ICON.next}</button>` : ""}
      <div class="lb-stage"><div class="lb-wrap"></div></div>
      <div class="lb-cap"><span class="lb-title">${esc(title(p))}</span>${it.gen ? `<span class="ai-badge">${esc(L.aiBadge)}</span>` : ""}${it.type === "video" ? `<span class="lb-tag">${ICON.play}${esc(L.video)}</span>` : ""}<span class="lb-hint">${esc(mobileQ.matches ? L.lbHintM : L.lbHintD)}</span></div>`;
    el.querySelector(".lb-wrap").innerHTML = media;
    el.classList.toggle("single", n <= 1);
    lbApply();
  }
  function openLightbox(id, i) {
    const p = BY[id]; if (!p || lb.open) return;
    lb.list = lbItems(p);
    if (!lb.list.length) { if (!ui.openId) openDetail(id); return; } // nothing to enlarge: go to the detail view
    lb.open = true; lb.id = id; lb.i = Math.max(0, Math.min(i || 0, lb.list.length - 1));
    lb.scale = 1; lb.tx = 0; lb.ty = 0; lb.pts.clear();
    lb.wasPaused = car.paused; car.paused = true; car.lastTs = 0;
    // one extra history entry (same URL) so the back button closes the viewer and keeps #p=<id>
    try { history.pushState({ ...(history.state || {}), lb: 1 }, "", location.href); lb.pushed = true; } catch (e) { lb.pushed = false; }
    renderLightbox();
    const el = ensureLightbox();
    el.hidden = false;
    document.body.classList.add("lb-open");
    requestAnimationFrame(() => { el.classList.add("on"); el.querySelector(".lb-x")?.focus({ preventScroll: true }); });
    // preload neighbours
    [lb.i - 1, lb.i + 1].forEach((j) => { const it = lb.list[j]; if (it && it.type === "image") { const im = new Image(); im.src = it.src; } });
  }
  function lbGo(d) {
    const n = lb.list.length; if (n < 2) return;
    lb.i = (lb.i + d + n) % n;
    lb.scale = 1; lb.tx = 0; lb.ty = 0;
    renderLightbox();
  }
  function closeLightbox(fromPop) {
    if (!lb.open) return;
    if (lb.pushed && !fromPop) { lb.pushed = false; Back.back(); return; } // let popstate do the closing
    lb.open = false; lb.pushed = false;
    const el = $("#lb");
    if (el) { el.classList.remove("on"); el.querySelectorAll("video").forEach((v) => v.pause()); }
    document.body.classList.remove("lb-open");
    setTimeout(() => { if (!lb.open && el) { el.hidden = true; el.innerHTML = ""; } }, 260);
    car.paused = lb.wasPaused; car.lastTs = 0;
  }
  window.addEventListener("popstate", () => {
    if (lb.open) {
      lb.pushed = false;
      closeLightbox(true);
      return;
    }
    if (WALL || gated) return;
    const prev = ui.openId;
    readHash();
    if (!ui.openId) ui.pushed = false;
    if (prev !== ui.openId) { render(); fadeDetailOut(); }
  });
  document.addEventListener("keydown", (e) => {
    if (!lb.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeLightbox(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); lbGo(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); lbGo(-1); }
    else if (e.key === "+" || e.key === "=") lbZoomBy(1.3);
    else if (e.key === "-") lbZoomBy(1 / 1.3);
    else if (e.key === "0") lbReset();
    else if (e.key === "Tab") {
      const els = [...document.querySelectorAll("#lb button")];
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  // ======================================================================
  // ---------- sharing: share sheet, card image, link to the static preview page ----------
  // The share link points at x/p/<id>/ (static page with og tags and a card image), which sends people to #p=<id>.
  // ======================================================================
  // "open the detail" glyph: a page with lines (not the expand arrows, which mean the media lightbox)
  const DETAIL_ICON = svg('<rect x="4.5" y="3.5" width="15" height="17" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>');
  const SHARE_ICON = svg('<path d="M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
  const LINK_ICON = svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
  const DL_ICON = svg('<path d="M12 4v11M7.5 11L12 15.5 16.5 11M5 19.5h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>');
  const X_LOGO = svg('<path d="M17.8 3h3.1l-6.7 7.7L22 21h-6.2l-4.8-6.3L5.4 21H2.3l7.2-8.2L2 3h6.3l4.3 5.8L17.8 3zm-1.1 16.2h1.7L7.4 4.7H5.6l11.1 14.5z"/>');
  const shareUI = { open: false, id: "", url: "", landscape: null, busy: false, msg: "", copied: false, lastFocus: null, token: 0 };
  const shareBase = () => location.origin + FEED.path; // / for Builds (also from /built/), /news/ for News
  let shareManifest = null;
  async function resolveShareUrl(id) {
    // x/p/manifest.json lists the posts that already have a preview page
    if (shareManifest === null && !FEED.shareManifest) shareManifest = {}; // News has no static preview pages yet: plain hash links
    if (shareManifest === null) {
      try { const r = await fetch(shareBase() + "p/manifest.json", { cache: "no-cache" }); shareManifest = r.ok ? (await r.json()).posts || {} : {}; } catch (e) { shareManifest = {}; }
    }
    // a post without a preview page yet falls back to the plain hash link
    return shareManifest[id] ? shareBase() + "p/" + id + "/" + (LANG === "en" ? "en/" : "") : shareBase() + (LANG === "en" ? "?lang=en" : "") + "#p=" + id;
  }
  const shareFile = (id, variant) => `open-pick-${id}-${LANG}${variant === "portrait" ? "-portrait" : ""}.png`;
  function renderCardBlob(p, variant) {
    return self.OpenPickCard.render(p, { lang: LANG, variant }).then((c) => self.OpenPickCard.toBlob(c, "image/png"));
  }
  function renderShare() {
    const m = ensureShareModal();
    const p = BY[shareUI.id]; if (!p) return;
    const canNative = typeof navigator.share === "function";
    const busy = shareUI.busy;
    m.innerHTML = `<div class="sm-back"></div>
      <div class="sm-card sh-card glass" role="dialog" aria-modal="true" aria-labelledby="shTitle" style="--acc:${acc(p)}">
        <button class="sm-x" data-sh="close" aria-label="${esc(L.close)}">${ICON.x}</button>
        <h2 id="shTitle" class="sh-h">${esc(L.shTitle)}</h2>
        <div class="sh-prev ${shareUI.landscapeUrl ? "ready" : ""}">${shareUI.landscapeUrl ? `<img alt="${esc(title(p))}" src="${esc(shareUI.landscapeUrl)}">` : `<span class="sh-load"><i></i>${esc(L.shMaking)}</span>`}</div>
        <p class="sh-name">${esc(title(p))}</p>
        <div class="sh-grid">
          ${canNative ? `<button class="sh-btn primary wide" data-sh="native" ${busy ? "disabled" : ""}>${SHARE_ICON}<span>${esc(L.shNative)}</span></button>` : ""}
          <button class="sh-btn" data-sh="copy">${shareUI.copied ? ICON.check : LINK_ICON}<span>${esc(shareUI.copied ? L.shCopied : L.shCopy)}</span></button>
          <button class="sh-btn" data-sh="x">${X_LOGO}<span>${esc(L.shX)}</span></button>
          <button class="sh-btn" data-sh="save" ${busy ? "disabled" : ""}>${DL_ICON}<span>${esc(L.shSave)}</span></button>
          <button class="sh-btn" data-sh="savep" title="1080×1350" ${busy ? "disabled" : ""}>${DL_ICON}<span>${esc(L.shSaveP)}</span></button>
        </div>
        <p class="sm-msg ${esc(shareUI.msgKind || "")}" role="status" ${shareUI.msg ? "" : "hidden"}>${esc(shareUI.msg)}</p>
      </div>`;
  }
  function ensureShareModal() {
    let m = $("#shareModal");
    if (m) return m;
    m = document.createElement("div");
    m.id = "shareModal"; m.className = "sm sh"; m.hidden = true;
    m.addEventListener("click", (e) => {
      if (e.target.classList.contains("sm-back") || e.target.closest("[data-sh=close]")) return closeShare();
      const b = e.target.closest("[data-sh]"); if (!b || b.disabled) return;
      const k = b.dataset.sh;
      if (k === "copy") copyShareLink();
      else if (k === "x") shareOnX();
      else if (k === "native") nativeShare();
      else if (k === "save") saveCard("landscape");
      else if (k === "savep") saveCard("portrait");
    });
    document.body.appendChild(m);
    return m;
  }
  async function openShare(id) {
    if (!BY[id] || !self.OpenPickCard) return;
    const p = BY[id], token = ++shareUI.token;
    if (shareUI.landscapeUrl) { try { URL.revokeObjectURL(shareUI.landscapeUrl); } catch (e) { /* ignore */ } }
    Object.assign(shareUI, { open: true, id, url: "", landscape: null, landscapeUrl: "", busy: false, msg: "", msgKind: "", copied: false, lastFocus: document.activeElement });
    car.holding = false;
    renderShare();
    const m = ensureShareModal();
    m.hidden = false;
    document.body.classList.add("sm-open");
    Back.open("share", closeShare);
    requestAnimationFrame(() => { m.classList.add("on"); const f = m.querySelector(".sh-btn:not([disabled])"); if (f) f.focus({ preventScroll: true }); });
    resolveShareUrl(id).then((u) => { if (shareUI.token === token) shareUI.url = u; });
    try {
      const blob = await renderCardBlob(p, "landscape");
      if (shareUI.token !== token || !shareUI.open) return;
      shareUI.landscape = blob; shareUI.landscapeUrl = URL.createObjectURL(blob);
      renderShare();
      const f = $("#shareModal .sh-btn:not([disabled])"); if (f && document.activeElement === document.body) f.focus({ preventScroll: true });
    } catch (e) {
      if (shareUI.token === token) { shareUI.msg = L.shFail; shareUI.msgKind = "warn"; renderShare(); }
    }
  }
  function closeShare() {
    const m = $("#shareModal"); if (!m || !shareUI.open) return;
    shareUI.open = false; shareUI.token++; Back.closed("share");
    m.classList.remove("on");
    document.body.classList.remove("sm-open");
    setTimeout(() => { if (!shareUI.open) { m.hidden = true; if (shareUI.landscapeUrl) { try { URL.revokeObjectURL(shareUI.landscapeUrl); } catch (e) { /* ignore */ } shareUI.landscapeUrl = ""; } } }, 280);
    if (shareUI.lastFocus && shareUI.lastFocus.focus) { try { shareUI.lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  async function currentShareUrl() { return shareUI.url || (shareUI.url = await resolveShareUrl(shareUI.id)); }
  async function copyShareLink() {
    const url = await currentShareUrl();
    let ok = false;
    try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {
      try { const ta = document.createElement("textarea"); ta.value = url; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); ok = document.execCommand("copy"); ta.remove(); } catch (e2) { ok = false; }
    }
    shareUI.copied = ok; shareUI.msg = ok ? "" : L.shCopyFail; shareUI.msgKind = "warn";
    renderShare();
    if (ok) setTimeout(() => { shareUI.copied = false; if (shareUI.open) renderShare(); }, 1800);
  }
  async function shareOnX() {
    const p = BY[shareUI.id]; if (!p) return;
    const url = await currentShareUrl();
    const intent = "https://x.com/intent/post?text=" + encodeURIComponent(title(p)) + "&url=" + encodeURIComponent(url);
    self.open(intent, "_blank", "noopener");
  }
  async function nativeShare() {
    const p = BY[shareUI.id]; if (!p) return;
    const url = await currentShareUrl();
    const data = { title: title(p), text: title(p), url };
    try {
      if (shareUI.landscape && navigator.canShare) {
        const file = new File([shareUI.landscape], shareFile(p.id), { type: "image/png" });
        if (navigator.canShare({ files: [file] })) { data.files = [file]; data.text = title(p) + "\n" + url; delete data.url; }
      }
      await navigator.share(data);
    } catch (e) {
      if (e && e.name === "AbortError") return; // the visitor closed the system sheet
      shareUI.msg = L.shFail; shareUI.msgKind = "warn"; renderShare();
    }
  }
  function download(blob, name) {
    const a = document.createElement("a");
    const u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  }
  async function saveCard(variant) {
    const p = BY[shareUI.id]; if (!p) return;
    shareUI.busy = true; shareUI.msg = ""; renderShare();
    try {
      const blob = variant === "landscape" && shareUI.landscape ? shareUI.landscape : await renderCardBlob(p, variant);
      download(blob, shareFile(p.id, variant));
      shareUI.msg = L.shSaved; shareUI.msgKind = "ok";
    } catch (e) { shareUI.msg = L.shFail; shareUI.msgKind = "warn"; }
    shareUI.busy = false;
    if (shareUI.open) renderShare();
  }
  document.addEventListener("keydown", (e) => {
    if (!shareUI.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeShare(); }
    else if (e.key === "Tab") {
      const els = [...document.querySelectorAll("#shareModal button:not([disabled])")];
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  // ======================================================================
  // ---------- cross-device sync (Supabase + GitHub login) ----------
  // Works fully signed-out (localStorage only). Signing in merges this browser's marks with the account's.
  // The supabase-js library is loaded lazily and only when a session exists, a login redirect returns, or the modal opens.
  // ======================================================================
  const SB_URL = "https://mbubqlrthckqmqmulpfr.supabase.co";
  const SB_KEY = "sb_publishable_jBC_t5VhX4nm-__C1LXF_w_W9Hb2Ifv"; // public publishable key, safe to ship
  const SB_LIB = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js";
  const SB_SRI = "sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV";
  const SB_AUTH_KEY = "sb-mbubqlrthckqmqmulpfr-auth-token";
  const SYNC_KEY = FEED.syncKey;
  const RET_KEY = "openpick-x-return";
  const PUSH_DELAY = 3000;
  const Core = self.OpenPickSync;
  const Flags = self.Flags || { on: () => false, isAdmin: () => false, master: () => false, list: () => [], setAdmin() {}, setMaster() {}, setFlag() {}, subscribe() {}, flagOn: () => true, init() {} };
  const sync = { doc: null, client: null, user: null, status: "local", busy: false, again: false, lastSync: 0, err: "", channel: null, pushTimer: 0, retryTimer: 0, fails: 0, loading: null, lastPull: 0 };
  syncReady = true;
  const syncUI = { open: false, msg: "", msgKind: "", busy: false, provider: "", lastFocus: null };

  const explicitLang = () => { try { const s = localStorage.getItem(LANG_KEY); return s === "ko" || s === "en" ? s : undefined; } catch (e) { return undefined; } };
  const flatView = () => ({ liked: S.liked, saved: S.saved, hidden: S.hidden, seen: S.seen, speed: S.speed, lang: explicitLang(), filter: S.fltAt ? S.flt.join(",") : undefined, reco: S.recoAt ? S.reco : undefined });
  function saveSyncMeta() {
    try { localStorage.setItem(SYNC_KEY, JSON.stringify({ doc: sync.doc, lastSync: sync.lastSync })); } catch (e) { /* quota or private mode */ }
  }
  function initSyncDoc() {
    let meta = null;
    try { meta = JSON.parse(localStorage.getItem(SYNC_KEY) || "null"); } catch (e) { meta = null; }
    if (meta && meta.doc) { sync.doc = Core.normalize(meta.doc); sync.lastSync = meta.lastSync || 0; }
    else {
      // first run with pre-sync data: default speed counts as untouched so it never overrides a real choice on another device
      const v = flatView();
      if (v.speed === "10") v.speed = undefined;
      sync.doc = Core.applyLocal(Core.emptyDoc(), v, Date.now(), { legacy: true }).doc;
      saveSyncMeta();
    }
  }
  // called after every local change (the marks themselves are written by persist and setLang)
  function noteLocalChange() {
    if (!sync.doc) return;
    const r = Core.applyLocal(sync.doc, flatView(), Date.now());
    if (!r.changed) return;
    sync.doc = r.doc;
    saveSyncMeta();
    if (sync.user) schedulePush(PUSH_DELAY);
  }

  // put a merged document into the app state; re-render only when something visible changed
  function adoptDoc(merged) {
    sync.doc = merged;
    saveSyncMeta();
    const v = Core.project(merged);
    const keys = (m) => Object.keys(m).sort().join(",");
    let visible = false, hard = false;
    const was = car.curId;
    for (const [flag, key] of [["liked", "liked"], ["saved", "saved"], ["hidden", "hidden"]]) {
      if (keys(S[flag]) !== keys(v[key])) { S[flag] = v[key]; visible = true; }
    }
    if (keys(S.seen) !== keys(v.seen)) S.seen = v.seen;
    const spdTs = ((merged.prefs || {}).fts || {}).speed || 0;
    if (SPEEDS.includes(v.speed) && v.speed !== S.speed && !(v.speed === "5" && spdTs < SPEED_CUTOFF)) { S.speed = v.speed; S.spdAt = spdTs || Date.now(); if (ADV_HOME) Adv.set(v.speed, { quiet: true }); visible = true; hard = true; }
    if (typeof v.filter === "string") {
      const sel = parseFlt(v.filter);
      if (sel.join(",") !== S.flt.join(",")) { S.flt = sel; S.fltAt = ((merged.prefs || {}).fts || {}).filter || Date.now(); car.stick = ""; visible = true; hard = true; }
    }
    if ((v.reco === "on" || v.reco === "off") && v.reco !== S.reco) { S.reco = v.reco; S.recoAt = ((merged.prefs || {}).fts || {}).reco || Date.now(); renderSettings(); updateRecoLine(); }
    let langChanged = false;
    if ((v.lang === "ko" || v.lang === "en") && v.lang !== LANG) { langChanged = true; }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ }
    if (langChanged) setLang(v.lang);
    else if (visible && POSTS.length) {
      if (car.curId && !curPost()) car.curId = pick(pool(), "");
      // when the card on screen is untouched, refresh marks in place: rebuilding it would restart its media and timer
      if (!hard && car.curId === was && ui.mode === "carousel" && !ui.openId && curPost() && $("#card")) { refreshLikes(); }
      else render();
    }
    if (!ahHold) autoHideOld(); // marks merged from another device: likes / saves protect, a remote unhide of an old post is respected
  }

  // ----- status + header button -----
  const { SYNC_ICON, GH_ICON, GOOGLE_ICON, avatarOf, loginOf } = SyncUI;
  const syncCtx = () => ({ lang: LANG, user: sync.user, status: sync.status, lastSync: sync.lastSync });
  const statusText = () => SyncUI.statusText(syncCtx());
  // Reconcile an element's children with new HTML, touching only what differs. Nodes that stay equal are never
  // replaced, so scroll position, touch momentum, focus, running animations and loaded images all survive an update.
  function morphAttrs(a, b) {
    for (const at of [...a.attributes]) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of [...b.attributes]) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
  }
  function morphKids(a, b) {
    const ac = a.childNodes, bc = b.childNodes;
    for (let i = 0; i < bc.length; i++) {
      const x = ac[i], y = bc[i];
      if (!x) { a.appendChild(y.cloneNode(true)); continue; }
      if (x.isEqualNode(y)) continue;
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName) { a.replaceChild(y.cloneNode(true), x); continue; }
      if (x.nodeType === 1) { morphAttrs(x, y); morphKids(x, y); }
      else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
    }
    while (a.childNodes.length > bc.length) a.removeChild(a.lastChild);
  }
  function morphInto(el, html, prep) {
    if (!el.firstChild) { el.innerHTML = html; if (prep) prep(el); return; }
    const t = document.createElement(el.nodeName === "BUTTON" ? "button" : "div");
    t.innerHTML = html;
    if (prep) prep(t);
    morphKids(el, t);
  }
  function renderSyncBtn() { SyncUI.paintButton($("#syncBtn"), syncCtx(), Flags, morphInto); } // sync-ui.js: same button on / and /papers (avatar, status dot, admin P pip)
  function setStatus(s, err) {
    sync.status = s; sync.err = err || "";
    renderSyncBtn(); // both only patch what changed
    if (syncUI.open) renderSyncModal();
  }

  // ----- library + auth -----
  function loadLib() {
    if (self.supabase && self.supabase.createClient) return Promise.resolve();
    if (sync.loading) return sync.loading;
    sync.loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SB_LIB; s.integrity = SB_SRI; s.crossOrigin = "anonymous"; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { sync.loading = null; reject(new Error("lib")); };
      document.head.appendChild(s);
    });
    return sync.loading;
  }
  let clientP = null;
  function ensureClient() {
    if (sync.client) return Promise.resolve(sync.client);
    if (clientP) return clientP;
    clientP = loadLib().then(() => {
      const c = self.supabase.createClient(SB_URL, SB_KEY, { auth: { flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
      sync.client = c;
      c.auth.onAuthStateChange((ev, session) => {
        // never await supabase calls inside this callback; hand off to the next tick
        setTimeout(() => onSession(session && session.user ? session.user : null, ev), 0);
      });
      return c;
    }).catch((e) => { clientP = null; throw e; });
    return clientP;
  }
  // ----- update emails (public.email_prefs, own row only) -----
  // row: undefined = not loaded or unreachable, null = never answered, else { opted_in, lang }
  const mail = { row: undefined, asked: false, check: false, busy: false, waitT: 0 };
  async function loadMailPref() {
    const uid = sync.user && sync.user.id; if (!uid || !sync.client) return;
    try {
      const r = await sync.client.from("email_prefs").select("opted_in, lang").maybeSingle();
      if (!sync.user || sync.user.id !== uid) return;
      if (r.error) { mail.row = undefined; return; }
      mail.row = r.data || null;
      if (syncUI.open) renderSyncModal();
      if (mail.row === null && FEED.remoteSync) askMailSoon(0); // the update mail is about Builds; preview feeds never auto-ask
    } catch (e) { /* offline: ask on a later visit */ }
  }
  // the one-time question waits for the guide, the viewer and the share sheet to close
  function askMailSoon(ms) {
    clearTimeout(mail.waitT);
    mail.waitT = setTimeout(() => {
      if (mail.row !== null || mail.asked || !sync.user) return;
      // a first-time visitor sees the guide first (it opens about a second after the posts load)
      const guideDue = !guideSeen() && !ui.openId && ui.mode === "carousel" && performance.now() < 15000;
      if (guide.open || lb.open || shareUI.open || guideDue) return askMailSoon(1500);
      mail.asked = true; mail.check = false;
      syncUI.mode = "mail"; syncUI.msg = "";
      if (syncUI.open) { renderSyncModal(); const f = $("#syncModal .ml-check"); if (f) f.focus({ preventScroll: true }); } else openSyncModal();
    }, ms);
  }
  // record the answer (closing the question without ticking the box means no)
  async function answerMail(optIn) {
    syncUI.mode = "";
    if (mail.row !== null || !sync.user) return;
    mail.row = { opted_in: !!optIn, lang: LANG };
    try {
      const r = await sync.client.from("email_prefs").insert({ user_id: sync.user.id, opted_in: !!optIn, lang: LANG });
      if (r.error && r.error.code !== "23505") throw r.error;
      if (optIn) toast(L.mlOn);
    } catch (e) { mail.row = null; mail.asked = false; /* ask again on the next visit */ }
    if (syncUI.open) renderSyncModal();
  }
  async function setMailOpt(on) {
    if (!mail.row || mail.busy || !sync.user) return;
    const prev = mail.row.opted_in;
    mail.busy = true; mail.row.opted_in = on; renderSyncModal();
    try {
      const r = await sync.client.from("email_prefs").update({ opted_in: on, lang: LANG }).eq("user_id", sync.user.id).select("opted_in");
      if (r.error || !r.data || !r.data.length) throw r.error || new Error("none");
      mail.row.lang = LANG;
      syncUI.msg = on ? L.mlOn : L.mlOff; syncUI.msgKind = "ok";
    } catch (e) { mail.row.opted_in = prev; syncUI.msg = L.mlFail; syncUI.msgKind = "warn"; }
    mail.busy = false;
    if (syncUI.open) renderSyncModal();
  }
  function mailLangChanged() {
    if (!mail.row || !sync.user || !sync.client || mail.row.lang === LANG) return;
    mail.row.lang = LANG;
    sync.client.from("email_prefs").update({ lang: LANG }).eq("user_id", sync.user.id).then(() => {}, () => {});
  }
  // feature flags (x/flags.js): a body class per active flag, plus the visible bits of the demo flag
  function applyFlags() {
    SyncUI.applyFlags(document, Flags, LANG);
    renderSyncBtn();
    if (syncUI.open) renderSyncModal();
  }
  // the Papers shortcut lives in the brand switcher at the top left (x/nav-switch.js); the countdown row has no section pills
  // admin = a row in public.admins for this user (server side; clients cannot write it). Preview features need it.
  async function checkAdmin(uid) {
    try {
      const r = await sync.client.rpc("is_admin");
      if (r.error || !sync.user || sync.user.id !== uid) return; // unreachable: keep what we had
      Flags.setAdmin(r.data === true, uid);
    } catch (e) { /* offline: the cached answer for this browser stays until the next check */ }
  }
  function onSession(user, ev) {
    const was = sync.user;
    sync.user = user;
    if (user && (!was || was.id !== user.id)) {
      sync.fails = 0;
      mail.row = undefined; mail.asked = false;
      setStatus("syncing");
      startRealtime();
      syncCycle(true);
      loadMailPref();
      checkAdmin(user.id);
    } else if (!user && was) {
      ahRelease();
      Flags.setAdmin(false);
      stopRealtime();
      mail.row = undefined; clearTimeout(mail.waitT);
      if (syncUI.mode === "mail") syncUI.mode = "";
      clearTimeout(sync.pushTimer); clearTimeout(sync.retryTimer);
      setStatus("local");
    } else renderSyncBtn();
    if (syncUI.open) renderSyncModal();
  }
  function startRealtime() {
    stopRealtime();
    if (!FEED.remoteSync) return; // News (preview): marks stay in this browser, nothing to listen to
    try {
      const uid = sync.user.id;
      let t = 0;
      sync.channel = sync.client.channel("user_state_" + uid)
        .on("postgres_changes", { event: "*", schema: "public", table: "user_state", filter: "user_id=eq." + uid }, (pl) => {
          if (Core.isEcho && Core.isEcho(pl, sync.doc)) return; // the row already equals this device's document (our own write, or a no-op from elsewhere): nothing to pull
          clearTimeout(t); t = setTimeout(syncCycle, 400);
        })
        .subscribe();
    } catch (e) { sync.channel = null; }
  }
  function stopRealtime() {
    if (sync.channel && sync.client) { try { sync.client.removeChannel(sync.channel); } catch (e) { /* ignore */ } }
    sync.channel = null;
  }

  // ----- pull, merge, push -----
  function schedulePush(ms) {
    clearTimeout(sync.pushTimer);
    sync.pushTimer = setTimeout(syncCycle, ms);
  }
  // show = true when the user asked (Sync now, first sign-in): the status goes to "syncing" right away.
  // Background cycles stay quiet: the status only changes when something is really uploaded, or when it fails.
  async function syncCycle(show) {
    show = show === true;
    if (!sync.client || !sync.user) return;
    if (!FEED.remoteSync) { // News (preview): signed in for the account, admin check and preview panel; marks are kept on this device
      clearTimeout(sync.pushTimer); clearTimeout(sync.retryTimer);
      ahRelease();
      sync.fails = 0; sync.lastSync = Date.now(); saveSyncMeta(); setStatus("synced");
      return;
    }
    if (sync.busy) { sync.again = true; return; }
    if (!navigator.onLine) { setStatus("offline"); return; }
    sync.busy = true;
    clearTimeout(sync.pushTimer); clearTimeout(sync.retryTimer);
    if (show) setStatus("syncing");
    try {
      let pushedDoc = null;
      for (let attempt = 0; attempt < 4; attempt++) {
        const sel = await sync.client.from("user_state").select("state, updated_at").maybeSingle();
        if (sel.error) throw sel.error;
        const row = sel.data;
        const merged = Core.prune(Core.merge(sync.doc, row ? row.state : null), Date.now());
        adoptDoc(merged); // no await between merge and adopt, so local edits are never lost
        if (row && Core.same(merged, row.state)) { pushedDoc = merged; break; }
        setStatus("syncing"); // a real upload follows
        let res;
        if (!row) res = await sync.client.from("user_state").insert({ state: merged }).select("updated_at");
        else res = await sync.client.from("user_state").update({ state: merged }).eq("user_id", sync.user.id).eq("updated_at", row.updated_at).select("updated_at");
        if (res.error) {
          if (res.error.code === "23505") continue; // another device created the row first, merge again
          throw res.error;
        }
        if (res.data && res.data.length) { pushedDoc = merged; break; }
        // 0 rows: another device wrote in between, loop to merge again
      }
      if (!pushedDoc) throw new Error("busy");
      sync.fails = 0; sync.lastSync = Date.now(); saveSyncMeta();
      setStatus("synced");
      ahRelease(); // first sync of this visit done: remote likes / saves are merged now
      cpInvalidate(); // our likes are on the server now, so the ranking may have changed
      if (sync.welcome) { sync.welcome = false; toast(L.syWelcome); }
      if (!Core.same(sync.doc, pushedDoc)) sync.again = true; // edits made while we were talking to the server
    } catch (e) {
      sync.fails++;
      const off = !navigator.onLine || /fetch|network|load failed/i.test(String(e && e.message));
      setStatus(off ? "offline" : "error", String((e && e.message) || e));
      sync.retryTimer = setTimeout(syncCycle, Math.min(120000, 8000 * 2 ** Math.min(sync.fails, 4)));
    } finally {
      sync.busy = false;
      if (sync.again) { sync.again = false; schedulePush(PUSH_DELAY); }
    }
  }
  function pullSoon() {
    if (!sync.user || document.visibilityState !== "visible") return;
    if (Date.now() - sync.lastPull < 4000) return;
    sync.lastPull = Date.now();
    syncCycle();
  }

  // ----- sign in / out -----
  async function signIn(provider) {
    provider = provider === "google" ? "google" : "github";
    syncUI.busy = true; syncUI.provider = provider; syncUI.msg = ""; renderSyncModal();
    try {
      if (!navigator.onLine) throw new Error("offline");
      const c = await ensureClient();
      // ask the auth server whether this login is switched on, so a missing setup shows a friendly note instead of a raw error page
      try {
        const r = await fetch(SB_URL + "/auth/v1/settings", { headers: { apikey: SB_KEY } });
        const j = await r.json();
        if (j && j.external && j.external[provider] === false) { syncUI.busy = false; syncUI.msg = provider === "google" ? L.syNotReadyGoogle : L.syNotReady; syncUI.msgKind = "warn"; renderSyncModal(); return; }
      } catch (e) { /* settings unreachable: try the normal flow anyway */ }
      try { if (location.hash) sessionStorage.setItem(RET_KEY, location.hash); } catch (e) { /* ignore */ }
      const { error } = await c.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
      if (error) throw error;
      // the browser is now leaving for GitHub or Google
    } catch (e) {
      syncUI.busy = false;
      syncUI.msg = !navigator.onLine || /offline|lib|fetch/i.test(String(e && e.message)) ? L.syNeedNet : L.syLoginFail;
      syncUI.msgKind = "warn";
      renderSyncModal();
    }
  }
  async function signOut() {
    syncUI.busy = true; renderSyncModal();
    try { if (sync.client) await sync.client.auth.signOut(); } catch (e) { /* local sign-out below */ }
    syncUI.busy = false; syncUI.msg = L.syBye; syncUI.msgKind = "ok";
    if (sync.user) onSession(null, "SIGNED_OUT");
    renderSyncModal();
  }

  // ----- modal -----
  function ensureModal() {
    let m = $("#syncModal");
    if (m) return m;
    m = document.createElement("div");
    m.id = "syncModal"; m.className = "sm"; m.hidden = true;
    m.addEventListener("click", (e) => {
      if (e.target.classList.contains("sm-back") || e.target.closest("[data-sy=close]")) return closeSyncModal();
      const a = e.target.closest("[data-sy]"); if (!a) return;
      if (a.dataset.sy === "login") signIn("github");
      else if (a.dataset.sy === "login-google") signIn("google");
      else if (a.dataset.sy === "logout") signOut();
      else if (a.dataset.sy === "now") { sync.lastPull = Date.now(); syncCycle(true); }
      else if (a.dataset.sy === "ml-check") { mail.check = !mail.check; a.setAttribute("aria-checked", String(mail.check)); a.classList.toggle("on", mail.check); }
      else if (a.dataset.sy === "ml-ok") closeSyncModal(mail.check);
      else if (a.dataset.sy === "ml-toggle") setMailOpt(!(mail.row && mail.row.opted_in));
      else if (a.dataset.sy === "pv-master") { if (Flags.isAdmin()) Flags.setMaster(!Flags.master()); }
      else if (a.dataset.sy === "pv-flag") { if (Flags.isAdmin() && Flags.master()) Flags.setFlag(a.dataset.flag, !Flags.flagOn(a.dataset.flag)); }
    });
    document.body.appendChild(m);
    return m;
  }
  // The dialog is patched in place (morphInto), never rebuilt: background updates (sync status, mail prefs, admin check,
  // flag toggles, push rows) change only the nodes that differ, so the scroll container keeps its scroll, momentum and focus.
  function renderSyncModal() {
    const m = ensureModal();
    morphInto(m, syncModalHTML(), (root) => { if (window.__opPwa && syncUI.mode !== "mail") window.__opPwa.decorateSyncModal(root); }); // pwa.js: install + push rows
  }
  window.__opSyncRender = () => { if (syncUI.open) renderSyncModal(); };
  // sync-ui.js renders the dialog for both / and /papers (same sections, logins, preview panel, update emails; pwa.js adds its rows)
  function syncModalHTML() {
    return SyncUI.modalHTML(syncCtx(), { busy: syncUI.busy, provider: syncUI.provider, msg: syncUI.msg, msgKind: syncUI.msgKind, mode: syncUI.mode }, mail, Flags);
  }
  function openSyncModal() {
    syncUI.open = true; syncUI.lastFocus = document.activeElement;
    car.holding = false;
    renderSyncModal();
    const m = ensureModal();
    m.hidden = false;
    const c0 = m.querySelector(".sm-card"); if (c0) c0.scrollTop = 0; // a fresh open starts at the top (the card itself is kept between opens)
    document.body.classList.add("sm-open");
    Back.open("sync", () => closeSyncModal());
    requestAnimationFrame(() => { m.classList.add("on"); const f = m.querySelector(".ml-check, .sm-gh, [data-sy=now], .sm-x"); if (f) f.focus({ preventScroll: true }); });
    // start loading the library right away so the login click is instant
    ensureClient().catch(() => { /* shown when the user tries to sign in */ });
  }
  function closeSyncModal(mailAnswer) {
    const m = $("#syncModal"); if (!m) return;
    if (syncUI.mode === "mail") answerMail(mailAnswer === true);
    syncUI.open = false; syncUI.msg = ""; syncUI.busy = false; Back.closed("sync");
    m.classList.remove("on");
    document.body.classList.remove("sm-open");
    setTimeout(() => { if (!syncUI.open) m.hidden = true; }, 260);
    if (syncUI.lastFocus && syncUI.lastFocus.focus) { try { syncUI.lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  document.addEventListener("keydown", (e) => {
    if (!syncUI.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeSyncModal(); }
    else if (e.key === "Tab") { // keep focus inside the dialog
      const els = [...document.querySelectorAll("#syncModal button:not([disabled])")];
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);

  function bindSync() {
    $("#syncBtn")?.addEventListener("click", openSyncModal);
    document.addEventListener("visibilitychange", pullSoon);
    window.addEventListener("focus", pullSoon);
    window.addEventListener("online", () => { if (sync.user) { sync.lastPull = 0; syncCycle(); } });
    window.addEventListener("offline", () => { if (sync.user) setStatus("offline"); });
  }
  function initSync() {
    // a removed duplicate post: its marks move to the kept post in this device's flat state before the sync document is built
    if (Core.foldView) { const before = JSON.stringify([S.liked, S.saved, S.hidden, S.seen]); Core.foldView(S); if (JSON.stringify([S.liked, S.saved, S.hidden, S.seen]) !== before) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } } }
    initSyncDoc();
    bindSync();
    Flags.init();
    Flags.subscribe(applyFlags);
    applyFlags();
    renderSyncBtn();
    // returning from GitHub carries ?code=..., or ?error_description=... when the login failed
    const q = new URLSearchParams(location.search);
    const failed = q.get("error_description") || q.get("error");
    if (failed) {
      syncUI.msg = L.syLoginFail; syncUI.msgKind = "warn";
      q.delete("error"); q.delete("error_description"); q.delete("error_code");
      history.replaceState(history.state, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash);
      setTimeout(openSyncModal, 600);
    }
    if (q.has("code") || failed) {
      // the login redirect drops the #p=... route; put it back
      try { const h = sessionStorage.getItem(RET_KEY); sessionStorage.removeItem(RET_KEY); if (h && !location.hash && /^#p=\d+$/.test(h)) history.replaceState(history.state, "", location.pathname + location.search + h); } catch (e) { /* ignore */ }
    }
    if (q.has("code")) sync.welcome = true;
    let hasSession = false;
    try { hasSession = !!localStorage.getItem(SB_AUTH_KEY); } catch (e) { hasSession = false; }
    if (!hasSession && !q.has("code")) Flags.setAdmin(false); // signed out: drop a stale admin hint from an earlier session
    if (AH_SYNCED && (hasSession || q.has("code"))) ahHold = true; // auto-hide waits for the session and its first sync
    if (hasSession || q.has("code")) {
      // restore a session or finish the login redirect (detectSessionInUrl exchanges the code)
      ensureClient().then((c) => c.auth.getSession()).then(({ data }) => {
        if (q.has("code")) { // the one-time code is spent, drop it from the address bar
          const u = new URLSearchParams(location.search); u.delete("code");
          history.replaceState(history.state, "", location.pathname + (u.toString() ? "?" + u : "") + location.hash);
        }
        if (data && data.session) onSession(data.session.user, "INITIAL_SESSION");
        else ahRelease(); // the stored session is gone: nothing to merge, run auto-hide on the local marks
      }).catch(() => { setStatus(navigator.onLine ? "error" : "offline"); });
    }
  }

  // ===== first-visit guide: hand-drawn boxes and notes laid over the live UI =====
  const GUIDE_KEY = FEED.guideKey;
  const GCOL = { y: "#ffe14d", p: "#ff7ab8", m: "#5ff5cc" };
  const guide = { open: false, mobile: false, step: 0, steps: [], root: null, prevFocus: null, raf: 0, fresh: false, fonts: {}, listening: false };
  // the guide auto-opens at most once across the whole site: a shared flag is written whenever any section's guide opens
  // (Built, News, Papers, All). Each section's own key still counts, and so does any other section's older key, so visitors
  // who already saw a guide before the shared flag existed are not shown another one.
  const GUIDE_SITE_KEY = "openpick-guide-seen";
  const GUIDE_KEYS = [GUIDE_KEY, GUIDE_SITE_KEY, "openpick-x-guide", "openpick-news-guide", "openpick-all-guide"];
  const guideSeen = () => { try { return GUIDE_KEYS.some((k) => localStorage.getItem(k) === "1"); } catch (e) { return true; } };

  function seeded(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const f1 = (n) => Math.round(n * 10) / 10;
  // a marker-drawn rectangle: bowed sides, jittered corners, a little overshoot, drawn twice
  function roughBox(r, seed) {
    const R = seeded(seed), j = (m) => (R() * 2 - 1) * m;
    let out = "";
    for (let pass = 0; pass < 2; pass++) {
      const k = pass ? 2.6 : 1.6;
      const P = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]].map(([x, y]) => [x + j(3 * k), y + j(3 * k)]);
      const s = pass ? 2 : 0;
      let d = `M${f1(P[s][0] - 5)} ${f1(P[s][1] + j(2))}`;
      for (let i = 0; i < 4; i++) {
        const a = P[(s + i) % 4], b = P[(s + i + 1) % 4];
        const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
        const b1 = j(Math.min(5, 1.5 + len * 0.02) * k), b2 = j(Math.min(5, 1.5 + len * 0.02) * k);
        const end = i === 3 ? [a[0] + (b[0] - a[0]) + dx / len * 9, b[1] + dy / len * 9] : b;
        d += ` C${f1(a[0] + dx / 3 + nx * b1)} ${f1(a[1] + dy / 3 + ny * b1)} ${f1(a[0] + dx * 2 / 3 + nx * b2)} ${f1(a[1] + dy * 2 / 3 + ny * b2)} ${f1(end[0])} ${f1(end[1])}`;
      }
      out += (pass ? "|" : "") + d;
    }
    return out.split("|");
  }
  // a wobbly line from a to b
  function roughLine(a, b, seed) {
    const R = seeded(seed), n = Math.max(3, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 40));
    let d = `M${f1(a.x)} ${f1(a.y)}`;
    for (let i = 1; i <= n; i++) { const t = i / n; d += ` L${f1(a.x + (b.x - a.x) * t + (R() - .5) * 4)} ${f1(a.y + (b.y - a.y) * t + (R() - .5) * 4)}`; }
    return d;
  }
  // a curved arrow from a to its tip b, with a hand-drawn head
  function roughArrow(a, b, seed) {
    const R = seeded(seed), dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    const bend = (R() < .5 ? -1 : 1) * Math.min(46, len * .25);
    const c1 = [a.x + dx * .3 + nx * bend, a.y + dy * .3 + ny * bend], c2 = [a.x + dx * .72 + nx * bend * .7, a.y + dy * .72 + ny * bend * .7];
    const tx = b.x - c2[0], ty = b.y - c2[1], tl = Math.hypot(tx, ty) || 1, ux = tx / tl, uy = ty / tl;
    const head = (ang, hl) => { const c = Math.cos(ang), s = Math.sin(ang); return [b.x - (ux * c - uy * s) * hl, b.y - (ux * s + uy * c) * hl]; };
    const h1 = head(.5 + (R() - .5) * .2, 17), h2 = head(-.5 + (R() - .5) * .2, 15);
    return `M${f1(a.x)} ${f1(a.y)} C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(b.x)} ${f1(b.y)} M${f1(h1[0])} ${f1(h1[1])} L${f1(b.x)} ${f1(b.y)} L${f1(h2[0])} ${f1(h2[1])}`;
  }

  const gRect = (el) => { const r = el && el.getBoundingClientRect(); return r && r.width >= 10 && r.height >= 10 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; };
  const gUnion = (rs) => { const l = Math.min(...rs.map((r) => r.x)), t = Math.min(...rs.map((r) => r.y)), rt = Math.max(...rs.map((r) => r.x + r.w)), b = Math.max(...rs.map((r) => r.y + r.h)); return { x: l, y: t, w: rt - l, h: b - t }; };
  const gPad = (r, p) => ({ x: r.x - p, y: r.y - p, w: r.w + p * 2, h: r.h + p * 2 });
  const gOverlap = (a, b, m = 0) => Math.max(0, Math.min(a.x + a.w + m, b.x + b.w) - Math.max(a.x - m, b.x)) * Math.max(0, Math.min(a.y + a.h + m, b.y + b.h) - Math.max(a.y - m, b.y));

  // what to annotate; every target is measured live and skipped when it is not on screen
  function guideSpecs(mobile) {
    const G = L.guide;
    const one = (sel) => $(sel);
    if (WALL) return WALL.guideSpecs({ mobile, one, mk: (key, boxes, note, o = {}) => ({ key, boxes: boxes.filter((b) => b.rect), note, ...o }), bx: (el, col, pad = 7) => ({ rect: el instanceof Element ? gRect(el) : el, col, pad }) });
    const chipsEl = () => { const cs = [...document.querySelectorAll("#chips .dk-f")].map(gRect).filter(Boolean); return cs.length ? gUnion(cs) : null; };
    const mk = (key, boxes, note, o = {}) => ({ key, boxes: boxes.filter((b) => b.rect), note, ...o });
    const bx = (el, col, pad = 7) => ({ rect: el instanceof Element ? gRect(el) : el, col, pad });
    const btnBoxes = () => [bx(one("#actLike button"), "p", 4), bx(one("#actSave button"), "m", 4), bx(one("#actHide button"), "y", 4)];
    const s = {
      tabs: mk("tabs", [bx(one("#modebar"), "y", 8)], G.tabs, { sides: ["above", "left", "right"], mw: 330 }),
      media: mk("media", [bx(one(".car-media"), "m", 5)], mobile ? G.media : G.mediaD, { sides: ["inside", "below", "above"], mw: 280, taps: true }),
      like: mk("like", [bx(one("#actLike button"), "p", 4)], G.like, { sides: ["above", "below"], mw: 230 }),
      save: mk("save", [bx(one("#actSave button"), "m", 4)], G.save, { sides: ["above", "below"], mw: 230 }),
      hide: mk("hide", [bx(one("#actHide button"), "y", 4)], G.hide, { sides: ["above", "below"], mw: 230 }),
      actions: mk("actions", btnBoxes(), G.actions, { sides: ["above", "below"], mw: 360 }),
      chips: mk("chips", [bx(chipsEl(), "p", 6)], G.chips, { sides: ["above", "left"], mw: 300 }),
      speed: mk("speed", [bx(one("#speedBtn"), "y", 6)], G.speed, { sides: ["below", "left", "above"], mw: 280 }),
      chipsRow: mk("chipsRow", [bx(chipsEl(), "p", 6)], G.chipsRow, { sides: ["above"], mw: 360 }),
      sync: mk("sync", [bx(one("#syncBtn"), "m", 6)], G.sync, { sides: ["left", "below"], mw: 440 }),
      lang: mk("lang", [bx(one("#langToggle"), "p", 6)], G.lang, { sides: ["right", "below"], mw: 240 }),
    };
    const order = mobile ? ["media", "actions", "speed", "tabs", "chipsRow", "sync", "lang"] : ["sync", "lang", "speed", "like", "save", "hide", "media", "tabs", "chips"];
    return order.map((k) => s[k]).filter((x) => x.boxes.length);
  }

  function guideFonts() {
    const fam = LANG === "ko" ? "Gaegu" : "Caveat";
    if (guide.fonts[fam]) return guide.fonts[fam];
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `https://fonts.googleapis.com/css2?family=${fam}:wght@700&display=swap`;
    const css = new Promise((res) => { link.onload = res; link.onerror = res; });
    document.head.appendChild(link);
    const cap = (p, ms) => Promise.race([p, new Promise((res) => setTimeout(res, ms))]);
    guide.fonts[fam] = cap(css.then(() => (document.fonts ? document.fonts.load(`700 26px ${fam}`, Object.values(L.guide).join(" ") + " 알겠어 Got it 다음 Next") : null)).catch(() => {}), 2500);
    return guide.fonts[fam];
  }

  async function openGuide(auto) {
    if (guide.open || !POSTS.length) return;
    if (auto && (ui.openId || ui.mode !== "carousel" || lb.open || syncUI.open || shareUI.open || (WALL && WALL.isOpen()))) return;
    guide.open = true; // pauses the carousel while fonts load
    try { localStorage.setItem(GUIDE_KEY, "1"); localStorage.setItem(GUIDE_SITE_KEY, "1"); } catch (e) { /* ignore */ }
    guide.prevFocus = document.activeElement;
    if (shareUI.open) closeShare();
    let rerendered = false;
    if (WALL) WALL.beforeGuide();
    else if (ui.openId) { if (ui.pushed) { ui.pushed = false; Back.back(); } else history.replaceState(null, "", location.pathname + location.search); ui.openId = ""; ui.mode = "carousel"; render(); rerendered = true; }
    else if (ui.mode !== "carousel") { ui.mode = "carousel"; render(); rerendered = true; }
    window.scrollTo(0, 0);
    await Promise.all([guideFonts(), rerendered ? new Promise((r) => setTimeout(r, 700)) : null]);
    if (!guide.open) return;
    const gd = document.createElement("div");
    gd.className = "gd";
    gd.id = "gd";
    gd.setAttribute("role", "dialog");
    gd.setAttribute("aria-modal", "true");
    gd.setAttribute("aria-label", L.guide.title);
    gd.lang = LANG;
    gd.innerHTML = `<svg class="gd-svg" aria-hidden="true"></svg><div class="gd-layer"></div>
      <div class="gd-bar"><button type="button" class="gd-skip">${esc(L.guide.done)}</button><span class="gd-dots" aria-hidden="true"></span><button type="button" class="gd-next gd-done"></button></div>`;
    document.body.appendChild(gd);
    document.documentElement.classList.add("gd-lock");
    guide.root = gd; guide.step = 0; guide.fresh = true;
    Back.open("guide", closeGuide);
    gd.addEventListener("click", (e) => {
      if (e.target.closest(".gd-skip")) return closeGuide();
      if (guide.mobile) guideStep(1); else closeGuide();
    });
    if (!guide.listening) {
      guide.listening = true;
      window.addEventListener("resize", guideSoon);
      window.addEventListener("scroll", guideSoon, { passive: true });
      document.addEventListener("keydown", onGuideKey, true);
      if (document.fonts) document.fonts.addEventListener("loadingdone", guideSoon);
    }
    guideLayout();
    requestAnimationFrame(() => gd.classList.add("on"));
    const f = gd.querySelector(guide.mobile ? ".gd-next" : ".gd-done");
    if (f) f.focus({ preventScroll: true });
  }
  function closeGuide() {
    if (!guide.open) return;
    guide.open = false; Back.closed("guide");
    const gd = guide.root; guide.root = null;
    document.documentElement.classList.remove("gd-lock");
    if (gd) { gd.classList.remove("on"); setTimeout(() => gd.remove(), 220); }
    car.lastTs = 0;
    const back = guide.prevFocus && document.contains(guide.prevFocus) && guide.prevFocus !== document.body ? guide.prevFocus : $("#guideBtn");
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  function onGuideKey(e) {
    if (!guide.open) return;
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeGuide(); return; }
    if (e.key === "Tab") {
      const bs = [...guide.root.querySelectorAll("button")].filter((b) => b.offsetParent !== null);
      if (!bs.length) return;
      const i = bs.indexOf(document.activeElement);
      e.preventDefault();
      bs[(i + (e.shiftKey ? bs.length - 1 : 1)) % bs.length].focus({ preventScroll: true });
      return;
    }
    if (guide.mobile && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); guideStep(e.key === "ArrowRight" ? 1 : -1); return; }
    if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === " ") e.stopPropagation();
  }
  function guideSoon() { if (guide.open && !guide.raf) guide.raf = requestAnimationFrame(() => { guide.raf = 0; guideLayout(); }); }
  function guideStep(d) {
    const n = guide.steps.length;
    const i = guide.step + d;
    if (i >= n) return closeGuide();
    if (i < 0) return;
    guide.step = i; guide.fresh = true;
    guideLayout(true);
  }

  function guideLayout(scrollTo) {
    const gd = guide.root;
    if (!gd) return;
    const W = gd.clientWidth, H = gd.clientHeight, M = 10;
    const mobile = W <= 700;
    if (mobile !== guide.mobile || !guide.steps.length) { guide.mobile = mobile; guide.step = 0; guide.fresh = true; }
    gd.classList.toggle("mob", mobile);
    const all = guideSpecs(mobile);
    guide.steps = mobile ? all : [0];
    let specs = all;
    if (mobile) {
      if (guide.step >= all.length) guide.step = Math.max(0, all.length - 1);
      specs = all.length ? [all[guide.step]] : [];
      if (scrollTo && specs[0]) {
        const u = gUnion(specs[0].boxes.map((b) => b.rect));
        if (u.y < 0 || u.y + u.h > H - 90) { window.scrollTo(0, Math.max(0, window.scrollY + u.y - H / 3)); return guideLayout(); }
      }
    }
    const anim = guide.fresh; guide.fresh = false;
    const vis = (r) => { const iw = Math.max(0, Math.min(r.x + r.w, W) - Math.max(r.x, 0)), ih = Math.max(0, Math.min(r.y + r.h, H) - Math.max(r.y, 0)); return iw * ih >= r.w * r.h * 0.9; };
    specs = specs.map((sp) => ({ ...sp, boxes: sp.boxes.filter((b) => vis(b.rect)) })).filter((sp) => sp.boxes.length);
    // bottom bar
    const bar = gd.querySelector(".gd-bar"), dots = gd.querySelector(".gd-dots"), next = gd.querySelector(".gd-next"), skip = gd.querySelector(".gd-skip");
    const last = !mobile || guide.step >= guide.steps.length - 1;
    next.textContent = last ? L.guide.done : L.guide.next;
    next.classList.toggle("gd-done", last);
    skip.hidden = last;
    dots.innerHTML = mobile ? guide.steps.map((_, i) => `<i class="${i === guide.step ? "on" : ""}"></i>`).join("") : "";
    // the dock floats at the bottom edge: when a step points at it, the buttons move to the top so they never hide it
    bar.classList.toggle("top", !!(mobile && specs[0] && gUnion(specs[0].boxes.map((b) => b.rect)).y + gUnion(specs[0].boxes.map((b) => b.rect)).h > H - 96));
    const layer = gd.querySelector(".gd-layer");
    layer.innerHTML = "";
    const barR = gRect(bar);
    const placed = barR ? [gPad(barR, 6)] : [];
    const holes = specs.flatMap((sp) => sp.boxes.map((b) => gPad(b.rect, b.pad)));
    // tap-zone labels inside the media box
    const extras = [];
    for (const sp of specs) {
      if (!sp.taps) continue;
      const r = sp.boxes[0].rect, y = r.y + r.h * 0.4;
      [["tapPrev", .15, "y"], ["tapMid", .5, "m"], ["tapNext", .85, "y"]].forEach(([k, fx, c], i) => {
        const el = document.createElement("div");
        el.className = "gd-tag"; el.dataset.c = c; el.textContent = L.guide[k];
        layer.appendChild(el);
        const w = el.offsetWidth, h = el.offsetHeight, rr = { x: r.x + r.w * fx - w / 2, y: y - h / 2, w, h };
        el.style.left = f1(rr.x) + "px"; el.style.top = f1(rr.y) + "px";
        el.style.setProperty("--rot", (i - 1) * 3 + "deg");
        placed.push(gPad(rr, 4));
      });
      extras.push({ a: { x: r.x + r.w * .3, y: r.y + 16 }, b: { x: r.x + r.w * .3, y: r.y + r.h - 16 } }, { a: { x: r.x + r.w * .7, y: r.y + 16 }, b: { x: r.x + r.w * .7, y: r.y + r.h - 16 } });
    }
    const meas = document.createElement("div");
    meas.className = "gd-note gd-meas";
    layer.appendChild(meas);
    const clampv = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const notes = [];
    specs.forEach((sp, si) => {
      const u = gUnion(sp.boxes.map((b) => b.rect)), up = gPad(u, Math.max(...sp.boxes.map((b) => b.pad)));
      const own = sp.boxes.map((b) => gPad(b.rect, b.pad));
      const otherHoles = holes.filter((h) => !own.includes(h));
      const mw = Math.min(sp.mw || 320, W - 2 * M - 18); // 18 = note side padding
      let best = null;
      for (const strict of [true, false]) {
      if (best) break;
      [1, .86, .72, .58].forEach((wf, wi) => {
        meas.textContent = sp.note;
        meas.style.maxWidth = Math.round(mw * wf) + "px";
        const w = meas.offsetWidth, h = meas.offsetHeight;
        sp.sides.forEach((side, sdi) => {
          for (const gap of side === "inside" ? [0] : [34, 52, 78]) for (const al of side === "inside" ? ["c"] : ["c", "s", "e"]) {
            let x, y;
            if (side === "below" || side === "above") {
              x = al === "c" ? up.x + up.w / 2 - w / 2 : al === "s" ? up.x : up.x + up.w - w;
              y = side === "below" ? up.y + up.h + gap : up.y - gap - h;
            } else if (side === "left" || side === "right") {
              y = al === "c" ? up.y + up.h / 2 - h / 2 : al === "s" ? up.y : up.y + up.h - h;
              x = side === "right" ? up.x + up.w + gap : up.x - gap - w;
            } else { x = up.x + up.w / 2 - w / 2; y = up.y + up.h * (mobile ? .58 : .6) - h / 2; }
            x = clampv(x, M, W - M - w); y = clampv(y, M, H - M - h);
            const nr = { x, y, w, h };
            if (side !== "inside" && own.some((o) => gOverlap(nr, o, 6) > 0)) continue;
            if (placed.some((p) => gOverlap(nr, p, 6) > 0)) continue;
            // the clamp above can pull a note back onto its own box or off its side; the checks above catch that
            let cost = sdi * 70 + wi * 18 + gap * .15 + (al === "c" ? 0 : 6);
            const hit = otherHoles.reduce((a, o) => a + gOverlap(nr, o), 0);
            if (strict && hit > 0) continue;
            cost += hit / 12;
            if (side === "inside") cost += 25;
            if (!best || cost < best.cost) best = { cost, nr, side, w, h };
          }
        });
      });
      }
      if (!best) { // nothing free: slide it up from the bottom of the screen until it clears the other notes
        meas.style.maxWidth = Math.round(mw * .7) + "px";
        const w = meas.offsetWidth, h = meas.offsetHeight, x = clampv(u.x, M, W - M - w);
        let y = H - M - h - (barR ? barR.h + 14 : 0);
        while (y > M && placed.some((p) => gOverlap({ x, y, w, h }, p, 6) > 0)) y -= 12;
        best = { nr: { x, y, w, h }, side: "far" };
      }
      placed.push(best.nr);
      notes.push({ sp, si, ...best, u, own });
    });
    meas.remove();

    // draw
    const svg = gd.querySelector(".gd-svg");
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const rr = (r, rad) => `M${f1(r.x + rad)} ${f1(r.y)}h${f1(r.w - 2 * rad)}a${rad} ${rad} 0 0 1 ${rad} ${rad}v${f1(r.h - 2 * rad)}a${rad} ${rad} 0 0 1 -${rad} ${rad}h-${f1(r.w - 2 * rad)}a${rad} ${rad} 0 0 1 -${rad} -${rad}v-${f1(r.h - 2 * rad)}a${rad} ${rad} 0 0 1 ${rad} -${rad}z`;
    let dim = `M0 0H${W}V${H}H0z`;
    holes.forEach((h) => { dim += rr(gPad(h, -1), Math.min(16, h.h / 2, h.w / 2)); });
    let g = `<path class="gd-dim" fill-rule="evenodd" d="${dim}"/>`;
    const dl = (i) => `style="--d:${(anim ? .12 * i : 0).toFixed(2)}s"`;
    const cls = anim ? "gd-ink gd-draw" : "gd-ink";
    let n = 0;
    notes.forEach((nt) => {
      nt.sp.boxes.forEach((b, bi) => {
        const col = GCOL[b.col];
        const pr = gPad(b.rect, b.pad);
        roughBox(pr, 101 + nt.si * 17 + bi * 5).forEach((d, k) => { g += `<path class="${cls}" pathLength="1" d="${d}" stroke="${col}" ${k ? 'stroke-width="2" opacity=".55"' : 'stroke-width="3.6"'} ${dl(n++)}/>`; });
      });
      // arrow from the note to the nearest box
      const nr = nt.nr, nc = { x: nr.x + nr.w / 2, y: nr.y + nr.h / 2 };
      const tgt = nt.sp.boxes.map((b) => gPad(b.rect, b.pad)).sort((a, b) => Math.hypot(a.x + a.w / 2 - nc.x, a.y + a.h / 2 - nc.y) - Math.hypot(b.x + b.w / 2 - nc.x, b.y + b.h / 2 - nc.y))[0];
      const tip0 = { x: clampv(nc.x, tgt.x, tgt.x + tgt.w), y: clampv(nc.y, tgt.y, tgt.y + tgt.h) };
      if (nt.side !== "inside" && nt.side !== "far" && !(tip0.x === nc.x && tip0.y === nc.y)) {
        // pull the tip a few px off the box edge, start at the note edge nearest the tip
        const from = { x: clampv(tip0.x, nr.x, nr.x + nr.w), y: clampv(tip0.y, nr.y, nr.y + nr.h) };
        const dx = tip0.x - from.x, dy = tip0.y - from.y, len = Math.hypot(dx, dy);
        if (len > 22) {
          const ux = dx / len, uy = dy / len;
          g += `<path class="${cls}" pathLength="1" d="${roughArrow({ x: from.x + ux * 8, y: from.y + uy * 8 }, { x: tip0.x - ux * 8, y: tip0.y - uy * 8 }, 300 + nt.si * 13)}" stroke="${GCOL[nt.sp.boxes[0].col]}" stroke-width="3.2" ${dl(n++)}/>`;
        }
      }
    });
    extras.forEach((e, i) => { g += `<path class="${cls} gd-dash" d="${roughLine(e.a, e.b, 700 + i)}" stroke="#fff" stroke-width="2.4" opacity=".75" ${dl(n++)}/>`; });
    svg.innerHTML = g;

    notes.forEach((nt) => {
      const el = document.createElement("div");
      el.className = "gd-note" + (anim ? " gd-pop" : "");
      el.dataset.c = nt.sp.boxes[0].col;
      el.textContent = nt.sp.note;
      el.style.maxWidth = Math.ceil(nt.nr.w - 18) + 3 + "px"; // minus the note padding, plus slack so a fractional text width never wraps
      el.style.left = f1(nt.nr.x) + "px"; el.style.top = f1(nt.nr.y) + "px";
      el.style.setProperty("--rot", ((nt.si % 3) - 1) * 1.6 + "deg");
      el.style.setProperty("--d", (anim ? .12 * (n++) : 0).toFixed(2) + "s");
      layer.appendChild(el);
    });
  }

  initNextUpd();
  initSync();
  boot();
})();
