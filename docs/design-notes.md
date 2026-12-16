# Design notes

## 2026-10-21 · All blocks at once vs. parts

**Question.** Big figures were built in *parts*: only the current part's blocks were on the island and
the next part rained down when it was finished. Would putting **all blocks on the island at once**
(optionally with power-ups against crowding) play better?

**Method.** `tools/design-sim.mjs` simulates a human-like player on the real figures and puzzle
trees: it knows the open bubble numbers (HUD), notices blocks within 14 m, must walk within 4.5 m to
read a block's numbers, remembers its last 8 reads, sees the "fits now" glint within 9 m, carries 4
blocks and walks at 6.2 m/s. 12 seeds per variant. *Wasted reads* = blocks inspected that could not
fit, a proxy for the "too crowded / too many numbers" feeling.

| Colossus (330 blocks)                   | time   | walking | wasted reads / link |
|-----------------------------------------|--------|---------|---------------------|
| parts, scattered over the whole island  | 48 min | 12.0 km | 0.47 |
| all at once, random                     | 56 min | 10.7 km | **2.89** |
| all at once + magnet tool               | 53 min |  9.6 km | 2.90 |
| all at once, zoned by part              | 45 min |  7.9 km | 2.28 |
| **all at once, zoned + zone-aware HUD** | 28 min |  5.9 km | **0.24** |
| …plus magnet tool                       | 26 min |  5.2 km | 0.24 |

Windmill (70), Whale (84), Dragon (118) and Octopus (122) show the same ordering (−25 to −40 % time).

**Findings.**
- Plain "all at once" is *worse*: 3–6× more irrelevant numbers to read. Crowding is real.
- A magnet / power-up alone barely helps crowding; it only saves walking.
- **Spatial organisation is what matters**: each part's blocks in their own *district* of the island,
  plus a HUD compass telling you which district is active, beats both the old parts and plain
  all-at-once on every metric — while still giving the freedom and overview of having everything
  on the island from the start (no waiting for blocks to rain in).

**Decision.** All blocks are placed at once, grouped into colour-flagged *districts* (one per
part, the first one facing the spawn). No bubbles are held back; parts remain as milestones with a
celebration. A district compass points to the active district. A **Magnet** tool (charges earned
by linking) pulls every block that fits right now within 10 m into the backpack.

## 2026-10-21 · Follow-up experiments (same simulator, districts + magnet)

| Change (Colossus, 330 blocks)                         | time    | walking |
|-------------------------------------------------------|---------|---------|
| baseline, linking within 4 m of the pedestal          | 26.0 min | 5.2 km |
| link from ~11 m (what the game already allows)        | 21.9 min | 3.7 km |
| + backpack of 6                                       | 20.4 min | 3.3 km |
| + backpack of 8                                       | 20.0 min | 3.2 km |
| link 11 m + island radius × 0.8                       | 17.5 min | 2.3 km |
| longer reading distance (floating number labels)      | slower: more irrelevant numbers read |

**Decisions.** Walking dominates play time, so islands for big figures are ~15 % smaller
(`R = max(12 + 0.95·√n, footprint + 12)`). The backpack stays at 4: 6–8 slots only gain 5–8 %
and crowd the HUD on phones. No floating number labels: the "fits now" glint already does the
useful part, more visible numbers only add noise.

## 2026-10-21 · Tools: chain links and Kubo Express

- **Chain links.** Blocks in the backpack that belong directly on the block you just linked now fly
  in by themselves, one after another with rising pitch ("Chain ×3!"). It removes repetitive aiming
  and rewards collecting neighbouring numbers together.
- **Kubo Express.** Linking from anywhere (no walk back to the figure) cut simulated play time by
  33 % (Colossus), 19 % (Dragon) and 9 % (Windmill). Unlimited, it would remove the rhythm of
  returning to watch the figure grow, so it is a limited tool: one charge per 20 links (max 2) on
  figures with districts. It sends every carried block that fits to its bubble (key F / plane button).
- Tools now: Hint (costs the no-hint star), Magnet (R, every 12 links), Kubo Express (F, every 20
  links), plus the Keeper's updraft on tall figures.

## 2026-10-21 · Chain links: one rule

Playtest: it wasn't clear when carried blocks went onto the figure by themselves. Only the blocks that belonged
right on the block you had just linked did, which you can't see; a carried block whose bubble was already
open stayed in the backpack, even though it looked just the same (green). Now linking any block brings along
every carried block that fits, and the ones those open up, so the rule is "everything green goes in". The
backpack line says so ("Click one of bubbles 4, 12: they all link") and Kubo points it out the first time.
Kubo Express keeps its point: it does the same from anywhere, without the walk back. Puzzler mode keeps the
old rule, since it never shows what fits.

The tool buttons also say more: a ring fills towards the next charge (charges are no longer counted while a tool
is full), a key cap shows H / R / F on desktop, "+1 Magnet" shows under the button on a new charge, and a tool
glows green while using it would do something.

## 2026-10-21 · Worlds with their own identity

Every chapter used the same round island with box plateaus; only colours changed. Each world now
has its own layout, landmarks, sky, music, ambience and one gentle twist:

| World | Layout & landmarks | Twist |
|---|---|---|
| Meadow | stepped terraces, pond with bridge, cottage, fences, hay bales | none (tutorial baseline) |
| Frost | archipelago of islets joined by ice bridges, igloo, aurora | slippery frozen lake |
| Reef | sand crescent around a shallow lagoon, piers, sea stacks, sunset | wading slows you |
| Starfall | floating islets over a cloud sea, crystals, moon & ringed planet | low gravity + jump pads |
| Storm | ruined pillar ring and arches on a windswept plateau, vortex sky | gentle wind gusts |

A reachability check (flood-fill + jump/step rules) confirms every block on every level can be
reached, also after combining the new layouts with districts.

## 2026-10-21 · 50 figures

The campaign grew from 20 to 50 figures: 10 per world instead of 4. Each world still ramps from small
to its finale (Windmill, Polar Bear, Whale, Star Dragon, Keeper Colossus), and the new figures fill the
gaps in that ramp, so every world opens with a short figure (11–38 blocks) after the previous finale.
Story lines that point at the next figure ("One figure left…", "I can see the Colossus") stay right
before it. Total par time is about 6 hours (was about 2.5).

- **Saves.** `unlocked` counts figures in campaign order, so old saves are migrated once
  (`save.campaign = 2`): everything up to the furthest figure the player had reached opens up,
  including the new figures before it.
- **Map.** Each chapter band is as tall as its number of islands.
- **Garden.** 50 pedestals don't fit one ring at a comfortable size (it would need a 43 m radius), so
  the first two chapters stand on an inner ring and the last three on an outer ring, both open to the
  south. This also fixed the fifth chapter's figures, which had no gallery angle and never appeared.
- **Island difficulty** follows the figure's position within its chapter (`chapterProgress`, 0–1)
  instead of its index, so ten figures per chapter don't max it out early.

## 2026-10-21 · Ten worlds of five

Ten figures per world made each world long (up to an hour of par time) before the scenery changed, so
every world was split in two: 10 worlds of 5 figures, each ending on its biggest figure. The figure order
is unchanged, so saves (which count figures in order) carry over as they are.

| New world | Between | Layout & landmarks | Twist |
|---|---|---|---|
| Windmill Farm | Meadow → Frost | fenced crop fields, red barn and silo, a turning windmill, sheep | hay trampolines onto tall hay stacks |
| Frostwood | Frost → Reef | dense snowy pines, log cabin, a frozen stream | deep snowdrifts slow you; the stream is slippery |
| Shipwreck Cove | Reef → Starfall | rocky crescent round a deep bay, a half-sunk wreck, tide pools | giant clams toss you onto rock stacks |
| Moon Isle | Starfall → Storm | cratered moon over the void, moon base, Earth in the sky | very low gravity (0.42 g): one jump reaches the mesas |
| Gale Cliffs | Starfall/Moon → Storm | chalk sea cliffs, terraced hills, dry-stone walls, cottages, kites | wind gusts |

Bounce pads (farm, cove) reuse Starfall's launch maths with normal gravity; every pad was checked to land
the player on its target. The share of blocks placed up high and the island difficulty were rescaled for
twice as many chapters (`chapter * 0.04` and `chapter * 0.16`), so each figure keeps its old values.

## 2026-10-21 · Patterned blocks, workshop worlds, no daily figure

- **Patterned blocks.** Five new palette colours carry a face pattern drawn by the voxel shader: glossy
  apple red, toadstool red with light dots, ladybug red with dark spots, blue glass and yellow glass. They
  make small figures read at a glance (the mushroom's dots, the ladybug's spots, lamps, visors, domes) without
  extra blocks. The pattern is placed from each face's position in its atlas tile, so it shows on game
  blocks, thumbnails, the garden and the cutscenes alike; the workshop uses the same shader on its blocks.
  The apple was rebuilt rounder (31 blocks) and became the Meadow's finale.
- **Workshop worlds.** Custom figures can stand on any of the ten worlds. Share codes stay readable: codes
  for the first four worlds are still version 1 (2-bit theme); the others are version 2 (4-bit theme).
- **Daily figure removed** (code, styles and its 17 strings per locale). Old saves lose their daily stats.

## 2026-10-21 · Walking between figures

A generic level select broke the feeling of being on the islands, so you now walk from figure to figure.

- **Waystones.** Every island shows its world's other four figures on pedestals around the rim, ordered from
  the spawn: later figures clockwise, earlier ones counter-clockwise. Finished figures stand in miniature,
  the next one to play is a glowing silhouette with a "?", later ones are locked. A gate on the far side
  leads to the next world. Walking into a pedestal (or through the gate) opens the figure's briefing;
  Back returns you to the island. Starting another figure while one is half built warns that its progress
  is lost.
- **After a figure** the results panel's main button is "Walk on": you're back on the island with the
  finished figure, the puzzle HUD steps aside, the next waystone lights up and an edge arrow points to it.
- **Map → world select.** One island per world (the figure you're on there, five progress pips); the
  title's Play goes straight to your next figure's briefing.
- Waystones are placed with the same free-ground test as loose blocks, which then keep clear of them.

## 2026-10-21 · Archipelagos instead of waystones

The waystones (every figure island showing the world's other figures in miniature) gave too much away and
still felt like a menu. Each world is now one walkable archipelago (`js/archipelago.js`):

- A small **hub island** with the world's portal on its south side; a causeway runs north to a boardwalk, and
  a spur leads from it into the south side of each **figure island**, which sit in a row. The spur lands
  where every island layout already keeps a clear path to the pedestal, so no island needed rotating.
- **Only one figure island is active.** The whole archipelago is shifted so the active island sits at the
  origin (what all the game's figure logic expects); walking onto another island just moves that shift and
  loads its puzzle (1–12 ms), so the walk is continuous. Islands are built once per world (40–150 ms) as
  "parts" without their own sky, sea or lights; the hub provides those, and the sun's shadow follows you.
- **Blocks stay on their island**: while you carry any, the active island's shore holds you back, bridge
  included ("drop them before you cross"). Dropped blocks always land on the active island.
- **Every figure keeps its own saved run** (`save.sessions`), so you can leave a half-built figure.
- **Locked islands** have a gate on their spur. **Teleporting** only happens between worlds, by the portal
  (it opens the world select; Back returns you to the island).
- The briefing screen is gone; a figure's intro line is Kubo's bark the first time you step onto its
  island. The Puzzler toggle moved to Settings.

Long walks, fixed two ways: the islands stand in **two staggered rows** (odd figures in front, even figures
behind the gaps, their bridges running between the front islands), which halves the spread (Frost: 125 m →
63 m from the middle to the furthest island), and the bridges are **breeze lanes** (a glowing stripe; you move
2.4× faster on them, ~17 m/s running). The longest hub-to-figure trip is now about 8 seconds.

## 2026-10-21 · Rails, the first door, a beacon and live tutorial feedback

- **Rails** run along every open edge of every bridge (two bars on posts), with openings only where a bridge
  meets land or another bridge; the boardwalk's ends are railed too. The dotted "breeze lane" stripe is gone
  (the speed boost stays).
- **The first island's door**: the bridge off the Sprout's island has a door that stays shut until the Sprout
  is rebuilt, so a new player can't wander off mid-tutorial. Entering the Meadow before that starts you on
  that island rather than the hub.
- **Where next**: a tall column of light with a "?" stands over the next figure's island (over the portal once
  the world is done), and an edge arrow points there whenever it's out of view.
- **Tutorial feedback**: the coach shows your actual keys and lights each one the moment you use it (W A S D,
  Space, right-click/Q, H); the look and walk steps show a bar that fills as you go and advance as soon as
  it's full.

## 2026-10-21 · Kubo on the islands

Kubo is now a character in the world (`js/features/companion.js`): the yellow Keeper cube floats at your side
on every island, bobbing, blinking and turning to look at you. Everything he explains comes from him: the
tutorial steps (with the lighting-up keys and the progress bar), tips, a figure's intro line the first time you
step onto its island, where to go next, and why a bridge or door is closed. When he has something to say he
drifts into view ahead of you and to the right (clear of the first tutorial block), and a speech bubble with a
tail hangs above his head; if he's out of view the bubble docks at the bottom with his face. Quick feedback
("too far away", "recharging") stays a toast. He steps aside in cutscenes, menus, the celebration and Kubo's
Garden (which has its own Kubo statue).

## 2026-10-22 · The Keeper's Isle: a world select you walk

The world select was the last menu between the worlds: a scrolling map you clicked. It is now a place, the
**Keeper's Isle** (`js/nexus.js`, `js/features/nexus.js`), and you stay in first person all the way from one world
to the next.

- **Layout.** A floating plaza (radius 10 m) over a golden cloud sea, with the Keeper's Lantern in the middle. Eleven
  islets stand in a ring 28 m out, each joined to the plaza by a bridge in its world's style (barn-red fence, ice,
  bamboo, glowing crystal…): one per world, clockwise in world order, and Kubo's Garden in the south. Islets are
  built with each world's own ground colours, trees and rocks (a new `gate` layout), so the ring reads as a sampler
  of the worlds; everything floats, which also lets the sea worlds and the void worlds sit side by side.
- **Portals.** Each islet's portal stands on its far side, facing the plaza, its window showing the world's sky over
  its ground. Walking into it travels there; the world's own portal (on its middle island) brings you back out of
  that portal on the isle. A short flash of light covers each switch (the isle builds in ~45 ms, a world's
  archipelago in 40–150 ms), and the camera glides out of the portal you came through.
- **What the map showed now stands in the world.** Rebuilt figures stand in miniature on four pedestals per islet
  (gold for three stars) with the world's finale on top of its portal, the Lantern lights an orb per finished world
  (gold when crowned), a sign at each bridge head gives the world's number, name and stars, and a card names the
  world, its stars and its figures (the unfound ones as "?") when you're on its bridge or islet. A column of light
  stands over the portal of the world you're up to.
- **Opening a world.** A world that isn't open yet keeps a gate on its bridge and a dark, sleeping portal; Kubo
  says which world wakes it. Finishing a world's last figure ("On to …") takes you to the isle facing the next
  world: its gate sinks into the bridge and its portal wakes.
- The Garden's arch replaces the map's Garden button (leaving the Garden brings you back out of the arch); the
  ending's replay moved to the isle's pause menu. Kubo explains the isle the first time you arrive.
- Kubo's companion only hid itself during a world's frames, so on the isle (and in the Garden) it kept claiming
  his lines while invisible; it now re-checks whether it should be shown whenever it's asked.

## 2026-10-30 · The first minute: the first link comes first

A playtest of a fresh first launch (a bot playing at a human pace, never skipping) put the first link at **53 s**:
a 22 s opening, 15 s of Kubo's four wake-up lines, then look / walk / jump drills that turned the player away from
the block placed in front of them (on a phone the grab step came up facing the river, the pedestal off screen), and
drop / hint drills after it. The same run now links at about **25 s** (control at 16 s).

- **Opening: 21.8 s → 15.3 s.** Both shots stay (the Colossus loses the storm, the storm smashes the Sprout) with
  two captions instead of four. A first cut to 9.6 s felt rushed: each beat (the push-in on the Colossus, the
  shatter, the descent onto the Sprout, waking up) needs a moment to land, so they got most of their time back and
  only the extra captions stayed out.
- **Kubo says one line** (his hello); the rest of his intro was either the cutscene again or the mechanic told
  before it's seen. A click, E, Space, a step or six seconds end it.
- **Grab and link first**, with the block still in front of you. Looking and walking are never locked; the look
  and walk steps (with their bars) only show after the first link if they're still to learn.
- **No jump, drop or hint drills.** Jumping waits for the first place it's needed (the Tulip's updraft tip), drop
  is explained the first time the backpack is full, and the hint after 15 s without a link (each once, ever). The
  drop drill used to have you grab a block that didn't fit, so the first thing it practised was a failure.
- **No step outlives the figure.** Linking every block while the drop step was up left "Grab another block, then
  drop it" on a finished island (and the figure ran at 0:00, since the clock waits for the tutorial). Finishing the
  figure now clears the tutorial; dropping the block during the link step goes back to the grab step.

### The first minute, part two: weight, legibility, momentum, a quiet screen

From the same playtest's frames:

- **Links had little weight** (a block flies over, the counter ticks). Now the two matching numbers slide together
  where the blocks join, merge into one and pop; on the first figure the last 28% of each flight runs at 0.3× for
  0.3 s (off with reduced motion), a bell an octave up rings over the existing rising chime, Kubo hops and spins,
  and the very first link ever gets a line ("Click! A perfect match!…", which also says what the skipped intro line
  used to explain, now that it has been seen).
- **Hard to read**: the first block lay with its number on its side, the pedestal's bubble was a dot, and on a phone
  Kubo's bubble sat right over the pedestal bubble it was pointing to (on desktop it hid the hint toast). The first
  block now turns its number to you, upright and tipped towards your eyes; during the grab and link steps the bubbles
  are 1.45× and beat. Kubo's bubble tries its spots in order (above his head, beside him on either side up in the sky
  or level with him, docked in the middle or at either edge) and takes the first that covers none of the open
  bubbles, the blocks that fit within 9 m or the toast, staying put while its spot is still clear. The toast also
  draws above it.
