/* Juju in a browser, with the Mac off (docs/PHONE-CORE.md 5). This service worker answers the rooms' /api in the shapes of
   juju-serve and the APK (apps/juju-shell/android/rust/src/tap.rs): the Gate, the lists and the Purse come from the Door; the
   design systems, kinds and theme frames from the seed this site was built with. Nothing reaches the Mac.
   Until juju-core runs here as WASM (lane A), a film is not made in the browser: Make says so. */
const BASE = new URL('./', self.location).pathname;
/* the version of the unit this worker belongs to: stamped by web/build.py, so a tab knows when the site has moved on */
const ABOUT = {"version": "0.5.2", "core": null, "commit": "fda27d1e"};            // /juju-web/ on GitHub Pages
const STORE = 'juju-state-v1';
/* what the phone's film engine can make: makes.json (apps/juju-shell/engine_kinds.py read it from juju-core's own guard), stamped in by
   web/build.py. A kind outside it is never dealt, never offered as a look, and an order for it is refused before anything is written */
const MAKES = {"kinds": ["kingdoms", "wealth", "depth-scale", "forensic", "lot-spirit"], "nearest": {"states": "kingdoms", "worlds": "kingdoms", "night": "kingdoms"}};
const canMake = k => MAKES.kinds.includes(k);
const listed = l => l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1] : l[0];
const cannot = k => { const near = MAKES.nearest[k] || MAKES.kinds[0];
  return { error: 'kind', kind: k, nearest: near, say: `Juju makes ${listed(MAKES.kinds)} films; ${k} films are not made yet. The nearest it can make is a ${near} film: pick the ${near[0].toUpperCase() + near.slice(1)} look` }; };
/* the looks a channel may be given: those it can make, and those that open in High Juju */
const offered = sys => sys.filter(x => x.locked || canMake(x.kind));
let CFG = null;
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

/* ---------- small store (the Cache API: a service worker has no localStorage) ---------- */
const keyOf = k => BASE + '__state/' + k;
async function get(k) { const r = await (await caches.open(STORE)).match(keyOf(k)); return r ? r.json() : null; }
async function put(k, v) { await (await caches.open(STORE)).put(keyOf(k), new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json', 'X-At': String(Date.now()) } })); }
async function age(k) { const r = await (await caches.open(STORE)).match(keyOf(k)); return r ? Date.now() - Number(r.headers.get('X-At') || 0) : Infinity; }
async function drop(k) { await (await caches.open(STORE)).delete(keyOf(k)); }
async function cfg() { if (!CFG) CFG = await (await fetch(BASE + 'door.json', { cache: 'no-store' })).json(); return CFG; }
const seedCache = {};
async function seed(n) { if (!(n in seedCache)) { try { seedCache[n] = await (await fetch(BASE + 'seed/' + n + '.json')).json(); } catch (e) { seedCache[n] = []; } } return seedCache[n]; }

/* ---------- the Door ---------- */
class Fail { constructor(status, body) { this.status = status; this.body = body; } }
async function door(method, path, body) {
  const c = await cfg(), s = await get('session'), h = { Accept: 'application/json' };
  if (s && s.token) h.Authorization = 'Bearer ' + s.token;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  let r; try { r = await fetch(c.url.replace(/\/$/, '') + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), cache: 'no-store' }); }
  catch (e) { throw new Fail(503, { error: 'offline_door', say: 'No connection' }); }
  let v = null; try { v = await r.json(); } catch (e) { }
  if (r.ok) return v;
  if (r.status === 401) await drop('session');
  throw new Fail(r.status, v && v.say ? v : { error: 'door', say: 'Refused' });
}
/* a proof never touches Ambi's or Mumu's space: ?test=<name> on the first page signs in as the Door's throwaway test-<name><who> */
const space = async who => { const c = await cfg(), t = (await get('space')) || c.test_space; return t ? `test-${t}${who}` : who; };
const FRESH = 15000;
/* a shared list: the Door's (kept 15 s), else the last copy, else the seed */
/* the copy is kept per person: the Door keeps a space per person, so Ambi signing in after Mumu never reads Mumu's copy (resweep r2-5 fault 1) */
const lkey = async name => 'list-' + (((await get('session')) || {}).who || '') + '-' + name;
async function list(name, fresh) {
  const k = await lkey(name);
  if (!fresh && await age(k) < FRESH) { const v = await get(k); if (v && v.data != null) return { data: v.data, version: v.version, from: 'door' }; }
  try { const v = await door('GET', '/v1/state/' + name); if (v.data == null && v.version === 0) return { data: await seed(name), version: 0, from: 'door' }; await put(k, v); return { data: v.data, version: v.version, from: 'door' }; }
  catch (e) { const v = await get(k); if (v) return { data: v.data, version: v.version, from: 'copy' }; return { data: await seed(name), version: 0, from: 'seed' }; }
}
async function change(name, fn) {
  for (let i = 0; i < 3; i++) {
    const l = await list(name, true); if (l.from !== 'door') throw new Fail(503, { error: 'offline_door', say: 'No connection' });
    const data = JSON.parse(JSON.stringify(l.data)); const why = fn(data); if (why) throw new Fail(422, { error: 'change', say: why });
    try { const v = await door('PUT', '/v1/state/' + name, { version: l.version, data }); await put(await lkey(name), { version: v.version, data }); return data; }
    catch (e) { if (e.status !== 409) throw e; }
  }
  throw new Fail(409, { error: 'stale', say: 'Changed elsewhere' });
}
async function people() {
  if (await age('people') < FRESH) { const v = await get('people'); if (v) return v; }
  try { const v = await door('GET', '/v1/people'); const l = (v.people || []).map(p => ({ id: p.id, name: p.name, pin: p.pin_set ? 'set' : 'none', wait_s: 0 })); await put('people', l); return l; }
  catch (e) { return (await get('people')) || [{ id: 'ambi', name: 'Ambi', pin: 'set', wait_s: 0 }, { id: 'mumu', name: 'Mumu', pin: 'set', wait_s: 0 }]; }
}
const PLAN_SAY = 'Your Claude plan is read on the Mac; open Juju on the Mac once', API_SAY = 'Add a Claude API key: put ANTHROPIC_API_KEY in the key file and run door-keys';
async function localMode() { const m = (await get('mode')) || 'gris-gris'; return { mode: 'gris-gris', name: 'Gris-gris', tag: 'Recommended', lean: 'api', ways: { plan: { open: false, say: PLAN_SAY }, api: { open: false, say: API_SAY } }, room: null, asked: m }; }
const ALL_POTS = [['google', 'Choice of the Seer', 'Google'], ['deepseek', 'Pen of the Scribe', 'DeepSeek'], ['openrouter', 'Eye of the Judges', 'OpenRouter'], ['inworld', 'Voice of the Elders', 'Inworld'], ['wavespeed', 'Brush of the Painter', 'WaveSpeed']];
// every pot shows; a pot with a figure is read (the Mojo Bag draws it), none shows less than nothing; the purse's own money line is /api/money's
function fullPurse(p, m) { if (!p) return p; const rows = (p.rows || []).map((r) => r.left == null || !isFinite(Number(r.left)) ? r : Number(r.left) < 0 ? Object.assign({}, r, { left: 0, how: 'read', low: true, say: 'Empty: spent past its balance' }) : Object.assign({}, r, { how: 'read' })), have = new Set(rows.map((r) => r.id));
  for (const [id, name, service] of ALL_POTS) if (!have.has(id)) rows.push({ id, name, service, unit: 'usd', left: null, unread: true, say: 'Not reported' });
  if (!have.has('claude')) rows.push({ id: 'claude', name: 'High Juju', service: 'Claude', unit: 'pct_week', left: null, unread: true, say: 'Read on the Mac' });
  const counted = rows.filter((r) => r.unit === 'usd' && r.left != null).map((r) => r.service);
  const own = m ? { cap: m.cap, spent: m.spent, left: m.left, spend_left: m.left, line: m.line, spend_line: m.line, locked: !!m.locked } : {};
  return Object.assign({}, p, own, { rows, total_from: counted, total_line: counted.length ? `What ${counted.join(', ')} say is left in their own accounts, not Juju's money` : 'No provider read yet' }); }
