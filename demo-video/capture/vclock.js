// Horloge virtuelle : chaque image avance d'exactement 1/60 s, quel que soit le temps réel de rendu.
(() => {
  if (window.__vt) return;
  const RD = Date, START = new RD('2026-12-22T09:12:00').getTime();
  let now = 0, seq = 1; const timers = new Map(); let rafs = new Map(); const anims = new Map();
  let sd = 7; Math.random = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  try { Object.defineProperty(Document.prototype, 'startViewTransition', { value: undefined, configurable: true }); } catch (e) {}
  const D = function (...a) { return new.target ? (a.length ? new RD(...a) : new RD(START + now)) : new RD(START + now).toString(); };
  D.prototype = RD.prototype; D.now = () => START + now; D.parse = RD.parse; D.UTC = RD.UTC; window.Date = D;
  performance.now = () => now;
  window.setTimeout = (f, d = 0, ...a) => { const id = seq++; timers.set(id, { t: now + Math.max(0, +d || 0), f, a }); return id; };
  window.setInterval = (f, d = 0, ...a) => { const id = seq++; const p = Math.max(4, +d || 0); timers.set(id, { t: now + p, f, a, p }); return id; };
  window.clearTimeout = window.clearInterval = id => { timers.delete(id); };
  window.requestAnimationFrame = f => { const id = seq++; rafs.set(id, f); return id; };
  window.cancelAnimationFrame = id => { rafs.delete(id); };
  window.requestIdleCallback = f => window.setTimeout(() => f({ didTimeout: false, timeRemaining: () => 10 }), 1);
  const call = (f, a) => { try { typeof f === 'function' ? f(...a) : (0, eval)(f); } catch (e) { console.error('vt', e && e.message); } };
  const syncAnims = () => {
    for (const a of document.getAnimations()) {
      let s = anims.get(a);
      if (s === undefined) { s = now; anims.set(a, s); }
      try {
        const end = a.effect ? a.effect.getComputedTiming().endTime : Infinity;
        const ct = now - s;
        if (a.playState === 'finished') continue;
        if (ct >= end) { a.finish(); anims.delete(a); }
        else { if (a.playState !== 'paused') a.pause(); a.currentTime = ct; }
      } catch (e) {}
    }
  };
  window.__vt = {
    step(dt) {
      const target = now + dt;
      for (let n = 0; n < 5000; n++) {
        let id = null, best = null;
        for (const [k, v] of timers) if (v.t <= target && (!best || v.t < best.t || (v.t === best.t && k < id))) { best = v; id = k; }
        if (!best) break;
        now = Math.max(now, best.t);
        if (best.p) best.t += best.p; else timers.delete(id);
        call(best.f, best.a);
      }
      now = target;
      const q = rafs; rafs = new Map();
      for (const f of q.values()) call(f, [now]);
      syncAnims();
      return now;
    },
    sync: syncAnims, now: () => now,
  };
})();