- **Dead air after the first win**: a small card, one line, an arrow at the screen's edge. Now you get control back
  facing this island's bridge, Kubo flies ahead to it and waits until you're within 4 m, the Sprout's door swings
  open (it used to snap open while you were in the celebration), and the stars that are new fly from the card into
  a world star count added to the top pill.
- **A busy screen before anything happened** (progress, bubble list, backpack, hint, jump). On the first play each
  comes in when it's first needed: backpack at the first grab, progress / bubble list / jump at the first link, the
  hint once the tutorial is over or Kubo brings it up.


## 2026-11-02 · The first five minutes on CrazyGames: ten players, ten devices

**Method.** Bots played the first five minutes as ten players, inside the frame CrazyGames embeds the game in: a
crazygames.com page with a header and a long page below, the game served from a game-files host, and a stand-in
SDK served from the real SDK URL (lifecycle calls logged, interstitials that play for 15 s behind a frequency cap).
Each player had their own device, input and pace: a child on a school Chromebook (trackpad, portal mute, presses
Space before clicking the game), a speedrunner on a gaming PC (skips everything, sprints), an iPhone held upright
first, a budget Android on slow 4G, an iPad (desktop-class user agent), a 68-year-old on a 150 %-scaled laptop
(arrow keys, slow reader, tries the bubble before the block), a MacBook trackpad user who clicks outside the frame
mid-figure, a Japanese gamepad player, a German teenager on an iPhone SE who switches apps and gets an early ad,
and an Arabic returning player whose save is in SDK.data.

| | control | first link | Sprout | on the Tulip's island | Tulip |
|---|---|---|---|---|---|
| watched the opening (7 players) | 21–28 s | 27–34 s | 57–79 s | 77–100 s | 3:00–4:40 |
| skipped it (3 players) | 7–9 s | 11–13 s | 30–51 s | 49–70 s | 2:10–3:10 |

Loading: 61 requests, 0.72 MB gzipped (1.05 MB in Japanese, which adds its font subsets).

**Found and fixed.**
- **The keyboard stayed with the portal's page.** Until the player clicked into the frame, Space scrolled the
  CrazyGames page by 670 px, pushing the game out of view (the browser then stops drawing it, so the opening froze
  off-screen), and the opening's Esc did nothing. The game now takes focus as it loads.
- **Arrow keys, Space and Page/Home/End scrolled the portal's page** even with the game focused: an iframe that
  can't scroll hands the scroll to its parent. They never scroll anything now (fields, sliders and Space on a
  focused button keep their keys).
- **An interstitial a minute in.** The first break that asks for an ad is the end of the tutorial figure, about a
  minute in (30–80 s); with a short frequency cap or no preroll, a newcomer got an ad right there. There is no
  midgame request in a session's first three minutes of play now; the first one comes after the Tulip.
- **A returning player out of the portal had no lead.** Continue takes you through the world's portal onto the
  middle island, 60 m from the figure you're up to, with only the light column far off and a bridge straight ahead
  that may be gated. Kubo now leads the way there along the causeway and boardwalk, as he does after a figure.
- **A gamepad couldn't skip the opening**: Start and B did nothing, and A only moved focus to Skip. Skip is now the
  opening's primary button (A or Start), and its Esc keycap hides in gamepad mode.

**Seen, not changed.**
- On short phones (320–360 px tall) the backpack covers blocks lying right at your feet; looking down or stepping
  back shows them. Players held phones the right way round after the turn-your-device screen.
- In gamepad mode Kubo says "press X", but the focus label and backpack line still say "Click to link" (needs pad
  wording in every locale).
- Holding forward towards Kubo when he leads can run you into a tree or a low fence between you and him; people steer
  round them, so this only stalls players who walk in a straight line.

## 2026-11-02 · Archipelagos that look grown, not laid out; bridges ease you up to speed

- **Layouts.** Every world had the same grid: a causeway, a straight east-west boardwalk and islands in two rows
  off it. A first pass gave worlds different grids (rows, an avenue, a switchback, a slalom), which still read as
  mechanical. Now each world's islands are **grown** from the hub (`grow` in `js/archipelago.js`, seeded per world so
  a world always looks the same): one by one in play order, each is placed in open water near the hub and the
  figure before, never side by side in a row with another, and joined to the rest by a **curving bridge**: out of
  its south shore (where its path in is kept clear, so islands still never rotate; up to ~25° either side of
  south), then a smooth bend to the hub's one bridge north or a **round landing** where bridges branch (a new
  landing can split any bridge). A join has to bend gently (radius ≥ 5 m), keep 1.4 m of open water to every shore
  and other bridge, and meet the bridge it joins at a good angle; of those that fit, the cheapest wins, counting
  its length, the walk on to the hub and, more so, the walk back to the figure before. `GROWTH` gives each world its character (gaps, the way it drifts, how
  widely it fans out, and *trail*: a winding string of islands vs. a cluster). Islands are spaced by
  how far their ground really reaches (not their nominal radius), with 4–9 m of water between them. Walks from one
  figure to the next are 40–85 m (a spot is preferred if it's within 45 m of the figure before); from the portal to
  the furthest island 130–250 m. With every island entered from the south a hop can't be much shorter than the
  distance between the two islands' middles. Growing a
  world adds 5–80 ms to entering it the first time on a desktop (Shipwreck Cove the most: its first try doesn't
  fit), nothing after that: each world's layout is kept for the session. (Kept down by a grid of the bridges'
  segments, a quick look at a curve's tightest bend before it's built, a coarse pass every 4 m before the fine one,
  and pricing a candidate before sampling it evenly: Cove went from 260 ms to 70.)
- Bridges are polylines (a point every 0.5 m): planks across the way, a beam under it, stone piers in the stone
  worlds; rails follow the curves and open onto landings between lamp posts. Locked islands' gates sit just off
  the landing or hub their bridge leaves; Kubo's way is the shortest path along the bridges.
- **The ways in are breeze lanes too.** Most of a hop's time was on the islands (pedestal to shore and shore to
  pedestal at walking pace), not on the bridges. Each island's way in (2.6 m wide, from just outside the figure's
  footprint to its shore, inside the strip that's kept clear) and the hub's from the portal to its bridge now speed
  you up like a bridge, on plain ground only (not ice, water or drifts), and are marked by short planks set into
  the ground in the bridge's colours. A walk from beside one pedestal to beside the next went from 8–10 s to
  6.6–8 s (Meadow, Windmill Farm, Sunset Reef, Moon Isle).
- **The bridges' speed-up** (2.4×) used to kick in the moment you stepped on. It now builds up over about 1.3 s
  of walking (smoothstep) and dies away over about 0.6 s once you're off; ground that slows you (drifts, water)
  still does so at once.
- Fixed in passing: every island's bridge had an (open) door at its island end, not just the Sprout's: a door's
  visibility was `undefined` rather than `false` for the others.

## 2026-11-06 · Archipelagos round a hub in the middle; islands turn to face their bridges

- **Why.** The grown layouts had long walks: the longest walk along the bridges between any two of the portal
  and a world's islands was 129–248 m (mean 198), almost always from the portal to the last island. Two rules made
  that so. Every island was entered from the south (its way in, the path kept clear from the pedestal to the shore,
  runs south), so islands could only sit north of where their bridge joined; and the hub had one bridge, off its north
  shore, with every island required to lie ahead of you as you come out of the portal. The network was a tree whose
  root, the portal, sat at the far end. Making it compact (scoring each island by the longest walk it makes) cut that
  to ~130 m but made the walk from figure to figure in play order longer (254 → ~320 m): with those two rules a
  layout is either a chain (short hops) or a clump (short longest walk), not both.
- **Islands turn.** Each island is still built with its way in running south (so every layout generator, and the
  things they put "behind" an island, like Frost's satellite islets or the Cove's wreck, stay as they are) and is
  then turned by a quarter turn (`pt.spin`) so that way faces its bridge. Quarter turns keep every collider a box.
  The active island stays turned in the scene: the archipelago turns ground queries, colliders, block tops and
  bounce pads into the island's own coordinates (`api.spin`), the spawn on an island (`arch.spawnOf`) and district 0
  face its way in, and finished figures on the other islands face south like the one you're building (a figure is
  never turned, so you may walk up to one from its side or back). The Sprout isn't turned: the first minute is laid
  out on it.
- **The hub sits in the middle.** Its bridges leave from its west, north and east shores (the portal stands on the
  south side; its trees and rocks keep clear of those ways), and the walks across it (from the portal to its middle
  and on to each bridge in use) are edges of the bridge network too (`land`, never drawn), so Kubo's way and every
  walk can cross the hub. Islands may sit anywhere round it.
- **Shapes.** `GROWTH` gives each world a shape round the hub: petals all round (Meadow), fields fanned out behind
  the farmyard (Windmill Farm), floes packed off to the north-east (Frost Isles), a wood wrapped round the west
  (Frostwood), an atoll with the hub on its rim (Sunset Reef, which may close a loop), a horseshoe bay off to the east
  (Shipwreck Cove), a tower of rocks reaching north (Starfall Peak), craters strewn all round (Moon Isle), a ridge
  running through the hub (Gale Cliffs), a spiral round the eye (Eye of the Storm). On a ring the islands go round
  it in play order, so the next figure is a neighbour. Each island is placed where there's room near its place on the
  shape, turned so its way in faces the likeliest join, and of the spots a bridge reaches the one that keeps the
  longest walk short wins (then the shape, then the walk from the figure before); a world takes the best of four
  goes, scored on the longest walk and the walk through the figures in order.
- **Result** (bridge walks, measured from where you stand out of the portal): the longest walk in a world is now
  64–116 m (mean 88, was 198); the walk portal → 1 → 2 → … → 5 is 156–345 m (mean 214, was 254). Growing a world
  takes 12–36 ms on a desktop, the first time it's entered in a session.

## 2026-11-11 · Finishing looks: shading, a living sea, haze, a grade per world, islands that bloom

- **How it was chosen.** Ten looks were built as separate switches and compared before/after on the same cameras,
  seeds and moments (stills and frame-stepped clips, rendered in SwiftShader). Eight were kept, the glow was kept at
  a quarter of its first strength (it read as far too intense at full), and cloud shadows were dropped.
- **Corner shading.** Each block face's corners darken with the neighbours that crowd them (two sides, or two sides
  and the corner between; the pedestal counts as solid under the bottom layer), as an `aoc` vertex attribute that the
  voxel material multiplies into its light. Finished figures (`mergeFigure`) bake it and split each quad along the
  diagonal that keeps the shading even; in play, placing a block re-shades it and its 26 neighbours. No cost per frame,
  and it shows in low-graphics mode too.
- **The outline pass** now also does contact shadows (scalable ambient obscurance from the depth and normal images it
  already has: 12 samples on a fixed spiral, 6 on phones, no per-pixel rotation since there's no blur pass to hide its
  grain, faded out by 60 m), draws each outline in a deep shade of what it outlines (the ink colour still leads), adds
  the glow, and applies the world's colour grade (lift, gain, saturation, contrast, in gamma space). It then writes
  the frame sRGB-encoded to a target that an FXAA pass smooths onto the screen; FXAA passes the scene depth on for the
  overlays (badges, particles), which are drawn after it, so their text isn't softened. Phones had no anti-aliasing
  at all before. Thumbnails skip FXAA and the glow.
- **The sea** (`sea.js`) is a toon material whose colour runs from light shallows to the deep by the distance to the
  nearest shore, baked once per world into a small texture from every island's own coastline function (14–30 ms when
  a world loads). Foam lines roll in to the shores, a fringe laps at them, slow wave streaks cross it, sun glints
  sparkle, and far out it melts into the sky's horizon colour.
- **The toon shader** (every ground, prop and block) is patched once in `ShaderLib`: ground tops get large lighter and
  warmer / darker and richer patches and, on a figure's island, a worn ring round the pedestal (`LK_GROUND`,
  `LK_WEAR` defines on the ground material); the fog becomes aerial haze (far things fade into the sky beyond 25 m,
  and a low mist hangs over the sea between islands); and each island's materials carry a colour-wash uniform.
  Shared values reach every material live because their uniform values are plain objects, which three.js keeps by
  reference when it copies a material's uniforms. Patterns use archipelago coordinates, so they don't jump when the
  active island changes.
- **Islands bloom.** Finished islands run a little richer and warmer, the one you're on is as it always was,
  unfinished open ones are muted and locked ones more so. Finishing a figure washes colour out from its pedestal to
  its shore at 9 m/s with a bright leading edge.
- **Glow** (desktop only): crystals, portals, lanterns, the Keeper's crystal, lit orbs, pulse pads, link rings and
  fireflies are drawn again, alone, over a black silhouette of the scene (so walls still hide them) at quarter size,
  blurred in six small passes and added in the outline pass; night worlds glow a little more. The beacon and hint
  beams are left out: at any strength that reads they burn out to white.
- **Dropped:** cloud shadows (drifting noise darkening the sun's light). They were hard to read as clouds on
  islands this size and only showed up clearly on the sea.

## 2026-11-11 · Sparks: something to find on every island, and a magnet you earn by finding it

- **Why.** A playtest of the whole campaign (a bot walking and building at a person's pace, plus stills of every
  world) showed the same loop on all 50 islands: read numbers, carry, link. The islands' terraces, hay stacks, rock
  stacks and mesas only ever mattered as places a block might lie (and a block up there can be grabbed from below),
  nothing rewarded a look round the far side of an island, and the tools only existed on the 20 big figures, handed
  out by a link counter.
- **What.** The storm blew three sparks of the Keeper's Lantern onto every figure's island (not the Sprout's: the
  first minute stays as it is). `js/sparks.js` places them, the same spots every visit (seeded per figure): up to
  two over **high spots you can climb onto** (the highest first, 7 m apart), the rest over open ground as far from
  each other and from the way in as the island allows; where an island has fewer than two climbable tops, the last
  one **hangs in the air**, a jump up. Of the 147: 62 up high, 60 on the far side, 25 in the air.
- **Climbable** is worked out from the island itself: a top is reachable if a jump gets you onto it from clear ground
  beside it, or from a top that already is (85 % of the jump's apex in that world's gravity, so the moon's mesas
  count and the cove's 4 m stacks don't). A browser test then walks the game's own `Player` at every spark from up
  to 48 starting points (run at it, jump when something's in the way): all 147 are caught, also with 0.1 s taps
  instead of a held jump. Without jumping, 60 of the 62 high ones and 22 of the 25 in the air can't be: they are
  the game's first real reason to climb.
- **What a spark does.** Walk into it (0.95 m from anywhere between your feet and your head) and it darts into
  your hands: **a magnet charge for this run, on any figure**, small ones too, where the magnet's button now shows
  once it has a charge. So the magnet arrives on the second figure instead of the tenth, and is earned by going
  somewhere rather than by counting links (the big figures keep their charge every 12 links as well). A detour
  costs about what a charge saves, so it's a choice against the par clock, not a tax.
- **For good.** Each spark found counts towards the island's three (`save.sparks`, a bit per spark; merged across
  devices like stars): in the goals under the progress bar, on the results card, in the world's pill while you
  walk (`2 / 12`) and on the world's card on the Keeper's Isle. A fresh run brings all three back (the ones found
  before in a paler light: they still charge the magnet); on a finished island only the ones never found are
  left. A half-built run keeps its caught sparks and its tool charges (charges used to reset when you walked off
  an island and back).
- **Kubo** says what a spark is the first time one is in view within 13 m and he has nothing else to say (the
  Tulip already has three lines of his on arrival), how the magnet works on the first catch, and cheers an
  island's third.
- **Seen, not changed.** Sparks on other islands aren't drawn until you step onto them (an island's puzzle and
  its sparks load together).

## 2026-11-11 · The islands are lived in: butterflies, birds, fish, shooting stars

- **Why.** In the stills and the film strips of a bot playing, nothing on an island moved but Kubo, the grass and
  the weather's particles: the worlds read as dioramas. The walks between islands (a good part of play) look out
  over an empty sea and sky.
