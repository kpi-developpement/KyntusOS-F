// Filme une scène image par image : horloge virtuelle + capture sans perte → clip vidéo + journal (curseur, repères).
import { chromium } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import scenes from './scenes.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [,, name, OUT] = process.argv, BASE = 'http://127.0.0.1:3000';
const def = scenes[name]; if (!def) throw new Error('scène inconnue ' + name);
const o = { as: 'Inès', vw: 1440, vh: 900, dpr: 2, fps: 30, ...def }, FPS = o.fps, DT = 1000 / FPS, [CX, CY, CW, CH] = o.clip || [0, 0, o.vw, o.vh];
const ease = { lin: t => t, io: t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t+2, 3)/2, out: t => 1 - Math.pow(1-t, 4), soft: t => t*t*(3-2*t) };

const psql = q => execFileSync('psql', ['-h', '127.0.0.1', '-U', 'demo', 'demo', '-tAc', q], { env: { ...process.env, PGPASSWORD: 'demo' } }).toString().trim();
for (const q of o.before || []) psql(q);
if (o.sync) { await fetch('http://127.0.0.1:8082/api/bytel/sync?period=2026_M12', { method: 'POST' }); for (let i = 0; i < 400; i++) { const r = await (await fetch('http://127.0.0.1:8082/api/bytel/sync/status?period=2026_M12')).json(); if (!/EN_/.test(r.statut)) { console.log('source', r.statut); break; } await new Promise(q => setTimeout(q, 500)); } }
const USER = o.as ? psql(`select json_build_object('id',id,'username',username,'role',role,'active',active,'permissions',permissions) from users where username='${o.as}'`) : null;
const browser = await chromium.launch({ channel: 'chrome', headless: true, env: { ...process.env, LANG: 'fr_FR.UTF-8', LANGUAGE: 'fr_FR' }, args: ['--lang=fr-FR', '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', ...(def.gl ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu'])] });
const ctx = await browser.newContext({ viewport: { width: o.vw, height: o.vh }, deviceScaleFactor: o.dpr, locale: 'fr-FR', timezoneId: 'Africa/Casablanca', reducedMotion: 'no-preference' });
await ctx.addInitScript({ path: path.join(HERE, 'vclock.js') });
await ctx.addInitScript(u => { try { sessionStorage.setItem('kx-loader-seen', '1'); if (u && !localStorage.getItem('kyntus_user')) localStorage.setItem('kyntus_user', u); } catch (e) {} }, USER);
const ASSETS = /^(raw\.githack\.com|cdn\.jsdelivr\.net|raw\.githubusercontent\.com)$/; // décor 3D public (HDR, police)
await ctx.route(u => !ASSETS.test(u.hostname) && !/^(127\.0\.0\.1|localhost)$/.test(u.hostname) && /^http/.test(u.protocol), r => { console.log('bloqué', new URL(r.request().url()).hostname); r.abort(); });
const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
page.on('console', m => { if (m.type() === 'error') console.log('page:', m.text().slice(0, 200)); });
page.on('pageerror', e => console.log('pageerror:', String(e).slice(0, 200)));
await cdp.send('Emulation.setDeviceMetricsOverride', { width: o.vw, height: o.vh, deviceScaleFactor: o.dpr, mobile: false });
await cdp.send('Animation.enable'); await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });

class S {
  constructor() { this.n = 0; this.mx = -200; this.my = -200; this.down = 0; this.sy = 0; this.log = []; this.marks = {}; this.rects = {}; this.dead = false; }
  async open(url, { css } = {}) {
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 90000 }); await page.evaluate(() => document.fonts.ready);
    await this.prep(css);
  }
  async prep(css) {
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 0 });
    await page.addStyleTag({ content: `*{scroll-behavior:auto!important;caret-color:transparent!important}` + (o.css || '') + (css || '') });
    await page.evaluate(() => __vt.sync());
  }
  start() {
    this.ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '11', '-pix_fmt', 'yuv444p', '-g', '30', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', path.join(OUT, name + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    this.ffDone = new Promise(r => this.ff.on('close', r)); this.t0 = Date.now();
  }
  async frame() {
    const st = await page.evaluate(dt => { __vt.step(dt); return scrollY; }, DT);
    let png;
    if (!this.pw) {
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, captureBeyondViewport: false, clip: { x: CX, y: CY + st, width: CW, height: CH, scale: 1 } }); png = Buffer.from(data, 'base64');
      if (this.n === 0) { console.log('taille', png.readUInt32BE(16), 'x', png.readUInt32BE(20)); if (png.readUInt32BE(16) !== Math.round(CW * o.dpr)) this.pw = true; }
    }
    if (this.pw) { png = await page.screenshot({ type: 'png', animations: 'allow', caret: 'initial', scale: 'device', clip: { x: CX, y: CY, width: CW, height: CH } }); if (this.n === 0) { console.log('repli', png.readUInt32BE(16), 'x', png.readUInt32BE(20)); if (png.readUInt32BE(16) !== Math.round(CW * o.dpr)) throw new Error('densité de capture incorrecte'); } }
    if (this.ff && !this.ff.stdin.write(png)) await new Promise(r => this.ff.stdin.once('drain', r));
    this.log.push([+(this.mx - CX).toFixed(1), +(this.my - CY).toFixed(1), this.down, st]); this.n++;
    if (this.n % 60 === 0) console.log(`${this.n} images, ${((Date.now() - this.t0) / this.n).toFixed(0)} ms/image`);
  }
  async skip(sec) { for (let i = 0; i < sec * FPS; i++) { await page.evaluate(dt => __vt.step(dt), DT); if (i % 6 === 0) await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 10 }); } }
  async hold(sec) { for (let i = 0; i < Math.round(sec * FPS); i++) await this.frame(); }
  async center(sel, i = 0, fx = .5, fy = .5) { const b = await page.locator(sel).nth(i).boundingBox(); if (!b) throw new Error('introuvable ' + sel); return [b.x + b.width * fx, b.y + b.height * fy]; }
  /** Avance `sec` secondes en déplaçant souris et/ou défilement avec une courbe d'accélération. */
  async go(sec, { to, scroll, e = 'io', arc = 0 } = {}) {
    const n = Math.max(1, Math.round(sec * FPS)), x0 = this.mx, y0 = this.my, s0 = await page.evaluate(() => scrollY);
    const [x1, y1] = to || [x0, y0];
    for (let i = 1; i <= n; i++) {
      const k = ease[e](i / n);
      if (scroll !== undefined) await page.evaluate(y => window.scrollTo(0, y), s0 + (scroll - s0) * k);
      if (to) { const b = Math.sin(Math.PI * k) * arc; this.mx = x0 + (x1 - x0) * k + (y1 - y0) / (Math.hypot(x1-x0, y1-y0) || 1) * b; this.my = y0 + (y1 - y0) * k - (x1 - x0) / (Math.hypot(x1-x0, y1-y0) || 1) * b; await page.mouse.move(this.mx, this.my); }
      await this.frame();
    }
  }
  async click(hold = .08) { this.down = 1; this.mark('click'); await page.mouse.down(); await this.hold(hold); await page.mouse.up(); this.down = 0; }
  async type(text, cps = 14) { const step = Math.max(1, Math.round(FPS / cps)); for (const c of text) { this.mark('key'); await page.keyboard.insertText(c); await page.evaluate(() => document.activeElement && document.activeElement.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }))); for (let i = 0; i < step; i++) await this.frame(); } }
  mark(k) { (this.marks[k] ||= []).push(this.n); }
  async rect(key, sel, i = 0) { const b = await (typeof sel === 'string' ? page.locator(sel) : sel).nth(i).boundingBox({ timeout: 2500 }).catch(() => null); if (b) this.rects[key] = { f: this.n, sy: 0, ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, +v.toFixed(1)])) }; else console.log('sans repère', key); return b; }
  async shot(file, full = false) { await page.screenshot({ path: path.join(OUT, file + '.jpg'), type: 'jpeg', quality: 72, scale: 'css', animations: 'allow', fullPage: full }); }
  /** Retient la réponse d'une requête le temps de filmer l'attente ; renvoie la fonction qui la libère. */
  async gate(pattern, method = 'POST') { let open; const g = new Promise(r => open = r); await page.route(pattern, async r => { if (r.request().method() === method) await g; await r.continue(); }); return open; }
  async frames(sec, fn) { const n = Math.round(sec * FPS); for (let i = 1; i <= n; i++) { await fn(i / n, i); await this.frame(); } }
  async settle(ms = 60) { await new Promise(r => setTimeout(r, ms)); }
}
const s = new S(); s.page = page; s.psql = psql; s.OUT = OUT; s.DATA = process.env.DEMO_DATA; s.ctx = ctx;
let code = 0;
try { await o.play(s); } catch (e) { console.log('ERREUR', e.stack || e); code = 1; await page.screenshot({ path: path.join(OUT, name + '-erreur.jpg'), type: 'jpeg', quality: 60 }).catch(() => {}); }
if (s.ff) { s.ff.stdin.end(); await s.ffDone; }
fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ name, vw: CW, vh: CH, ox: CX, oy: CY, dpr: o.dpr, fps: FPS, frames: s.n, marks: s.marks, rects: s.rects, log: s.log }));
await browser.close(); console.log(name, s.n, 'images'); process.exit(code);
