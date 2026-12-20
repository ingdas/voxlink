// Play statistics (js/analytics.js, js/features/analytics.js): progression events are queued while you play and go
// out in batches to the collector; offline (or with the collector down) the game plays on as ever and the queue
// waits, survives a reload and goes out once the network is back; a run left unfinished says how far it got; the
// setting turns it all off (and starts off in a browser that asks not to be tracked); a local copy sends nothing
// unless told where to. And the CrazyGames SDK hears how much of the game is done and which figure is in play.
import { suite, saveWith, MEADOW } from './lib.mjs';

const COLLECTOR = 'https://collector.test/e';
const Q = `?debug&analytics=${encodeURIComponent(COLLECTOR)}`;
const mod = p => p.evaluate(async () => { const m = await import('./js/analytics.js'); return { on: m.enabled(), queue: m.pending() }; });
const names = q => q.map(e => e.e);
// the queue empties once the collector has taken it (waitForFunction needs a plain value, not a promise)
const sent = async p => { await p.evaluate(async () => { window.__stats = await import('./js/analytics.js'); }); await p.waitForFunction(() => window.__stats.pending().length === 0, null, { timeout: 8000 }); };
const flush = p => p.evaluate(async () => (await import('./js/analytics.js')).flushNow());
// the collector: records every batch it takes (down: every request fails as if the network were gone)
async function collector(p) {
  const c = { batches: [], down: false };
  await p.route(COLLECTOR, async r => {
    if (c.down) return r.abort('internetdisconnected');
    if (r.request().method() === 'POST') c.batches.push(JSON.parse(r.request().postData()));
    await r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } });
  });
  c.events = () => c.batches.flatMap(b => b.ev);
  return c;
}
function fakeSdk() {
  const cg = window.__cg = { calls: [] };
  const log = (n, a) => cg.calls.push(a === undefined ? n : `${n}:${JSON.stringify(a)}`);
  window.CrazyGames = { SDK: {
    init: () => Promise.resolve(),
    game: {
      loadingStart() {}, loadingStop() {}, gameplayStart() {}, gameplayStop() {}, happytime() {},
      settings: { muteAudio: false }, addSettingsChangeListener() {},
      reportGameCompletedPercentage: n => log('pct', n), setGameContext: o => log('ctx', o), clearGameContext: () => log('ctx', null),
    },
    ad: { requestAd: (t, cb) => setTimeout(() => cb.adError?.('no fill'), 10) },
    data: { getItem: () => null, setItem() {}, removeItem() {}, clear() {} },
    user: { systemInfo: { locale: 'en-US' } },
  } };
}