- **What** (`js/life.js`, made with a world and kept for all its islands; pure scenery, nothing collides or can be
  clicked):
  - **Butterflies** (Meadow, Windmill Farm, Sunset Reef, Gale Cliffs; 5–10, in the world's flower colours): each
    keeps to a patch of ground within about 20 m of you, wandering on a few summed sines with a quick flutter
    and little rests; walk within 2.4 m and it climbs while its patch drifts away from you. A patch left 30 m
    behind is given up for one near where you are now.
  - **Birds** (3–6 per world; swallows over the meadows, gulls over the reef, the cove and the cliffs, a few
    white birds over the frost, three dark ones in the storm; none in the two void worlds): a loose ring 13–20 m
    up whose middle follows you, wings beating in bursts with glides between (gulls glide most).
  - **Fish** (the five warm seas): every few seconds one jumps from the **nearest open water** in some direction,
    three times out of four the way you're looking, so they turn up just off the shore you stand on or beside the
    bridge you're crossing, with a ring on the water where they leave it and where they land and a small plop
    that fades with distance. A first version picked any water 9–34 m off; from the middle of an island those
    were hidden behind the scenery. Orange and yellow fish: silver ones were lost against the sea. They're drawn
    without ink outlines, which swallowed a fish at 20 m.
  - **Shooting stars** (Starfall Peak, Moon Isle): a streak across the part of the sky you face every 4–11 s.
- Wings are two instances each of one flat wing (the left a mirror image), turned on the CPU: a world's life is
  3–8 draw calls and a few dozen matrices a frame; phones get about 60 % of the numbers and one fish. When the
  scene shifts to another island everything alive shifts with it. Cutscenes hide it (and the sparks).

## 2026-11-11 · Sparks, part two: the stacks the pads throw you onto, and Kubo's lift

- **Pads count.** The first placement only called a top climbable if a jump got you there, so on Windmill Farm and
  in Shipwreck Cove (whose tall hay stacks and rock stacks are reached by trampoline and by giant clam) and on
  Starfall Peak (whose jump pads fling you to the high islets) the sparks sat on the low things beside the worlds'
  best climbs. A top a bounce pad lands you on now counts too (`world.pads`, the archipelago turns them with their
  island), and the highest tops still win: both high sparks of every farm and cove island are up on the stacks,
  Starfall's on the islets about 5 m up. Of the 147: 78 up high (was 62), 54 on the far side, 15 in the air. The
  test's stand-in player now also tries every pad (walk onto it, then make for the spark once it has thrown you).
- **Kubo's lift.** Sparks only paid out a magnet charge each, which a player who doesn't use the magnet has no
  reason to chase. **Ten sparks, found anywhere, earn a hop in mid-air** for good: jump again while you're up and
  Kubo darts under your feet, squashes and springs you on (`HOP_V` 6.6 m/s against the jump's 8.6: about 0.9 m
  more, 2.4 m in all, so a terrace's second step or a hay stack from its bale is one go). One hop per jump; not
  while a pad is throwing you or in the updraft (which floats you). It works on the Keeper's Isle and in the
  Garden too. Kubo says five more will do it at the fifth spark, and how it works at the tenth; ten is the first
  world's twelve less two, so it lands around the end of the Meadow for a player who looks for them.
- The sparks stay where they were placed for a single jump, so the hop makes the later worlds' easier to reach,
  not different: it is the reward. What it adds is in the walking: fences, blocks and pedestal steps stop being
  things you go round.

## 2026-11-11 · Movement you can feel

- **Bridges at speed.** A breeze lane carries you at 17–18 m/s, but nothing said so except the ground going by:
  the same view, the same sounds as a walk. Past about 10 m/s (only a lane gets you there) the view now widens by
  up to 7 % and **wind lines** hang in the air ahead, off to both sides of your way, so you streak past them
  (26 thin boxes in one instanced mesh, recycled as they fall behind). They build over a third of a second and go
  in half that. The first try (2 cm wide, 40 % white) couldn't be seen against a bright sky; 4.5 cm at 70 % was
  plain to see, and they settled a little quieter at 4 cm and 55 % (`WIND_LINES` in `js/fx.js`; the dust ring's
  strength is `DUST_RING` beside it). Neither happens with reduced motion.
- **Jumps and landings.** Through your own eyes what happens at your feet is out of view (the ground only comes
  into it about 2.5 m ahead), so a puff of dust there showed nothing. A jump and a landing now send a **ring of
  dust over the ground** from your feet, 2.5 m for a jump and 3.5 to 5 m for a landing, in the colour of what
  you stand on (grass, sand, snow, planks, stone), plus a few bits at your feet for when you do look down. Water
  keeps its splash.
- **Fixed in passing.** A finished figure's part flags stayed up, and one could stand right in the way on, in the
  middle of the view you get back after the celebration: they're put away once the figure is finished.

## 2026-11-11 · Rebuilt figures are alive

- A figure hopped and turned once, as it was finished, and then stood still for good: the more of a world you
  had rebuilt, the more of it was statues. Now a finished figure **gives two little jumps when you step onto its
  island** (crouch, up with a stretch, land with a squash and a ring of dust from under the pedestal, a short
  chirp), **one now and then while you're about** (every 8–17 s), and the finished figures **on the other
  islands** do too (every 7–17 s each), so across the water you see the ones you've rebuilt moving.
- One pose function (`hopPose` in `js/life.js`: how high, how tall; width follows so the volume stays) drives
  both: the island you're on moves its blocks (they are separate meshes there), the others their merged mesh.
  The figure ends exactly where it was built. Nothing collides differently: the jump is 0.3–0.4 m and over in
  0.6 s. None of it with reduced motion.

## 2026-11-11 · Thirty sparks: Kubo carries you

- After the lift at ten, the other 137 sparks earned nothing but magnet charges and a count. **Thirty sparks,
  found anywhere, and Kubo carries you**: after his lift, keep jump held and past the top you sink at 1.7 m/s
  instead of falling (he stays under your feet the whole way; a breath of wind, and the wind lines of the
  bridges). From the lift's 2.4 m that is about a second and a half in the air, some 10 m at a run; much more in
  the low gravity of Starfall Peak and Moon Isle. It only follows a lift (a plain jump with the button held
  falls as it always did), and never in the updraft, where a held jump already floats you up.
- **What it's for.** The worlds' own ground is the reason: the reef's lagoon (wading), Frostwood's drifts and the
  Frost Isles' ice are things you can now cross over instead of through. Kubo says ten more will do it at twenty
  sparks, and how it works at thirty (two worlds' worth for a player who looks for them).
- The Keeper's Isle's pill now counts every spark next to every star (`30 / 147`), and the world pill you see
  while walking is wider on phones (with the sparks added, "Windmühlenhof" no longer fitted beside the counts).

## 2026-11-11 · Breeze rings: up to the tallest thing on the island

- Fourteen islands had only one spot up high that a jump or a pad reaches (the Frost Isles' ice towers, the
  reef's rock blocks, Gale Cliffs' terraces are all too tall), so their third spark hung in the air over open
  ground: the least interesting of the four kinds. Those islands now get a **breeze ring** on open ground beside
  their tallest top out of reach, and the spark goes up there. It is the pedestal's updraft again (the same ring
  and rising sparkles, the same "hold jump to float up" Kubo teaches on the Tulip): walk in, hold jump, float to
  0.4 m over the top, drift across and let go. Of the 147: 78 up high, 49 on the far side, 14 up a breeze ring,
  6 in the air.
- With the lift and the glide it's also a launch pad: float up, let go, jump again and hold.
- The stand-in player in the test takes the ring the same way (in, hold jump, over to the spark once it's level
  with the top); all 147 are still caught.
- Kubo's line about sparks now waits until you walk up to one (8 m, was 13 m: from the bridge that was as you
  arrived, on top of the island's own three lines).

## 2026-11-11 · A spark's breeze

- A spark was a detour against the par clock, paid back later (if at all) by its magnet charge, and catching one
  felt like ticking a box. Now **its breeze goes through you**: for 7 seconds after a catch plain ground carries
  you 1.9× as fast (a run at 14 m/s; a bridge is 2.4×), with the wind lines and the wider view that come with
  that speed. Slow ground (water, drifts) still slows; reduced motion makes it 1.3×, like the bridges.
- So the detour pays its own way at once, and the fastest way round an island now runs through its sparks: on
  the Tulip a bot that goes for all three first has them in about 9 seconds.
- **Fixed in passing.** Leaving a world mid-rush (through its portal at the end of a breeze lane) kept the widened
  view on the Keeper's Isle: the view is reset when a world is put away or a cutscene takes over. With Kubo's
  lift earned, a jump pressed just before landing became a small hop in the air instead of the next jump off the
  ground: within 0.3 m of the ground on the way down it waits for the landing, as it always did.

## 2026-11-11 · Green sparks: Kubo Express from the second world on

- Every spark charged the magnet, so small figures had one tool, and Kubo Express (every carried block that fits
  flies to its bubble from wherever you stand) stayed a big-figure tool earned by a link counter. From Windmill
  Farm on, an island's **last spark, the one out on the far side (or in the air), is green and charges Express**
  instead: that spark is where Express is at its best, as far from the figure as the island goes. The Meadow's
  are all gold, so the first world introduces one tool, not two. Express's button shows on a small figure once it
  has a charge (like the magnet's), and Kubo says what it does the first time (his existing line).

## 2026-11-11 · The Keeper's Isle and the Garden are lived in too

- The two other places you walk had none of what the worlds got: the Keeper's Isle now has butterflies and white
  birds, the Garden the Meadow's butterflies, swallows and fish, and the rebuilt figures in both (the isle's
  miniatures on their pedestals and over the portals, the Garden's statues) give the same little jump now and
  then; in the Garden one jumps hello when you walk up to it. One helper (`idleHop` in `js/life.js`) drives
  them and the figures on an archipelago's other islands; a miniature jumps in proportion to its size.


## 2026-11-11 · A pass over the visuals: richer models, same look

Every model is being redone in the order you meet it (the opening, then world by world), keeping the look: flat
toon shading in three steps, ink outlines, chunky cartoon shapes. Richer means more parts and more tones per
thing, not more realism. Detail that is added draws from a random source of its own (`seeded` in
`js/world-kit.js`), so no island's layout, landmark spot or block placement moves.

- **Grass and flowers** (`js/world-cover.js`). The ground had a few hundred four-sided cones and flowers that
  were floating dots. Now it wears clumps of blades (dark at the foot, the ground's own colour at the tip), thick
  in patches and thin between them. Open ground gets a short carpet, because loose blocks lie there and their
  numbers must stay readable; along the shore and round the foot of trees and rocks, where no block ever lies,
  the grass stands tall. Flowers have stems, leaves and petals (daisies and cups) and grow in drifts of one
  colour. Snow wears sparse dry stalks, sand thin dune grass. The ways across an island are mown (the planks
  show), an island you're not on draws less of its cover the farther away it is, and phones get about a third.
  The ground itself gained painted patches with a crisp edge (`js/looks.js`).
- **The shared models** (`js/world-props.js`). The **pedestal** is dressed stone: bevelled steps on a footing
  course, joints between the stones, an inlaid line round the top, a stud of the world's accent on each side and
  turned corner posts (same size, same colliders). **Round and wind-bent trees** have a tapering trunk with roots
  and boughs and a crown of leafy lumps in shades of the tree's colour, lighter where they face the sky; **pines**
  are four tiers of boughs with a zigzag hem and snow lying on them; **palms** have a ringed trunk and broad
  fronds cut into leaflets, young ones standing up in the middle; **crystals** are pointed shards in a nest of
  stones. **Rocks** carry moss, snow or sun-bleach on what faces up and have smaller stones against them; the
  climbable **towers** are bevelled blocks, darker at the foot, with their cap spilling over the edge and loose
  stones at their feet. Grass gathers round the foot of all of them.
- **Ruins** (Eye of the Storm, the opening's first shot): columns are stacks of dressed stones a shade apart and a
  touch out of true, whole ones with a capital, stumps ending in a broken course; lintels are big stones with a
  keystone; moss lies on top and creeps up from the foot in strands; fallen columns are drums lying apart.
- **Cliffs** show layers: an island's flank is cut into bands of earth and rock, each a shade of the cliff's
  colour, the lines between them rising and falling as they run round the island (`wallGeometry`'s `strata`).
- **The opening's own effects** (`js/features/cinema.js`): lightning forks three times and has a flare where it
  lands, the rain lands in little rings that open and fade on the ground, and the storm ball's cloud bands come in
  a few flat tones like everything else. **Clouds** (every world) are fuller: a flat shaded base, a row of big
  puffs on it, smaller ones riding on top and at the ends.
- **Meadow Isles.** The **pond** has stones round its rim, a deeper middle, notched lily pads with proper
  flowers and cattails with leaves; its **bridge** stands on piles and has braces under the rails. **Flower
  beds** are tilled soil behind a white picket fence. **Hay bales** show rings of straw on their ends and two
  bands of twine. The **cottage** has a stone footing, corner posts, rows of roof tiles, bargeboards, a framed
  door with a step, windows with frames, sills and shutters, a flower box under each and a chimney. **Bushes**
  are a few leafy lumps. Landmarks: the **well** is a ring of dressed stones in two courses with a windlass,
  crank and bucket under a shingled gable; the **stone circle**'s stones taper and lean, moss on top, its altar a
  slab on two feet; the **toadstools** have ringed stems, rolled rims, gills and little ones at the foot; the
  **ancient oak** has roots, a hollow, boughs and a swing (snow on bare boughs in winter worlds); the
  **colonnade**'s columns are drums on bases with capitals, on a stepped plinth. The **portal's island** is paved
  in rings of flagstones, its lamps are lanterns, the portal ring's stones are bevelled with an inlaid band.
  **Bridges** have planks of uneven length, pointed posts and proper flower pots; **stones lie in the shallows**
  along every low shore.
- **Windmill Farm.** The **barn** has board-and-batten walls, two door leaves in a white frame with Z-braces and
  hinge straps, a hay loft with a hoist beam, and a weathercock; the **silo** has staves between hoops, a ribbed
  dome and a ladder. The **windmill** is a tapering tower on a course of stones with a gallery half way up,
  windows, a framed door and sails of slats with the cloth laced on. **Fields** are ridged soil with sheaves of
  wheat (ears and all), cabbages in their outer leaves or carrot tops. **Hay trampolines** are square bales with
  twine, stacked crosswise, and a straw-filled wooden frame to bounce from. **Sheep** are woolly lumps with a
  dark face, ears, eyes and a tail. Landmarks: the **pumpkin patch** has ribbed pumpkins on a trailing vine and a
  scarecrow with a sack head, straw cuffs and a crow on its arm; the **campfire** has leaning logs, flames in
  three colours, log seats with their rings showing and a pegged ridge tent with its flap open.
- **Frost Isles.** **Igloos** (the one on the islet and the landmark) are courses of snow blocks leaning in to
  the top, with an arched tunnel, a dark doorway and snow banked round the foot; a sledge leans on one, snowshoes
  stand by the other. **Ice towers** have icicles under their snowy caps. The **ice** has cracks that zigzag and
  fork and streaks of shine, with little heaps of snow where it meets the shore; **drifts** are a long mound with
  smaller ones riding on it; **floes** are slabs with a paler rim under a cap of snow, and **penguins** stand on
  the bigger ones. The **great crystal** has a bright heart, slivers between its shards and a nest of stones.
  Snow wears fewer, shorter stalks than other ground.
- **Frostwood.** The **log cabin** has grooves between its logs on all four walls and log ends crossing at the
  corners, lit windows, a lip of snow and icicles along the eaves, smoke rising from a stone chimney, a wreath on
  the door and a lantern beside it; its firewood is stacked between stakes with the cut ends showing, there's a
  chopping block with an axe in it and a **snowman** (coal eyes, carrot, twig arms, scarf, bucket hat) by the
  door. Both stand inside the cabin's own clearing and are added last, so nothing else moves. **Stumps** flare at
  the foot and show their rings under the snow; snow is heaped along the stream's banks. (The Meadow's cottage
  smokes too.)
- **Boats** (`hullGeo`, `shipwreck`, `rowboat` in `js/world-props.js`). A hull is now a real shape: planks running
  from a flat stern to a pointed bow in alternating shades, an inside you can look into, a rail. The **beached
  wreck** (the landmark on reef, cove and storm islands, which was a brown lump) is such a hull lying open
  towards the pedestal, stove in amidships with its ribs standing in the hole, a keel and stem, a rudder, a
  snapped mast whose top lies across the rail with a rag of sail on its yard, and planks, an oar and a barrel in
  the sand around it. The **ship in Shipwreck Cove's bay** (a box with a stick) is a 9 m hull heeled over in the
  shallows with a deck, a hatch, a stern castle with a rail, lit windows and the wheel, a crow's nest on the
  mast's stump, a bowsprit and tattered sail, flotsam drifting round it.
- **Sunset Reef.** Piers have planks of uneven length, piles with rope bands, a slung rope, a coil of rope and a
  **rowing boat** tied up alongside. Under each **parasol** (eight panels in two colours) lie a striped towel, a
  beach ball, a bucket and a **sandcastle**. Starfish have five tapering arms, shells are ribbed; coral forks and
  ends in knobs; the sea stacks are dressed blocks with rocks at the waterline. The **totems** have brows, round
  eyes, noses, mouths of teeth, painted bands and a crown of feathers.
- **Shipwreck Cove.** **Giant clams** are fluted with a scalloped lip and a glowing pearl; **crates** have plank
  faces in a frame with a brace, **barrels** bulge between iron hoops; **tide pools** sit in a ring of wet sand
  with pebbles, a starfish and sometimes a little **crab**; the sea stacks have a second spike and rocks at the
  waterline. Sand wears a little less dune grass.
- **Starfall.** **Islets** are a slab of turf with a lip that hangs over the edge, a band of rock narrowing
  downwards and a point underneath with smaller ones beside it, glowing shards hanging below. **Jump pads** are a
  ring of dark stone set with glowing studs round a disc of light with a paler star in it. The rim's spires are
  shards in a nest of stones.
- **Moon Isle.** Nothing grows on the Moon: its cover is **pebbles**, not stalks (`cover: 'pebbles'` on the
  theme). **Craters** are darker towards the middle, with a little peak, rays of pale dust past the rim and rubble
  on it. The **base**'s domes are panelled (seams, a band of light, portholes, a vent) on a ring wall, joined by
  a ribbed tunnel, with an airlock, an aerial, framed solar panels and a **rover** parked outside. The **landing
  pad** has a painted ring, a light on each corner and hazard stripes; the **flag** is held out on a rod, with
  bootprints leading to it. Landmarks: the **lander** has foil panels, a cabin with a window, thrusters, a dish, an
  engine bell, braced legs with footpads and a ladder; the **radio dish** stands on a braced mount with a cabinet
  of lights at its foot.
- **Gale Cliffs.** **Cottages** have shutters, a chimney that smokes, a bench under one window, a milk churn by
  the door and a climbing rose up the corner. **Dry stone walls** are two uneven courses of field stones under
  coping stones set on edge, small ones wedged in at the foot. **Kites** have cross spars and a tail of bows.
- **Eye of the Storm.** The **lightning rod** stands on a plinth of dressed stones: a tapering mast with discs
  up it, stays, a copper coil, a cable to a stake, a crown of sparks round its tip, scorched ground. The
  flagstones are worn slabs of uneven shape; the sea's fangs have a shorter one beside them and rocks awash.
- **High cliffs** (both worlds): fallen blocks of the cliff's own rock lie in the sea at its foot, and grassy
  ledges jut out of its face a little way down (`cliffFoot`).
- **The Keeper's Isle.** The Lantern stands in a paved ring of flagstones with stepping stones of uneven shape
  out to each bridge; its bridges have uneven planks and pointed posts like the worlds' own. Its lamps, portal
  rings, trees, rocks, grass and clouds (and Kubo's Garden's) are the shared models above.
- **What it costs, and what was checked.** A frame now draws about 165,000 to 300,000 triangles over all passes
  where it drew 55,000 to 82,000 (measured standing where you arrive on six islands across the worlds), with 3 % to
  26 % more draw calls; a world takes about 0.1 s longer to build. The grass was the biggest part and was trimmed
  to fit: five blades a clump, at most 5,600 clumps an island (1,800 on phones), a fifth of them on far islands;
  small heaps and leaves use a low-poly mound. This was measured in software rendering only: frame rate on real
  phones is untested. Every one of the 50 islands was compared with the old build on a half-metre grid: where
  loose blocks may lie, the surfaces to stand on and the landmark's spot are identical, and the whole browser
  suite (21 suites) passes.

## 2026-12-16 · A second pass over the visuals: smoother, more detailed models

Every model is redone again, one commit each, with a before/after still of each from a fixed camera
(`tools/shots.mjs`). Same look (toon steps, ink outlines, chunky cartoon shapes), pushed further: round things
are smooth-shaded (`smoothNormals` in `js/world-kit.js`: soft curves under the toon steps instead of facets,
edges sharper than a crease angle stay crisp) and have the segments to read round, hard things get bevels and
proper joints, and every model gains the secondary parts and shades that make it read up close. Detail draws from
the decoration random source, never a layout's, and no collider moves: `tools/layout-print.mjs` checks all 50
islands against the build before each change.

### Shared models

- **Round and wind-bent trees.** The crown is the same few leafy lumps in the same places, now smooth-shaded and
  rounder (less lumpy, the big ones that make its outline with more corners), lighter and warmer where they face the
  sky, darker and cooler underneath and in the folds where they meet; two smaller lumps billow under a round
  tree's crown, a bent tree's crown trails off downwind. Sprays of little leaves lie on each big lump, a shade
  lighter the higher they sit (painted highlights, no ink round them). The trunk flares at the foot into thicker
  roots, rises in two tapering lengths (the upper one bending further, with the wind on a bent tree) and parts
  into limbs under the crown; its bark is darker at the foot and runs in faint ridges, and some trunks have a knot.
  Orchard fruit are round and hang on a stalk where the leaves end. The crown is built as one shape
  (`Lumps` in `js/world-kit.js`): what lies hidden inside another lump is left out, about half the triangles.
  Phones get rounder crowns too, with fewer corners and no leaves or knots.
- **Pines.** Each of the four tiers is a ring of eight boughs: every bough a ridge rounded across its back with a
  crisp, darker valley between it and the next, sloping out from the trunk and drooping to a pointed tip, darker
  underneath. Snow lies along the shoulder of every bough, reaching out further along the ridges than into the
  valleys, a little thick (its edge stands proud with a cool blue lip and an ink line under it), white where it faces
  the sky; the top tier's tip wears a cap of it. The loose dollops of snow are gone. The trunk is smooth with a
  flared foot and faint bark ridges. Phones get six boughs a tier and flat snow.
- **Palms.** Each frond is a comb of slender leaflets either side of its stem (thirteen a side), longest in the
  middle of the frond, sweeping out towards its tip and hanging below the stem, with gaps between their tips; each
  leaflet is shaded as if curved, darker at the stem and lighter out at its tip, darker underneath. The trunk is
  stacked lengths, each flaring to a lip where an old frond fell away with a dark ledge under it, a shade apart from
  the next, swelling at the foot and thinner towards the top; the fronds spring from a knob of old frond bases, and
  the coconuts are round. Phones get eight leaflets a side and a six-sided trunk.
- **Rocks.** A boulder is a dozen big flat faces, each turned a little out of true and a shade of its own, standing
  on a flat foot, its edges rounded off so the faces read by their light without an ink line between them (only its
  outline is inked). Moss lies on its top as a thin layer of its own, its hem hanging down in points between places
  where it rides higher; in the snowy worlds the same is a thick cap of snow with a cool blue underside, and in the
  sandy worlds the sun bleaches what faces up instead. The smaller stones against it are rounded the same way. Ice
  is a cluster of six-sided crystals, every face a clearly different shade and paler towards the point, in a smooth
  drift of snow. Coral's stems are smooth and every stem and branch ends in a round knob that sits on its tip. The
  small loose stones every model scatters (`GEO.rock`) keep their shape but round their edges off the same way, with
  no ink line between their faces. Phones get flat-faced boulders with the same caps.
- **Bushes.** A bush is a leafy mound with clusters of leaves bulging out all over its shoulders and crown, the way a
  round tree's crown is built: smooth and round, all one shape, each cluster a shade of its own (every other one
  lighter), lighter where they face the sky and darker underneath and in the folds between them, with its lumps
  round the foot and two small ones tucked in low so it sits down in the grass. Phones get fewer clusters.
- **The pedestal.** Each of its two steps is a course of dressed stones laid round it (square ones at the corners,
  uneven lengths along the sides), every stone a shade of its own with its edges cut and a little darker at its foot,
  over a dark core that shows in the joints, where it was two slabs with thin dark lines drawn on for joints. The upper
  step's course is a border of coping round four big flagstones where the figure stands; the accent gems sit in little
  plaques of trim. The corner posts are turned: a smooth shaft between rings on a plinth, a capping slab and a collar
  under a smooth ball. The colliders are the same boxes. Phones get plainer posts.
- **Grass and flowers.** Each clump has four blades where it had five, but every blade arcs outwards in two bends and
  narrows to a point, a little wider partway up, a long one drooping at its tip; its two halves face a little apart so
  one catches the light and the other doesn't, as if folded down its middle, and it runs from cool and dark at the foot
  to warmer and light at the tip. Daisies have eight cupped petals round a domed middle, the cup flowers five petals;
  the Moon's pebbles round their edges off by their light. Phones keep the old one-bend blades and petal counts, at
  the same cost as before.
- **The ground's edge.** The turf no longer ends in a plain band with a hard corner. It rolls over the edge, swelling
  out a little and tucking back under to the cliff, lit on top and shaded underneath. On grass and snow it hangs down in
  rounded tongues along the shore, like icing over the edge of a cake (sand hangs over its edge less, and shallow lips
  on drifts, terraces and crater rims round over in one bend). Under it, the cliff stands in layers of rock where it
  had flat bands of shade. Each layer is a slab whose top rounds out from the seam above and whose face leans back as
  it goes down, so every seam is a crisp shadowed line. The layers are thin near the top and thicker lower down. The
  whole wall wanders in and out along the shore, a little darker under the turf and wet at the waterline, and below the
  sea it is one plain face. The flat top, floorAt and every collider are as they were. The edge draws on a seeded source
  of its own; the layout's and the decoration's sources are drawn exactly as before. Phones get the roll in one bend
  and the layers as plain faces, cheaper than before.
- **The cottage** (every little house: the Gale Cliffs' cottages, Frostwood's cabins, the farm's barn). The roof is
  four courses of thick tiles a side, where it was a solid prism with thin dark lines drawn on. Each course is laid a
  touch shallower than the roof, so its lower edge lifts over the course below as shingles do. Every other course has
  its joints halfway along, and each tile is a shade of its own. A round ridge caps the top, and the gable edges have
  thicker bargeboards. The roof's outline is where it was, so what callers put on it, like the barn's weathercock and
  the cabin's icicles, still fits. A snowed-in roof is one smooth blanket of snow a side. The gables are filled in the
  walls' colour, where they were the roof's, with a round window high in each. The walls, posts, frames and sills are
  bevelled. The door is three boards under a little hood on brackets, the window panes are lighter towards the top,
  the shutters have battens, and the chimney has a band and a clay pot. Walls, doors, windows and colliders stand
  where they stood, so every caller's own details still sit on them. Phones get two courses of whole boards, plain
  small parts, and no hood or battens.
- **Fences.** The farm's rail fences have chamfered posts with a pointed cap, where they had square posts under a
  separate cone. The cut corners catch the light a shade lighter. Their two rails are six-sided split logs instead of
  planks, nailed across the posts' face, their ends standing just past each post with the end grain lighter. The
  meadow's picket fences have gothic pickets whose shoulders curve in to the point, a touch darker at their feet.
  Their posts are chamfered, with a collar standing out round the head under a pyramid finial, and the rails are
  bevelled. Each post is still one shape. Colliders are unchanged, and the decoration source is drawn as before.
  Phones keep plain rails and pickets, at about the old cost.
- **Stone walls.** The Gale Cliffs' dry stone walls (`stoneWall`) are built of field stones (`GEO.wallStone`, four of
  them) where they were bevelled boxes. Each is a squarish slab with its corners cut round and its top edge rounded
  off, tucked in a little at its foot, each corner pulled about a little. Its faces lean their light towards its
  corners, so it reads rounded without an ink line inside it, at a bevelled block's 44 triangles. Each stone takes a
  shape and a shade of its own from a seeded source of the wall's own. The upper course and the coping stones on
  edge have moss where they face the sky. Small flat stones are wedged into the joints of the bottom course. The
  wall stands as tall and as long as it did, on the same collider, and the decoration source is drawn as before.
  Phones get the new stones without the wedges, at the old cost.
- **Ruins: columns and lintels.** The Eye of the Storm's columns (`column`: the gate, the colonnade round the
  pedestal, the climbable arches) are round now, where they were square stacks of blocks. Each stands on its
  square plinth, mossy on top, with a torus round its foot. Its drums are round (`GEO.drum`), tapering a little
  going up, and their rims are eased so two stacked drums meet in a soft groove. Each drum is a shade apart and a
  touch out of true. A whole column ends in a flared capital (`GEO.colFlare`) under its square slab. A broken one
  ends in a drum with its rim bitten away (`GEO.drumWorn`), over a flat top so what stands or lies on it still sits
  flat, with a cushion of moss spilling over the rim. The thin moss strips are now moss in rounded tongues
  (`mossTongues`), hanging from the top and creeping up from the foot, only as long as the shaft has room for. The
  lintels are dressed stones with eased edges (`GEO.ashlar`), with cushions of moss on top and tongues hanging over
  their face. The stone is warmed towards sand, and what faces the sky is warmer and lighter. Every collider is the
  layout's and unchanged, and the decoration source is drawn as before. The new triangles cost about what the
  moss strips did (each strip was a bevelled block). Phones get ten-sided drums, coarser tongues and no cushions.
- **Towers.** The climbable plateaus and their steps (`tower`: on Kubo's Garden, the Frost Isles, Sunset Reef with
  its sea stack, Starfall Peak, the Eye of the Storm, Frostwood, Shipwreck Cove, Moon Isle's mesas and the Gale
  Cliffs) are towers of layered rock, where each was one box under a flat cap. The body is laid in strata
  (`GEO.slab`), each band with its corners rounded and its top edge rolled, a shade of its own and darker at its
  foot, the lower bands standing out a little further, as a mesa's do. The cap (grass, sand, snow or moss) is a
  thick slab rolled over at its edge. It spills down the sides in rounded tongues, where it hung in flat strips.
  Every collider, height and ledge is as it was, and the decoration source is drawn as before. Phones get coarser
  corners and no tongues, a little under the old cost.
- **Hay bales.** The round bales (`bale`: the meadow's pyramids of three, the farm's single bales) are smooth now
  (`GEO.bale`), where they were twelve-sided drums with rings stacked on their ends. Their shoulders roll over onto
  ends that bulge a little, the cut straw there a touch paler, and on each end a darker ribbon (`GEO.baleSpiral`)
  shows the spiral the straw was rolled in. Two rounded bands of twine (`GEO.baleBand`) go round each bale. The
  loose straws at its foot lie on small pale drifts of straw, flat on the ground, without ink. The straw keeps its
  old gold. The collider and the decoration source are as before. Phones get coarser bales and no drifts.
- **Lamp posts.** The lamps round each world's hub plaza and where the bridges land (`lampPost`) stand on a flared
  foot (`GEO.lampFoot`), where they had a small cone. The post is turned (`GEO.lampShaft`), slimming as it rises,
  with a collar part way up and another flaring out under the lantern. The lantern's glass is framed at its corners
  and split by a bar on each face, glowing warm, brightest low down by the flame. Its roof is four-sided with its
  sides curving in to the top and its eave flared out (`GEO.lampRoof`), under a ring and a ball, where it was a plain
  pyramid. The iron is a touch warmer. The glow stays in the glow batch, and the colliders are the layouts' and
  unchanged. The plaza's flagstones are as they were: boardwalk planks and the compass rose lie on them, so they
  stay flush.
- **Sheep.** The farm's sheep (`sheep`) have a fleece of soft puffs merged into one smooth skin (Lumps), where it
  was a handful of faceted lumps. Puffs are set half into the body in a ring round its shoulders and another lower
  down, with two along its spine, so the outline is scalloped and the folds between them are shallow. The fleece is
  cream, lighter and a touch warmer on top, only a little darker underneath, with a tail and a tuft on the head. The
  face is a rounded dark head, nose down, with a paler muzzle, floppy ears hanging out and down, and round eyes,
  each a dark pupil with a white glint. The legs are dark and round on little hooves. Each sheep is gathered into
  one part of the batch, so the meshes are as many as before. The collider is the layout's, and the decoration
  source is drawn as before.

- **Crates and barrels.** The cove's beach crates (`crate`) have a frame of bevelled battens along their twelve
  edges, where it was a dark box frame round a plain block. Between the battens each side and the top is three
  planks, each its own shade, with dark joints between them. Two opposite sides have a brace corner to corner. The
  other two have a rope handle through two holes, its loop hanging a little out. Square nail heads sit on the
  posts and battens. The barrels (`barrel`, and the barrel by the wreck landmark) are staves bulging to the
  middle, each its own shade and a little darker at its edges, where they were two tapered halves with thin dark
  lines stuck round them. Three warm iron hoops stand proud of the staves and follow their bulge. The staves'
  ends stand up round a lid that is set in, with its planks' joints and a bung on it, and each barrel is turned
  its own way. Each crate and each barrel is one part of the batch, so there are no new meshes. The planks,
  nails, rope and lid marks are in the outlined kind, but their normals follow the surface they lie on (`flatBox`,
  `decal`, `dot`, `ropeLoop`), so only the frame, braces, rims and hoops draw ink. The colliders are the layout's,
  and no random source is drawn. Phones get square battens, no nails and coarser barrels.

- **The igloo** (the Seal's island, and the igloo landmark on the Igloo's and the Snowman's islands) is
  built of pillowy snow blocks now, where it was a dome with flat bevelled boxes stuck round it. Each block is
  slightly domed and rounds over at its rim, sinking into soft blue joints, so the blocks read by their shade and
  joints instead of an ink line round each. Courses are laid over the joints of the course below, with fewer
  blocks to a course towards the top, and the outline is bumpy with blocks. A round key block caps the top with a
  little smoke hole, and a block of clear blue ice with a streak of light across it is set over the tunnel as a
  window. The tunnel is a vault of blocks in staggered rings, its mouth an arch of blocks round the doorway. Inside it
  goes dark, then warms towards the igloo's own doorway at the back, which glows like lamplight. Snow is drifted up
  against the dome's foot all round, rising and falling as it goes, and a few soft heaps lie round it. It is one
  cached shape, the same size on the same colliders. Phones get fewer, plainer blocks.

- **Penguins** (on the bigger ice floes round the frost islands) are one soft body now, where each was a lumpy navy
  ball with a white blob, a box for each flipper and foot and diamond eyes. The body runs up into the head over a
  slight neck, navy, darker towards the feet and lighter on the crown. The front is white from the feet up to a
  heart round the face, with the navy coming down to a point between the eyes. That white is a thin skin that
  follows the body's own curve, so its edge is a crisp smooth line with no ink. The oval eyes sit in the heart's
  lobes with a glint each. A plump orange beak points a little down, the flippers are held a little out from the
  sides, the orange feet are splayed, and there is a little tail. Each penguin is one cached shape put in one
  piece, so no draw call is added. They stand where they stood. Phones get a coarser body and no glints or tail.

- **The snowman** (by the cabin on each Frostwood island) is three smooth snowballs, each squashed a little and sunk
  into the one below, where they were faceted lumps. They are lumpy as packed snow, mottled a shade darker here and
  there and blue underneath. It stands on a small skirt of snow with two spare snowballs by it. It has coal eyes with
  a glint, a coal smile, and a carrot nose with grooves round it, darker in the grooves. Its chunky stick arms bend
  at the elbow and end in twig fingers, one raised in a wave. A ribbed red knitted scarf is knotted at the side,
  its two tails striped in cream and fringed at the ends. Its hat is an upturned tin bucket with a rolled rim, two
  pressed bands and the handle hanging behind. It is one cached shape on the same collider. Phones get coarser balls
  and fewer bits.
- **Tree stumps** (in Frostwood's forest, and the chopping block with the axe by the cabin) are squat and flared,
  where each was a tapered drum with three spikes for roots and three flat discs on top. Five thick roots, each a
  rounded ridge, leave the trunk low down, taper as they run out over the ground, bending a little, and dive into
  it, with bare ground between them; bark ridges run up the sides, their crests lighter and the grooves darker, the
  whole bark darkening towards the ground. The cut face shows its growth rings: pale wood with
  soft darker rings round a dark heart set a little off the middle, pale sapwood and a rim of bark, with three cracks
  running out from the heart and one in from the rim. Now and then a shelf or two of orange bracket fungus grows on
  the side, and the snow lies as a thin, soft patch to one side of the cut face, so the rings show. The body and the
  cut face are one cached shape each (`stumpGeo`); the top is at the same height and the colliders are unchanged.
  Phones get fewer sides and rings, four plainer roots, no cracks and one shelf of fungus.
- **The motes in the air** (the snow over the frost islands, the pollen over the green ones, the fireflies of
  Starfall and the storm's rain) are drawn in their own shader now, where each was the same soft white dot. Most
  snowflakes are six chunky arms, each crossed by a short bar, round a hexagonal heart in a soft halo, turning
  slowly as they fall; the rest are soft round flakes. Pollen is a fluffy ball with a softly scalloped rim and a
  brighter heart, and now and then a dandelion seed drifts among it, drawn bigger: a fan of fine rays tipped with
  tufts on a short stalk. Each mote takes a size of its own (0.7 to 1.3 of the kind's) and twinkles gently in its
  own time; fireflies fade in and out each on their own, where they all pulsed together. Rain falls as thin streaks
  where it was dots. They move as before; with reduced motion the twinkle and turn hold still. Still one draw call
  for each world's motes; the green worlds get a few more pollen on bigger screens (60 → 110, from a source of
  their own), phones the same 60 as before.
- **The moon rover** (parked at the moon base on the moon islands) is a chunky cartoon buggy now, where it was a
  bevelled box on six cylinders with a blue deck. Its body is a rounded white tub, its foot and top edge rolled in,
  with a seam round it and two down each side. It rides on six chunky wheels with blocky treads in two staggered rows
  and rounded shoulders, each hub a pale rim round a dark well with five spokes and a yellow cap. The wheels hang on
  rocker arms, a rocker on each side from a pivot on the body to the front wheel and to a bogie that carries the
  other two. A glass bubble of a cab sits at the front in a ring, with a glint, and below it are a yellow bumper and
  two headlights that glow softly. Behind the cab is the solar deck in its cells, with a little dish on a post and a
  stubby aerial with a red light, and a mast whose camera head is turned a little to look about with two round lenses
  (`rover` in `js/world-props.js`; `roverPodGeo`, `roverWheelGeo`, `dishGeo` in `js/world-kit.js`). It is gathered
  into one part of the batch and its lights into one of the glow, so no draw call is added. No collider, as before.
  Phones get one row of treads, four spokes, plainer sides, no glints and fewer small parts.
- **The beach things** (on Sunset Reef). Each **parasol's** canopy (`parasolGeo`) bellies over a gentle dome between
  its eight ribs and sags a little between them, most towards the rim, so its edge is scalloped, where it was eight
  flat triangles. A valance hangs from the rim in the other colour, deeper in the middle of each panel, and the
  underside is the same fabric, darker. Under it the ribs run along the seams, their tips showing at the rim, with
  stretchers from a runner on the pole and a round finial on top; a little sand is heaped round the pole's foot. The
  **sandcastle** sits on a soft heap of sand in its ring of wet sand. Its four corner towers are moulded in a bucket,
  a little narrower at the top with the bucket's rings round them and crenels on top, where they were pointed
  spires. The keep has crenels too, a dark arched door and two shells pressed into its front, and a taller tower on
  it flies a red pennant; a blue toy spade is stuck in the sand beside it. The **starfish** are one smooth, puffy
  body each (`starfishGeo`), their arms rounding off at the tips and lighter along their ridges, where each was five
  cones round a bump. The pole's collider is unchanged, and the decoration source is drawn as before. Phones get a
  coarser canopy without stretchers, plainer towers and a plainer keep.

- **Chimney smoke** (the meadow cottage, the Frostwood cabin and the Gale Cliffs cottages) rises in soft puffs now,
  where it was a stack of hard white pebbles. Each puff is a little cloud, a round body with a few soft lobes,
  warm grey-white and lighter on top, smooth-shaded with no ink line, and its rim thins to nothing so its edge is
  soft. A puff comes out of the chimney small and nearly solid, then grows, flattens a little and spreads to one
  side as it climbs and drifts with the wind, fading out by the top. The puffs overlap into one soft column. They
  follow the path and pace they always had. Each chimney's smoke is still one instanced mesh (nine puffs, where it
  was five); phones keep five, as coarse as before.
- **The rowing boat** (tied up at the end of the reef's pier) is clinker-built now, where it was a plain hull in one
  colour inside and out. Its planks overlap, each lapped a little proud over the one below with a thin shadow under
  its edge, and each is a shade apart. They are painted, with the top plank in cream for a stripe along the sheer,
  and the inside is a paler wash of the same paint. A rolled wooden gunwale runs round the top, and the keel runs up
  into the stem. Inside are two thwarts and a seat across the stern, with ribs and boards along the bottom. Two oars
  rest in iron rowlocks on the gunwale, shipped, with their blades out over the stern. A rope runs from a ring at the
  bow, sagging, to a turn round the pier's corner post (`rowboat` in `js/world-props.js`, `clinkerHull` in
  `js/world-kit.js`). The planks and the small parts are in the kind with no ink, so they are drawn by their shades,
  and a plain shell just inside them carries the boat's outline. The boat lies where it lay, and no collider or draw
  call is added. Phones get fewer planks, coarser rails and no ribs.
- **The shipwreck** (the wreck landmark, lying on its side in the sand) is clinker-built now: each plank is smooth
  along its length and laps over the one below, so the ink draws the strakes. The timber is weathered and warm
  grey-brown, plank by plank, with some planks silvered. Below an old waterline it is darker and green with weed,
  with clusters of barnacles and strands of weed hanging from the line (those without ink). The hole is in the side
  you see, amidships. Each plank there is broken off over its own stretch, its ends splintered and pushed in, and
  the ribs run unbroken across the gap. Inside are ribs from keel to rail and two thwarts. The keel runs up into
  the stem, and the rudder hangs askew off the sternpost. The mast is snapped off above its yard, splintered at the
  break. The yard hangs askew with a tattered sail (a ragged foot, holes torn in it), and ropes hang slack. The
  sail and ropes hang the way gravity pulls, whatever way the hull lies. It is two cached shapes on the same
  collider. Phones get a coarser hull, fewer ribs and fewer barnacles.
- **Giant clams** (the bounce pads under the cove's rock stacks) lie open like the clam in a picture book, where
  each was two pink domes with sticks for flutes and a row of blobs round its edge. Both valves are ribbed fans with
  nine rounded ribs running out from the hinge to a scalloped rim, which waves up and down with the ribs; the shell
  is a few centimetres thick with a rounded lip, and the ribs show inside too. The lower valve is a deep bowl on the
  ground; the lid is flatter and stands wide open on the hinge, leaning a touch back so it is clear of the pad. The
  outside is rose at the hinge and turns peach towards the rim, each rib a shade lighter than its grooves; the
  inside is a warm pale pink, lighter at the rim's lip. A soft pink cushion lies in the bowl, and on it the pearl
  glows, creamy with a blush underneath and a glint (`clamGeo`, `pearlGeo`, `valveGeo` in `js/world-kit.js`). The
  shell is one cached shape put in one piece (it was seventeen parts) and the pearl is one glow part, as it was, so
  no draw call is added; the pad, its reach and its obstacle are as they were. Phones get a coarser shell and pearl
  and no glint.
- **Crabs** (beside the tide pools) are little cartoon crabs now, where each was a blob with sticks for legs. The
  shell is smooth and round, wider than long with a squarer front, lighter on top and cream underneath. The eyes
  stand on stalks, each a dark ball with a white glint. Two chunky claws are held up in front, one bigger than the
  other, each a swollen palm on a round wrist with a fixed and a moving finger open in a V, their tips darker. Four
  pairs of chunky legs bend at round knees and splay out and down to blunt feet (`crabGeo` in `js/world-kit.js`).
  Each crab is one cached shape put in one piece (it was thirteen parts), so no draw call is added. Phones get a
  coarser crab with no glints.

### Worlds and landmarks

- **Kubo** (`kuboModel` in `js/features/companion.js`, which builds the Garden's big Kubo too) is a soft cube now:
  rounded edges and corners, smooth-shaded so the toon steps run round them, a shade warmer and deeper towards the
  bottom. He has big glossy oval eyes with two catchlights each, rosy oval cheeks and a little open smile with a
  tongue in it, all set a touch proud of his face so the ink line rings them; same size, colour and poses. He moves
  more softly: his eyes close and open in a curve when he blinks (the Garden's Kubo blinks too), his mouth eases into
  and out of its chatter, he breathes with his bob, his lean follows his speed smoothly, the cheer's spin eases in and
  out, and his shadow is soft at the edge. He's four meshes in vertex colours where he was eight.
- **Kubo's hats** (`js/features/hats.js`) are small models now, where they were stacks of boxes. The seedling has a
  curved stem, two round leaves cupped along their vein and the bud of a third; the party hat is a cone with crisp
  spiral stripes of coral and sky, a ruffled cream brim and a fluffy pompom; the crown follows his rounded-square
  head, with beaded rims, pointed fleurons tipped with pearls, red and blue gems in settings and a red velvet
  cushion inside, and the star crown has a glowing gold star on a stalk above it, where a diamond used to float.
  They rest on his rounded top, and move a little with him (the seedling sways, the party hat nods, the star rocks
  to and fro), in the Garden too; one mesh each (the star two).
- **The well** (Meadow Isles, Windmill Farm, Gale Cliffs) has three courses of dressed stones fitted round its ring,
  their sides following its radii, each stone a shade of its own and each course laid over the joints of the one
  below, dark mortar in the joints, under wedge-shaped capping slabs with moss in patches and cushions. You look
  down a dark shaft to blue water with a pale rim and rings on it. The windlass is a log drum with iron bands and
  rope wound round it, on an iron axle in bearings, with a crank and a wooden grip; the bucket has two hoops, a
  handle and water in it. The roof is a gable of rounded shingles in staggered rows (a few gone mossy near the
  eaves) on boards, with bargeboards, gable boards, a ridge cap and a knob at each end; the posts are bevelled and
  braced both ways. Phones get plain boards for shingles and no rope on the drum.
- **The standing stones** (eight islands, from the Meadow Isles to the Eye of the Storm) are worn now: each stone
  (`menhirGeo` in `js/world-kit.js`, shared by the ring, the trilithon and the altar) has rounded edges, sides that
  waver in and out their own way, gently uneven faces, a domed or tilted top with a corner chipped off, and soft
  shading. Their weathering is painted on (`weathered` in `js/world-moods.js`): the stone a shade lighter and darker
  in broad patches and darker at the foot, pale lichen in faint patches where things grow, moss creeping up from the
  grass (snow banked against their feet on the snowy islands), and moss or snow lying on top with a crisp, uneven
  edge. Spirals are cut into the inner faces of two ring stones and both uprights (not in the ice circle; glowing,
  on every stone, in the worlds of light, where the old box runes were); ivy (`ivyLeaf`) climbs one upright and
  hangs from the lintel where grass grows. The altar is a chipped slab on two worn feet, with a stone bowl on it
  (water, snow, or a glowing orb in the worlds of light, where a gem used to sit) and, where flowers grow, a little
  posy tied with grass. Same heights, leans and
  colliders. Phones get fewer rows, chamfered edges, coarser spirals and no ivy or posy.
- **The giant toadstools** (the Mushroom's island, the Polar Bear's, the Robot's in Starfall) are grown rather than
  stacked: each stem swells to a bulb at its foot, bows a little on its way up and flares under the cap, and wears
  a drooping ring with a frilled edge; the cap is a full round dome whose rim rolls under and waves gently, deeper
  red in the middle and warmer towards the rim, with raised round warts of different sizes sitting on its curve,
  and fine pale gills fan out underneath. On the snowy island snow lies on the caps in patches. Small toadstools of
  the same make come up in clusters at their feet, tipped this way and that. The parts (`capGeo`, `gillGeo`,
  `stemGeo`, `skirtGeo` in `js/world-moods.js`) are vertex-coloured, so a toadstool is still a handful of shapes
  in the island's batches. Same heights, cap sizes, colours and colliders. Phones get coarser caps and stems, no
  gills (the underside is still pale) and fewer warts.
- **The ancient oak** (seven islands, leafy, bare or glowing) has a trunk that is one gnarled shape now
  (`trunkGeo`): it swells into buttresses at its foot, one towards each root, twists a little and rounds off where
  the boughs leave it, its bark darker at the foot and in furrows that wind up it, moss on its shady side. Roots
  snake off from the buttresses into the ground (`limbGeo`, tapering tubes), the hollow facing the pedestal has a
  thick lip of bark round it, and a few burls ring the trunk. Boughs curve up and out into the crown, which is one
  smooth shape of round leafy puffs (agent a's `Lumps`, darker in the folds, lighter where it faces the sky) where
  the old lumps were, filled out round its shoulders and underneath so it reads as one great round crown, sprays of
  leaves lying on it; fruit hangs on stalks. Bare, each bough forks three times into twigs, and where it snows the
  snow lies along the top of every bough and root (the storm's bare oak has none now). On a green island the swing
  hangs from a low bough of its own on ropes looped round it and knotted under a bevelled seat that lies along the
  bough, and fallen leaves lie in the grass. Same collider. Phones get coarser shapes, two forks on bare boughs and
  no sprays, rope loops or fallen leaves.
- **The ruined colonnade** (seven islands) is classical now: the columns are fluted (`drumGeo`: hollow grooves
  between sharp arrises, narrowing as they rise with a slight swell), stacked in drums with a dark joint between
  each and each drum turned a little out of true, on turned attic bases (`turnedGeo`), the whole ones under Doric
  capitals with rings below a swelling echinus. They carry an entablature: an architrave with a fascia, a frieze
  of grooved triglyphs (glowing tablets between them in the worlds of light), and a cornice over a row of dentils.
  The broken columns end in a jagged break, a broken chunk lying beside them on the plinth; the fallen column is
  three fluted drums, the far one broken. Where grass grows it comes up in the plinth's joints and ivy winds up a
  column; squared blocks from the entablature lie in the grass. Same colliders, and the decoration source is drawn
  exactly as before (the trees after it look the same). Phones get eight flutes, coarser turnings, and no
  dentils, triglyph grooves, grass, ivy or fallen blocks.
- **The meadow pond** gets deeper towards its middle in five bands of water, each a ring round the next (a pale
  line at the shore, darkest blue in the middle), where it had two flat colours; the grass right round it is a
  shade darker, as if wet, and faint rings spread on the water here and there and round the bridge's piles. The
  lily pads are cupped (`padGeo`: a notch, a domed middle, a rim turned up, veins in every other shade), each with
  one or two smaller pads crowding round it, and the flowers on them are water lilies, a wide ring of pale petals
  round a cupped pinker one and a golden heart (buds on some others). The reeds are cattails, velvet-brown
  sausages (`cattailGeo`) on slender stems with a spike above, often a second leaning beside them, among long
  arching leaves (`bladeGeo`), with rushes in clumps along the shore and pebbles between the rim stones. The bridge
  stands on two side beams, its planks worn and chamfered (agent c's `plankGeo`), its posts and rails chamfered
  beams with capped posts; the four newel posts at its ends are stouter and taller, with a moulded cap and a
  turned knob, which changes its outline. The lily pads, reeds and rim stones draw from the layout and decoration
  sources exactly as before; what's new draws from a source of its own. Colliders as they were. Phones get three
  bands of water and no rings, extra pads, buds, second cattails, inner petals, rushes or pebbles.
- **The meadow's terraces** are faced with dry-stone walls: every step of a terraced hill is two courses of
  dressed stones of uneven length laid round it under the turf's lip (`stoneGeo`: a block whose face is chamfered
  all round, 18 triangles), the joints broken between the courses, in the pedestal's honey stone, every stone a
  shade of its own, a few cooler grey ones and some green with moss, set just proud of the earth, which is darker
  now so the joints read; where the step was a band of plain earth. The stones carry no ink of their own (they're
  in the batch without an outline): the dark joints part them, and the wall's outline is the step's own, so it
  reads as one wall rather than a band of bricks. They follow the step's outline, draw from a source of their own
  and cover no collider: same layout on all 50 islands. Phones get one course of longer stones.
- **The meadow's flower beds** each have a rose arbour over the way in, which changes their outline: four white
  chamfered posts, an arch over each pair and slats across the top, with climbing roses in the bed's own colour
  (cupped blooms with a darker heart) and leaves up the posts and over the arch. A kerb of honey stones runs round
  the soil inside the fence, open under the arbour, and a watering can stands by the way in, its spout turned
  somewhere. The fence and the flowers are as they were; the new things draw from a source of their own and have
  no colliders (the arbour stands where the fence ends): same layout on all 50 islands. Phones get the arbour with
  fewer leaves and roses, and no kerb or watering can.
- **The meadow's butterflies** are butterflies now, where each was two flat triangles: on each side a forewing
  reaching forwards to a rounded tip and a smaller, rounder hindwing, the colour filling each to a crisp dark band
  round its edge with a pale spot near the forewing's tip and a dusky root, a dark slender body between them and two
  antennae (the white ones read as whites, the orange ones as monarchs). Their wings beat from high over the back to
  a little below level, and every so often one glides a while on wings held up in a shallow V; the body rises and
  dips with the beats. Still one draw call per island, and they're no longer drawn while their island is out of
  view (a bounding sphere round the island), so the frame costs what it did. Same flight paths, from the layout
  source exactly as before. Phones get plain wings and no antennae.
- **The farm's fields:** a scarecrow keeps watch over each island's first field (not where the pumpkin patch has its
  own), facing the pedestal: a post and cross-bar dressed in a
  shirt with a patch (red, blue or green), straw at its neck and cuffs, a sack head with button eyes and a stitched
  mouth under a wide straw hat with a red band, and now and then a crow on its arm. The rows are soft mounds of
  lighter soil, darker at their feet, with the furrows dark between them, where they were tall dark ridges. Wheat
  grows in full clumps of stalks, each topped by a plump, rounded ear of grains, golden and paler at its tip
  (`earGeo`), nodding a little, a leaf at the foot, so the field reads as a golden mass, where it was cones with
  diamond tips; a cabbage is a tight pale head sitting in five broad leaves
  spread round it, cupped and paler down their midribs (`cabbageGeo`); carrot tops are feathery, stems splaying out
  with sprigs of leaflets. The decoration source is drawn exactly as before (no crop grows where the scarecrow
  stands, but its draws are still made), the new detail from a source of its own, and nothing has a collider: same
  layout on all 50 islands. Phones get the scarecrow and the rows, the old wheat and cabbages, sparser carrot tops.
- **The farm's barn** (its own parts; the body is `house()`): a hay hood stands out of the roof over the doors, a
  gable of its own a little proud of the eave, boarded, white-trimmed and on two brackets, its roof three courses of
  tiles a side laid as the house's are, each course running back until the barn's roof covers it. In it the loft's
  hay door stands open, its two leaves folded back flat with a white X on each, hay heaped in the doorway and
  spilling over the sill with straws sticking out, and a hoist beam juts from its peak with a pulley, a rope and an
  iron hook. A louvred cupola sits astride the ridge under a pyramid roof, and on it the weathercock: a gold rooster
  (comb, beak, a fan of tail feathers) on an arrow over the four points. The big doors are two leaves edged in white
  with a white X across each, iron straps and handles and a dark gap between them, narrow enough to clear the
  windows; loose straws lie at their foot. Nothing has a collider and nothing draws from a layout or decoration
  source (a seeded source of the barn's own): same layout on all 50 islands. Phones get one board a side on the
  hood, plain small parts, a coarser rooster and less hay.
- **The farm's windmill:** its sails are lattice sails, each a whip carrying seven bars and a hemlath over the cream
  cloth, a lighter leading board on the whip's other side, round a boss with a gold cap; all that turns is one mesh
  in colours of its own, where it was thirty-four meshes, so every island's windmill costs one draw call (and its
  shadow) instead of dozens. The hub stands a little further out on a boxed windshaft under a little roof, so the
  sails clear the cap and the gallery (they passed through its railing). The cap is a dome of five courses of
  shingles, each lipping out over the one below (a stepped, eight-sided lathe like the tower) on a timber curb with
  a gold finial, where it was a cone; a fantail of six blades on two struts behind it keeps the sails to the wind
  (it turns only when the wind does). The tower, gallery, door, windows and collider are as they were, and nothing
  draws from a layout or decoration source: same layout on all 50 islands. Phones get three courses and four bars.
- **The farm's hay trampolines:** the stack's bales are puffy and well rounded, each a shade of its own, their ends
  darker and warmer with a panel of cut straw inset in each, so the layers read alternately as ends and sides as
  bales stacked crosswise do; the twine still bands their sides. The pad is a trampoline you can read: a low frame
  with a post at each corner, and in it a puffy straw mattress, heaped in the middle with straws across it, held by
  steel coil springs from every side, where it was a flat box of straw in a frame. The bounce pad, its reach, the
  stack's height and its collider are exactly as they were, the decoration source is drawn exactly as before (the
  new detail has seeded sources of its own): same layout on all 50 islands. Phones get fewer, plainer springs and
  posts.
- **The pumpkin patch** (the Bunny's landmark): each pumpkin is one ribbed shape (`pumpkinGeo`): eight ribs bulging
  between deep grooves, squat, dimpled at its top and foot, smooth-shaded, its grooves and foot darker, where it was
  four overlapping blobs; on its top a thick curved stem in two bends. One of them is pale, and the biggest near the
  front turns a rib to the pedestal and grins at it: two triangle eyes, a nose and a wide carved grin with two
  teeth, dark as carved holes are. Broad leaves lie round each, round and five-lobed, cupped and rippled, paler at
  the middle and down their veins (`pumpkinLeafGeo`), where they were flat green hexagons, and each pumpkin's vine
  curls in from the patch's middle as a soft tube with a tendril on it, where it was a straight stick. Sizes still
  come from the layout source and turns from the decoration source, in the order they always did; the new detail
  has a seeded source of its own and nothing has a collider: same layout on all 50 islands. The scarecrow is as it
  was. Phones get coarser pumpkins, two leaves each and no tendrils.
- **The frost islands' ice:** a rim of frost runs along the ice's border, white at the edge (and a touch over it)
  and fading inwards, wandering wider and narrower, and a squat heap of snow sits half sunk at a corner or two of the
  frozen lake, where its long sides meet the shore, so the lake no longer reads as a hard-cornered sheet. Under its surface a few large, faint pools darken towards
  their middles and fade into the ice at their edges, and the curling trail of skates crosses it in a figure of
  eight (and a loop round the rink where there is one). Its cracks are bolder, white with their blue depth showing
  along one side, and near each mark a cluster of bubbles lies frozen in the ice. The little heaps of snow where the
  ice meets the shore are smooth domes that flare softly into the ground (`snowMoundGeo`), where they were faceted.
  All of it is flat or knee high, without a collider, in the no-ink kind the marks already used; the walkable ice
  and its ground are untouched, the decoration source is drawn exactly as before and the new detail has seeded
  sources of its own: same layout on all 50 islands. Phones get no bubbles, a coarser rim and coarser heaps.
- **The campfire** (six islands, from Windmill Farm to the Gale Cliffs) is a camp now. The ring is a dozen rounded
  stones of honey and grey, each a shade of its own and black with soot on the faces turned to the fire, round a bed
  of ash with charcoal and glowing embers, on a patch of trodden earth (where it snows, the snow has melted back from
  it); it was nine lilac-grey rocks. Split logs stand in a cone, sawn pale at their feet and charred black up into the
  flames. The flames are tongues of fire, each rising from pale gold at its foot to red at its tip, leaning out and
  curling; they flicker gently, and embers drift up off them and wink out. The seats are logs with their bark in soft
  ridges and sawn ends showing rings round a dark pith, a stub of a branch on one. A woodpile stands by the tent
  (snowed on where it snows), and a chopping block with an axe sunk in it, chips of wood round it. The tent is a ridge
  tent of canvas that sags a little between its poles, with a pale band along the ridge, a darker hem and faint seams,
  where it was a solid prism. Its door flaps are tied back with a strap, showing their pale lining, and inside it is
  dark, with a groundsheet and a rolled bedroll. A lantern hangs in the door, the poles stand proud of the ridge with
  knobs, a pennant flies from the front one, and guy ropes run to pegs (`campfire`, `logGeo`, `flameGeo`, `tentGeo`
  in `js/world-moods.js`). The flames and the embers are a mesh each so they can move; everything else is in the
  island's batches. Same colliders, and the decoration source is drawn exactly as before (the rest from a seeded
  source of its own): same layout on all 50 islands. Phones get coarser logs and flames, fewer stones, sticks and
  embers, and no bedroll, pennant, chips or lantern frame.
- **The frost islands' snow drifts:** each drift is a heap shaped by the wind (`driftGeo`), where it was a dome
  with two smaller mounds riding on it: a long, full, rounded slope rises from its windward toe to a low crest set
  back from its lee edge, and the crest rolls over into a soft, rounded lip that overhangs a little; under it a short
  lee face, faintly blue and only gently tucked in, drops to a pale blue shadow on the snow at its foot that fades
  out at its edges. It is oval in plan and wider across than before, its ends bent a touch downwind and rounding
  down to nothing. One wind blows across each island (give or take a little per drift), so the drifts lie the same
  way without lining up; each has its own length, width and height, and now and then a smaller one lies beside it,
  set back. The drift is one smooth surface, so the ink traces a smooth, rounded crest; knee high, as before, and the
  obstacle round it is unchanged. The layout and decoration sources are drawn as before (the shapes from a seeded
  source of their own): same layout on all 50 islands. Phones get a coarser drift.

### Places, Kubo, the sky and the sea

- **The portal.** Its ring is a true arch now: sixteen wedge-shaped stones fitted round the opening, long and short
  in turn and in the world's two colours, every edge chamfered and each stone a shade of its own, set a little
  unevenly. A rounded lip lines the opening; what faces the opening, and the stones' faces near it, take the
  portal's light. The keystone stands deeper with its gem in a setting, the stones at the ring's sides hold smaller
  ones, a bead of light is set into each short stone, and the ring rests on a stepped plinth at each side (its slab
  and steps bevelled, on the hub and the Keeper's Isle alike). Inside, the view sinks into the portal's colour
  towards the rim so the middle reads far away, finer spiral arms turn against the main ones, specks of light drift
  down the tube twinkling, the view ripples slowly and a thin line of light runs where it meets the lip
  (`portalRing` in `js/world-layouts.js`, `wedgeGeo` in `js/world-kit.js`, `js/portal.js`).
- **Bridges.** Planks have their top edges cut off and ends weathered darker, each a shade of its own, over a deck
  whose edge beams show under the planks' ends; rails are chamfered beams, and in Shipwreck Cove and on the reef
  they are ropes sagging from post to post, the round posts lashed with rope under a lighter sawn end. Braces run
  from post to post under the deck, down towards the sea, leaning one way and the next in turn; posts are chamfered,
  darker towards their foot and wet and mossy where they stand in the water. Stone bridges are walled with dressed
  blocks under a coping, their piers stand on a footing at the waterline under a corbel with string courses up them.
  Landings have a ring beam round their edge. The lamps on the newels are made up: a lantern with corner bars and a
  knobbed roof, a pot with a rolled rim, leaves and a posy, a bale tied twice, clusters of ice or crystal shards, a
  wicker basket with a two-tone flame, a glass lamp on a metal ring with an aerial, a rune of light inside a ring.
  A closed bridge's gate has knobbed posts, a braced bar and iron hinges; the door at an island's end has capped posts
  braced to a lintel under a coping board and leaves of planks on iron straps with brass ring pulls. The Keeper's
  Isle's bridges are built from the same parts (`bridgeKit`, `bridgeGate`, `bridgeDoor` in `js/archipelago.js`;
  `plankGeo`, `prismGeo`, `tubeGeo` in `js/world-kit.js`). Phones keep the plain shapes.
- **The hub.** Where the ways across a world's middle island meet, in the middle of its plaza, a compass rose is
  set into the flagstones in the portal's colours, where the planks of the three ways used to pile up over each
  other: eight points, the four long ones reaching to the rim, each two faces meeting along a low ridge, one lit and
  one in shade, inside a darker ring and a rim, with a glowing boss at the middle and four beads of light round the
  ring. The planks stop short of it. Under the floating hubs of Starfall Peak and the Moon Isle the rock is jagged
  now, where it was a smooth nine-sided cone: bands of rock each a shade of its own, darker towards its point,
  smaller crags hanging off it, and on Starfall Peak clusters of crystal growing down and out of it
  (`compassRose`, `underside` in `js/world-layouts.js`). Phones get a flat rose and a plainer rock without crags.
- **The Keeper's Lantern and the Garden's arch.** The Lantern over the Keeper's Isle is a cut crystal now, where it
  was a plain double pyramid: eight-sided, a crown of star and kite facets up to its point and a longer pavilion down
  to its lower one, lit from within as before (and blooming), pale warm white above to light gold below, every facet
  a tone of its own so they show as it turns, in a gold collar round its girdle. The worlds' orbs are round and shaded, strung on a thin gold
  circlet that rises and dips twice round it (one shape for the lit orbs and the circlet, one for those not yet lit,
  where each orb was a mesh of its own). Under it, the Garden's hedge arch has a garland of cut-out flowers in pairs
  of leaves round its outer edge, where it had coloured balls; its round bed has a kerb of dressed stones, a rim of
  earth inside it and clumps of flowers over tufts of leaves round its edge (one shape, `gather` in
  `js/world-layouts.js`; `flowerGeo` in `js/world-kit.js`). The isle and its islets float on jagged rock now (the
  hubs' `underside`), where each had a smooth cone, with crystal under Starfall Peak's islet. Phones get coarser
  flowers and orbs, fewer leaves and the rock without crags.
- **The Keeper's Isle's islets.** The little plinths the worlds' rebuilt figures stand on are moulded now, where they
  were two plain eight-sided slabs: a darker foot chamfered in to the shaft and a cap that flares out and back in to a
  lighter top, in the world's two stone colours (gold under a gold figure); a squat one seats each world's finale on
  its portal's keystone. The signs at the bridge heads have a bevelled board in the world's colour with a wooden frame
  round the face, on chamfered posts behind it with pointed caps. A line of stepping stones leads from where each
  bridge lands to the portal's steps. Each world's plinths and its sign's wood are one mesh in vertex colours, where
  every slab, post and board was its own (`plinthGeos` in `js/nexus.js`): the isle's draw calls fall by a quarter.
- **The Garden.** The pedestals the rebuilt figures stand on are turned round like stone on a lathe and smooth all
  over, where each was two plain eight-sided slabs: a round torus at the foot, darker where it meets the grass, a body
  that narrows a little up to a lip that rolls over onto a ledge, then the upper tier with a bead round its foot, a band
  inlaid round it in the chapter's accent (deeper gold on a gold pedestal) and a rounded rim to the top, lighter on the
  lips and the top (`lathe`, `pedestal` in `js/features/museum.js`). Each chapter's pedestals are one mesh, where each
  pedestal was two or three: the Garden's draw calls fall by two fifths. Close to a gallery its pedestals have 22
  sides and every curve in steps; farther off, a coarser one with the same outline, 12 sides and no inlay, casting no
  shadow (too small to see from there). The chapters' signs have a bevelled board with a wooden frame round the face,
  on chamfered posts with pointed caps, like the Keeper's Isle's. The way out on the south path is a true portal arch
  now, the same ring of stones as every world's, on a slab with a step at each side, where it was a ring of boxes; its
  sign is bevelled and hangs from two iron brackets on the keystone. Phones get fewer sides.
- **Clouds.** Each cloud is one soft shape, where it was a cluster of separate faceted balls: a broad base, a row of
  big round puffs on it, smaller ones riding on their shoulders and between them, and a puff at each end, their
  skins inside one another left out and a little darker in the folds where they meet (`Lumps`). Each cloud is cut
  off level underneath and shaded from the world's cloud colour on top down to a duller one below. Their light
  keeps the toon's three steps with soft edges between them, so a puff shades round with no hard bands. All of a
  world's clouds are still one mesh, and they lie where they did (`addClouds` in `js/world-sky.js`). Phones get
  coarser puffs and none of the small ones.
- **The sky.** Day skies have high thin wisps of cloud drawn out in streaks, drifting very slowly, and a soft brighter
  haze just over the horizon; a little noise under one step of the screen's colours keeps the long gradients from
  showing bands. Starry skies have a faint, cloudy band of the galaxy across them, and every star has a size, a
  colour (bluish to warm white) and a twinkle of its own, where they all pulsed together. Starfall Peak's ringed
  planet has soft wavering bands of pink and lilac round it, and its rings are one disc of fine bands with a dark gap,
  gold within and pale blue at the rim. The moon has soft dark seas and craters of every size, each with a dark floor
  and a rim lit on one side (`buildSky`, `planetBands`, `ringBands`, `craterTexture` in `js/world-sky.js`). The
  stars lie where they did.
- **The sparks.** Each spark's star is pale and warm at its middle and deepens to each of its six points, lit from
  within as before. A tighter, brighter glow sits round its middle inside the wide halo, and a glint of four thin rays
  crosses over it, turning slowly and swelling and fading in its own time. Six motes of light circle it on a tilted
  ring, and they fly apart with it when you catch it (`starGeometry`, `flareTexture`, `moteGeometry` in
  `js/sparks.js`). Found-before, pale and mint sparks keep their colours.
- **The cove's rock stacks.** The stacks the giant clams bounce you up to are piles of rock, where each was a tall
  box with lines drawn on it: a broad foot spreading onto the sand, then courses of rock of their own heights, each a
  rounded square with a wandering edge, bevelled along its top, turned a little and a shade of its own, drawn in
  at its foot so the next course overhangs it, with a dark seam between two. A cap of turf lies over the top and
  spills over its edge in a soft fringe of darker green, and boulders lie fallen round the foot (`strataGeo`,
  `rockStack` in `js/world-layouts.js`). The top is as high and as wide as it was, so the clams still land you on it.
  Phones get fewer sides, no fringe and fewer boulders.
- **The cove's galleon.** The old ship in the bay is a galleon now, where it was a boat's hull with a box on its
  stern. Its planks overlap, each smooth along its length. Its sides draw in again above their widest point, and its
  rail sweeps up to a tall stern with a quarterdeck, and a little at the bow. Dark wales run along it with a faded
  ochre band between them, pierced by gunports; some have their lids hanging open and a cannon run out. It is stove
  in amidships on its upper side, with the ribs and broken plank ends showing, and weed darkens it along the
  waterline. The mainmast still stands, with its crow's nest and shrouds with ratlines up to it. A torn sail billows
  from its yard, and a lower yard hangs by one end. The foremast is snapped, its top fallen over the bow, and the
  mizzen is a stump. Under a carved band, lit gallery windows run across the stern, with a lantern over them
  (`coveWreck`, `clothGeo` in `js/world-layouts.js`; the wreck landmark keeps `shipwreck`). Phones get fewer planks,
  no cannons or ratlines and a coarser sail.
- **The cove's beach: rock pools and flotsam.** Each tide pool is a rock pool now, where it was a flat round disc
  with a paler middle. Its outline wanders. Its water is deep blue-green in the middle and turns pale towards its
  shallow rim, in a ring of wet sand that fades out into the dry. Rounded rocks sit round its edge, half in the water,
  some with weed on top, with pebbles between them. Seaweed stands in the shallows, now and then there is an anemone
  (pink or green), and shells lie on the sand; the starfish and the crab stay (`tidePool`). Out in the bay, the
  planks adrift are weathered boards, and some are a piece of deck with a batten across two planks. The barrels
  bobbing there have bulging staves and iron hoops (`barrelGeo`, both in `js/world-layouts.js`). Phones get fewer
  rocks and no seaweed, anemones or shells.
- **Starfall Peak's islets.** The floating islets you hop up are cushions of turf now, where each was an eight-sided
  slab on a cone. The top is flat where you land, its outline wanders a little, and its lip is rounded over and
  tucked in underneath. Under it hangs jagged rock in bands, darker towards its point, with smaller crags beside it,
  as under the Keeper's Isle; its crystals still grow out of it. Turf drips over the lip, and two vines hang from
  it, each with a glowing bud at its tip. The main island's underside is that jagged rock too, with crystals growing
  out of it, and the distant floating rocks are plainer islets of the same kind (`floatIslet`, `underside` in
  `js/world-layouts.js`). Phones get coarser turf and rock, and no drips or vines.
- **Starfall Peak's jump pads.** Each pad is a low round dais of dark stone now, where it was a stack of
  fourteen-sided discs: its foot flares onto the grass, its rim is rounded, and a ring of gold is inlaid round its
  top, with the seven gems set in gold cups. A step down is the disc of light, a little paler in the middle and
  deeper at its edge, with a five-pointed star on it, white at its heart, in a fine ring. The pulse rings rising from
  it are soft-edged, and motes of light swirl up over it (`starPad`, `pulseTexture` in `js/world-layouts.js`). The
  launch spot, its size and the pad's colours are as they were. Phones get fewer sides and no motes.
- **Starfall Peak's crystal spires.** Each spire at the rim is a cluster of crystals now, where it was a tall
  five-sided spike with a smaller one leaning off it. One great six-sided crystal rises from a mound of dark rock,
  its point cut in six facets, deep in colour at its foot and pale towards its tip. Three smaller crystals lean
  from its foot, one of them paler, and little ones lie round the mound, knee high at most. The great crystal
  stands within the spire's collider, and the leaning ones stay within its reach up to head height
  (`crystalSpire`, `crystalGeo` in `js/world-layouts.js`). Phones get fewer little crystals and coarser rock.
- **The Gale Cliffs' terraced hills.** Every step of a terraced hill is a ledge of chalk under the turf's lip, where
  it was a plain band: blocks of bedded chalk of uneven length stood side by side round it (`clintGeo` in
  `js/world-kit.js`), their faces leaning back, the edge where face meets top worn back and every edge that shows
  rounded off, so they read by their light without an ink line inside them. Some are split along a bedding plane into
  a thicker bed under a thinner one, some stand a little proud or sunk back; each is cream chalk in a shade of its
  own (a few greyer, some with yellow-green lichen), darker towards the foot, and the earth behind them is dark so the
  joints part them. Lumps of chalk that have fallen from the ledge lie in the grass at its foot, and cushions of sea
  pinks grow there and along its top: a soft, low cushion of leaves, a little lumpy, lighter on top and flaring into
  the turf at its foot (`cushionGeo`), with round pink heads on short stalks over it (`chalkLedge`, `thrift` in
  `js/world-layouts.js`). The steps, their tops and colliders are as they were; the
  ledges draw from a source of their own. Phones get plainer, longer blocks, no split beds, and sea pinks without
  stalks.
- **Moon Isle's craters.** Each crater's rim is raised and rounded now, where it was a flat ring stood on a dark
  wall. At the edge of the ring you walk on it rolls over and comes down to the ground within a quarter of a metre, a
  rounded lip to step down from, then flares into the ground only a few centimetres high, blending into it. Inside it
  falls more steeply, darkening as it goes. The bowl is darker towards its middle. Rays of pale dust run out from
  under the rim, narrowing as they go, and a few boulders, knee high at most, lie thrown out round it. The ring you
  walk on round the rim is where it was and at the same height, and the lip is cut finer round bigger craters, so its
  shading curves with it (`craterRim`, `streak` in `js/world-layouts.js`). Phones get a coarser rim and fewer
  boulders.
- **The Gale Cliffs' kites.** Each kite is a diamond with a sail of four panels in its two colours, quartered
  crosswise so the colours sit opposite each other, each panel filled a little by the wind between its spars and
  hemmed in a darker band; the sail sweeps back from its spine to its sides over a bowed cross-spar, the spine and
  spar are wood on its face, lashed where they cross, and the back of the sail is drawn too, a shade darker. From its
  foot a tail of string curves away in an S with five bows tied along it in the two colours by turns, each a little
  smaller than the last and twisted its own way. Where a kite was a diamond with a smaller one laid on it, two sticks
  and five loose diamonds hanging under it (nine meshes), it is one mesh in colours of its own (`kiteGeo` in
  `js/world-layouts.js`); its flying line is a touch warmer and stronger. They fly exactly as before.

## 2026-12-16 · An audio pass: every sound redone

Every sound is still synthesised in the browser (no audio files), now in four parts: `js/audio-sfx.js` (the
effects), `js/audio-moments.js` (sounds for moments that had none), `js/audio-ambience.js` (each world's bed and its
little events) and `js/audio-music.js` (each world's music), with the mix in `js/audio.js`. Each change is its own
commit with a before/after recording of it (`tools/sounds.mjs` plays the game's audio into an offline context with
a seeded random source, so two checkouts' recordings line up sample for sample). The aim: warmer, rounder, more
characterful sounds that sit together in one space, still soft and unhurried, never louder or busier for its own
sake, and cheap enough for phones.

### Sound effects

- **The blocks.** Picking up, tossing and landing a numbered block sound like wooden toys. Each is built from knocks:
  a sine that drops a little in pitch as it dies away within a tenth of a second, a fainter overtone at an
  inharmonic ratio (the way a wooden bar rings rather than a string) and a soft tap of filtered noise. Grabbing a
  block is a low knock and a higher one a fifth above as it lifts off ("tok-tik"); letting go is a breath of air
  over a soft falling note; the landing is a soft thump of the ground under a wooden knock, and on firm ground a
  little bounce a few hundredths of a second later, while on snow and sand the knock is muffled and there is no
  bounce. Every play varies its pitch by up to 3 % (4 % for the landing), its level by up to 1 dB and the bounce's
  timing, so a run of grabs never sounds like a machine. The landing used to be mostly a low sine around 130 Hz that
  phones can't play; it now sits in the mids, where any speaker plays it, a little softer to the ear than the grab.
  Each sound starts with a linear rise over a few milliseconds instead of a sharp corner.

- **The links.** A link is a soft tap and a small thump as the block seats, then a struck note that rings bright
  for an instant and mellows into a pure tone (one sine bending the pitch of another, the bend dying away fast:
  a little like a kalimba or a celesta), with a softer second note a third to a fifth above it, picked fresh each
  time, and a light echo. The note still climbs as the figure fills, ten steps of the pentatonic from about G4,
  and a chain climbs further; links that come quick on each other, a chain flying in, now always step up from the
  one before (they often used to repeat one note, since a chain's blocks all land with the same chain count). The
  scale is the major pentatonic that sits best over the world's chords, worked out from the music's own chords:
  C on most islands, G on the farm, D on the Frost Isles and the cliffs, F on the reef and in the cove, so a link is
  always in the music's key. High notes are played a little softer and less bright, so the end of a figure and a
  long chain sparkle without piercing (the old top notes reached nearly 5 kHz); the figure now builds only gently in
  loudness as it fills. On the first figure a soft bell an octave up rings out as the numbers merge.

- **The blocks and links in the room.** Both now sit in the world's shared reverb. A link's notes ring into the
  room with a lighter echo than before, so in the big rooms (the Frost Isles, the starfall, the moon, the Keeper's
  Isle) their tail blooms a little and fades before the next link, while in the close ones (the farm, the cove) it
  stays short; a chain's notes step a little from one side to the other as they climb. The blocks' main knock and
  the toss's air are heard only faintly in the room, enough to place them, not to make them ring. The links' echo
  now follows the effects' volume (it went straight into the echo, so at a low effects volume it stayed as loud).

- **Buttons, a look at a block, and "can't do that".** A button is a soft rounded "tok", like pressing a wooden
  button, a little higher and lighter than a block's knock, where it was a bright upward blip. Looking at a block in
  reach (or picking out a carried one) is a tiny light "tik", as if tapped with a fingernail, its pitch a little
  different each time. "Can't do that" (out of reach, a number you don't carry, no charges left, the workshop's
  limits) was two square-wave buzzes falling low; it is now a soft, friendly "uh-uh": two muted notes falling a third
  in the world's scale, so it never clashes with the music, each sagging a little in pitch as it fades. All three
  are as loud to the ear as before and stay dry and centred: they speak to you, not from the world.

- **Footsteps, jumps and landings.** Every surface has its own step, each a texture with a heel and then a toe (two
  rises in one short envelope) and a tone under it. Grass is a soft crunchy rustle over a dull thump; snow a longer
  crunch that squeaks a little, its grains bunching and thinning; sand a soft muffled "shff"; ice a small hard "tk"
  with a crisp edge; water a slosh rising as the foot lifts, with a droplet after it; wood a hollow plank "tonk" with
  a scuff; stone a dry gritty tap on a hard knock; crystal a glassy tap with a faint ring in the music's key. The
  crunch and grit come from a buffer of sparse grains of all sizes made once (not the plain noise). Every step varies
  in pitch, length, level and the toe's timing, and each foot sits a hair to its side. The old snow and ice steps
  were mostly hiss above 6 kHz and the grass step was barely there; now every surface is about as loud to the ear,
  grass the softest. A jump is the push-off from the surface you last stepped on, a soft breath rising and a faint
  "hup" under it, where it was a plain rising tone; a landing is both feet on that surface in one hit, louder,
  longer and with a bigger thump the harder you land, where it was the same dull thud on any ground. All stay dry.

- **Bounce pads and Kubo's lift.** Each world's pad sounds like what it is, then the air of the launch rises under
  it. The farm's straw mattress on steel springs is a soft thump and a springy "boi-oi-oing" that leaps up and
  wobbles as it settles (a sine whose pitch is shaken by a slower one that dies away over a third of a second); the
  cove's giant clam a hollow shell "clop" and a watery "bloop" sweeping up; starfall's glowing pads a soft rising
  tone and two little bells in the music's key. Kubo's lift, when he darts under your feet in mid-air, is a soft
  little "bmf" as he squashes, a cute springy "pwip" and a tiny bell; and when he carries you down, a breath of wind
  and a soft warm fifth fading in and rising a step. They ring a little in the room. Where they were a sine
  sweeping up two octaves with a run of four high notes (the same on every pad), a triangle chirp and a ping, and
  a wind with a sine sweep.

- **Gusts, the float back and a spark's breeze.** A gust of wind on the storm's and the cliffs' islands passes you from
  one side to the other as it pushes you: air swelling and opening up, with a faint whistle in it, then dying away
  slowly, about as long as the push (two and a half seconds, where it was under two); each one a little different in
  pitch, length, level and side. The air is noise through a resonant lowpass, so it has a body and no hiss on top.
  Falling off and floating back is a gentle updraft and three soft notes rising in the music's key, where it was the
  gust, softer, under five bells in a key of their own. A spark's breeze swirls round you from one side to the other
  and back as it lifts you, a warm rising breath with a lighter one above it, under the spark's bells.

- **Hints, sparks and stars in the music's key.** They were sine and triangle notes in keys of their own (a star was
  always E, G or C; a spark's run started on A, B or C sharp), most with a loud echo repeating them. Now they are
  in the key of the world's music, with a little room around them and only a faint echo. A hint is a little twinkle
  that says "look!": a soft note leaping a sixth up to a glassy bell, with a flick of air rising as the beam shoots
  out. A spark caught is three soft notes running up onto a shimmering bell (an inharmonic one, its overtones off
  the harmonic series like a real bell's), a step higher for each spark of the island you hold. A star is a warm
  chime, bright as it is struck and mellowing to a pure tone, its octave blooming above it; the three stars of a
  card ring the third, the fifth and the octave of the key, a major chord, and the last one blooms a little more.

- **The figure finished.** The biggest moment is a quick joyful run up the music's scale that lands on a warm chord,
  with a soft puff of air as the confetti bursts and two little glints above. The chord is the one the music is
  playing as it lands, so the two never clash; over a minor bar it is that chord's relative major, a minor third
  up (over A minor, C major: the two share two notes and sound together as a seventh chord, and the win stays
  bright). The run climbs to one of its notes near the same height in every world; with the music off it is the
  key's own chord. It was a C major arpeggio in every world, under a
  burst of hiss and a loud echo: over the storm's music (A minor, F, D minor, E) it clashed. It is as loud at its
  height as it was but no longer rings on, and the run is played by one voice whose notes are struck one after
  another, so the whole of it takes half the nodes.

- **Fish and thunder.** A fish breaking the water, or diving back in, is a little "plip" (the bubble it leaves rings
  rising in pitch as it closes, as a real drop's does) and a small splash; further off it is fainter, the splash
  duller and more of it in the room. It was a sine falling in pitch, the same at any distance but for its level.
  Thunder rolls: after the flash (the sooner, the nearer), a soft crack, brighter the nearer it struck, then a low
  crackle of grains (the footsteps' crunch slowed to a third) swelling and fading in two or three rumbles over
  three seconds or more, with a body of low noise under it, from one side of the sky. It was one burst of low
  noise, most of it below what a phone can play; now nothing is below 70 Hz and the rumble sits where it can be
  heard, as loud as before.

### New sounds

- **Kubo's voice.** Every time a new line appears in Kubo's speech bubble (his tips and cheers on the islands, a
  world's welcome, each tutorial step, his lines on the Keeper's Isle and in the Garden) he babbles a few soft
  syllables, never words: two for a short line, up to five for a long one, the way a small creature answers. A
  statement falls at the end, a question rises, an exclamation sits a step higher. His voice is a small, round, hollow
  "oo-ah" in the range of a soprano's top octave, each syllable scooping up into its note, a touch brighter as it
  starts and mellowing as it dies, and its notes come from the pentatonic of the world's music, so he always talks in
  the key of where you are. It replaces a little rising beep that played when a line was asked for (even when it then
  waited its turn), and it is about as loud. On the talk screen (his longer speeches, typed out letter by letter) the
  same voice chatters along with the typing, a syllable every four letters wandering a step or two up and down,
  where it was a stream of short beeps at random pitches; a pause starts a new phrase.
- **While you build, and after.** The one-off beeps written into the game's code are sounds of their own now, in the
  same soft family as the rest. A block flying from your hand to its bubble is a soft "fwip" of air rising as it
  leaves, with no note of its own, so the link's ring is the only pitch you hear (it was a sine sweeping up, under
  every link). The magnet is one sound however many blocks it pulls: a soft hum rising an octave and throbbing faster
  as it draws them in ("wowowow"), then a little wooden tick for each block landing in the backpack, climbing the
  world's scale; it was a raw buzzing sawtooth with a full pickup sound for every block on top, all at the same
  instant, the loudest thing in the game. Kubo Express is a little train whistle: two soft toots of a two-note chord,
  the second higher and longer, with a breath of air in each, then each block flies off with its fwip. A finished
  figure landing from one of its hops is a soft wooden bump you can hear on a phone (it was a 150 Hz sine that phone
  speakers can't play), and when you come back to its island it greets you with two quick rising chirps. Each new
  star from the results card lands in the world's star count with a small bright "ting", a step higher for each one
  after the first. Taking a finished figure apart for a rebuild is a soft puff of air with three notes rising in the
  world's key.
- **Puzzles, the tutorial, the gates and the workshop.** In the puzzle islands a block snapped onto one lying on the
  ground (a chunk growing) is a crisp little click and a wooden knock with a soft ring on a note of the world's key,
  quieter than a link since nothing is built yet; a chunk landing on the figure, after its first block's link, is a
  quick run of soft wooden ticks, one for each other block, settling down the scale (they were a triangle and a sine
  sweeping up). Each step of the tutorial learnt is a soft "pling", a small bell and a note a fifth above it in the
  world's key. On the Keeper's Isle a world's gate sinking into its bridge is heard as it goes: a soft stone
  grinding that grows and quickens for a second and a half and a low bump as it is gone, then the star's chime as
  before (it was a triangle sweep). In the workshop each block put on the plate is a wooden "tok" on the world's
  pentatonic, higher the higher it sits, so building up a figure plays a rising line; painting a block is a quick
  "plip" of paint with a breath of a brush; picking a colour plays its own soft note, so the palette is a little
  xylophone; focusing the view on a spot is a small bell (they were plain sine and triangle beeps). The magnet is
  about 3 dB louder than in the change before, still well under what it was.
- **Going places.** The flash of light that carries you between the Keeper's Isle, the worlds and the Garden now
  arrives somewhere. As it fills, a quick harp-like run of six soft notes climbs the scale of the world you are
  leaving, under the gust of air that carries you (it was a plain sine sweeping up through an echo); as it clears on
  the new place, a soft warm chord in that world's key swells in, its notes one after another from below and the
  octave blooming last, like a breath in: "you're here". It is softer than a star and short and dry, since the
  Keeper's Isle has no room to spare. Stepping onto a figure's island got no phrase of its own after all: Kubo
  usually has something to say there (the island's story the first time, what's left to earn on a finished one),
  and a finished figure already greets you.
- **Floating up, and tools earned.** Floating up in an updraft (the Keeper's beside a tall figure, or a breeze
  ring beside a tall thing) is a soft breath of warm air rising under you, with two faint glints climbing in the
  world's key as the sparkles do; it was silent. It is soft, about as loud as a spark's breeze, and comes at most
  once a second or so, because a tall figure is built floating and a float is often several presses of jump. A
  Magnet or Kubo Express charge earned by building (every 12 and 20 links) is a tiny bright "ting-ting" just after
  the link as its button pops, up a fourth onto the key's root for the magnet and up a fifth from it for Express;
  it was silent too. A charge from a spark has none, since the spark has its own.
- **Milestones on the results card, and Kubo's hats.** After the card's stars have popped and flown, its milestone
  line has a sound of its own, in the music's key and under the win: a world done is "ta-ta-ta-taaa", three quick
  notes up the scale onto a top note over a warm chord that fits what the music is playing (as the win's does);
  a world's last star, its crown, is the chord's notes climbing quickly to a shimmering bell; all 150 stars is
  that climb over the warm chord. "New best", the smallest, is a stopwatch's tiny tick and a bright "ti-ding!" a
  fifth up. A new hat for Kubo (four times ever) gets, just before he says so, the soft pop of it landing on his
  head and a little music-box "ta-daa!".
- **Waking up, and the ending's figures.** In the prologue, as your eyes peek open, blink and open on the morning
  island, there is a breath of morning air and a low, sleepy note fading in, then, as they open, two notes rising a
  third and a sixth above it in the music's key, like a yawn turning into a smile; very soft. On the ending screen
  the fifty figures pop in one after another over three seconds; they get one gentle phrase rather than fifty
  sounds: the links' soft pluck climbing the scale in a zigzag, a note for every four figures or so, onto a warm
  chord as the last one lands.

### Ambience

- **The meadow and the farm.** The meadow is a warm breeze that comes and goes: a gust comes up in about a second,
  brighter as it grows, with the leaves and grass stirring only in the gusts, and dies down over a few seconds to a
  near-still lull, at random, so it never swells on a beat (it was one steady band of noise swelling every 14 s).
  The bed is wide and soft: each ear hears its own pink noise, so it surrounds you rather than sitting in the middle
  of your head, with about a sixth of the energy it had above 6 kHz and little below 90 Hz. Over it
  sing birds of several kinds, each a little to one side and in the world's reverb, near or across the field: a
  blackbird's few fluty slurred notes, often ending in a quiet twitter; sparrows' chirps flicking up and falling
  away; a chickadee's "fee-bee"; a finch's quick trill; sometimes a neighbour answers from the other side, a little
  higher or lower; now and then a cuckoo far off (E to C, in the music's key) or a bumblebee buzzing past from one
  side to the other (they were all one kind of chirp). The farm has the same breeze, a little calmer and darker,
  sparrows and a blackbird, a collared dove's "coo-COOO-coo" on A, B and G (the farm is in G), and across the
  fields a cow whose low voice opens from "mm" to "oo" and closes again, a sheep's quavering "baa" (a lamb sometimes
  answering, higher), a hen's few soft clucks and the windmill creaking round twice as its sails pass (there were
  the chirps and a hum for a moo). The same creature never comes twice running. Each sound is one little voice of
  four to seven nodes; both worlds are as loud as before and the bed carries no reverb.

- **The Frost Isles and Frostwood.** On the Frost Isles a cold wind rises and falls over the ice, brighter in its
  gusts, and in it two soft howls, one to each side, slide up as they swell and sink as they die down, crossing
  each other: hollow "oooo"s, narrow bands of noise between 260 and 820 Hz, where there were two resonances
  sweeping on a slow sine, the upper one up to 1.3 kHz and close to a whistle. Out on the ice the lake sings now
  and then, the way a frozen lake does as it settles: a pure note falling in a long glide, once or a few times,
  ringing out in the big room; ice crystals tinkle in the wind, a few tiny high notes of the music's key (D);
  and once in a while the ice far off gives with a soft crack and a muffled boom (there was one chord of three
  high sines). Frostwood is hushed: the wind soughs softly high in the pines, slowly coming and going, the treetops
  rustling only when it rises. An owl calls "hooo … hu-hu … hooo, hooo", soft and hollow, and sometimes another
  answers from far off on the other side, a little lower (there was a two-note hoo-hoo); a bullfinch pipes its
  plain falling whistle, a coal tit calls "see-chu", snow slides off a branch with a soft "flumpf" and sifts down,
  a woodpecker drums far away and a trunk creaks in the cold. Both are within about a decibel of their old
  loudness to the ear, Frostwood a touch quieter, as hushed as it should be; the howls are two narrow bands from
  one side each, which costs half what a wide layer does. The Frost Isles' wind is now one layer in the middle too,
  and every bed's filters, which the weather moves over seconds, are worked out once every 128 samples rather than
  for every sample: the Frost Isles' music and ambience render about an eighth faster, the other worlds a little
  faster, and all sound the same.

- **The reef and the cove.** On the reef waves break gently along the sand, now to one side, now to the other,
  each on its own time: it comes up bright in about a second as it breaks and washes back slowly, its brightness
  going first and its wash lingering, with the sea's low murmur between them (it was one swell on a 9 s sine and a
  steady hiss above 3.5 kHz, a sixth of its energy, now gone). Gulls call near and far, a few "kyow"s rising and
  falling away, sometimes running into a laugh, or one long mewing cry, a nasal voice where there was a plain
  falling tone; sandpipers run along the water's edge with a quick run of thin "peep"s; a fish jumps in the lagoon
  with a little splash and a "plip". The cove's sea is slower and darker, surging in against the rocks and draining
  off them, a couple of decibels softer than before so that the half-sunk wreck is heard: its timbers groan as the
  swell rocks it, a long low creak rising and sinking, and water sloshes in its hull with hollow "glug"s; gulls; a
  bell on a buoy out in the bay rung once to three times by the swell, on D with a real bell's partials (the hum an
  octave down, the minor third, the fifth and the octave above), its brightness dying away faster than its hum; now
  and then a drip into a tide pool. Each wave is one narrow layer from one side, so both worlds cost what they did.

- **Starfall and the moon.** High over Starfall's sea of cloud the air breathes slowly and faintly, and the crystals
  sing in it: a soft glassy note swells in to one side, rings a few seconds with a slow shimmer and fades, then after
  a rest another rises on the other side, each a note of the music's key (it was a steady chord of three sines that
  never moved). Far off the stars twinkle, one to three tiny high glints ringing out in the big room; the glowing
  shards under the islets clink softly in a little tumbling run; now and then a shooting star swishes across from
  one side to the other, falling as it goes, a few sparkles falling through the key in its wake. On the moon there
  is no air, so no wind: the void hums, a deep A and the E above it, the E a hair sharp so that their overtones throb
  slowly together, each breathing on its own; the old hum was two bare sines at 55 and 82 Hz, felt more than heard
  and inaudible on a phone, where its overtones now carry it at a tenth of the energy. The base beeps now and then,
  a little tune of soft square beeps in a few patterns; its radio murmurs with far-off chatter in the static and
  ends the call with a beep, as the Apollo crews' did; its aerial whirs round on a small purring motor, sometimes
  turning back; the airlock clunks and hisses; once in a while a shooting star. Starfall's ambience is a little
  softer than its old chord, the moon's a little louder to the ear; in the music they sit as before.

- **The Gale Cliffs and the Eye of the Storm.** On the cliff tops a fresh wind gusts, brighter in its gusts, and far
  below the sea breaks at the foot of the cliffs, each wave rising and washing back; gulls wheel and call, a skylark
  sings high over the downs, a long tumbling run of quick sweet notes and trills, a kite's sail flaps in the wind,
  and now and then a big wave booms into the rocks below. On the storm's plateau rain is driven across the stones by
  a wild wind, pattering harder as the wind gusts: the rain is a loop of drops made once, a dense patter of tiny
  ticks on stone with now and then a bigger, lower drop, so it patters rather than hisses. Crows caw on the ruins,
  another sometimes answering, the lightning rod crackles with static over a faint buzz, water drips off the lintels
  and the sea booms far below (the thunder is the effects'). Both beds were mostly a hiss above 6 kHz (three
  quarters of their energy) and louder than the music, the storm's by 16 dB to the ear; now hardly any of either lies
  above 6 kHz, the cliffs sit a little above their music and the storm above its quiet music, 7 and 11 dB softer to
  the ear than before. Both cost what they did.

- **The Keeper's Isle.** A high breeze crosses the plaza, coming and going, and as it gusts the wind chimes by the
  Lantern ring: three to seven tubes tumbling against each other, each ringing on while the next is struck and the
  last ringing out, with a tube's own overtones (about 2.76 and 5.4 times its note, which is what makes a chime
  shimmer rather than beep), on the notes of the music's key; a touch of air between gusts rings only one or two. A
  white dove coos, or takes off with a clap of wings, and now and then the Lantern's crystal sings softly to itself,
  one glassy note swelling and fading. It was one band of noise swelling on a slow sine and a few high sine notes
  with a loud echo. It is as loud as before and costs what it did: the chimes are one oscillator per voice, and the
  breeze is a single layer.

### Music and mix

- **One shared space, and sounds can sit to one side.** Every sound can now be placed: `tone()`, `noise()` and a
  `send()` for sounds built by hand take a `pan` (-1 left … 1 right, a panner only when not 0, and a panned sound
  stays as loud as it was centred) and a `verb`, a send into one shared reverb, so things that happen in the same
  world sound as if they happen in the same place. The reverb is a soft, damped room generated in the browser:
  decaying noise after a few hundredths of a second, fading in rather than starting with a crack, darker as it dies
  away and kept clear of boom, its tail opened out to both sides. Each world has its own room: big and airy in the
  Frost islands, Starfall, the moon and the Keeper's Isle (2.4 s), close and woody on the farm and in the cove
  (0.9 s), wide in Frostwood and on the cliffs, in between elsewhere. Its sends, and the old echo's, follow the effects
  and music volumes (the echo used to ring on at full level with the effects turned down). Calls that don't ask for
  any of this sound exactly as before.
- **A lighter room on phones.** The reverb's cost grows with its length, so phones, tablets and machines with at most
  four cores get rooms of 1.2 s at most: a big room dies away and darkens just as it does on a computer for its first
  second, by when it has fallen 30 dB, and then fades out over a few tenths of a second instead of lingering. The
  closer rooms were already that short and are unchanged, and so is everything on a computer.
- **The music's instruments.** Each is now a small instrument rather than a bare tone. The pluck of the meadow, the
  farm, the cliffs and the storm starts bright and mellows as it rings, like a plucked string. The bells of the Frost
  islands, Frostwood and the Keeper's Isle strike with a shimmer of inharmonic overtones that dies within a few
  tenths of a second, leaving a pure tone that rings on, the higher ones shorter, as small bells do. The reef's and
  the cove's marimba is a round wooden bar with the soft tock of a mallet, the low bars ringing longer. Starfall's and
  the moon's glass rises softly and shimmers slowly as it fades. Under them the chord pad breathes: it swells in over
  the first third of each bar and eases back, and each chord flows into the next instead of starting afresh; in the
  wide worlds an octave above it swells more slowly into the reverb. The bass is round, with a soft thumb at the start
  and enough of its overtones that a phone can suggest it. Everything sits in the world's room, the long-ringing
  voices further into it, and the music is as loud as it was.
- **A melody in phrases, and a pad that breathes.** The melody used to be a chord tone picked at random on each beat;
  now it is sung in phrases of four bars, one per turn of the chords. A short motif (a rhythm, its notes likelier on
  the bar's strong beats, and a shape of mostly steps to the next note of the scale, now and then a skip, a repeat or
  a leap that steps back after it) is played, then played again from where it ended, then turned upside down or given
  a new shape on the same rhythm, and the fourth bar lands on the chord's root or third and rests; in the meadow, the
  reef, the cliffs and on the Keeper's Isle a quiet broken chord answers in that rest. Notes on the strong beats move
  to the nearest tone of the chord, the melody keeps to an octave and a half around its world's register, and a note
  a chord brings wins over its neighbour a semitone away, so the storm's G♯ is heard only over its E. Each phrase keeps
  the last one's motif with a small change, and every few phrases finds a new one, so a long session never loops; the
  worlds' chords, tempos and swing are unchanged. The chord pad now really breathes: it swells over the first quarter
  of the bar, sinks to under half by its middle and is gone before the next chord, so there is a gap each bar where
  the reverb's tail hangs, and it is softer still under a busy bar. It is meant to be felt more than heard: its share
  of the music's loudness fell from a third to a half of it to a tenth to a fifth, so the music alone is 1 to 3 dBA
  softer while the melody and bass are about as loud as before. A note's level is now silent before the note starts, which stops one
  sample of the marimba's tock sometimes leaking through as a tiny click.
- **Hand percussion in the meadow and on the farm.** The two upbeat worlds of the first chapters now have soft hand
  percussion, from the second phrase on, so the music still starts gently when you arrive. In the meadow a brushed
  shaker plays the offbeats, a little stronger on the second and fourth, just under the plucks and a little to the
  right. On the farm the shaker plays every swung eighth, "chk-a chk-a", and a woodblock to the left knocks the
  backbeat on the fifth of the key, over the oom-pah bass. The shaker is a soft band of noise around 3–4 kHz with
  little above 6 kHz, swelling in over 12–18 ms like a brush rather than clicking; the woodblock is a hollow tone
  that drops a little in pitch as it is struck and is gone in a few hundredths of a second. Each hit varies a little
  in level (and the woodblock in pitch); now and then a phrase goes without, never two in a row, and in each
  phrase's last bar the percussion stops halfway and rests with the melody. It is a twenty-fifth of the meadow's
  music and a tenth of the farm's.
- **A music box on the Frost islands, a flute in Frostwood.** The Frost islands' music is now a music box: its tune is
  played on a comb's tines, near-pure tones plucked by a pin, each with a bright little "ping" (the tine's high
  overtone) that is gone in a few hundredths of a second, the low tines ringing longer than the high ones; under the
  tune the box plays its own accompaniment, the chord broken over the bar's four beats an octave above the chords
  (one of a few figures each phrase, the last bar holding), and the chord pad is gone, as a music box has none, so
  the ice's big room is filled by the tines' ringing alone. In Frostwood the soft bells still drift over the wide
  pad, and from the second phrase a wooden flute plays a slow line under them between E4 and E5: each bar the
  chord's note nearest its last, now and then stepping towards the next chord halfway through the bar, each note a
  breath that swells in and fades, with a gentle vibrato that comes in late; it rests now and then for a phrase. The
  flute is about a twelfth of Frostwood's music, and the Frost islands' accompaniment is about 6 dB softer than its tune.
- **Hand drums on the reef, a concertina in the cove.** The reef's bouncy marimba now has a soft island groove under
  it from the second phrase: a sand shaker lightly on the offbeats and two hand drums, a palm on a low conga on the
  bar's first and fourth beats and a higher one on its seventh (the "three-three-two" of island music), a little to
  the left. Each stroke is a round tone falling quickly in pitch, like a palm on a skin, gone in about a tenth of a
  second, tuned to the key; the percussion rests with the melody at each phrase's end, and now and then for a
  phrase. In Shipwreck Cove the chord pad is now a concertina playing the shanty's chords: its bellows pushed on the
  first beat of each bar and drawn on the fifth, each swell coming in over a few tenths of a second and dying away
  before the next, the second softer, so the music sways like a boat at anchor. The marimba's mallet tock is now
  taken from noise filtered once when the music starts, rather than through a filter of its own on every note.
- **Twinkles in Starfall, the void on the moon, a warm welcome on the Keeper's Isle.** Starfall's glass still floats
  over its wide pad; now, when a phrase lands on its first beat, a few tiny soft tines twinkle up the chord in the
  rest after it, like stars coming out. The moon's music is the void: its slow glass notes sit wide, alternately
  half left and half right, over only the pad's airy upper octave, with no warm body under them, and every two bars
  a deep glass tone on the chord's root rings out slowly into the dark. On the Keeper's Isle the bells now sing over
  a warm pad, its cooler wide octave gone, and from the second phrase a low wooden flute breathes a slow line under
  them, between A3 and A4, holding the chords' warmest notes (the major seventh over F, the sixth over G), resting
  every few phrases. None of it costs more than before: Starfall's twinkles are paid for by stopping its glass notes
  once they are 48 dB down and by one sine fewer in its wide pad, and the flute on the Keeper's Isle by the pad's
  octave it replaces.
- **A frame drum on the cliffs, a tense pulse in the storm.** The cliffs' brisk folk pluck now has a soft frame drum
  under it from the second phrase, a bodhrán played gently: a low round stroke that falls a little in pitch as the
  skin settles, on the first and fifth beats with lighter strokes on the fourth and seventh, so the tune is pushed
  along like a reel. In the storm the bass's pulse now leans instead of ticking: its first beat strongest, then the
  fifth, the offbeats softest, and it swells a little over each phrase towards the E chord, where the tension is,
  before falling back as the next phrase begins; from the second phrase a low drum marks the bar's first and fifth
  beats, the second softer, like a slow heartbeat under the rain. The cliffs' pulse leans the same way. Both drums
  are felt more than heard: under a fiftieth of their worlds' music as the ear weighs it.
- **One balance across the worlds.** Every world's music and ambience together are now about as loud as every other
  world's, within a decibel or two, where the calm worlds had been up to 9 dB quieter than the reef and Starfall; and
  in every world the ambience sits under the music: about 4 dB in most, 3 to 3.5 where the weather and the sea are the
  place (the storm, the cliffs, the reef, the cove), and further where the music is the place (6 in the hushed
  Frostwood, 7 in Starfall, about 9 on the moon). Before, the ambience was louder than the music on the reef, in the
  cove, on the cliffs, in the storm and on the Keeper's Isle. Each world has a music level and an ambience level, set
  on their buses and on their sends into the echo and the room, so each keeps the dry and wet it was made with (the
  ambience now has sends of its own; it shared the effects'), and a change of world glides from one to the next over
  about a second as the beds cross-fade. The music bus is twice what it was, each world's music within 3 dB of it but
  Starfall's, whose bright glass was by far the loudest music, 5 dB under. The moon's beeps, radio, servos and airlock
  are half as loud again, its low hum only following the world's level, so the void hums without booming. The effects
  now stand well clear of the bed but not miles above it: a link's loudest moment about 18 to 20 dBA above the bed's
  average, a grab and a star 12 to 16, the win 20 to 22, still the loudest thing. Footsteps had been at most a few dBA
  over the bed and under it in half the worlds, and would have sunk under it everywhere, so they, the jump and the
  landings are 2.5 times louder (grass, the softest, a quarter more again): a step now reads 4 to 7 dBA over the bed,
  a jump 7 to 8, a landing 5 to 15 the harder you land. The cliffs' and the storm's pulse bass now rests in the last
  half of each phrase's last bar, with the percussion and the melody, so each phrase ends on a breath.
