import { readFile } from 'node:fs/promises';
import { openStore, roomDir, campaignDay, kstDate } from './dashboard-store.mjs';
import { join } from 'node:path';

export function installPersistence({server, runs, send, active, announce}) {
  const store = openStore();
  store.syncSources();
  for (const run of store.loadRuns()) {
    if (run.state === 'running') { run.state = 'complete'; run.speaker = null; run.decision = {kind:'held',label:'중단 · 재검수 필요',reason:'서버가 재시작되어 진행 중인 검수가 중단됐습니다.'}; store.saveRun(run); }
    runs.set(run.id, run);
  }
  const originalSet = runs.set.bind(runs);
  runs.set = (id, run) => { store.saveRun(run); return originalSet(id, run); };
  const original = server.listeners('request');
  server.removeAllListeners('request');
  server.on('request', async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1:43127');
    const allowed = req.headers.host === '127.0.0.1:43127' && (!req.headers.origin || req.headers.origin === 'http://127.0.0.1:43127');
    try {
      if (allowed && req.method === 'GET' && url.pathname === '/api/dashboard' && req.headers['x-review-room'] === '1') {
        store.syncSources();
        return send(res, 200, { snapshot: store.get(url.searchParams.get('date')), dates: store.dates(), today: kstDate(), todayDay: campaignDay(kstDate()) });
      }
      const assets = {'/persistence.js':'persistence.js','/persistence.css':'persistence.css','/offline-worker.js':'offline-worker.js'};
      if (allowed && req.method === 'GET' && assets[url.pathname]) {
        res.writeHead(200, {'Content-Type':url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', 'Cache-Control':'no-store'});
        return res.end(await readFile(join(roomDir, 'dist', assets[url.pathname])));
      }
      if (allowed && req.method === 'GET' && ['/', '/index.html'].includes(url.pathname)) {
        let html = await readFile(join(roomDir,'dist/index.html'),'utf8');
        html = html.replace('</head>', '<script defer src="/persistence.js"></script><link rel="stylesheet" href="/persistence.css"></head>');
        html = html.replaceAll('9개 채널','10개 채널').replaceAll('내일(Day 5)', '기록 불러오는 중').replace('Day 5 개선 분석', '날짜별 개선 분석');
        res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
        return res.end(html);
      }
      for (const handler of original) handler.call(server, req, res);
    } catch (error) { console.error(error); if (!res.headersSent) send(res,500,{error:'저장된 기록을 읽지 못했습니다.'}); else res.end(); }
  });
  const timer = setInterval(() => store.syncSources(), 5000);
  timer.unref();
  server.on('close', () => { clearInterval(timer); store.db.close(); });
  return {store, persist: run => store.saveRun(run)};
}
