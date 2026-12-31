// Alarm tones synthesised with Web Audio: offline, soft, no UI click sounds anywhere.
'use strict';
const TONES = {
  sunrise: { name: 'شروق هادئ', len: 3.2, wave: 'sine', notes: [[523, 0], [659, .35], [784, .7], [1047, 1.05]], dur: 1.6 },
  marimba: { name: 'ماريمبا', len: 2.4, wave: 'sine', notes: [[659, 0], [880, .18], [988, .36], [880, .72], [1319, .9]], dur: .5, partial: 4 },
  drops: { name: 'قطرات', len: 2.8, wave: 'sine', notes: [[1175, 0], [880, .45], [1319, .9], [988, 1.35]], dur: .7 },
  bells: { name: 'أجراس الصباح', len: 3.4, wave: 'sine', notes: [[784, 0], [988, .5], [1175, 1], [988, 1.5]], dur: 1.5, partial: 2.76 },
  flute: { name: 'ناي', len: 4, wave: 'triangle', notes: [[440, 0], [523, .6], [587, 1.2], [659, 1.8]], dur: .9, attack: .15 },
  digital: { name: 'رقمي لطيف', len: 1.8, wave: 'triangle', notes: [[988, 0], [988, .2], [1319, .4]], dur: .14 },
  deep: { name: 'جرس عميق', len: 4, wave: 'sine', notes: [[262, 0], [392, 1.2]], dur: 2.6, partial: 2.4 },
  strong: { name: 'إيقاظ قوي', len: 1.4, wave: 'square', notes: [[880, 0], [1109, .18], [880, .36], [1109, .54]], dur: .14, gain: .45 }
};
const Sound = (() => {
  let ctx = null, master = null, loopId = null, media = null, mediaFade = null, run = 0;
  function context() {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (C) ctx = new C(); }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }
  function note(out, freq, at, t) {
    const parts = t.partial ? [[1, 1], [t.partial, .18]] : [[1, 1]];
    for (const [mul, amp] of parts) {
      const o = ctx.createOscillator(), g = ctx.createGain(), attack = t.attack || .015;
      o.type = t.wave; o.frequency.value = freq * mul;
      g.gain.setValueAtTime(.0001, at);
      g.gain.exponentialRampToValueAtTime(.32 * amp * (t.gain || 1), at + attack);
      g.gain.exponentialRampToValueAtTime(.0001, at + attack + t.dur / (mul > 1 ? 2 : 1));
      o.connect(g).connect(out); o.start(at); o.stop(at + attack + t.dur + .05);
    }
  }
  function stop() {
    run++;
    clearTimeout(loopId); clearInterval(mediaFade);
    if (media) { media.pause(); media = null; }
    if (master) {
      const old = master; master = null;
      old.gain.cancelScheduledValues(ctx.currentTime);
      old.gain.setTargetAtTime(0, ctx.currentTime, .03);
      setTimeout(() => old.disconnect(), 250);
    }
  }
  async function play(id, { loop = false, volume = .7, fade = false } = {}) {
    stop();
    const mine = run;
    if (id === 'custom') {
      const blob = await Files.get('tone').catch(() => null);
      if (mine !== run) return; // stopped while loading
      if (blob) {
        media = new Audio(URL.createObjectURL(blob)); media.loop = loop;
        media.volume = fade ? Math.min(.1, volume) : volume;
        media.play().catch(() => {});
        if (fade) mediaFade = setInterval(() => { if (media) media.volume = Math.min(volume, media.volume + .05); }, 1000);
        return;
      }
      id = 'sunrise';
    }
    if (!context()) return;
    const t = TONES[id] || TONES.sunrise;
    master = ctx.createGain(); master.connect(ctx.destination);
    master.gain.setValueAtTime(fade ? volume * .12 : volume, ctx.currentTime);
    if (fade) master.gain.linearRampToValueAtTime(volume, ctx.currentTime + 20);
    let next = ctx.currentTime + .05;
    const schedule = () => {
      // schedule a few seconds ahead so background-tab timer throttling leaves no gaps
      while (next < ctx.currentTime + 5) {
        t.notes.forEach(([f, o]) => note(master, f, next + o, t));
        next += t.len;
        if (!loop) return;
      }
      loopId = setTimeout(schedule, 1000);
    };
    schedule();
  }
  return { play, stop, unlock: context, blocked: () => !!ctx && ctx.state === 'suspended' };
})();

// Small IndexedDB store for the user's own tone (too big for localStorage)
const Files = (() => {
  const open = () => new Promise((res, rej) => {
    const r = indexedDB.open('gemini_files', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('f');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction('f', mode), req = fn(tx.objectStore('f'));
      tx.oncomplete = () => res(req.result); tx.onerror = () => rej(tx.error);
    });
  };
  return { get: k => run('readonly', s => s.get(k)), set: (k, v) => run('readwrite', s => s.put(v, k)) };
})();