async function purse() {
  if (await age('purse') < FRESH) { const v = await get('purse'); if (v) return v; }
  try { const v = await door('GET', '/v1/purse'); await put('purse', v); return v; } catch (e) { return get('purse'); }
}
async function money() {
  const p = await purse(); if (!p) return { line: 'Money: no word yet', spent: 0, cap: 0, left: 0, state: 'unknown' };
  const exact = Math.max(0, Math.round(((p.cap || 0) - (p.spent || 0)) * 10000) / 10000), told = p.left ?? p.spend_left; /* the Door's left is in cents: never above cap - spent (resweep r2-6 fault 2) */
  const left = told == null ? exact : (typeof p.cap === 'number' && typeof p.spent === 'number' ? Math.min(Number(told), exact) : told);
  return { line: `$${Number(left).toFixed(2)} left`, spent: p.spent || 0, cap: p.cap || 0, left, state: left <= 0.01 ? 'at_cap' : left < 0.5 ? 'low' : 'ok', locked: !!(await get('lock')) };
}
/* THE ONE PRICE TABLE (tap.rs price_of says the same): seed/costs.json is the contract's Estimated cost of one film of a kind; the most a
   Make may cost is WORST_X times it (a first take, its repairs, a retry), and that worst case is held before an order is written
   (plan-juju.mmd MONEY: "Hold the worst price first, one cap per person") */
const WORST_X = 5;
const cents = (x) => Math.round(x * 100) / 100, up = (x) => Math.ceil(Math.round(x * 10000) / 100) / 100;
function priceFrom(c, kind) { const v = c && !Array.isArray(c) ? Number(c[kind]) : NaN, p = Math.max(isFinite(v) && v > 0 ? v : 0.05, 0.01); return { price_usd: cents(p), worst_usd: up(p * WORST_X) }; }
const priceOf = async (kind) => priceFrom(await seed('costs'), kind);
/* a film of the phone's program read as a run (conjuring.html fromTap says the same): its state, its words, how far; no steps */
const RUNST = { running: 'working', making: 'working', queued: 'waiting', starting: 'working', done: 'done', failed: 'failed', refused: 'failed', stopped: 'stopped', held: 'hold', elsewhere: 'waiting' };
const asRun = (f) => { const st = RUNST[f.state] || 'failed'; return { id: f.id, film: f.id, tap: true, here: f.here !== false, channel: f.channel || '', vessel: f.channel || '', practice: false, title: f.title || f.sentence || '', state: st, say: st === 'failed' || st === 'hold' ? (f.error || f.say || '') : (f.say || ''), pct: Math.max(0, Math.min(100, +f.pct || 0)), thumb: st === 'done' && f.thumb ? f.thumb : '', left_min: null, stages: [] }; };

