// Optional feature modules. Each exports init(ctx) — see the ctx object in main.js.
import * as access from './access.js';
import * as museum from './museum.js';
import * as nexus from './nexus.js';
import * as companion from './companion.js';
import * as workshop from './workshop.js';
import * as lang from './lang.js';
import * as debug from './debug.js';
import * as puzzler from './puzzler.js';
import * as cinema from './cinema.js';
import * as hats from './hats.js';
import * as analytics from './analytics.js';

export default [access, companion, museum, nexus, workshop, lang, debug, puzzler, cinema, hats, analytics];
