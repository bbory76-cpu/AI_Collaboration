const local = "http://127.0.0.1:43127";
const api = location.origin === local ? "" : local;
const names = { gemini: "제미나이", codex: "코덱스" };
const icons = { gemini: "✦", codex: "⌘" };

// 10개 채널 실측 비교 데이터 & Day 9 분석 (10/10 ELDO 단일 통합 + @example_story 1.4천 돌파!)
const DASHBOARD_DATA = {
  updatedAt: "2026-12-02 21:30 KST (Day 9 ELDO 10채널 실측)",
  goal: 2000,
  channels: [
    {
      name: "유튜브 예시스토리 (@example_story)",
      cat: "yt",
      followers: 0,
      views: 1339,
      viewsText: "#1 축구 금지장비 1.4천(♥7 · 계속시청 52.9%)",
      weakness: "신규 0구독에서 첫 영상 1.4K 돌파! 단 나열형 소재 + 구독 전환 0명",
      fix: "Day 9: 400m 뒤처지던 대역전 실화(1사건) + 2.5~4초 고퀄 초고속 컷편집"
    },
    {
      name: "유튜브 예시동물",
      cat: "yt",
      followers: 37,
      views: 2700,
      viewsText: "타마 30회(조회율 76.4%·♥2) / 클로버 4회",
      weakness: "타마 30회로 반등했으나 계속시청 21.4%로 첫 1초 이탈(78.6%) 큼",
      fix: "첫 1초 위기/감정 피크 직격 + 100% 2D 지브리 대명작"
    },
    {
      name: "X @example_tech",
      cat: "ai",
      followers: 22,
      views: 176,
      viewsText: "팔로워 22명 · 40건 (Day 8 조회 1회)",
      weakness: "Day 8 보고서형 글 조회 1회 정체",
      fix: "외부 링크·보고서 배제 + 극단적 찬반/밸런스 질문형"
    },
    {
      name: "인스타 @example_creator",
      cat: "ai",
      followers: 20,
      views: 140,
      viewsText: "게시물 28 · 팔로워 20",
      weakness: "팔로워 20명 정체",
      fix: "저장·공유 유발형 4:5 시각 스토리 카드 4장"
    },
    {
      name: "스레드 @example_creator",
      cat: "ai",
      followers: 15,
      views: 971,
      viewsText: "30일 971회 (+46) / 반응 8",
      weakness: "조회 상승 대비 댓글 반응 정체",
      fix: "경험·호기심 1줄 질문 훅 + 타래 1~2줄"
    },
    {
      name: "페이스북 Example Creator",
      cat: "ai",
      followers: 8,
      views: 50,
      viewsText: "친구 8명 · Meta 자동연동 확인",
      weakness: "독립 도달망 부족",
      fix: "인스타 @example_creator Meta 자동 연동 유지"
    },
    {
      name: "유튜브 예시여행",
      cat: "travel",
      followers: 6,
      views: 7200,
      viewsText: "4연속 1천뷰! #9 1,031 / #10 열선좌석 412(상승중)",
      weakness: "28일 7.2천뷰·#10 계속시청 45.9%(+7.1%p↑)이나 구독자 6명 정체",
      fix: "#10 직속 후속 #11 + 댓글 투표·구독 약속 CTA 고정"
    },
    {
      name: "인스타 @example_travel",
      cat: "travel",
      followers: 1,
      views: 745,
      viewsText: "#10 릴스 217회(2배↑!) / 직전 4편 112~125회",
      weakness: "숏포츠 상단 검은 바 훅이 217회 견인! 팔로워 전환(1명) 숙제",
      fix: "릴스 마지막 1.5초 #12 팔로우 예고 + 프로필 고정"
    },
    {
      name: "링크드인 Example Creator",
      cat: "ai",
      followers: 0,
      views: 239,
      viewsText: "팔로워 0 / Day 8 노출 4회",
      weakness: "텍스트 요약 위주로 초기 노출 4회 정체",
      fix: "실제 웹앱/자동화 빌딩 사례 + 댓글 참여형 CTA"
    },
    {
      name: "네이버 블로그",
      cat: "ai",
      followers: 0,
      views: 2345,
      viewsText: "오늘 16 / 전체 2,345 · 댓글 2건 답글 완료!",
      weakness: "실전 가이드 글에 dev37·커션핫소프트 진성 댓글 2건 발생! 이웃 전환 필요",
      fix: "독자 요청(PawReady 3D) 또는 실측 가이드 SEO 정밀 타겟"
    }
  ]
};

