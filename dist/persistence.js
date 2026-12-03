// SQLite-backed daily records, with a last-viewed copy for offline reading.
(() => {
  FALLBACK_RUNS.splice(0); // An example Day 5 review is not an actual saved review.
  const toolbar = element('div', '', 'history-toolbar');
  const label = element('label', '기록 날짜 ');
  const select = element('select');
  select.setAttribute('aria-label','날짜별 기록 선택');
  const status = element('span', '기록 확인 중');
  label.append(select);
  toolbar.append(label, status);
  document.querySelector('.analytics-grid').before(toolbar);
  let selected = '';
  let lastData;
  const cacheKey = 'review-dashboard-sqlite-view-v1';
  const reviewKey = 'review-dashboard-reviews-v1';
  const originalChart = renderChart;
  renderChart = metric => {
    originalChart(metric);
    const sorted = [...DASHBOARD_DATA.channels].sort((a,b) => (b[metric] || 0) - (a[metric] || 0));
    [...chartEl.children].forEach((row, i) => {
      row.querySelector('.bar-label').title = sorted[i].name;
      if (sorted[i].name.includes('예시스토리')) row.querySelector('.bar-label').lastChild.textContent = '유튜브 예시스토리';
      row.querySelector('.bar-val').title = sorted[i].viewsText || '';
      if (metric === 'views' && sorted[i].views != null) row.querySelector('.bar-val').textContent = sorted[i].views.toLocaleString() + '회';
      if (sorted[i][metric] == null) {
        row.querySelector('.bar-val').textContent = '미수집';
        row.querySelector('.bar-fill').style.width = '0';
        row.querySelector('.bar-fill').style.minWidth = '0';
      }
    });
  };
  function draw(data, offline = false) {
    data.today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10);
    data.todayDay = Math.floor((Date.parse(data.today + 'T00:00:00Z') - Date.parse('2026-11-24T00:00:00Z')) / 86400000) + 1;
    const s = data.snapshot;
    if (!s) { status.textContent = '이 날짜에는 저장된 실측 기록이 없습니다.'; chartEl.replaceChildren(); gapsEl.replaceChildren(); return; }
    lastData = data;
    Object.assign(DASHBOARD_DATA, s);
    document.querySelector('.chart-card h2').textContent = `📊 ${s.channels.length}개 채널 현황 비교 그래프`;
    document.querySelector('.gaps-card h2').textContent = `🧭 Day ${s.day} 채널별 부족한 점 · 다음 실행 수정안`;
    document.querySelector('.gaps-card .sub').textContent = `${s.date}에 저장한 분석 · 날짜가 바뀌어도 과거 수치를 오늘 수치로 표시하지 않습니다.`;
    renderChart(currentMetric);
    renderGaps();
    analyticsMeta.textContent = `${s.date} · Day ${s.day} 기록 · 오늘 Day ${data.todayDay} · 목표 채널당 ${s.goal.toLocaleString()}명`;
    // Keep source-period text accessible; unknown is never displayed as zero.
    [...gapsEl.children].forEach((row, i) => {
      const ch = s.channels[i];
      row.querySelector('.gap-stat').textContent = `${ch.followers == null ? '구독·팔로워 미수집' : '구독·팔로워 ' + ch.followers + '명'} · ${ch.viewsText || '조회 미수집'}`;
      row.querySelector('.gap-fix').textContent = '다음 실행: ' + (ch.fix || '수정안 미기록');
    });
    const oldValue = select.value;
    select.replaceChildren(element('option','최신 기록'));
    select.firstChild.value = '';
    for (const date of data.dates) { const option = element('option',`${date.date} · Day ${date.day}`); option.value = date.date; select.append(option); }
    select.value = selected || oldValue;
    select.disabled = offline;
    status.textContent = `${offline ? '오프라인 · 마지막 저장 화면' : 'SQLite 저장 · 15초마다 새 기록 확인'}${s.date !== data.today ? ' · 오늘 실측 미수집' : ''}`;
    status.dataset.offline = String(offline);
  }
  async function refresh() {
    try {
      const response = await fetch('/api/dashboard' + (selected ? '?date=' + selected : ''), {headers:{'X-Review-Room':'1'},cache:'no-store'});
      if (!response.ok) throw new Error('기록 연결 실패');
      const data = await response.json();
      if (!data.snapshot) { draw(data); return; }
      try { localStorage.setItem(cacheKey, JSON.stringify(data)); } catch {}
      draw(data);
    } catch {
      try { const data = lastData || JSON.parse(localStorage.getItem(cacheKey)); if (data) draw(data, true); else status.textContent = '서버 연결 필요 · 아직 이 브라우저에 저장한 화면이 없습니다.'; } catch { status.textContent='저장 기록을 읽지 못했습니다.'; }
    }
  }
  select.addEventListener('change', () => { selected = select.value; refresh(); });
  const oldConsume = consume;
  consume = event => {
    oldConsume(event);
    try { localStorage.setItem(reviewKey, JSON.stringify([...runsMap.values()])); } catch {}
  };
  const oldConnection = setConnection;
  setConnection = online => {
    oldConnection(online);
    roomStatus.textContent = online ? '로컬 검수 연결 · SQLite 기록 보존' : '서버 연결 끊김 · 저장된 기록 보기';
  };
  try {
    const reviews = JSON.parse(localStorage.getItem(reviewKey) || '[]');
    reviews.forEach(run => runsMap.set(run.id,run));
    renderSummaryTable();
    const cached = JSON.parse(localStorage.getItem(cacheKey) || 'null');
    if (cached) draw(cached,true);
  } catch {}
  refresh();
  setInterval(refresh, 15000);
  window.addEventListener('online', refresh);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/offline-worker.js').catch(() => {});
})();

// Installation handoffs contain real messages, not scored content reviews.
(() => {
  const previousSummary = renderSummaryTable;
  renderSummaryTable = () => {
    previousSummary();
    const records = [...runsMap.values()];
    const rows = [...summaryTbody.querySelectorAll('tr')];
    records.forEach((record, index) => {
      if (record.type === 'handoff' && rows[index]) {
        const score = rows[index].querySelector('.score-chain');
        if (score) score.textContent = '설치 인계 · 채점 대상 아님';
      }
    });
    const handoffs = records.filter(record => record.type === 'handoff').length;
    if (handoffs) runCountEl.textContent = `검수 ${records.length-handoffs}건 · 인계 ${handoffs}건`;
  };
  renderSummaryTable();
})();
