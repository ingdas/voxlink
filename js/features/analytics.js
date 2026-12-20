import { t } from '../i18n.js';
import * as stats from '../analytics.js';
import * as cg from '../crazygames.js';
import { HOP_SPARKS, GLIDE_SPARKS } from '../sparks.js';
// Play statistics and the portal's view of progress. Two things, both off the game's path:
//   - the CrazyGames SDK is told how much of the game is done (at boot and after every figure) and which figure is
//     being played (attached to feedback sent from the portal), whatever the setting below
//   - anonymous play statistics (js/analytics.js), unless the player turns them off in Settings (they start off in a
//     browser that asks sites not to track). One event per moment that matters for progression:
//       session   once per visit: how far the save is (figures, stars, sparks, half-built figures)
//       start     a run on a figure starts: walked onto its island, by portal, Continue, Rebuild, Restart
//       complete  the figure is rebuilt: time, hints, par, the stars of this run, first time or not
//       leave     a run is left unfinished: how far it got and why (walked to another island, went to the Keeper's
//                 Isle or the title, restarted, closed the game)
//       world     a world rebuilt for the first time (the finale is the last world's)
//       unlock    Kubo's lift (10 sparks) and glide (30)
//     The install id is a random one kept in the save (so the portal's cloud copy keeps it across devices); nothing
//     else about the player is sent.
//   - the notice CrazyGames asks of a game that collects data beyond its SDK's (a privacy policy, shown to new players
//     without getting in their way): one line with a link to the policy on the loading screen (index.html), the title
//     screen and, for a new player, through the opening cutscene; the policy itself is on the collector (/privacy)