/* ---------- the shapes the rooms read (tap.rs) ---------- */
const SIZES = [720, 1080, 1440];
const themeName = id => id.split('-').slice(0, 2).map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
async function films() { return ((await list('films')).data || []).map(f => (!f.state || f.state === 'done')
  // a film finished on a phone (lib.rs share_film writes it with no state and no file): shown as it is, never played here
  // its time is "made", not "updated": the Cauldron lists what was made HERE in the last two days and would open a player with no film
  ? Object.assign({}, f, { state: 'done', film: null, here: false, where: 'phone', say: 'On your phone', made: f.updated || null, updated: undefined })
  : Object.assign({}, f, { state: 'elsewhere', film: null, here: false })); }
// what the Shelf lists: films finished on a phone, then the orders waiting for one
async function shelf() { return (await films()).concat(((await list('orders')).data || []).map(o => ({ id: o.id, kind: o.kind, sentence: o.sentence, title: o.sentence, channel: o.channel, state: 'running', pct: 0, say: 'Waiting for your phone to open Juju', here: false }))); }
async function ideasOf(c) {
  const kinds = (await seed('kinds')).map(k => k.id).filter(canMake), shut = (await seed('systems')).filter(s => s.locked && s.kind).map(s => s.kind);
  const all = (await list('ideas')).data || {}, mine = c.kinds || [];
  const from = c.look_from || c.system || '', own = all[c.slug] && all[c.slug].length ? all[c.slug] : (all[from] || []); // its own ideas, else its look's seed, nothing else (P5, 0.5.1)
  const costs = await seed('costs');
  return own.filter(i => mine.includes(i.kind) && (kinds.includes(i.kind) || shut.includes(i.kind))).map(i => Object.assign({}, i, { locked: !kinds.includes(i.kind) }, priceFrom(costs, i.kind))).slice(0, 12);
}
async function card(c, fl, sys) {
  const mine = fl.filter(f => f.channel === c.slug), s = sys.find(x => x.id === c.system) || sys.find(x => (c.kinds || []).includes(x.kind));
  const look = c.theme && s && (s.themes || []).length > 1 ? themeName(c.theme) : s ? s.name : null;
  const thumb = ((await ideasOf(c)).find(i => i.thumb) || {}).thumb || null;
  return { slug: c.slug, name: c.name, handle: c.handle, link: c.link, avatar: c.avatar || null, thumb, still: null, niche: c.niche, look, system: s ? s.id : null, locked: !!(s && s.locked),
    minutes: c.minutes, export: c.export, kinds: c.kinds || [], ready: mine.filter(f => f.state === 'done').length, making: 0,
    owner: c.owner || null, describe: c.describe || null, niche_line: c.niche_line || null, niche_name: c.niche_name || null, niche_words: c.niche_words || null, route: c.route || null, refs: c.refs || [], lesson: c.lesson || null,
    palette: c.palette || null, swatches: s ? (s.swatches || []) : [], films_week: c.films_week || null, door: c.door || null, look_from: c.look_from || null };
}

