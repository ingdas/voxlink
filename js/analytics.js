// Play statistics (which islands are started, finished and left, and how far players get), so the game can be tuned
// where players get stuck: the one place that sends anything off the device. It never gets in the way of play:
//
//   track()   only adds an event to a queue (in memory, and in localStorage when the browser allows it) and returns
//   sending   in batches, later: a timer while the queue has something in it, and a beacon when the tab is hidden
//             or closed. Offline (or a collector that's down, blocked or slow) the queue simply waits, and what's
//             still in it at the end of the visit goes out on the next one
//   repeats   every event carries its session and a sequence number, and the collector keeps each pair once, so a
//             batch sent twice (a beacon whose answer never came, a retry) is counted once
//
// Nothing here throws, logs an error or holds the page up. Off on localhost (the tests) unless ?analytics=<url> says
// where to send; off altogether once the player turns it off in Settings (js/features/analytics.js).

const ENDPOINT = 'https://stats.ingel.ing/e';
export const PRIVACY_URL = 'https://stats.ingel.ing/privacy';
const QUEUE_KEY = 'voxlink.stats';
const MAX_QUEUE = 500; // events kept while they can't be sent (the oldest go first)
const BATCH = 100; // events per request
const FIRST_MS = 8000; // the first send waits until the game is well under way
const EVERY_MS = 30000; // then at most this often while there's something to send
const MAX_BACKOFF_MS = 10 * 60000; // a collector that doesn't answer is asked less and less often, down to this

const local = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode, blocked third-party storage */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* as above */ } },
};
const rid = () => { try { return crypto.randomUUID().replace(/-/g, '').slice(0, 16); } catch { return Math.random().toString(36).slice(2, 18); } };

let url = null; // where to send; null while off
let meta = {}; // sent with every batch: install id, platform, device
const session = rid();
let seq = 0;
let queue = [];
let timer = 0, wait = EVERY_MS, sending = false, writeTimer = 0;

// where the events go: ?analytics=<url> (the tests, a local collector) outranks the built-in collector, which is
// never used from a local copy of the game
function target() {
  let q = null;
  try { q = new URLSearchParams(location.search).get('analytics'); } catch { /* no location */ }
  if (q !== null) return /^https?:\/\//.test(q) ? q : null;
  if (/^(localhost|127\.|\[::1\]|0\.0\.0\.0)/.test(location.hostname) || location.protocol === 'file:') return null;
  return ENDPOINT;
}
// the player's browser asks sites not to track (Global Privacy Control, Do Not Track): statistics start off
export const browserOptOut = () => { try { return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1'; } catch { return false; } };

export function start(o) {
  if (url) return;
  url = target();
  if (!url) return;
  meta = { i: o.install, p: o.platform, m: o.mobile ? 1 : 0 };
  try { queue = JSON.parse(local.get(QUEUE_KEY) || '[]'); } catch { queue = []; }
  if (!Array.isArray(queue)) queue = [];
  addEventListener('pagehide', beacon);
  document.addEventListener('visibilitychange', onHidden);
  addEventListener('online', onOnline);
  schedule(FIRST_MS);
}
// turned off: nothing more is recorded or sent, and what was waiting is thrown away
export function stop() {
  url = null;
  queue = [];
  clearTimeout(timer); clearTimeout(writeTimer);
  local.del(QUEUE_KEY);
  removeEventListener('pagehide', beacon);
  document.removeEventListener('visibilitychange', onHidden);
  removeEventListener('online', onOnline);
}
export const enabled = () => !!url;

export function track(name, data) {
  if (!url) return;
  try {
    queue.push({ e: name, t: Date.now(), s: session, q: seq++, ...data });
    if (queue.length > MAX_QUEUE) queue.splice(0, queue.length - MAX_QUEUE);
    if (!writeTimer) writeTimer = setTimeout(write, 2000);
    if (!timer) schedule(wait);
  } catch { /* never in the way */ }
}

function write() {
  writeTimer = 0;
  if (!url) return;
  if (queue.length) local.set(QUEUE_KEY, JSON.stringify(queue)); else local.del(QUEUE_KEY);
}
function schedule(ms) {
  clearTimeout(timer);
  timer = setTimeout(() => { timer = 0; send(); }, ms);
}
const body = batch => JSON.stringify({ ...meta, ev: batch });

function send() {
  if (!url || sending || !queue.length) return;
  const batch = queue.slice(0, BATCH);
  sending = true;
  let p;
  // text/plain keeps it a "simple" request: no preflight, so one round trip
  try { p = fetch(url, { method: 'POST', body: body(batch), headers: { 'content-type': 'text/plain' }, credentials: 'omit', keepalive: true }); } catch (e) { p = Promise.reject(e); }
  p.then(r => {
    // taken (or refused for good: a malformed batch would only be refused again)
    if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 408 && r.status !== 429)) { done(batch); wait = EVERY_MS; }
    else wait = Math.min(wait * 2, MAX_BACKOFF_MS);
  }, () => { wait = Math.min(wait * 2, MAX_BACKOFF_MS); })
    .finally(() => {
      sending = false;
      if (url && queue.length) schedule(wait === EVERY_MS && queue.length >= BATCH ? 1000 : wait);
    });
}
function done(batch) {
  const sent = new Set(batch);
  queue = queue.filter(e => !sent.has(e));
  write();
}

// the tab is going away (or into the background, where it may never come back): what's waiting goes out with
// sendBeacon, which the browser delivers after the page is gone. It stays queued all the same (whether it arrived
// can't be known); the collector drops it if it comes again.
function beacon() {
  if (!url || !queue.length) return;
  clearTimeout(writeTimer); write();
  try { navigator.sendBeacon?.(url, new Blob([body(queue.slice(-BATCH))], { type: 'text/plain' })); } catch { /* best effort */ }
}
function onHidden() { if (document.visibilityState === 'hidden') beacon(); }
function onOnline() { if (queue.length) { wait = EVERY_MS; schedule(1000); } }

// (the browser tests)
export const pending = () => queue.slice();
export const flushNow = () => { wait = EVERY_MS; schedule(0); };
