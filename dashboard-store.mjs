import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

export const roomDir = dirname(fileURLToPath(import.meta.url));
export const channelNames = ['유튜브 예시스토리 (@example_story)', '유튜브 예시동물', 'X @example_tech', '인스타 @example_creator', '스레드 @example_creator', '페이스북 Example Creator', '유튜브 예시여행', '인스타 @example_travel', '링크드인 Example Creator', '네이버 블로그'];
const aliases = ['예시스토리', '예시동물', 'example_tech', '인스타', '스레드', '페이스북', '예시여행', 'example_travel', '링크드인', '네이버'];
export function campaignDay(date) { return Math.floor((Date.parse(date + 'T00:00:00Z') - Date.parse('2026-11-24T00:00:00Z')) / 86400000) + 1; }
export function kstDate() { return new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10); }
const plain = text => text.replace(/[*`]/g, '').trim();
function channelIndex(name) {
  if (name.includes('example_travel')) return 7;
  if (name.includes('스레드')) return 4;
  return aliases.findIndex(alias => name.includes(alias));
}

export function openStore(dbPath = join(roomDir, '.openai', 'dashboard.sqlite')) {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS snapshots(date TEXT PRIMARY KEY, day INTEGER NOT NULL, body TEXT NOT NULL, source TEXT NOT NULL, saved_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS imports(source TEXT PRIMARY KEY, hash TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS reviews(id TEXT PRIMARY KEY, body TEXT NOT NULL, updated_at TEXT NOT NULL);`);
  function saveSnapshot(data, source = 'daily-json') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date) || !Number.isFinite(Date.parse(data.date)) || new Date(data.date).toISOString().slice(0,10) !== data.date || campaignDay(data.date) < 1 || !Array.isArray(data.channels) || !data.channels.length) throw new Error('날짜와 채널 수치를 확인하세요.');
    const seen = new Set();
    const channels = data.channels.map(ch => {
      const index = channelIndex(ch.name || '');
      if (index < 0 || seen.has(index)) throw new Error('알 수 없거나 중복된 채널입니다.');
      seen.add(index);
      for (const metric of ['followers', 'views']) if (ch[metric] != null && (!Number.isFinite(ch[metric]) || ch[metric] < 0)) throw new Error('수치는 0 이상의 숫자 또는 null이어야 합니다.');
      return { ...ch, name: channelNames[index], cat: ch.cat || ([0,1].includes(index) ? 'yt' : [6,7].includes(index) ? 'travel' : 'ai') };
    });
    for (let i = 0; i < channelNames.length; i++) if (!seen.has(i)) channels.push({ name: channelNames[i], cat: [0,1].includes(i) ? 'yt' : [6,7].includes(i) ? 'travel' : 'ai', followers: null, views: null, viewsText: '이 날짜에는 미수집', weakness: '확인된 기록 없음', fix: '다음 실측 후 기록' });
    const snapshot = { ...data, day: campaignDay(data.date), goal: data.goal || 2000, channels, source, savedAt: new Date().toISOString() };
    db.prepare('INSERT INTO snapshots VALUES(?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET day=excluded.day,body=excluded.body,source=excluded.source,saved_at=excluded.saved_at').run(snapshot.date, snapshot.day, JSON.stringify(snapshot), source, snapshot.savedAt);
    return snapshot;
  }
  function markdownSnapshot(text, file) {
    const date = text.match(/20\d\d-\d\d-\d\d/)?.[0];
    if (!date) return null;
    const channels = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.startsWith('|')) continue;
      const cols = line.split('|').slice(1, -1).map(plain);
      const index = channelIndex(cols[0] || '');
      if (index < 0 || cols.length < 3 || !/\d/.test(cols[1])) continue;
      const follower = cols[1].match(/([\d,]+)명/);
      const view = cols[2].match(/([\d,]+(?:\.\d+)?)\s*(천)?회/);
      channels.push({ name: channelNames[index], followers: follower ? Number(follower[1].replaceAll(',', '')) : null,
        views: view ? Number(view[1].replaceAll(',', '')) * (view[2] ? 1000 : 1) : null,
        viewsText: cols[2], weakness: cols[3] || '원문 회고 참조', fix: '이 날짜의 구체적 수정안은 일별 JSON 기록으로 추가', metricNote: '원문 첫 조회 수치 · 채널별 기간이 다름' });
    }
    return channels.length ? { date, channels, updatedAt: date + ' · 일별 회고 기록', sourceLabel: file } : null;
  }
  function syncSources(sourceDir = join(homedir(), '.connect-ai-marketer', 'out')) {
    if (!existsSync(sourceDir)) return;
    const files = readdirSync(sourceDir).filter(n => /^day\d+_(retro_input\.md|dashboard\.json)$/.test(n)).sort((a,b) => Number(a.endsWith('.json')) - Number(b.endsWith('.json')) || a.localeCompare(b));
    for (const name of files) {
      const file = join(sourceDir, name);
      try {
        if (statSync(file).size > 2_000_000) continue;
        const raw = readFileSync(file, 'utf8');
        const hash = createHash('sha256').update(raw).digest('hex');
        if (db.prepare('SELECT hash FROM imports WHERE source=?').get(file)?.hash === hash) continue;
        const data = name.endsWith('.json') ? JSON.parse(raw) : markdownSnapshot(raw, name);
        if (!data) continue;
        const existing = db.prepare('SELECT source FROM snapshots WHERE date=?').get(data.date);
        // Explicit daily JSON is authoritative over a prose import for the same day.
        if (name.endsWith('.md') && existing?.source.endsWith('_dashboard.json')) continue;
        saveSnapshot(data, file);
        db.prepare('INSERT OR REPLACE INTO imports VALUES(?,?)').run(file, hash);
      } catch (error) { console.error('대시보드 자료 읽기 실패:', name, error.message); }
    }
  }
  return { db, saveSnapshot, syncSources,
    get(date) { const row = date ? db.prepare('SELECT body FROM snapshots WHERE date=?').get(date) : db.prepare('SELECT body FROM snapshots ORDER BY date DESC LIMIT 1').get(); return row ? JSON.parse(row.body) : null; },
    dates() { return db.prepare('SELECT date,day FROM snapshots ORDER BY date DESC').all(); },
    saveRun(run) { db.prepare('INSERT OR REPLACE INTO reviews VALUES(?,?,?)').run(run.id, JSON.stringify(run), new Date().toISOString()); },
    loadRuns() { return db.prepare('SELECT body, updated_at FROM reviews ORDER BY updated_at').all().map(r => { const parsed = JSON.parse(r.body); return parsed.updatedAt ? parsed : { ...parsed, updatedAt: r.updated_at }; }); }
  };
}
