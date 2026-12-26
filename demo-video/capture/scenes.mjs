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
export default { ...Object.fromEntries(Object.keys(PAGES).map(k => ['probe_' + k, probe(k)])) };
