// The play statistics collector (js/analytics.js sends to it): one file, no dependencies, SQLite on a volume.
//
//   POST /e        a batch of events: { i: install, p: platform, m: mobile, ev: [{ e, t, s, q, ...fields }] }.
//                  Sent as text/plain (no CORS preflight). Each (session, seq) is kept once, so a batch sent twice
//                  counts once. Answers 204; 400 for a batch that will never be valid (the game then drops it)
//   GET  /stats    the dashboard (?key=STATS_KEY, &days=30): players, the figure-by-figure funnel, where players stop
//   GET  /export   the raw events as NDJSON (?key=STATS_KEY, &days=30)
//   GET  /privacy  what is collected and why (linked from the game's Settings)
//   GET  /health
//
// No IP address, user agent or cookie is stored: the address only feeds a per-minute rate limit in memory.
// Events older than RETAIN_DAYS are deleted daily.
//
// Env: PORT (3000), DB (/data/stats.db), STATS_KEY (required for /stats and /export), RETAIN_DAYS (400),
//      CONTACT (shown on /privacy)
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const PORT = +(process.env.PORT || 3000);
const DB = process.env.DB || '/data/stats.db';
const KEY = process.env.STATS_KEY || '';
const RETAIN_DAYS = +(process.env.RETAIN_DAYS || 400);
const CONTACT = process.env.CONTACT || 'https://github.com/ingdas/voxlink/issues';
const MAX_BODY = 64 * 1024, MAX_EVENTS = 200, MAX_FIELDS = 1024;
const NAMES = new Set(['session', 'start', 'complete', 'leave', 'world', 'unlock']);
const PER_MINUTE = 60; // requests per address

mkdirSync(dirname(DB), { recursive: true });
const db = new DatabaseSync(DB);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    received INTEGER NOT NULL,   -- ms, server clock
    t INTEGER NOT NULL,          -- ms, the player's clock (offline events arrive late: analyse by this)
    install TEXT NOT NULL,
    session TEXT NOT NULL,
    seq INTEGER NOT NULL,
    name TEXT NOT NULL,
    lvl TEXT,
    x INTEGER,                   -- the figure's place in the campaign
    w INTEGER,                   -- its world
    platform TEXT,
    mobile INTEGER,
    data TEXT,                   -- the event's other fields (JSON)
    UNIQUE (session, seq)
  );
  CREATE INDEX IF NOT EXISTS events_name ON events (name, t);
  CREATE INDEX IF NOT EXISTS events_install ON events (install, name);
`);
const insert = db.prepare(`INSERT OR IGNORE INTO events (received, t, install, session, seq, name, lvl, x, w, platform, mobile, data)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

const str = (v, n = 40) => (typeof v === 'string' && v.length && v.length <= n ? v : null);
const int = v => (Number.isInteger(v) ? v : null);

function ingest(batch) {
  const install = str(batch?.i), platform = str(batch?.p, 80);
  if (!install || !Array.isArray(batch.ev) || batch.ev.length > MAX_EVENTS) return false;
  const now = Date.now(), mobile = batch.m ? 1 : 0;
  let n = 0;
  db.exec('BEGIN');
  try {
    for (const ev of batch.ev) {
      const { e, t, s, q, lvl, x, w, ...rest } = ev || {};
      if (!NAMES.has(e) || !str(s) || int(q) === null || typeof t !== 'number') continue;
      const data = JSON.stringify(rest);
      if (data.length > MAX_FIELDS) continue;
      // a clock far off (a phone set to 1999) falls back to the time it arrived
      const when = Math.abs(t - now) < 400 * 86400e3 ? Math.round(t) : now;
      insert.run(now, when, install, s, q, e, str(lvl), int(x), int(w), platform, mobile, data);
      n++;
    }
    db.exec('COMMIT');
  } catch (err) { db.exec('ROLLBACK'); throw err; }
  return n;
}

// ---------- the dashboard ----------
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const mmss = s => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