const messages = document.querySelector("#messages");
const conversation = document.querySelector("#conversation");
const idle = document.querySelector("#idle");
const idleMessage = document.querySelector("#idle-message");
const localLink = document.querySelector("#local-link");
const typing = document.querySelector("#typing");
const jump = document.querySelector("#jump");
const connection = document.querySelector("#connection");
const roomStatus = document.querySelector("#room-status");
const reviewStatus = document.querySelector("#review-status");
const runCountEl = document.querySelector("#run-count");
const summaryTbody = document.querySelector("#summary-tbody");
const chartEl = document.querySelector("#channel-chart");
const gapsEl = document.querySelector("#channel-gaps");
const analyticsMeta = document.querySelector("#analytics-meta");

let sequence = new Map();
let runsMap = new Map();
let currentMetric = "followers";

// 서버 재시작 직후에도 방금 완료된 토론 정리를 바로 볼 수 있는 기본 기록
const FALLBACK_RUNS = [
  {
    id: "day5-threads-seed",
    channel: "스레드 (@example_creator)",
    title: "40대 비개발자의 30일 AI 1인회사 실험 Day 5 — 9채널 운영 중간 점검과 개선점 3가지",
    scores: [
      { round: 1, score: 76 },
      { round: 2, score: 83 },
      { round: 3, score: 84 }
    ],
    decision: {
      kind: "approved",
      label: "공개 가능 · 84점",
      reason: "링크드인 노출(최근 4건 19~57회) 및 채널별 집계 기간 정확히 표기, 단정 표현 순화 및 로컬 경로 분리 완료. 공개를 막는 오류 없어 게시 가능."
    }
  }
];

function element(tag, text, className) {
  const result = document.createElement(tag);
  if (text) result.textContent = text;
  if (className) result.className = className;
  return result;
}

// 1. 상단 그래프 & 부족한 점 렌더링
function renderChart(metric) {
  currentMetric = metric;
  analyticsMeta.textContent = DASHBOARD_DATA.updatedAt + " · 목표 채널당 " + DASHBOARD_DATA.goal.toLocaleString() + "명";
  const sorted = [...DASHBOARD_DATA.channels].sort((a, b) => b[metric] - a[metric]);
  const maxVal = Math.max(1, ...sorted.map(c => c[metric]));
  chartEl.replaceChildren();
  for (const ch of sorted) {
    const row = element("div", "", "bar-row");
    const label = element("div", "", "bar-label");
    label.append(element("i", "", "dot-cat " + ch.cat), document.createTextNode(ch.name));
    const track = element("div", "", "bar-track");
    const pct = Math.round((ch[metric] / maxVal) * 100);
    const fill = element("div", "", "bar-fill " + ch.cat);
    fill.style.width = (ch[metric] === 0 ? 2 : Math.max(6, pct)) + "%";
    track.append(fill);

    const val = element("div", "", "bar-val");
    if (metric === "followers") {
      const goalPct = ((ch.followers / DASHBOARD_DATA.goal) * 100).toFixed(2);
      val.textContent = ch.followers + "명";
      const sm = element("small", "(" + goalPct + "%)");
      val.append(sm);
    } else {
      val.textContent = ch.viewsText;
    }
    row.append(label, track, val);
    chartEl.append(row);
  }
}

function renderGaps() {
  gapsEl.replaceChildren();
  for (const ch of DASHBOARD_DATA.channels) {
    const item = element("div", "", "gap-item");
    const top = element("div", "", "gap-top");
    top.append(
      element("strong", ch.name),
      element("span", "팔로워 " + ch.followers + "명 · " + ch.viewsText, "gap-stat")
    );
    const weak = element("div", "부족: " + ch.weakness, "gap-weak");
    const fix = element("div", "내일: " + ch.fix, "gap-fix");
    item.append(top, weak, fix);
    gapsEl.append(item);
  }
}

document.querySelectorAll(".tab").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    renderChart(btn.dataset.metric);
  });
});

renderChart("followers");
renderGaps();

// 2. 하단 토론 최종 정리 표 렌더링
function renderSummaryTable() {
  const liveList = [...runsMap.values()];
  const list = liveList.length ? liveList : FALLBACK_RUNS;
  runCountEl.textContent = "검수 " + list.length + "건";
  summaryTbody.replaceChildren();
  if (!list.length) {
    const tr = element("tr", "", "empty-row");
    const td = element("td", "아직 완료된 토론이 없습니다. 토론이 끝나면 자동으로 요약 표가 채워집니다.");
    td.colSpan = 5;
    tr.append(td);
    summaryTbody.append(tr);
    return;
  }
  for (const run of list) {
    const tr = element("tr");
    const scoresText = run.scores?.length
      ? run.scores.map(s => s.round + "회 " + s.score + "점").join(" → ")
      : "채점 중";
    const kind = run.decision?.kind || "running";
    const label = run.decision?.label || "토론 진행 중";
    const shortReason = run.decision?.reason
      ? (run.decision.reason.length > 140 ? run.decision.reason.slice(0, 140) + "…" : run.decision.reason)
      : "제미나이·코덱스가 초안을 검토하고 있습니다.";

    tr.append(
      element("td", run.channel),
      element("td", run.title),
      element("td", scoresText, "score-chain")
    );
    const tdStatus = element("td");
    tdStatus.append(element("span", label, "pill " + kind));
    tr.append(tdStatus);
    tr.append(element("td", shortReason, "summary-reason"));
    summaryTbody.append(tr);
  }
}