await suite('analytics', async t => {
  // ---- a visit: session, a run started and finished, sent in a batch ----
  let p = await t.page({ save: saveWith(MEADOW.slice(0, 2)), query: Q });
  let c = await collector(p);
  await t.hideDebug(p);
  let m = await mod(p);
  t.check('on by default, with a session event saying how far the save is', m.on && m.queue[0]?.e === 'session' && m.queue[0].figures === 2 && m.queue[0].first === false, m.queue[0]);
  await p.evaluate(() => window.__voxlink.startLevel(2, false, 'island'));
  await t.app(p, 'playing');
  await t.win(p);
  // (back on the island with the results card: the celebration is over)
  await p.waitForFunction(() => window.__voxlink.ctx.app === 'playing' && document.getElementById('done-card').classList.contains('show'), null, { timeout: 15000 });
  m = await mod(p);
  const start = m.queue.find(e => e.e === 'start'), done = m.queue.find(e => e.e === 'complete');
  t.check('starting a figure: a start event (figure, place, world, how you got there)', start?.lvl === 'mushroom' && start.x === 2 && start.w === 0 && start.arrive === 'island' && start.rebuild === false, start);
  t.check('finishing it: a complete event (first clear, time, hints, par, new stars)', done?.lvl === 'mushroom' && done.first === true && typeof done.time === 'number' && done.par > 0 && done.new >= 1, done);
  t.check('nothing has gone out yet (the first send waits)', c.batches.length === 0);
  await flush(p);
  await sent(p);
  const aid = await p.evaluate(() => window.__voxlink.save.aid);
  t.check('sent in one batch, with the save\'s random install id and the platform', c.batches.length === 1 && c.batches[0].i === aid && /^[0-9a-f]{16}$/.test(aid) && c.batches[0].p === '127.0.0.1', c.batches[0] && { i: c.batches[0].i, p: c.batches[0].p });
  t.check('…session, start and complete, numbered in order', names(c.events()).join() === 'session,start,complete' && c.events().every((e, k) => e.q === k && e.s === c.events()[0].s), names(c.events()));

  // ---- offline: the game plays on, the queue waits and goes out when the network is back ----
  c.down = true;
  await p.evaluate(() => window.__voxlink.startLevel(3, false, 'island'));
  await t.app(p, 'playing');
  await flush(p);
  await p.waitForTimeout(600);
  m = await mod(p);
  t.check('collector unreachable: the game plays on and the event stays queued', m.queue.some(e => e.e === 'start' && e.lvl === 'ladybug') && await p.evaluate(() => window.__voxlink.ctx.app === 'playing'), names(m.queue));
  // a run left unfinished: how far it got
  await p.evaluate(() => document.querySelector('#debug-panel [data-a=ten]').click());
  await p.waitForFunction(() => window.__voxlink.game.placedCount >= 10, null, { timeout: 10000 });
  await p.waitForTimeout(200);
  const placed = await p.evaluate(() => window.__voxlink.game.placedCount);
  await p.evaluate(() => window.__voxlink.ctx.openNexus());
  await t.app(p, 'nexus', 20000);
  m = await mod(p);
  const left = m.queue.find(e => e.e === 'leave');
  t.check('leaving a figure unfinished for the Keeper\'s Isle: a leave event with how far it got', left?.lvl === 'ladybug' && left.reason === 'away' && left.placed === placed && left.n > 0, left);
  await p.waitForTimeout(2300); // (the queue is written to localStorage a moment after an event)
  t.check('…kept in localStorage while it can\'t be sent', (await p.evaluate(() => JSON.parse(localStorage.getItem('voxlink.stats') || '[]').length)) >= 2);
  // a reload while still offline: the queue survives, with the new visit's session added
  c.batches.length = 0;
  await p.reload(); // (the collector's route stays, still down)
  await p.waitForFunction(() => window.__voxlink?.ctx.app === 'title', null, { timeout: 45000 });
  m = await mod(p);
  t.check('a reload: what wasn\'t sent is still queued, and the new visit adds its session', m.queue.some(e => e.e === 'leave') && m.queue.at(-1).e === 'session' && m.queue[0].s !== m.queue.at(-1).s, names(m.queue));
  c.down = false;
  await p.evaluate(() => dispatchEvent(new Event('online')));
  await sent(p);
  t.check('back online: all of it goes out', names(c.events()).join() === 'start,leave,session', names(c.events()));
  await p.close();

  // ---- turned off in Settings ----
  p = await t.page({ save: saveWith(MEADOW.slice(0, 1)), query: Q });
  c = await collector(p);
  await p.evaluate(() => document.getElementById('stats-toggle').click());
  m = await mod(p);
  t.check('turned off: the queue is dropped and nothing is recorded', !m.on && m.queue.length === 0 && await p.evaluate(() => localStorage.getItem('voxlink.stats') === null && window.__voxlink.save.settings.stats === false));
  await p.evaluate(() => window.__voxlink.startLevel(1, false, 'island'));
  await t.app(p, 'playing');
  await flush(p);
  await p.waitForTimeout(400);
  t.check('…and nothing is sent', c.batches.length === 0 && (await mod(p)).queue.length === 0);
  await p.reload();
  await p.waitForFunction(() => window.__voxlink?.ctx.app === 'title', null, { timeout: 45000 });
  t.check('…and it stays off after a reload', !(await mod(p)).on);
  await p.close();

  // ---- a browser that asks not to be tracked; a local copy without ?analytics ----
  p = await t.page({ save: saveWith([]), query: Q, init: [() => Object.defineProperty(navigator, 'globalPrivacyControl', { get: () => true }), null] });
  t.check('Global Privacy Control: statistics start off', !(await mod(p)).on && await p.evaluate(() => window.__voxlink.save.settings.stats === false && !document.getElementById('stats-toggle').classList.contains('on')));
  await p.close();
  p = await t.page({ save: saveWith([]) });
  t.check('a local copy of the game sends nothing unless told where to', !(await mod(p)).on);
  // the privacy notice: a line with a link to the policy on the loading screen and the title screen, and the setting's link
  const notes = await p.evaluate(() => ['#screen-loading .stats-note', '#screen-title .stats-note', '#stats-setting'].map(sel => {
    const el = document.querySelector(sel), a = el?.querySelector('a');
    return { sel, text: !!el?.textContent.trim(), link: /^https:\/\/.+\/privacy$/.test(a?.href || ''), label: a?.textContent.trim() };
  }));
  t.check('the privacy notice with its "Privacy policy" link: loading screen, title screen and Settings', notes.every(n => n.text && n.link && n.label === 'Privacy policy'), notes);
  const title = await p.evaluate(() => { const r = document.querySelector('#screen-title .stats-note').getBoundingClientRect(); return { visible: r.height > 0 && r.bottom <= innerHeight, h: Math.round(r.height) }; });
  t.check("…the title screen's is on screen", title.visible, title);
  t.check("…and a returning player's opening has none (it is for new players)", await p.evaluate(() => !document.querySelector('#screen-cinema .stats-note')));
  await p.close();
  // a new player: the notice stays up through the opening cutscene, in the player's language
  p = await t.page({ save: null, query: '?lang=de', waitFor: 'cinema' });
  await p.waitForTimeout(1500);
  const cine = await p.evaluate(() => { const el = document.querySelector('#screen-cinema .stats-note'), r = el?.getBoundingClientRect(); return { shown: !!r && r.height > 0 && getComputedStyle(el).visibility !== 'hidden', label: el?.querySelector('a')?.textContent, skip: !!document.getElementById('cine-skip') }; });
  t.check('a new player: the notice is up during the opening, translated (Datenschutzerklärung)', cine.shown && cine.label === 'Datenschutzerklärung', cine);
  await p.close();

  // ---- CrazyGames: how much of the game is done, and the figure in play ----
  p = await t.page({ save: saveWith(MEADOW.slice(0, 3)), query: '?debug', init: [fakeSdk, null] });
  await t.hideDebug(p);
  await p.waitForTimeout(300);
  const pct = n => `pct:${n}`;
  let calls = await p.evaluate(() => window.__cg.calls.slice());
  t.check('at boot: the share of figures rebuilt (3 of 50: 6%)', calls.includes(pct(6)), calls);
  await p.evaluate(() => window.__voxlink.startLevel(3, false, 'island'));
  await t.app(p, 'playing');
  await p.waitForTimeout(200);
  calls = await p.evaluate(() => window.__cg.calls.slice());
  t.check('a figure starts: its game context (world, figure)', calls.includes('ctx:{"world":1,"figure":4,"id":"ladybug","rebuilt":false}'), calls);
  await t.win(p);
  await p.waitForFunction(() => window.__voxlink.ctx.app === 'playing' && document.getElementById('done-card').classList.contains('show'), null, { timeout: 15000 });
  calls = await p.evaluate(() => window.__cg.calls.slice());
  t.check('…finished: the share goes up (4 of 50: 8%)', calls.includes(pct(8)), calls);
  await p.evaluate(() => window.__voxlink.ctx.openNexus());
  await t.app(p, 'nexus', 20000);
  calls = await p.evaluate(() => window.__cg.calls.slice());
  t.check('…and the context is cleared on the Keeper\'s Isle', calls.at(-1) === 'ctx:null', calls.slice(-3));
  await p.close();
  p = await t.page({ save: saveWith(['colossus']), init: [fakeSdk, null] });
  await p.waitForTimeout(300);
  t.check('the finale rebuilt: 100%', (await p.evaluate(() => window.__cg.calls)).includes(pct(100)));
  await p.close();
});