function dashboard(days) {
  const since = Date.now() - days * 86400e3;
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const players = one(`SELECT COUNT(DISTINCT install) n FROM events WHERE t >= ?`, since).n;
  const fresh = one(`SELECT COUNT(DISTINCT install) n FROM events WHERE name = 'session' AND t >= ? AND json_extract(data, '$.first') = 1`, since).n;
  const sessions = one(`SELECT COUNT(*) n FROM events WHERE name = 'session' AND t >= ?`, since).n;
  const byPlatform = all(`SELECT platform, mobile, COUNT(DISTINCT install) n FROM events WHERE t >= ? GROUP BY platform, mobile ORDER BY n DESC`, since);
  const daily = all(`SELECT date(t / 1000, 'unixepoch') d, COUNT(DISTINCT install) players, SUM(name = 'session') sessions,
    SUM(name = 'complete' AND json_extract(data, '$.first') = 1) firsts FROM events WHERE t >= ? GROUP BY d ORDER BY d DESC LIMIT 60`, since);

  // figure by figure: who started it, who finished it the first time, who left it unfinished and never came back to finish
  const figs = all(`SELECT x, lvl, w,
      COUNT(DISTINCT CASE WHEN name = 'start' AND json_extract(data, '$.rebuild') = 0 THEN install END) started,
      COUNT(DISTINCT CASE WHEN name = 'complete' AND json_extract(data, '$.first') = 1 THEN install END) finished,
      SUM(name = 'leave') leaves,
      SUM(name = 'start' AND json_extract(data, '$.rebuild') = 1) rebuilds
    FROM events WHERE t >= ? AND lvl IS NOT NULL AND x IS NOT NULL GROUP BY x, lvl, w ORDER BY x`, since);
  const firstRuns = all(`SELECT x, json_extract(data, '$.time') time, json_extract(data, '$.hints') hints, json_extract(data, '$.par') par,
      json_extract(data, '$.fast') fast, json_extract(data, '$.clean') clean
    FROM events WHERE name = 'complete' AND json_extract(data, '$.first') = 1 AND t >= ?`, since);
  const leaves = all(`SELECT x, json_extract(data, '$.placed') placed, json_extract(data, '$.n') n, json_extract(data, '$.reason') reason
    FROM events WHERE name = 'leave' AND t >= ?`, since);
  // where players are now: the furthest figure each one has rebuilt (from the newest session event, or any completion)
  const furthest = all(`SELECT install, MAX(x) x FROM events WHERE name = 'complete' AND t >= ? GROUP BY install`, since);
  const stopAt = new Map();
  for (const f of furthest) stopAt.set(f.x, (stopAt.get(f.x) || 0) + 1);
  const noneDone = players - furthest.length;

  const rows = figs.map(f => {
    const runs = firstRuns.filter(r => r.x === f.x), lv = leaves.filter(l => l.x === f.x);
    const share = median(lv.filter(l => l.n).map(l => l.placed / l.n));
    const reasons = {};
    for (const l of lv) reasons[l.reason] = (reasons[l.reason] || 0) + 1;
    return `<tr><td>${f.x + 1}</td><td>${esc(f.lvl)}</td><td>${f.w + 1}</td><td>${f.started}</td><td>${f.finished}</td>
      <td class="${f.started && f.finished / f.started < 0.6 ? 'bad' : ''}">${pct(f.finished, f.started)}</td>
      <td>${mmss(median(runs.map(r => r.time)))}</td><td>${mmss(runs[0]?.par)}</td><td>${pct(runs.filter(r => r.fast).length, runs.length)}</td>
      <td>${runs.length ? (runs.reduce((n, r) => n + r.hints, 0) / runs.length).toFixed(1) : '–'}</td>
      <td>${f.leaves}</td><td>${share == null ? '–' : `${Math.round(share * 100)}%`}</td>
      <td class="small">${Object.entries(reasons).map(([k, v]) => `${esc(k)} ${v}`).join(', ')}</td>
      <td>${stopAt.get(f.x) || 0}</td><td>${f.rebuilds}</td></tr>`;
  }).join('');

  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kubo's Islands · stats</title>
<style>body{font:14px system-ui;margin:24px;color:#222}table{border-collapse:collapse;margin:12px 0 28px}td,th{padding:4px 10px;border-bottom:1px solid #ddd;text-align:right}
th{background:#f4f1ea;position:sticky;top:0}td:nth-child(2){text-align:left}.bad{background:#ffe1dc}.small{font-size:12px;text-align:left;color:#666}.k{display:inline-block;margin-right:28px}.k b{display:block;font-size:24px}</style>
<h1>Kubo's Islands · play statistics</h1>
<p>Last ${days} days (by the players' clocks). <a href="?key=${esc(KEY)}&days=7">7</a> · <a href="?key=${esc(KEY)}&days=30">30</a> · <a href="?key=${esc(KEY)}&days=365">365</a></p>
<div><span class="k"><b>${players}</b>players</span><span class="k"><b>${fresh}</b>new players</span><span class="k"><b>${sessions}</b>visits</span><span class="k"><b>${noneDone}</b>players with no figure rebuilt yet</span></div>
<h2>Figures</h2>
<p class="small">Started: players who began a run on it (not counting rebuilds). Finished: first-time clears. Left: runs left unfinished (and how far they got, median). Stop here: players whose furthest rebuilt figure is this one.</p>
<table><tr><th>#</th><th>figure</th><th>world</th><th>started</th><th>finished</th><th>rate</th><th>median time</th><th>par</th><th>beat par</th><th>hints</th><th>left</th><th>left at</th><th>why left</th><th>stop here</th><th>rebuilds</th></tr>${rows}</table>
<h2>Platforms</h2><table><tr><th>platform</th><th>device</th><th>players</th></tr>${byPlatform.map(p => `<tr><td>${esc(p.platform)}</td><td>${p.mobile ? 'mobile' : 'desktop'}</td><td>${p.n}</td></tr>`).join('')}</table>
<h2>Days</h2><table><tr><th>day</th><th>players</th><th>visits</th><th>first clears</th></tr>${daily.map(d => `<tr><td>${d.d}</td><td>${d.players}</td><td>${d.sessions}</td><td>${d.firsts}</td></tr>`).join('')}</table>`;
}

const PRIVACY = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Kubo's Islands · privacy</title>
<style>body{font:16px/1.5 system-ui;max-width:640px;margin:32px auto;padding:0 16px;color:#222}</style>
<h1>Kubo's Islands: play statistics</h1>
<p>To find out where the game is too hard, too easy or unclear, Kubo's Islands sends anonymous play statistics to this server. You can turn them off at any time in the game's Settings ("Anonymous play statistics"). They start off in browsers that ask sites not to track (Global Privacy Control or Do Not Track).</p>
<h2>What is sent</h2>
<ul><li>A random number made up by the game the first time it runs and kept in its save, so the visits of one player can be told apart from another's. It says nothing about who you are.</li>
<li>Progress in the game: which figures are started, finished or left, how long they took, how many hints were used, stars and sparks earned, and how far the save is.</li>
<li>Whether the game runs on CrazyGames or elsewhere, on a phone or a computer, and the game's language.</li></ul>
<h2>What is not</h2>
<p>No name, account, e-mail, location, IP address, browser fingerprint or cookie is stored. Your IP address is only used for a moment to keep the server from being flooded, and is never written down.</p>
<h2>How long</h2>
<p>Statistics are kept for at most ${RETAIN_DAYS} days, are only used to improve the game, and are not shared with or sold to anyone.</p>
<h2>Questions</h2>
<p>Contact: <a href="${esc(CONTACT)}">${esc(CONTACT)}</a></p>`;

// ---------- the server ----------
const hits = new Map(); // address -> requests this minute (memory only)
setInterval(() => hits.clear(), 60e3).unref();
const limited = req => {
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  return n > PER_MINUTE;
};
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400' };
const send = (res, code, body = '', type = 'text/plain; charset=utf-8', extra = {}) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra }); res.end(body); };

createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/e') {
    if (req.method === 'OPTIONS') return send(res, 204, '', undefined, CORS);
    if (req.method !== 'POST') return send(res, 405, '', undefined, CORS);
    if (limited(req)) return send(res, 429, '', undefined, CORS);
    let size = 0, chunks = [];
    req.on('data', c => { size += c.length; if (size > MAX_BODY) { send(res, 413, '', undefined, CORS); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (res.writableEnded) return;
      let batch;
      try { batch = JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return send(res, 400, '', undefined, CORS); }
      try { if (ingest(batch) === false) return send(res, 400, '', undefined, CORS); } catch (err) { console.error(err); return send(res, 500, '', undefined, CORS); }
      send(res, 204, '', undefined, CORS);
    });
    return;
  }
  if (req.method !== 'GET') return send(res, 405);
  if (url.pathname === '/health') return send(res, 200, 'ok');
  if (url.pathname === '/privacy') return send(res, 200, PRIVACY, 'text/html; charset=utf-8', { 'cache-control': 'max-age=3600' });
  if (url.pathname === '/stats' || url.pathname === '/export') {
    if (!KEY || url.searchParams.get('key') !== KEY) return send(res, 403, 'forbidden');
    const days = Math.max(1, Math.min(3650, +url.searchParams.get('days') || 30));
    if (url.pathname === '/stats') return send(res, 200, dashboard(days), 'text/html; charset=utf-8');
    const rows = db.prepare(`SELECT * FROM events WHERE t >= ? ORDER BY t`).all(Date.now() - days * 86400e3);
    return send(res, 200, rows.map(r => JSON.stringify({ ...r, data: JSON.parse(r.data || '{}') })).join('\n'), 'application/x-ndjson');
  }
  send(res, 404, 'not found');
}).listen(PORT, () => console.log(`stats collector on :${PORT}, db ${DB}`));

const prune = () => { try { db.prepare('DELETE FROM events WHERE received < ?').run(Date.now() - RETAIN_DAYS * 86400e3); } catch (err) { console.error(err); } };
prune();
setInterval(prune, 86400e3).unref();