// 3. 실시간 채팅 렌더링
function atBottom() {
  return conversation.scrollHeight - conversation.scrollTop - conversation.clientHeight < 90;
}
function scrollToBottom() {
  conversation.scrollTop = conversation.scrollHeight;
  jump.hidden = true;
}
jump.addEventListener("click", scrollToBottom);
conversation.addEventListener("scroll", () => { if (atBottom()) jump.hidden = true; }, { passive: true });

function setConnection(online) {
  connection.dataset.state = online ? "online" : "offline";
  connection.querySelector("span").textContent = online ? "실시간 연결" : "연결 대기";
  roomStatus.textContent = online ? "로컬 전용 실시간 검수 · 9채널 성장 대시보드" : "이 PC의 검수 연결을 찾는 중입니다.";
  idleMessage.textContent = online
    ? "제미나이가 초안을 보내면 두 에이전트의 대화가 시작됩니다."
    : "제미나이가 프로젝트 작업을 시작하면 이 PC에서 검수 연결이 실행됩니다.";
  localLink.hidden = online || !api;
  if (!online) {
    typing.hidden = true;
    reviewStatus.textContent = "재연결 대기";
  }
}

function renderMessage(item) {
  if (item.role === "system") {
    const row = element("div", "", "system");
    row.append(element("strong", item.turn), element("p", item.text));
    return row;
  }
  const row = element("article", "", "message " + item.role);
  const avatar = element("span", icons[item.role], "avatar " + item.role);
  avatar.setAttribute("aria-hidden", "true");
  const body = element("div", "", "body");
  const meta = element("header");
  meta.append(element("strong", names[item.role]), element("span", item.turn));
  const bubble = element("div", "", "bubble");
  bubble.append(element("p", item.text));
  if (item.draft) {
    const details = element("details");
    details.append(element("summary", "검수 문구 펼치기"), element("p", item.draft));
    bubble.append(details);
  }
  body.append(meta, bubble);
  row.append(avatar, body);
  return row;
}

function render(run) {
  runsMap.set(run.id, run);
  const follow = atBottom();
  const previous = sequence.get(run.id) || { count: 0, decision: false };
  idle.hidden = true;
  if (!sequence.has(run.id) && sequence.size) {
    messages.append(element("div", "다음 검수 시작", "system section-marker"));
  }
  for (const item of run.messages.slice(previous.count)) messages.append(renderMessage(item));
  if (run.decision && !previous.decision) {
    const row = element("div", "", "system " + run.decision.kind);
    row.append(element("strong", run.decision.label), element("p", run.decision.reason));
    messages.append(row);
  }
  sequence.set(run.id, { count: run.messages.length, decision: Boolean(run.decision) });
  const speaker = run.state === "running" ? run.speaker : null;
  typing.hidden = !speaker;
  if (speaker) {
    typing.className = "typing " + speaker;
    const animated = element("span", "", "dots");
    animated.setAttribute("aria-hidden", "true");
    animated.append(element("i"), element("i"), element("i"));
    typing.replaceChildren(animated, element("span", names[speaker] + " 답변 작성 중"));
  }
  reviewStatus.textContent = run.decision?.label || "검수 진행 중";
  renderSummaryTable();
  if (follow) scrollToBottom();
  else if (run.messages.length > previous.count || (run.decision && !previous.decision)) jump.hidden = false;
}

function consume(event) {
  if (event.type === "snapshot") {
    const incoming = new Set(event.runs.map(run => run.id));
    if ([...sequence.keys()].some(id => !incoming.has(id))) {
      sequence = new Map();
      runsMap = new Map();
      messages.replaceChildren();
      idle.hidden = false;
    }
    setConnection(event.ready);
    if (!event.ready) return;
    reviewStatus.textContent = "토론 대기";
    event.runs.forEach(render);
    renderSummaryTable();
  } else if (event.type === "review") {
    render(event.run);
  }
}

async function listen() {
  try {
    const res = await fetch(api + "/api/live", {
      headers: { "X-Review-Room": "1" }, cache: "no-store"
    });
    if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("text/event-stream")) throw new Error("연결 실패");
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        let end;
        while ((end = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, end);
          buffer = buffer.slice(end + 2);
          if (frame.startsWith("data: ")) consume(JSON.parse(frame.slice(6)));
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  } catch {
    // Reconnect when the relay starts or the browser resumes.
  }
  setConnection(false);
  setTimeout(listen, 1800);
}
listen();