/* ---------- Learn from a film: THE LEARN JOB ---------- */
const LEARN_WAIT = 200000, LEARN_EVERY = 2500;     // the room waits 240 s for its answer (new-vessel.html JUJU.long)
const videoId = s => { const t = String(s || '').trim(); if (/^[A-Za-z0-9_-]{11}$/.test(t)) return t; const m = /(?:v=|youtu\.be\/|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/.exec(t); return m ? m[1] : null; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
/* the lesson lands on the channel (refs, rules) and its topics become ideas of a kind the engine makes, else notes; the job leaves the row */
async function learned(slug, id, info, a) {
  const ref = Object.assign({ id }, info && typeof info === 'object' ? info : {}, { id, added: new Date().toISOString(), lesson: a.lesson, usd: a.usd == null ? null : a.usd });
  if (!ref.title) ref.title = (a.lesson && a.lesson.title) || 'A film from YouTube';
  let kind = null; const tl = ((a.lesson || {}).topics_like_this || []).filter(t => typeof t === 'string' && t.length > 8).slice(0, 6).map(t => t.replace(/[.?!]+$/, ''));
  await change('channels', l => { const c = l.find(x => x.slug === slug); if (!c) return 'Not here'; kind = (c.kinds || []).find(canMake) || null;
    c.refs = [ref].concat((c.refs || []).filter(r => r.id !== ref.id)).slice(0, 12);
    const rules = []; for (const r of c.refs) for (const x of ((r.lesson || {}).rules || [])) if (rules.length < 12 && !rules.includes(x)) rules.push(x);
    c.lesson = { rules, from: c.refs.filter(r => r.lesson).map(r => r.id), at: ref.added };
    if ((c.learning || []).length) c.learning = c.learning.filter(w => w.video !== id);
    // a topic the engine cannot make for this channel is kept as a note, never dealt as a Make card
    if (!kind && tl.length) c.notes = tl.map(t => ({ text: t, from: 'learned from ' + (ref.title || id), at: ref.added })).concat((c.notes || []).filter(n => !tl.includes(n.text))).slice(0, 24); });
  if (kind && tl.length) await change('ideas', d => { if (!d || typeof d !== 'object' || Array.isArray(d)) return 'Not ideas'; const mine = d[slug] || [];
    d[slug] = tl.map((t, i) => ({ id: 'learn-' + id + '-' + i, title: t, sentence: t, kind, theme: null, from: 'learned from ' + (ref.title || id) })).concat(mine.filter(x => !String(x.id || '').startsWith('learn-' + id))).slice(0, 24); }).catch(() => {});
  return ref;
}
const unwait = (slug, id) => change('channels', l => { const c = l.find(x => x.slug === slug); if (c && c.learning) c.learning = c.learning.filter(w => w.video !== id); }).catch(() => {});
/* ask the Door about one job until it ends or the time is up: [status, answer] for the room */
async function follow(slug, id, job, until) {
  for (;;) {
    let v = null; try { v = await door('GET', '/v1/learn/job/' + encodeURIComponent(job)); }
    catch (e) { if (e instanceof Fail && e.status === 404) { await unwait(slug, id); return [409, { error: 'learn', say: 'Juju lost track of that film; paste it again' }]; } }
    if (v && v.state === 'done') return [200, await learned(slug, id, v.film || v.info || v.video, v)];
    if (v && v.state === 'failed') { await unwait(slug, id); return [422, { error: 'learn', say: v.say || 'Juju could not watch that film; try another' }]; }
    if (Date.now() + LEARN_EVERY > until) return [202, { state: 'working', video: id, say: 'Juju is still watching it; it shows here when it is done' }];
    await sleep(LEARN_EVERY);
  }
}
/* a room that opens a channel finishes the jobs that ended while no one waited (one look at each, no waiting) */
async function resume(c) { let moved = false; for (const w of c.learning || []) { const [s] = await follow(c.slug, w.video, w.job, 0); if (s !== 202) moved = true; } return moved; }

const json = (status, v) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const no = (s, error, say) => json(s, { error, say });
async function answer(req, url) {
  const m = req.method === 'HEAD' ? 'GET' : req.method, seg = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const body = m === 'GET' || m === 'DELETE' ? {} : await req.json().catch(() => ({}));
  const is = (mm, ...p) => m === mm && p.length === seg.length && p.every((x, i) => x === '*' || x === seg[i]);
  if (is('GET', '__space')) { const t = url.searchParams.get('name') || ''; if (t === 'off') { await drop('space'); } else if (/^[a-z0-9]{4,20}$/.test(t)) { await put('space', t); } else return no(422, 'space', 'Not a test space'); await drop('session'); await drop('people'); return json(200, { space: t }); }
  if (is('GET', 'update')) {
    const about = ABOUT;
    const latest = await (await fetch(BASE + 'version.json', { cache: 'no-store' })).json().catch(() => null);
    const n = v => String(v || '0.0.0').replace(/^v/, '').split('.').map(x => +x || 0), gt = (a, b) => { a = n(a); b = n(b); for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false };
    return json(200, { version: about.version || '0.0.0', core: about.core || null, here: 'web', latest, newer: !!(latest && gt(latest.version, about.version)), core_old: false, making: false });
  }
  if (is('GET', 'health')) return json(200, { ok: true, here: 'web' });
  if (is('GET', 'session')) { const s = await get('session'), pp = await people(); return json(200, { who: s ? s.who : null, people: pp, here: pp.some(p => p.pin === 'none') ? 'mac' : 'phone' }); }
  if (is('POST', 'session') || is('POST', 'session', 'pin')) {
    const first = seg.length === 2; if (first && body.pin !== body.again) return no(422, 'again', 'Not the same');
    const ask = { who: await space(body.who), pin: body.pin }; if (first) Object.assign(ask, { again: body.again, first: true, code: body.code });
    let v; try { v = await door('POST', '/v1/session', ask); } catch (e) { if (first && e.status === 409) v = await door('POST', '/v1/session', { who: ask.who, pin: body.pin }); else throw e; }
    await put('session', { who: body.who, token: v.token, until: v.until }); await drop('people'); return json(200, { who: body.who });
  }
  const s = await get('session'); if (!s) return no(401, 'no_session', 'Sign in first');
  if (is('DELETE', 'session')) { await drop('session'); return json(200, { who: null }); }
  if (is('GET', 'money')) return json(200, await money());
  if (is('POST', 'purse', 'refresh')) { try { const v = await door('GET', '/v1/purse'); await put('purse', v); return json(200, fullPurse(v, await money())); } catch (e) { return no(503, 'offline_door', 'No connection'); } }
  if (is('GET', 'purse')) { const p = fullPurse(await purse(), await money()); return p ? json(200, p) : no(503, 'offline_door', 'No connection'); }
  if (is('GET', 'mode')) { try { return json(200, await door('GET', '/v1/mode')); } catch (e) { return json(200, await localMode()); } }
  if (is('POST', 'mode') || is('POST', 'mode', 'check')) { try { return json(200, await door('POST', seg.length === 2 ? '/v1/mode/check' : '/v1/mode', body)); } catch (e) { const m = await localMode(); if (body && body.mode === 'high-juju') return json(409, Object.assign(m, { error: 'closed', say: API_SAY })); return json(200, m); } }
  // Lock spending (flow/rooms/tank.json): kept on this device; while it is on, a Make here answers 423 and writes no order
  if (is('POST', 'money', 'lock')) { if (typeof body.on !== 'boolean') return no(422, 'on', 'Say on or off'); if (body.on) await put('lock', { by: s.who, at: new Date().toISOString() }); else await drop('lock'); return json(200, { locked: body.on, where: 'this device' }); }
  // the runs the rooms follow (Conjuring, Publish Kit): the films and the orders waiting for a phone, as runs; never 501
  if (is('GET', 'runs') || is('GET', 'runs', '*')) { const all = (await shelf()).map(asRun);
    if (seg.length === 2) { const r = all.find(x => x.id === seg[1]); return r ? json(200, r) : no(404, 'gone', 'Not here'); }
    const v = url.searchParams.get('vessel'), chs = (await list('channels')).data || [], mine = v && chs.some(c => c.slug === v) ? all.filter(x => x.channel === v) : all;
    return json(200, { runs: mine.sort((a, b) => (b.state === 'working' || b.state === 'waiting') - (a.state === 'working' || a.state === 'waiting')) }); }
  if (seg[0] !== 'tap') return no(501, 'not_built', 'Not on the web yet');
  const sys = await seed('systems'), kinds = await seed('kinds');
  if (is('GET', 'tap', 'looks')) return json(200, { looks: offered(sys).map(x => ({ id: x.id, name: x.name, kind: x.kind, themes: x.themes, locked: x.locked, examples: (x.examples || []).map((e) => ({ title: e.title, seconds: e.seconds, thumb: BASE + e.file })), swatches: x.swatches || [], inks: x.inks || [] })) });
  if (is('GET', 'tap')) return json(200, { kinds: kinds.filter(k => canMake(k.id)).map(k => ({ id: k.id, name: k.name, themes: (k.themes || []).length > 1, allowed: k.themes })), sizes: SIZES, size_first: 1080, export_built: false, money: await money(), making: [] });
  // the web has no film engine: it writes the order to the Door, and the next phone with Juju open makes it (Ambi 26 Nov: no "for now")
  if (is('POST', 'tap')) {
    const sent = String(body.sentence || '').split(/\s+/).join(' ').trim();
    if (sent.length < 3) return no(422, 'sentence', 'Write a sentence');
    if (sent.length > 300) return no(422, 'sentence', 'Too long: one sentence of up to 300 letters');   // the phone (tap.rs sentence) says the same
    const chs = (await list('channels')).data || [], ch = body.channel ? chs.find(c => c.slug === body.channel) : null;
    if (body.channel && !ch) return no(404, 'gone', 'Not here');
    const kind = body.kind || (ch && ((ch.kinds || []).find(canMake) || (ch.kinds || [])[0])); if (!kind) return no(422, 'kind', 'Pick a look first');
    if (!canMake(kind)) return json(422, cannot(kind));
    // the worst case is held first: locked spending or less money left than the most this film may cost writes no order
    const pr = await priceOf(kind), mo = await money();
    if (mo.locked) return no(423, 'locked', 'Spending is locked');
    if (mo.state !== 'unknown' && Number(mo.left) < pr.worst_usd) return json(402, Object.assign({ error: 'too_little', say: `Only $${Number(mo.left).toFixed(2)} is left; this film may cost up to $${pr.worst_usd.toFixed(2)}`, left: mo.left }, pr));
    const id = 'web-' + kind + '-' + Date.now().toString(36);
    await change('orders', l => { if (!Array.isArray(l)) return 'Not a list'; if (l.some(o => o.sentence === sent)) return 'Already asked for'; l.push({ id, kind, sentence: sent, theme: body.theme || (ch && ch.theme) || null, minutes: Number(body.minutes) || (ch && ch.minutes) || 11, steer: body.steer || null, channel: ch ? ch.slug : null, by: s.who, at: new Date().toISOString() }); });
    return json(200, Object.assign({ film: id, run: id, say: 'Sent to your phone: it makes it the next time Juju is open on it' }, pr));
  }
  if (m === 'POST' && seg[1] === 'films' && seg[2] && seg[2].startsWith('web-') && ['stop', 'drop'].includes(seg[3])) { await change('orders', l => { const i = l.findIndex(o => o.id === seg[2]); if (i >= 0) l.splice(i, 1); }); return json(200, { ok: true }); }
  if (is('GET', 'tap', 'films')) { let l = await shelf(); const ch = url.searchParams.get('channel'); if (ch) l = l.filter(f => f.channel === ch); return json(200, { films: l, money: await money() }); }
  // Uploaded: the film's YouTube link goes to the Door, which measures it and runs the 90/70/50 chain (skill echo-decay-90-70-50)
  if (is('POST', 'tap', 'films', '*', 'posted')) { const f = (await films()).find(x => x.id === seg[2]); if (!f) return no(404, 'gone', 'Not here'); if (!f.channel) return no(422, 'channel', 'This film has no channel');
    try { return json(200, await door('POST', '/v1/chain/posted', { channel: f.channel, film: f.id, title: f.title || f.sentence, sentence: f.sentence, kind: f.kind, link: body.link })); } catch (e) { return e instanceof Fail ? json(e.status, e.body) : no(503, 'offline_door', 'No connection'); } }
  if (is('GET', 'tap', 'films', '*', 'kit')) { const f = (await films()).find(x => x.id === seg[2]); if (!f) return no(404, 'gone', 'Not here');
    return json(200, { id: f.id, title: f.title || f.sentence || null, description: f.sentence && f.sentence !== f.title ? f.sentence : null, thumb: f.thumb || null, thumb_label: null, film: f.film || null, seconds: f.seconds || null }); }
  if (is('GET', 'tap', 'films', '*')) { const f = (await films()).find(x => x.id === seg[2]); return f ? json(200, f) : no(404, 'gone', 'Not here'); }
  if (m === 'POST' && seg[1] === 'films') return no(409, 'on_phone', 'This film is on your phone: open Juju there to do this');
  const chans = (await list('channels')).data || [];
  if (is('GET', 'tap', 'channels')) { const fl = await films(), mine = url.searchParams.get('mine') === '1'; const l = chans.filter(c => !c.parked && (!mine || !c.owner || c.owner === s.who)); return json(200, { channels: await Promise.all(l.map(c => card(c, fl, sys))), systems: offered(sys), looks: [], sizes: SIZES, money: await money() }); }
  if (is('GET', 'tap', 'channels', '*')) { let c = chans.find(x => x.slug === seg[2]); if (!c) return no(404, 'gone', 'Not here');
    if ((c.learning || []).length && await resume(c)) c = ((await list('channels', true)).data || []).find(x => x.slug === seg[2]) || c;
    let chain = null; try { chain = (await door('GET', '/v1/chain?channel=' + encodeURIComponent(c.slug))).chain; if (chain && chain.idea) await list('ideas', true); } catch (e) { }
    const r = await card(c, await films(), sys); return json(200, Object.assign(r, { chain, ideas: await ideasOf(c), systems: offered(sys), sizes: SIZES })); }
  if (is('PATCH', 'tap', 'channels', '*')) {
    await change('channels', l => { const c = l.find(x => x.slug === seg[2]); if (!c) return 'Not here';
      if (typeof body.system === 'string') { const x = sys.find(y => y.id === body.system); if (!x || !x.kind) return 'Not a look'; if (x.locked) return 'Opens in High Juju'; if (!canMake(x.kind)) return cannot(x.kind).say;
        c.system = x.id; c.kinds = [x.kind, ...(c.kinds || []).filter(k => k !== x.kind && sys.some(y => y.kind === k && !y.locked))]; if (!(x.themes || []).includes(c.theme)) c.theme = (x.themes || [])[0] || null; }
      if (typeof body.theme === 'string') { const x = sys.find(y => y.id === c.system); if (!x || !(x.themes || []).includes(body.theme)) return 'Not a look'; c.theme = body.theme; }
      if (typeof body.export === 'number') { if (!SIZES.includes(body.export)) return 'Not that size'; c.export = body.export; }
      if (typeof body.minutes === 'number') { if (body.minutes < 1 || body.minutes > 40) return 'Not that long'; c.minutes = body.minutes; }
      if (typeof body.handle === 'string') c.handle = '@' + body.handle.trim().replace(/^@/, '');
      if (typeof body.name === 'string') { const n = body.name.split(/\s+/).join(' ').trim(); if (!n || n.length > 60) return 'Not a name'; c.name = n; c.named = true; }
      if (typeof body.look === 'string') { const x = sys.find(y => y.id === body.look); if (!x || !x.kind) return 'Not a look'; if (x.locked) return 'Opens in High Juju'; if (!canMake(x.kind)) return cannot(x.kind).say; c.system = x.id; c.kinds = [x.kind]; c.theme = (x.themes || [])[0] || null; c.look_from = x.id; delete c.palette; }
      if (typeof body.describe === 'string') { const d = body.describe.split(/\s+/).join(' ').trim(); if (d.length < 3 || d.length > 200) return 'One line, please'; c.describe = d; }
      if (body.palette && typeof body.palette === 'object') { c.palette = Object.assign({}, c.palette || {}); for (const [k, v] of Object.entries(body.palette)) { if (v === null) delete c.palette[k]; else if (/^#[0-9a-fA-F]{6}$/.test(v)) c.palette[k] = v; else return 'Not a colour'; } }
      if (typeof body.films_week === 'number') { if (body.films_week < 1 || body.films_week > 14) return 'One to fourteen a week'; c.films_week = body.films_week; }
    });
    return json(200, { slug: seg[2] });
  }
  const notYet = say => json(501, { error: 'not_built', say: say || 'Not built yet', not_built: say || 'Not built yet' });
  if (is('POST', 'tap', 'channels')) {
    const v = { kinds: [], order: 50, added: new Date().toISOString(), owner: s.who, name: null, named: false };
    if (typeof body.link === 'string') { const L = body.link.trim(), h = (L.match(/@([A-Za-z0-9._-]{2,40})/) || [])[1];
      if (/[?&]v=|youtu\.be\/|\/shorts\//.test(L)) return no(422, 'link', 'That is a video: paste it under Learn from a film. Here, paste a channel link, like youtube.com/@name');
      if (!/(youtube\.com|youtu\.be)/i.test(L) || (!h && !/\/channel\/[A-Za-z0-9_-]+/.test(L))) return no(422, 'link', 'Paste a YouTube channel link, like youtube.com/@name');
      // the same channel twice is one channel (Ambi 26 Nov: a pasted link made two)
      const had = h && ((await list('channels', true)).data || []).find(c => !c.parked && String(c.handle || '').toLowerCase() === '@' + h.toLowerCase());
      if (had) return json(200, { slug: had.slug, existing: true, handle: had.handle, name: had.name, say: 'You already have this channel' });
      // its real name, picture and best recent film, from YouTube through the Door; Juju then learns from that film
      let yc = null; if (h) { try { yc = await door('GET', '/v1/youtube/channel?handle=' + encodeURIComponent('@' + h)); } catch (e) { yc = null; } }
      Object.assign(v, { link: L, handle: h ? '@' + h : null, name: (yc && yc.name) || h || null, named: !!h, avatar: yc && yc.avatar || null, door: 'absorb', niche_words: h || '',
        titles: yc ? yc.uploads.slice(0, 8).map(u => u.title) : [], best: yc && yc.best || null, route: { say: 'Now pick a look for this channel' } }); }
    else if (typeof body.look === 'string') { const l = sys.find(x => x.id === body.look); if (!l || !l.kind) return no(422, 'look', 'Not a look'); if (l.locked) return no(423, 'locked', 'Opens in High Juju'); if (!canMake(l.kind)) return json(422, cannot(l.kind));
      Object.assign(v, { system: l.id, kinds: [l.kind], theme: (l.themes || [])[0] || null, look_from: l.id, door: 'ready-made' }); }
    else if (typeof body.describe === 'string') { const d = body.describe.split(/\s+/).join(' ').trim(); if (d.length < 3 || d.length > 200) return no(422, 'describe', 'One line, please');
      Object.assign(v, { describe: d, niche_words: d.split(' ').slice(0, 6).join(' ').toLowerCase(), door: 'describe', route: { say: 'Pick a look: Juju cannot read a line on the web yet' } }); }
    else return no(422, 'door', 'A link, a line or a look');
    // a link pasted inside a channel's own settings fills THAT channel; it never makes a second one (Ambi 28 Nov: Absorb added two)
    if (typeof body.link === 'string' && typeof body.slug === 'string' && chans.some(x => x.slug === body.slug && !x.parked)) {
      const keep = { link: v.link, handle: v.handle, avatar: v.avatar, best: v.best, titles: v.titles, niche_words: v.niche_words, door: 'absorb' };
      await change('channels', l => { const c = l.find(x => x.slug === body.slug); if (!c) return 'Not here'; Object.assign(c, keep); if (!c.named && v.name) { c.name = v.name; c.named = true; } });
      return json(200, { slug: body.slug, new: false, handle: v.handle || null, name: v.name || null, avatar: v.avatar || null, best: v.best || null });
    }
    let slug = null;
    await change('channels', l => { const base = 'vessel-' + String(Date.now() % 1000000); slug = base; for (let i = 1; l.some(x => x.slug === slug); i++) slug = base + '-' + i; v.slug = slug; l.push(v); });
    return json(200, { slug, new: true, handle: v.handle || null, name: v.name || null, avatar: v.avatar || null, best: v.best || null });
  }
  // Delete a channel and what belongs to it: its row, its ideas, its waiting orders. Films already made stay (Ambi 26 Nov)
  if (is('DELETE', 'tap', 'channels', '*')) { const slug = seg[2];
    if (String(url.searchParams.get('confirm') || '').toUpperCase() !== 'DELETE') return no(422, 'confirm', 'Type DELETE to confirm');
    await change('channels', l => { const i = l.findIndex(x => x.slug === slug); if (i < 0) return 'Not here'; l.splice(i, 1); });
    await change('ideas', d => { if (d && typeof d === 'object' && !Array.isArray(d)) delete d[slug]; }).catch(() => {});
    await change('orders', l => { if (Array.isArray(l)) for (let i = l.length - 1; i >= 0; i--) if (l[i].channel === slug) l.splice(i, 1); }).catch(() => {});
    await change('deleted', l => { if (!Array.isArray(l)) return 'Not a list'; if (!l.includes(slug)) l.push(slug); if (l.length > 500) l.splice(0, l.length - 500); }).catch(() => {});   // so the Mac never brings it back
    return json(200, { slug, deleted: true }); }
  if (is('POST', 'tap', 'channels', '*', 'park')) { await change('channels', l => { const c = l.find(x => x.slug === seg[2]); if (!c) return 'Not here'; c.parked = true; }); return json(200, { slug: seg[2], parked: true }); }
  // Learn from a film: the Door has Gemini watch it (rea-video's questions + Juju's grammar); the lesson is kept on the channel, its rules
  // reach every film of the channel, and its "topics like this" become the channel's ideas when the engine can make them (else notes).
  // THE LEARN JOB: a film the channel already learned from is never sent again; the Door answers at once (stored: done; else a job), the
  // job id waits on the channel until the lesson is in, so leaving the room loses nothing; a Door that answers the old way works as before
  if (is('POST', 'tap', 'channels', '*', 'refs')) {
    const slug = seg[2], c = chans.find(x => x.slug === slug); if (!c) return no(404, 'gone', 'Not here');
    const id = videoId(body.link); if (!id) return no(422, 'link', 'Paste a YouTube video link, like youtube.com/watch?v=...');
    // a room that sends "job": true is answered at once (the job, or the lesson when it is stored) and asks GET /api/tap/learn/job/<id>;
    // a 0.4.4 room sends nothing and is answered with the film once it is learned, as before
    const quick = body.job === true, done = (ref, cached) => json(200, { state: 'done', cached: !!cached, video: id, lesson: ref.lesson, ref });
    const had = (c.refs || []).find(r => r.id === id && r.lesson);
    if (had) return quick ? json(200, { state: 'done', cached: true, video: id, lesson: had.lesson, ref: had, already: true, say: 'Juju already learned from this film' })
      : json(200, Object.assign({}, had, { already: true, say: 'Juju already learned from this film' }));
    const wait = (c.learning || []).find(l => l.video === id);
    if (wait) { if (quick) { await put('ljob-' + wait.job, { slug, video: id }); return json(202, { state: 'working', job: wait.job, video: id }); } return json(...await follow(slug, id, wait.job, Date.now() + LEARN_WAIT)); }
    let a; try { a = await door('POST', '/v1/learn', { link: body.link, job: true }); } catch (e) { return e instanceof Fail ? json(e.status, e.body) : no(503, 'offline_door', 'No connection'); }
    if (!a || !a.state) { const ref = await learned(slug, id, a.video, a); return quick ? done(ref, false) : json(200, ref); }   // the Door of 28 Nov: one long request, the old shape
    if (a.state === 'done') { const ref = await learned(slug, id, a.film || a.info || a.video, a); return quick ? done(ref, a.cached) : json(200, ref); }
    if (a.state === 'failed') return json(422, { error: 'learn', say: a.say || 'Juju could not watch that film; try another' });
    await change('channels', l => { const x = l.find(y => y.slug === slug); if (!x) return 'Not here'; x.learning = (x.learning || []).filter(w => w.video !== id).concat([{ video: id, job: a.job, at: new Date().toISOString() }]); });
    await put('ljob-' + a.job, { slug, video: id });
    if (quick) return json(202, { state: 'working', job: a.job, video: id });
    return json(...await follow(slug, id, a.job, Date.now() + LEARN_WAIT));
  }
  // the room's own look at a watch it started with "job": true: working, done (the lesson is on the channel by then) or failed, in words
  if (is('GET', 'tap', 'learn', 'job', '*')) { const k = await get('ljob-' + seg[3]); if (!k) return no(404, 'gone', 'Juju has no such watch: paste the film again');
    const c = chans.find(x => x.slug === k.slug); if (!c) return no(404, 'gone', 'Not here');
    const had = (c.refs || []).find(r => r.id === k.video && r.lesson);
    if (had && !(c.learning || []).some(w => w.job === seg[3])) return json(200, { state: 'done', cached: false, video: k.video, lesson: had.lesson, ref: had });
    const [st, v] = await follow(k.slug, k.video, seg[3], 0);
    if (st === 200) return json(200, { state: 'done', cached: false, video: k.video, lesson: v.lesson, ref: v });
    if (st === 202) return json(200, { state: 'working', video: k.video });
    return json(200, { state: 'failed', video: k.video, say: v.say }); }
  if (is('GET', 'tap', 'channels', '*', 'ideas') || is('POST', 'tap', 'channels', '*', 'ideas')) {
    const c = chans.find(x => x.slug === seg[2]); if (!c) return no(404, 'gone', 'Not here');
    let chain = null; try { chain = (await door('GET', '/v1/chain?channel=' + encodeURIComponent(c.slug))).chain; if (chain && chain.idea) await list('ideas', true); } catch (e) { }
    return json(200, { slug: c.slug, running: false, failed: false, chain, ideas: await ideasOf(c), niche: c.niche_name || null, usd: null, titles: (c.titles && c.titles.length) ? c.titles : null, best: c.best || null });
  }
  return notYet();
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith('/api/')) return;
  // pictures the rooms ask for by /api address: the seed's own files
  const t = url.pathname.match(/^\/api\/tap\/themes\/([a-z0-9-]+)\.jpg$/);
  if (t) return e.respondWith(fetch(BASE + 'seed/themes/' + t[1] + '.jpg'));
  if (url.pathname === '/api/tap/pic') { const p = url.searchParams.get('p') || ''; return e.respondWith(/^seed\/thumbs\/[A-Za-z0-9_-]+\.jpg$/.test(p) ? fetch(BASE + p) : no(404, 'gone', 'Not here')); }
  e.respondWith(answer(e.request, url).catch(err => err instanceof Fail ? json(err.status, err.body) : (console.error(err), no(500, 'fault', 'Failed'))));
});
