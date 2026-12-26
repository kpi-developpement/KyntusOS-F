import path from 'node:path';
const PAGES = { p1: [[null, 'login', '/login'], ['Nora', 'portal', '/portal'], ['Nora', 'centre', '/'], ['Nora', 'strategic', '/admin/strategic']],
  p2: [['Inès', 'home', '/pilot/home'], ['Inès', 'board', '/pilot/board'], ['Inès', 'kanban', '/pilot/kanban'], ['Inès', 'facture', '/pilot/facture']],
  p3: [['Inès', 'contestation', '/pilot/contestation'], ['Inès', 'api', '/pilot/api'], ['Inès', 'recorde', '/pilot/recorde'], ['Inès', 'lumea', '/pilot/tissue-records']],
  p4: [['Inès', 'ventilation', '/pilot/ventilation'], ['Inès', 'partenaires', '/pilot/partenaires'], ['Inès', 'parametrage', '/pilot/parametrage'], ['Inès', 'history', '/pilot/history']],
  p5: [['Nora', 'tasks', '/admin/tasks'], ['Nora', 'akanban', '/admin/kanban'], ['Nora', 'live', '/admin/live-board'], ['Nora', 'check', '/admin/check']],
  p6: [['Nora', 'eps', '/admin/eps-tracer'], ['Nora', 'data', '/admin/data'], ['Nora', 'export', '/admin/export'], ['Nora', 'import', '/import']],
  p7: [['Nora', 'stats', '/admin/stats'], ['Nora', 'templates', '/admin/templates'], ['Nora', 'users', '/admin/users'], ['Nora', 'audit', '/admin/audit']] };
const login = async (s, who) => { await s.page.goto('http://127.0.0.1:3000/login'); await s.page.evaluate(u => { localStorage.clear(); if (u) localStorage.setItem('kyntus_user', u); }, who && s.psql(`select json_build_object('id',id,'username',username,'role',role,'active',active,'permissions',permissions) from users where username='${who}'`)); };
import fs from 'node:fs';
const probe = k => ({ as: null, dpr: 1, async play(s) {
  for (const [who, n, url] of PAGES[k]) { try {
    const t = Date.now(); await login(s, who); await s.open(url); await s.skip(.5); await s.settle(1500); await s.skip(2); await s.settle(300); await s.skip(1); await s.shot(n + '_0');
    fs.writeFileSync(path.join(s.OUT, n + '.txt'), await s.page.evaluate(() => document.title + '\n' + location.pathname + '\n' + document.documentElement.scrollHeight + '\n' + document.body.innerText + '\n#### ' + [...document.querySelectorAll('[placeholder],[title],[aria-label]')].map(e => (e.placeholder || e.title || e.getAttribute('aria-label') || '').slice(0, 80)).join(' | ')));
    fs.writeFileSync(path.join(s.OUT, n + '.html'), await s.page.evaluate(() => document.body.innerHTML.replace(/<svg.*?<\/svg>/gs, '<svg/>').slice(0, 400000)));
    const h = await s.page.evaluate(() => document.documentElement.scrollHeight); for (let i = 1; i < 4 && i * 800 < h - 200; i++) { await s.page.evaluate(y => scrollTo(0, y), i * 800); await s.skip(1.2); await s.shot(`${n}_${i}`); }
    console.log(n, h, ((Date.now() - t) / 1000).toFixed(1) + ' s');
  } catch (e) { console.log('ERREUR', n, String(e).slice(0, 300)); await s.shot(n + '_err').catch(() => {}); } }
} });