export function init(ctx) {
  const { $, save, persist, game, LEVELS, CHAPTERS, parTime } = ctx;
  const done = l => !!save.stars[l.id]?.done;
  const figures = () => LEVELS.filter(done).length;
  const totalStars = () => LEVELS.reduce((n, l) => { const s = save.stars[l.id]; return n + (s ? !!s.done + !!s.fast + !!s.clean : 0); }, 0);
  const levelOf = x => (typeof x === 'number' ? LEVELS[x] : x);

  // ---- the portal: progress and the figure in play ----
  // 100 % is the finale (the Keeper Colossus), as the SDK's docs ask; until then the share of figures rebuilt
  const reportProgress = () => cg.completed(done(LEVELS[LEVELS.length - 1]) ? 100 : Math.min(99, (figures() * 100) / LEVELS.length));
  reportProgress();
  cg.onLateReady(reportProgress);

  // ---- the setting ----
  if (save.settings.stats === undefined) save.settings.stats = !stats.browserOptOut();
  const turnOn = () => {
    if (!save.aid) { save.aid = (crypto.randomUUID?.() || `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 16); persist(); }
    stats.start({ install: save.aid, platform: cg.onPlatform() ? 'crazygames' : location.hostname, mobile: ctx.mobile });
    const half = Object.values(save.sessions || {}).filter(s => s?.placed?.length).length;
    stats.track('session', {
      first: !save.seen.prologue, figures: figures(), stars: totalStars(), unlocked: save.unlocked,
      sparks: ctx.totalSparks(), half, lang: document.documentElement.lang || '', puzzler: !!save.settings.puzzler,
    });
  };
  $('set-safe').closest('.setting').insertAdjacentHTML('afterend', `
    <div class="setting" id="stats-setting"><span><span>${t('stats.title')}</span><small class="set-note">${t('stats.desc')}
      <a href="${stats.PRIVACY_URL}" target="_blank" rel="noopener">${t('stats.privacy')}</a></small></span>
      <button class="toggle" id="stats-toggle" aria-label="${t('stats.title')}"><i></i></button></div>`);
  // the notice: on the title screen, and over a new player's opening (the loading screen has its own, in index.html)
  const note = `<p class="stats-note"><span>${t('stats.notice')}</span> <a href="${stats.PRIVACY_URL}" target="_blank" rel="noopener">${t('stats.privacy')}</a></p>`;
  document.querySelector('#screen-title .title-bottom').insertAdjacentHTML('beforeend', note);
  if (!save.seen.prologue) $('screen-cinema')?.insertAdjacentHTML('beforeend', note);
  for (const a of document.querySelectorAll('.stats-note a')) a.addEventListener('click', e => e.stopPropagation());
  const tog = $('stats-toggle');
  const sync = () => tog.classList.toggle('on', !!save.settings.stats);
  sync();
  tog.addEventListener('click', e => {
    e.stopPropagation();
    save.settings.stats = !save.settings.stats;
    sync();
    persist();
    tog.blur();
    if (save.settings.stats) turnOn(); else { run = null; stats.stop(); }
  });

  // ---- runs ----
  // the run on the figure in play (null between figures, on a finished one, and in the Workshop or the Garden)
  let run = null;
  const where = l => ({ lvl: l.id, x: l.index, w: l.chapter });
  function leave(reason) {
    if (!run) return;
    const l = run.level;
    run = null;
    if (game.level !== l) return; // (only what the loaded figure says can be trusted)
    stats.track('leave', { ...where(l), reason, placed: game.placedCount, n: game.voxels?.length ?? 0, time: Math.round(game.elapsed || 0), hints: game.hintsUsed || 0 });
  }
  // the pagehide listener goes in before the one that sends the queue, so a run left by closing the game goes with it
  addEventListener('pagehide', () => leave('close'));
  if (save.settings.stats) turnOn();

  ctx.hooks.start.push((l, o) => {
    if (l.kind) { leave('away'); cg.context(null); return; }
    leave(run?.level === l ? 'restart' : o.arrive === 'keep' ? 'walk' : 'away');
    cg.context({ world: l.chapter + 1, figure: l.indexInChapter + 1, id: l.id, rebuilt: done(l) });
    if (o.built) return; // a finished figure standing built: no run until Rebuild
    run = { level: l };
    stats.track('start', {
      ...where(l), arrive: o.arrive, resumed: o.resumed, rebuild: done(l),
      tutorial: l === LEVELS[0] && !o.resumed && !save.seen.tutorial && !done(l), puzzler: !!save.settings.puzzler,
    });
  });
  // anything else that puts a different island up (the title's showcase) or clears it away (the Keeper's Isle, the
  // Garden, the Museum) ends the run
  const load = game.load.bind(game), unload = game.unload.bind(game);
  game.load = (x, ...rest) => { if (run && levelOf(x) !== run.level) { leave('away'); cg.context(null); } return load(x, ...rest); };
  game.unload = (...a) => { leave('away'); cg.context(null); return unload(...a); };

  ctx.hooks.complete.push((st, l) => {
    if (l.kind) return;
    run = null;
    const prev = save.stars[l.id] || {}, par = parTime(l);
    const fast = Math.round(st.time) <= par, clean = st.hints === 0;
    const worldBefore = CHAPTERS[l.chapter].levels.every(done);
    stats.track('complete', {
      ...where(l), time: Math.round(st.time), hints: st.hints, par, first: !prev.done, fast, clean,
      new: !prev.done + (fast && !prev.fast) + (clean && !prev.clean), puzzler: !!game.puzzler,
    });
    // after main.js has written the stars down
    queueMicrotask(() => {
      if (!worldBefore && CHAPTERS[l.chapter].levels.every(done)) stats.track('world', { w: l.chapter, stars: totalStars(), figures: figures() });
      reportProgress();
    });
  });

  // ---- Kubo's lift and glide ----
  const spark = game.events.spark;
  game.events.spark = (...a) => {
    const before = ctx.totalSparks();
    spark(...a);
    const now = ctx.totalSparks();
    for (const [what, n] of [['hop', HOP_SPARKS], ['glide', GLIDE_SPARKS]]) if (before < n && now >= n) stats.track('unlock', { what, sparks: now, ...(game.level ? where(game.level) : {}) });
  };
}