const EPS = () => JSON.parse(fs.readFileSync(s0 + '/eps.json')); const s0 = process.env.DEMO_DATA || '.';
const L = (s, q, i = 0) => (typeof q === 'string' ? s.page.locator(q) : q).nth(i);
const mid = async (s, q, i = 0, fx = .5, fy = .5) => { const b = await L(s, q, i).boundingBox(); if (!b) throw new Error('introuvable ' + q); return [b.x + b.width * fx, b.y + b.height * fy]; };
/** déplace le curseur jusqu'à l'élément puis clique ; wait = temps réel laissé au serveur (ms) */
const tap = async (s, q, { i = 0, d = .45, arc = 24, fx = .5, fy = .5, wait = 0 } = {}) => { await s.go(d, { to: await mid(s, q, i, fx, fy), arc }); await s.click(); if (wait) await s.settle(wait); };
const put = (s, x, y) => { s.mx = x; s.my = y; return s.page.mouse.move(x, y); };
const lux = async (s, trig, opt, o = {}) => { await tap(s, trig, o); await s.hold(.12); await tap(s, s.page.locator('[role=option]', { hasText: opt }), { d: .3, arc: 8, wait: o.wait || 500 }); };
const quick = async (s, q, i = 0) => { const [x, y] = await mid(s, q, i); await s.page.mouse.click(x, y); await s.skip(.3); };
const warm = async (s, url, o = {}) => { await s.open(url, o); await s.skip(.4); await s.settle(1300); await s.skip(o.t ?? 1.6); };
const rects = async (s, m) => { for (const [k, [q, i]] of Object.entries(m)) await s.rect(k, q, i || 0); };
/** fait défiler le bon conteneur pour placer l'élément à `off` px du haut */
const roll = async (s, q, { sec = .9, off = 110, i = 0 } = {}) => { const h = await L(s, q, i).elementHandle(); const [a, b] = await h.evaluate((e, off) => { let p = e.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; p = p || document.scrollingElement; window.__sc = p; const t = p === document.scrollingElement ? 0 : p.getBoundingClientRect().top; return [p.scrollTop, Math.max(0, Math.min(p.scrollHeight - p.clientHeight, p.scrollTop + e.getBoundingClientRect().top - t - off))]; }, off); await s.frames(sec, k => s.page.evaluate(y => { __sc.scrollTop = y; }, a + (b - a) * (k < .5 ? 4*k*k*k : 1 - Math.pow(-2*k+2, 3)/2))); };
const F = f => path.join(s0, f);
const T1 = "template_id=1 and assigned_to=2";
const V = { vw: 1440, vh: 900 };
const film = {
  login: { gl: true, as: null, before: ["update users set password='orvane-2026' where username='Inès'"], async play(s) {
    await s.open('/login'); await s.settle(1500); await put(s, 760, 760); s.start(); await s.hold(1.5); await rects(s, { card: ['[class*="LoginPage-module"][class*="__card"]'], mascot: ['[class*="__mascot"]'] });
    await tap(s, '#kx-user', { d: .4 }); await s.type('Inès', 9); await s.hold(.12); await tap(s, '#kx-pass', { d: .3 }); s.mark('pass'); await s.type('orvane-2026', 16); await s.hold(.25);
    await rects(s, { btn: ['button[type=submit]'] }); await tap(s, 'button[type=submit]', { d: .4, wait: 700 }); s.mark('ok'); await s.hold(1.1); } },
  home: { ...V, vh: 1560, async play(s) {
    await s.open('/pilot/home'); await s.settle(1500); await put(s, 720, 1100); s.start(); await s.hold(2.6); const c = '[class*="Home-module"][class*="__card"]'; for (let i = 0; i < 11; i++) await s.rect('c' + i, c, i);
    await s.go(.8, { to: await mid(s, c, 0), arc: 40 }); await s.hold(.5); await s.click(); await s.hold(.3); } },
  board: { ...V, async play(s) {
    await warm(s, '/pilot/board'); await quick(s, '[class*="LuxeDropdown"][class*="__trigger"]'); await s.skip(.3); await s.page.getByText('RACCORDEMENT DÉCEMBRE').last().click(); await s.settle(900); await s.skip(2);
    await put(s, 1000, 780); s.start(); await s.hold(.8); await rects(s, { head: ['header[class*="PilotBoard"], [class*="PilotBoard-module"][class*="__header"]'], table: ['table'] });
    const box = 'tbody input[type=checkbox]'; for (const i of [0, 1, 2]) { await tap(s, box, { i, d: i ? .22 : .5, arc: i ? 0 : 30 }); await s.hold(.06); } s.mark('sel');
    await tap(s, s.page.locator('button', { hasText: /Motifs Contester/ }), { d: .45 }); await s.hold(.55); s.mark('lib'); await s.rect('lib', '[role=dialog]');
    await s.shot('board_lib'); await tap(s, '[role=dialog] [class*="choiceCard"]', { i: 2, d: .4, fx: .4 }); await s.hold(.3);
    await tap(s, s.page.locator('[role=dialog] button[class*="btnPrimary"]').last(), { d: .4, wait: 600 }); s.mark('applied'); await s.hold(2.2); await s.shot('board_fin'); } },
  kanban: { ...V, async play(s) {
    await warm(s, '/pilot/kanban'); await quick(s, '[class*="LuxSelect"][class*="__trigger"]'); await quick(s, s.page.locator('[role=option]', { hasText: 'Raccordement' })); await s.settle(800); await s.skip(1.6);
    await put(s, 700, 820); s.start(); await s.hold(.5); const col = n => `[class*="PilotKanban"][class*="__column"]:nth-of-type(${n})`; for (const n of [1, 2, 3, 4, 5]) await s.rect('col' + n, col(n));
    await tap(s, 'button[aria-label="Avancer vers En cours"]', { d: .55, wait: 500 }); s.mark('m1'); await s.hold(.8); await tap(s, 'button[aria-label="Avancer vers Terminé"]', { i: 1, d: .5, wait: 500 }); s.mark('m2'); await s.hold(1.3); await s.shot('kanban_fin'); } },
  sync: { ...V, async play(s) {
    await warm(s, '/pilot/api'); await put(s, 1300, 620); s.start(); await s.hold(.5); const b = s.page.locator('button', { hasText: 'Sync API' }); await rects(s, { btn: [b] }); await tap(s, b, { d: .5, wait: 1200 }); s.mark('go');
    const pc = async () => (await (await fetch('http://127.0.0.1:8082/api/bytel/sync/status?period=2026_M12')).json()); const N = 105;
    for (let k = 1; k <= N; k++) { for (let j = 0; j < 300; j++) { const r = await pc(); if (r.statut !== 'EN_COURS' && r.statut !== 'EN_ATTENTE') break; if ((r.pourcentage || 0) >= k / N * 100 - 9) break; await s.settle(250); } if (k % 10 === 0) await s.settle(150); await s.frame(); }
    s.mark('done'); await s.settle(2500); await s.hold(2.4); await s.rect('grid', 'table'); await s.shot('sync_fin'); } },
  timeline: { ...V, sync: true, async play(s) {
    await s.open('/pilot/api'); await s.skip(.4); await s.settle(2500); await s.skip(1); await s.page.locator('th', { hasText: /Vers/i }).first().click().catch(() => {}); await s.settle(1200); await s.skip(.6); const [x, y] = await mid(s, '.nx-eps', 1); await put(s, x + 60, y + 50); s.start(); await s.hold(.1);
    await tap(s, '.nx-eps', { i: 1, d: .25, wait: 900 }); s.mark('open'); await s.hold(1.4); await s.shot('timeline_fin'); } },
  decision: { ...V, sync: true, async play(s) {
    await s.open('/pilot/api'); await s.skip(.4); await s.settle(2500); await s.skip(1.6); const b = s.page.locator('button', { hasText: 'Contester' }); const [x, y] = await mid(s, b); await put(s, x - 70, y + 60); s.start(); await s.hold(.1);
    await tap(s, b, { d: .3 }); s.mark('dec'); await s.hold(.35); await tap(s, s.page.locator('textarea').last(), { d: .25 }); await s.type('Photo conforme, pose justifiée', 30); await tap(s, s.page.locator('button', { hasText: 'Confirmer la' }), { d: .3, wait: 900 }); s.mark('sent'); await s.hold(1.1); await s.shot('decision_fin'); } },
  terrain: { ...V, async play(s) {
    await warm(s, '/pilot/recorde'); await put(s, 760, 700); s.start(); await s.hold(.5); await tap(s, 'input[placeholder*="Rechercher une référence"]', { d: .45 }); const e = await s.psql("select eps_reference from pilot_records where version='V4' order by id desc offset 7 limit 1"); await s.type(e, 16); await s.settle(1200); await s.hold(.5); await s.settle(600); s.mark('found'); await s.hold(.8);
    await tap(s, s.page.locator('tbody').getByText(e), { d: .45, wait: 1000 }); s.mark('hist'); await s.hold(2.4); await s.shot('terrain_fin'); } },
  lumea: { gl: true, ...V, async play(s) {
    await warm(s, '/pilot/tissue-records', { t: 1 }); await put(s, 300, 800); s.start(); await s.go(1.4, { to: [980, 420], arc: 90, e: 'soft' }); await s.rect('kpi', 'main'); 
    await tap(s, s.page.locator('tbody').getByText(/^LOR-/), { i: 1, d: .5, wait: 1000 }); s.mark('hist'); await s.hold(2.6); await s.shot('lumea_fin'); } },
  facture: { ...V, vh: 960, async play(s) {
    await warm(s, '/pilot/facture'); await put(s, 1100, 800); s.start(); await s.hold(.4); const free = await s.gate('**/api/facture/**'); const inp = s.page.locator('input[type=file]').first(); s.mark('drop');
    for (const f of ['A_VIDE_decembre', 'TVC_decembre', 'REPETEUR_decembre', 'DIAG_WIFI_decembre', 'QUESTIONS_decembre', 'INTERVENTION_decembre']) { await inp.setInputFiles(F(f + '.xlsx')); await s.settle(120); await s.hold(.2); } await s.shot('facture_1'); await s.hold(.3);
    const g = s.page.locator('button', { hasText: 'GÉNÉRER LA FACTURE' }); await rects(s, { gen: [g] }); await tap(s, g, { d: .5 }); s.mark('gen'); await s.hold(.9); await s.shot('facture_2'); free(); await s.settle(9000); s.mark('done'); await s.hold(.5); await roll(s, 'table', { off: 190 }); await s.hold(2.2); await s.shot('facture_fin'); } },
  contest: { gl: true, ...V, vh: 980, async play(s) {
    await warm(s, '/pilot/contestation'); await put(s, 1200, 940); s.start(); await s.hold(.35); const free = await s.gate('**/api/contestation/**'); const inp = s.page.locator('input[type=file]'); for (let i = 0; i < 4; i++) await s.rect('slot' + i, '[class*="Contestation"][class*="__dropBtn"]', i);
    for (const [i, f] of ['Global_decembre', 'Facture_decembre', 'Controle_CA', 'Etat_VF'].entries()) { await inp.nth(i).setInputFiles(F(f + '.xlsx')); await s.settle(150); s.mark('file'); await s.hold(.4); } await s.shot('contest_1');
    const g = s.page.locator('button', { hasText: 'Générer la contestation' }); await rects(s, { gen: [g] }); await tap(s, g, { d: .5 }); s.mark('gen'); await s.hold(.7); free(); await s.settle(3000); s.mark('done'); await s.hold(.4); await roll(s, '[class*="__results"]', { off: 90 }); await s.hold(2.2); await s.shot('contest_fin'); } },
  param: { ...V, async play(s) { await warm(s, '/pilot/parametrage'); s.start(); await s.hold(.5); await s.page.locator('input[type=file]').first().setInputFiles(F('Parametrage_decembre.xlsx')); s.mark('file'); await s.hold(.4); await s.settle(4500); s.mark('done'); await s.hold(2); await s.shot('param_fin'); } },
  part: { ...V, async play(s) { await warm(s, '/pilot/partenaires'); s.start(); await s.hold(.5); await s.page.locator('input[type=file]').first().setInputFiles(F('Partenaires_decembre.xlsx')); s.mark('file'); await s.hold(.4); await s.settle(3500); s.mark('done'); await s.hold(.4); await roll(s, '[class*="Partenaires"][class*="__result"]', { off: 100, sec: .7 }).catch(() => {}); await s.hold(1.8); await s.shot('part_fin'); } },
  vent: { ...V, async play(s) { await warm(s, '/pilot/ventilation'); s.start(); await s.hold(.5); await s.page.locator('input[type=file]').first().setInputFiles(F('Ventilation_decembre.xlsx')); s.mark('file'); await s.hold(.4); await s.settle(3000); s.mark('done'); await s.hold(1); await tap(s, '[role=tab]', { i: 1, d: .4 }); await s.hold(1.2); await s.shot('vent_fin'); } },
  archive: { ...V, async play(s) { await s.open('/pilot/history'); await s.skip(.1); await s.settle(1300); await put(s, 700, 800); s.start(); await s.hold(1.1); await tap(s, '[class*="PilotHistory"][class*="__row"]', { i: 2, d: .5, fx: .3 }); s.mark('open'); await s.hold(1.8); await s.shot('archive_fin'); } },
  portal: { as: 'Nora', ...V, async play(s) { await s.open('/portal'); await s.settle(900); await put(s, 1200, 860); s.start(); await s.hold(2.2); await rects(s, { btn: [s.page.getByText('Ouvrir le centre de commande')] }); await tap(s, s.page.getByText('Ouvrir le centre de commande'), { d: .6 }); await s.hold(.5); } },
  centre: { as: 'Nora', ...V, vh: 1000, async play(s) { await s.open('/'); await s.skip(.05); await s.settle(1800); await put(s, 900, 900); s.start(); await s.hold(1.7); await rects(s, { bar: ['[class*="__bar"]'] }); await tap(s, 'button[aria-expanded]', { i: 0, d: .6, wait: 800, fx: .3 }); s.mark('open'); await s.hold(2.2); await s.shot('centre_fin'); } },
  dispatch: { as: 'Nora', ...V, vh: 960, async play(s) {
    await warm(s, '/admin/tasks'); await put(s, 1000, 900); s.start(); await s.hold(.3); await lux(s, '[class*="LuxSelect"][class*="__trigger"]', 'Audit photos', { d: .45, wait: 900 }); await s.hold(.5); s.mark('tasks');
    await tap(s, s.page.getByText('Tout sélectionner'), { d: .4 }); s.mark('all'); await s.hold(.3); await tap(s, '[class*="tasks-module"][class*="__pilot"]', { i: 4, d: .45, fx: .6 }); await s.hold(.25); await tap(s, s.page.locator('button', { hasText: 'Lancer le dispatch' }), { d: .45, wait: 1500 }); s.mark('sent'); await s.hold(1.9); await s.shot('dispatch_fin'); } },
  tactique: { as: 'Nora', ...V, async play(s) {
    await warm(s, '/admin/kanban'); await put(s, 760, 840); s.start(); await s.hold(.7); const ok = s.page.locator('button[aria-label="Valider"]'); await tap(s, ok, { i: 0, d: .55, wait: 700 }); s.mark('v1'); await s.hold(.55); await tap(s, ok, { i: 0, d: .15, arc: 0, wait: 700 }); s.mark('v2'); await s.hold(1.3); await s.shot('tactique_fin'); } },
  live: { as: 'Nora', ...V, before: [`update tasks set status='A_FAIRE' where id in (select id from tasks where ${T1} order by id limit 6)`], async play(s) {
    await warm(s, '/admin/live-board'); await put(s, 700, 800); s.start(); await s.hold(.8); await tap(s, '[class*="LiveBoard"][class*="__card"]', { i: 0, d: .5, wait: 900, fy: .3 }); s.mark('team'); await s.hold(1.1); await s.shot('live_1');
    await tap(s, s.page.locator('[class*="LiveBoard"][class*="__card"]', { hasText: 'Inès' }), { d: .5, wait: 1200, fy: .3 }); s.mark('board'); await s.hold(1); await s.shot('live_2');
    const ids = s.psql(`select string_agg(id::text, ',') from (select id from tasks where ${T1} and status='A_FAIRE' order by id limit 3) x`).split(','); for (const [k, id] of ids.entries()) { s.psql(`update tasks set status='${k === 1 ? 'EN_COURS' : 'DONE'}', dynamic_data = dynamic_data || '{"ANALYSE":"Validé - Photo conforme","DÉCISION":"Validé"}'::jsonb where id=${id}`); s.mark('push'); for (let q = 0; q < 6; q++) { await s.settle(120); await s.hold(.2); } } await s.settle(500); await s.hold(1.6); await s.shot('live_fin'); } },
  tracer: { as: 'Nora', ...V, vh: 980, async play(s) {
    await warm(s, '/admin/eps-tracer'); await put(s, 1100, 800); s.start(); await s.hold(.4); await tap(s, 'textarea', { d: .4 }); const e = EPS(); const list = Array.from({ length: 48 }, (_, k) => e[(k * 11 + 5) % e.length]).concat(['EPS-999001', 'EPS-999014']);
    for (let k = 0; k < 10; k++) { await s.page.keyboard.insertText(list.slice(k * 5, k * 5 + 5).join('\n') + '\n'); await s.hold(.07); } s.mark('pasted'); await s.hold(.25); await tap(s, s.page.locator('button', { hasText: 'Tracer' }), { d: .45, wait: 1800 }); s.mark('done'); await s.hold(1.2); await s.shot('tracer_1');
    await s.page.evaluate(() => { let b = null, m = 0; for (const x of document.querySelectorAll('*')) { const d = x.scrollHeight - x.clientHeight; if (d > m && /auto|scroll/.test(getComputedStyle(x).overflowY)) { m = d; b = x; } } window.__sc = b || document.scrollingElement; }); const m = await s.page.evaluate(() => __sc.scrollHeight - __sc.clientHeight); await s.frames(1.1, k => s.page.evaluate(y => { __sc.scrollTop = y; }, Math.min(m, 620) * (k * k * (3 - 2 * k)))); await s.hold(1.4); await s.shot('tracer_fin'); } },
  strategic: { gl: true, as: 'Nora', ...V, async play(s) {
    await s.open('/admin/strategic'); await s.settle(4000); await s.skip(1); await s.settle(2500); await s.skip(1.2); await put(s, 1000, 520); s.start(); await s.hold(.4); await s.rect('view', 'canvas'); await s.page.mouse.down(); await s.go(2.6, { to: [430, 440], arc: 30, e: 'soft' }); await s.page.mouse.up(); await s.go(.5, { to: [720, 520] }); await s.hold(1.4); await s.shot('strategic_fin'); } },
  inspect: { as: 'Nora', ...V, async play(s) { await warm(s, '/admin/check'); await put(s, 900, 700); s.start(); await s.hold(.3); const e = EPS(); await tap(s, 'input[placeholder*="Tapez"]', { d: .35 }); await s.type(e[3], 22); await tap(s, s.page.locator('button', { hasText: /RECHERCHER|Rechercher/ }), { d: .3, wait: 1500 }); s.mark('done'); await s.hold(2.4); await s.shot('inspect_fin'); } },
  omni: { as: 'Nora', ...V, async play(s) { await warm(s, '/admin/data'); await put(s, 800, 700); s.start(); await s.hold(.3); await lux(s, '[class*="LuxSelect"][class*="__trigger"]', 'SAV fibre', { d: .35, wait: 1200 }); s.mark('done'); await s.hold(2.2); await s.shot('omni_fin'); } },
  equipe: { as: 'Nora', ...V, async play(s) { await s.open('/admin/stats'); await s.settle(1500); s.start(); await s.hold(3.2); for (let i = 0; i < 3; i++) await s.rect('p' + i, '[class*="PilotStatsGrid"][class*="__podium"] > *', i); await s.shot('equipe_fin'); } },
  inject: { as: 'Nora', ...V, async play(s) { await warm(s, '/import'); await quick(s, '[class*="LuxSelect"][class*="__trigger"]'); await quick(s, s.page.locator('[role=option]', { hasText: 'Contrôle' })); await put(s, 900, 860); s.start(); await s.hold(.3); await s.page.locator('input[type=file]').first().setInputFiles(F('Injection_janvier.xlsx')); s.mark('file'); await s.hold(.6); const free = await s.gate('**/api/import/**'); await tap(s, s.page.locator('button', { hasText: "Lancer l'import" }), { d: .45 }); await s.hold(.5); free(); await s.settle(6000); s.mark('done'); await s.hold(1.6); await s.shot('inject_fin'); } },
  extract: { as: 'Nora', ...V, async play(s) { await warm(s, '/admin/export'); await put(s, 900, 760); s.start(); await s.hold(.2); await lux(s, '[class*="LuxSelect"][class*="__trigger"]', 'SAV fibre', { d: .35 }); await tap(s, s.page.locator('button', { hasText: 'Télécharger le fichier' }), { d: .4, wait: 2500 }); s.mark('done'); await s.hold(1.8); await s.shot('extract_fin'); } },
  config: { as: 'Nora', ...V, async play(s) { await warm(s, '/admin/templates'); await put(s, 900, 700); s.start(); await s.hold(.2); await tap(s, 'main input, input', { i: 0, d: .35 }); await s.type('Contrôle janvier', 20); const c = 'input[placeholder*="Nom de la colonne"]'; await tap(s, c, { d: .35 }); await s.type('ANALYSE', 22); await s.page.keyboard.press('Enter'); await s.hold(.3); await tap(s, s.page.locator('button', { hasText: /INITIALISER|Initialiser/ }), { d: .4, wait: 1200 }); s.mark('done'); await s.hold(1.8); await s.shot('config_fin'); } },
  acces: { as: 'Nora', ...V, async play(s) { await warm(s, '/admin/users'); await put(s, 900, 760); s.start(); await s.hold(.3); await tap(s, s.page.getByText('Gérer les pilotes'), { d: .4, wait: 700 }); await s.hold(.7); await s.shot('acces_1'); s.mark('list'); await tap(s, s.page.getByText('Hugo'), { d: .4, wait: 500 }).catch(() => {}); await s.hold(1.6); await s.shot('acces_fin'); } },
  audit: { as: 'Nora', ...V, async play(s) { await warm(s, '/admin/audit'); await put(s, 900, 600); s.start(); await s.hold(.2); await tap(s, 'input', { d: .35 }); await s.type(EPS()[8], 22); await tap(s, s.page.locator('button', { hasText: 'Chercher' }), { d: .35, wait: 900 }); s.mark('done'); await s.hold(1.6); await s.shot('audit_fin'); } },
};
export default { ...Object.fromEntries(Object.keys(PAGES).map(k => ['probe_' + k, probe(k)])), ...film };
