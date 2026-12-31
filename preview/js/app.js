// Controller: rendering, actions, swipe, alarm engine, focus timer
'use strict';
let ringing = null;
const ringQueue = [];
let wake = null, lastMinute = '', lastToday = dateKey(), suppressClick = 0;

/* ---------- rendering ---------- */
function applyTheme() {
  const s = state.settings, root = document.documentElement;
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.classList.toggle('dark', dark);
  root.classList.toggle('calm', reduced());
  root.style.setProperty('--a1', ACCENTS[s.accent][0]);
  root.style.setProperty('--a2', ACCENTS[s.accent][1]);
  root.style.fontSize = `${16 * s.fontScale}px`;
  $('meta[name=theme-color]').content = dark ? '#0B1020' : '#F4F6FB';
}
function render() {
  applyTheme();
  if (!VIEWS[state.ui.tab]) state.ui.tab = 'home';
  morph($(`#s-${state.ui.tab}`), VIEWS[state.ui.tab]());
  $$('.screen').forEach(el => el.classList.toggle('active', el.id === `s-${state.ui.tab}`));
  $$('[data-nav]').forEach(b => { const on = b.dataset.nav === state.ui.tab; b.classList.toggle('on', on); b.setAttribute('aria-current', on ? 'page' : 'false'); });
  $('#fab').classList.toggle('hidden', !['home', 'alarms'].includes(state.ui.tab));
}
// entrance animation only when arriving on a screen or day, never on ordinary updates
function enter() {
  const el = $(`#s-${state.ui.tab}`);
  el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('enter'), 900);
}
function go(tab) {
  if (state.ui.tab === tab) { $('#scroll').scrollTo({ top: 0, behavior: reduced() ? 'auto' : 'smooth' }); return; }
  state.ui.tab = tab; save(); render(); enter(); $('#scroll').scrollTop = 0;
}

/* ---------- shared actions ---------- */
const find = id => state.activities.find(a => a.id === id);
function celebrate() {
  buzz([30, 60, 60]);
  if (!reduced() && window.confetti) window.confetti({ particleCount: 90, spread: 75, startVelocity: 38, origin: { y: .7 }, colors: [...ACCENTS[state.settings.accent], '#10B981', '#F59E0B'], disableForReducedMotion: true });
  toast('أنجزت كل أنشطة اليوم 🎉');
}
function toggleDone(a, dk) {
  if (dk > dateKey()) return toast('لا يمكن إنجاز نشاط قبل يومه');
  const before = dayProgress(fromKey(dk)).pct;
  const next = !isDone(a, dk);
  setFlag('done', dk, a.id, next);
  if (next) setFlag('skips', dk, a.id, false);
  save(); render();
  if (next) { buzz(20); if (dk === dateKey() && before < 100 && dayProgress(new Date()).pct === 100) celebrate(); }
}
function removeActivity(id) {
  const i = state.activities.findIndex(a => a.id === id);
  if (i < 0) return;
  const [item] = state.activities.splice(i, 1);
  save(); render();
  toast(`حُذف «${item.title}»`, () => { state.activities.splice(i, 0, item); save(); render(); });
}
// an alarm whose time has just passed must not ring the moment it is saved
function markPassed(a) {
  const now = new Date();
  if (atTime(now, a.start) <= now) state.fired[`${a.id}|${dateKey(now)}|${a.start}`] = Date.now();
}
function askNotify() {
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().then(render).catch(() => {});
}
async function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body, icon: 'icons/icon-192.png', tag: title, lang: 'ar', dir: 'rtl' };
  try {
    const reg = 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
    if (reg) return reg.showNotification(title, opts);
    new Notification(title, opts);
  } catch (e) {}
}
async function keepAwake(on) {
  try {
    if (on && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => { wake = null; }); }
    else if (!on && wake) { await wake.release(); wake = null; }
  } catch (e) {}
}
function playOnce(tone) { Sound.play(tone, { volume: state.settings.volume }); }
function exportIcs() {
  const { text, count } = buildICS();
  if (!count) return toast('لا توجد أنشطة قادمة للتصدير');
  download('gemini-schedule.ics', text, 'text/calendar');
  toast('نزل الملف، افتحه لإضافته إلى تقويمك');
}

/* ---------- ringing ---------- */
function ring_(a, dk, test = false) {
  if (ringing) { if (!test && ringing.a.id !== a.id && !ringQueue.some(q => q.a.id === a.id)) ringQueue.push({ a, dk, test }); return; }
  ringing = { a, dk, test, since: Date.now() };
  Sheet.close();
  $('#ringTime').textContent = fmtTime(a.start);
  $('#ringTitle').textContent = a.title;
  $('#ringDesc').textContent = a.desc || catOf(a).name;
  $('#snoozeBtn').textContent = `غفوة ${num(state.settings.snooze)} دقائق`;
  const box = $('#challenge'), stopBtn = $('#stopBtn');
  stopBtn.hidden = false; box.innerHTML = '';
  if (state.settings.challenge) {
    const x = 11 + Math.floor(Math.random() * 40), y = 11 + Math.floor(Math.random() * 40);
    const opts = [x + y, x + y + 10, x + y - 2, x + y + 3].sort(() => Math.random() - .5);
    box.innerHTML = `<p>لإيقاف المنبه: ${num(x)} + ${num(y)} = ؟</p><div>${opts.map(o => `<button type="button" data-a="answer" data-v="${o === x + y ? 1 : 0}">${num(o)}</button>`).join('')}</div>`;
    stopBtn.hidden = true;
  }
  $('#ring').classList.add('open');
  Sound.play(a.tone, { loop: true, volume: state.settings.volume, fade: state.settings.fade });
  setTimeout(() => { $('#soundHint').hidden = !Sound.blocked(); }, 300);
  buzz([400, 200, 400, 200, 600]);
  keepAwake(true);
  if (!test) notify(a.title, `${fmtTime(a.start)} — حان الموعد`);
}
function endRing(action) {
  if (!ringing) return;
  const { a, dk, test } = ringing;
  Sound.stop();
  if (navigator.vibrate) { try { navigator.vibrate(0); } catch (e) {} }
  $('#ring').classList.remove('open');
  ringing = null; keepAwake(!!state.timer?.running);
  if (!test) {
    state.alarmLog.push({ d: dateKey(), actId: a.id, action });
    if (action === 'snoozed') {
      state.snoozes.push({ actId: a.id, dk, at: Date.now() + state.settings.snooze * 60000 });
      toast(`سيرن مرة أخرى بعد ${num(state.settings.snooze)} دقائق`);
    }
    if (action === 'missed') notify('فاتك منبه', a.title);
    save();
  }
  render();
  const next = ringQueue.shift();
  if (next) setTimeout(() => ring_(next.a, next.dk, next.test), 500);
}
function checkAlarms(now) {
  const s = state.settings;
  if (!s.master) return;
  let changed = false;
  for (const offset of [-1, 0, 1]) {
    const day = addDays(now, offset), dk = dateKey(day);
    for (const a of actsOn(day)) {
      if (!a.alarm || isDone(a, dk) || isSkipped(a, dk)) continue;
      const diff = now - atTime(day, a.start), key = `${a.id}|${dk}|${a.start}`;
      if (diff >= 0 && diff < 180000 && !state.fired[key]) { state.fired[key] = Date.now(); changed = true; ring_(a, dk); }
      else if (s.preRemind && diff < -60000 && diff >= -s.preRemind * 60000 && !state.fired['p|' + key]) {
        state.fired['p|' + key] = Date.now(); changed = true;
        const left = Math.ceil(-diff / 60000);
        toast(`«${a.title}» يبدأ بعد ${num(left)} دقيقة`);
        notify('تذكير', `${a.title} بعد ${left} دقيقة`);
      }
    }
  }
  const due = state.snoozes.filter(z => z.at <= now.getTime());
  if (due.length) {
    state.snoozes = state.snoozes.filter(z => z.at > now.getTime());
    changed = true;
    for (const z of due) { const a = find(z.actId); if (a && !isDone(a, z.dk) && now - z.at < 30 * 60000) ring_(a, z.dk); }
  }
  if (changed) save();
}

/* ---------- focus timer ---------- */
const timer = () => (state.timer ||= { mode: 'work', running: false, round: 0, actId: '' });
function setMode(mode) { Object.assign(timer(), { mode, running: false, remaining: null, total: null, endAt: null }); save(); render(); keepAwake(false); }
function toggleTimer() {
  const t = timer(), info = timerInfo();
  if (t.running) Object.assign(t, { running: false, remaining: info.left });
  else Object.assign(t, { running: true, total: info.total, endAt: Date.now() + info.left });
  Sound.unlock(); save(); render(); keepAwake(t.running);
}
function logFocus(min) {
  if (min >= 1) state.focusLog.push({ d: dateKey(), min: Math.round(min), actId: timer().actId });
}
function finishTimer(skipped) {
  const t = timer(), info = timerInfo(), f = state.settings.focus;
  if (t.mode === 'work') {
    const elapsed = (info.total - info.left) / 60000;
    logFocus(elapsed);
    if (!skipped) t.round++;
  }
  const next = t.mode === 'work' ? (!skipped && t.round % f.rounds === 0 ? 'long' : 'short') : 'work';
  if (!skipped) {
    const msg = t.mode === 'work' ? 'أحسنت! وقت الاستراحة' : 'انتهت الاستراحة، لنعد للتركيز';
    toast(msg); notify('مؤقت التركيز', msg); buzz([200, 100, 200]);
    if (state.settings.timerChime) playOnce('sunrise');
  }
  setMode(next);
}

/* ---------- click actions ---------- */
const A = {
  tab: el => go(el.dataset.v),
  view: el => { state.ui.view = el.dataset.v; save(); render(); enter(); },
  day: el => { view.day = el.dataset.v; render(); enter(); },
  new: el => activitySheet(null, el.dataset),
  edit: el => { const a = find(el.dataset.id); if (a) activitySheet(a); },
  done: el => { const a = find(el.dataset.id); if (a) toggleDone(a, el.dataset.day); },
  expand: el => { const s = view.expanded; s.has(el.dataset.id) ? s.delete(el.dataset.id) : s.add(el.dataset.id); render(); },
  sub: el => {
    const dk = el.dataset.day;
    if (dk > dateKey()) return toast('لا يمكن إنجاز مهمة قبل يومها');
    setFlag('subDone', dk, el.dataset.id, !getFlag('subDone', dk, el.dataset.id)); buzz(10); save(); render();
  },
  alarm: el => {
    const a = find(el.dataset.id); if (!a) return;
    if (!state.settings.master) { state.settings.master = true; state.activities.forEach(x => { x.alarm = false; }); a.alarm = true; toast(`فُعّل منبه «${a.title}» فقط`); }
    else a.alarm = !a.alarm;
    if (a.alarm) { markPassed(a); askNotify(); }
    save(); render();
  },
  master: () => { state.settings.master = !state.settings.master; save(); render(); },
  'test-ring': el => { const a = find(el.dataset.id); if (a) ring_(a, dateKey(), true); },
  'skip-next': el => {
    const { id, day } = el.dataset;
    setFlag('skips', day, id, true); save(); render();
    toast('تم تخطي هذا الموعد', () => { setFlag('skips', day, id, false); save(); render(); });
  },
  'focus-on': el => { const t = timer(); if (!t.running) { setMode('work'); timer().actId = el.dataset.id; toggleTimer(); } go('focus'); },
  mode: el => setMode(el.dataset.v),
  'timer-toggle': toggleTimer,
  'timer-reset': () => setMode(timer().mode),
  'timer-skip': () => finishTimer(true),
  step: el => {
    const k = el.dataset.v, d = Number(el.dataset.d), s = state.settings;
    if (k === 'goal') s.goal = Math.min(720, Math.max(15, s.goal + d * 15));
    else s.focus[k] = Math.min(90, Math.max(1, s.focus[k] + d * (k === 'work' ? 5 : 1)));
    save(); render();
  },
  'habit-inc': el => {
    const h = state.habits.find(x => x.id === el.dataset.id); if (!h) return;
    const dk = dateKey(), n = habitCount(h, dk);
    if (n >= h.target) return toast('أكملت هذه العادة اليوم ✓');
    (state.habitLog[dk] ||= {})[h.id] = n + 1;
    buzz(n + 1 >= h.target ? [20, 50, 30] : 12); save(); render();
  },
  'habit-dec': el => { const dk = dateKey(), log = state.habitLog[dk]; if (log?.[el.dataset.id]) log[el.dataset.id]--; save(); render(); },
  'habit-edit': el => habitSheet(state.habits.find(h => h.id === el.dataset.id)),
  'habit-del': el => {
    const i = state.habits.findIndex(h => h.id === el.dataset.id), [item] = state.habits.splice(i, 1);
    save(); Sheet.close(); render();
    toast(`حُذفت «${item.name}»`, () => { state.habits.splice(i, 0, item); save(); render(); });
  },
  range: el => { state.ui.range = Number(el.dataset.v); save(); render(); enter(); },
  bar: el => { $$('.bar', el.parentElement).forEach(b => b.classList.toggle('on', b === el)); $('.tipbox', el.closest('.card')).textContent = el.dataset.tip; },
  csv: () => {
    const rows = [['التاريخ', 'المنجز', 'الكلي', 'النسبة', 'دقائق التركيز']].concat(collect(90).filter(d => d.k >= state.firstUse).map(d => [d.k, d.done, d.total, d.pct + '%', d.focus]));
    download('gemini-report.csv', '\ufeff' + rows.map(r => r.join(',')).join('\n'), 'text/csv');
  },

  /* settings */
  toggle: el => { state.settings[el.dataset.id] = !state.settings[el.dataset.id]; if (el.dataset.id === 'vibrate') buzz(40); save(); render(); },
  accent: el => { state.settings.accent = el.dataset.v; save(); render(); },
  'auth-open': () => Auth.openOverlay('login'),
  'auth-sync': () => Auth.pushState(false),
  'auth-logout': () => Auth.signOut(),
  'sb-setup': () => Auth.setupSheet(),
  'sb-save': () => {
    const r = Auth.saveConfig(val('sbUrl'), val('sbKey'));
    if (r.error) return toast(r.error);
    Sheet.close(); render(); toast('تم حفظ إعدادات Supabase');
  },
  'sb-clear': () => { Auth.saveConfig('', ''); Sheet.close(); render(); toast('تم مسح الإعدادات'); },
  account: accountSheet, tones: tonesSheet, workdays: workdaysSheet, cats: catsSheet, templates: templatesSheet, about: aboutSheet,
  ics: exportIcs, notif: askNotify,
  backup: () => download(`gemini-backup-${dateKey()}.json`, JSON.stringify(state), 'application/json'),
  restore: () => $('#restoreFile').click(),
  wipe: () => {
    if (!confirm('سيتم مسح كل بياناتك. هل أنت متأكد؟')) return;
    localStorage.removeItem(KEY); localStorage.removeItem(OLD_KEY);
    state = freshState(); save(); render(); toast('بدأنا من جديد');
  },

  /* sheet forms */
  close: () => Sheet.close(),
  pill: el => el.classList.toggle('on'),
  'cat-pick': el => $$('.cat', el.parentElement).forEach(b => b.classList.toggle('on', b === el)),
  'icon-pick': el => $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el)),
  'color-pick': el => $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el)),
  rep: el => {
    $$('button', el.parentElement).forEach(b => b.classList.toggle('on', b === el));
    $('#repWeek').hidden = el.dataset.v !== 'week'; $('#repOnce').hidden = el.dataset.v !== 'once';
  },
  'days-set': el => $$('#sheetBody .pill').forEach(p => p.classList.toggle('on', el.dataset.v === 'all' || state.settings.workDays.includes(Number(p.dataset.v)))),
  'sub-add': () => { $('#subList').insertAdjacentHTML('beforeend', subRow()); $('#subList .sub-edit:last-child input').focus(); },
  'sub-del': el => el.closest('.sub-edit').remove(),
  'preview-tone': () => playOnce(val('fTone')),
  'play-tone': el => playOnce(el.dataset.v),
  tone: el => {
    state.settings.defaultTone = el.dataset.v;
    if ($('#toneAll').checked) state.activities.forEach(a => { a.tone = el.dataset.v; });
    save(); Sheet.close(); render(); toast('تم اختيار النغمة');
  },
  dup: el => {
    const a = find(el.dataset.id);
    const copy = { ...clone(a), id: uid(), title: a.title + ' (نسخة)', alarm: false, since: dateKey(), subtasks: a.subtasks.map(t => ({ id: uid(), t: t.t })) };
    state.activities.push(copy); save(); render(); activitySheet(copy);
  },
  skip: el => { const id = el.dataset.id; setFlag('skips', view.day, id, !getFlag('skips', view.day, id)); save(); Sheet.close(); render(); },
  delete: el => { Sheet.close(); removeActivity(el.dataset.id); },
  avatar: el => { state.profile.avatar = el.dataset.v; $$('.avatars button').forEach(b => b.classList.toggle('on', b === el)); save(); render(); },
  'save-account': () => { state.profile.name = val('accName') || state.profile.name; state.profile.bio = val('accBio'); save(); Sheet.close(); render(); },
  'save-workdays': () => { state.settings.workDays = pickedDays(); save(); Sheet.close(); render(); },
  'cat-add': () => { state.categories.push({ id: uid(), name: 'تصنيف جديد', color: COLORS[state.categories.length % COLORS.length], icon: 'bookmark', kind: 'other' }); save(); catsSheet(); },
  'cat-del': el => {
    if (state.categories.length < 2) return toast('يجب أن يبقى تصنيف واحد');
    if (state.activities.some(a => a.cat === el.dataset.id)) return toast('هذا التصنيف مستخدم في أنشطة');
    state.categories = state.categories.filter(c => c.id !== el.dataset.id); save(); catsSheet();
  },
  tpl: el => {
    const backup = clone({ activities: state.activities, categories: state.categories });
    for (const c of DEFAULT_CATS) if (!state.categories.some(x => x.id === c.id)) state.categories.push({ ...c });
    const items = TEMPLATES[el.dataset.v].items();
    items.forEach(markPassed);
    state.activities = el.dataset.mode === 'replace' ? items : state.activities.concat(items);
    save(); Sheet.close(); render();
    toast('تم تطبيق القالب', () => { Object.assign(state, backup); save(); render(); });
  },
  'copy-day': el => copyDaySheet(Number(el.dataset.v)),
  'do-copy': el => {
    const from = Number(el.dataset.v), to = pickedDays();
    if (!to.length) return toast('اختر يوماً');
    let n = 0;
    state.activities.forEach(a => { if (a.repeat.includes(from)) { a.repeat = [...new Set([...a.repeat, ...to])].sort(); n++; } });
    save(); Sheet.close(); render(); toast(`نُسخت ${num(n)} أنشطة`);
  },

  /* ringing */
  stop: () => endRing('stopped'),
  snooze: () => endRing('snoozed'),
  answer: el => {
    if (el.dataset.v === '1') endRing('stopped');
    else { buzz(120); el.classList.add('wrong'); el.disabled = true; }
  },
  'sound-on': el => { Sound.unlock(); if (ringing) Sound.play(ringing.a.tone, { loop: true, volume: state.settings.volume }); el.hidden = true; }
};

document.addEventListener('click', e => {
  if (Date.now() < suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
  const el = e.target.closest('[data-a]');
  if (el && A[el.dataset.a]) A[el.dataset.a](el, e);
}, true);
document.addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'actForm') saveActivity(e.target);
  if (e.target.id === 'habitForm') saveHabit(e.target);
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { view.query = t.value; render(); }
  else if (t.id === 'note') { if (t.value.trim()) state.notes[view.day] = t.value; else delete state.notes[view.day]; save(); }
  else if (t.id === 'fStart' || t.id === 'fEnd') timeHint();
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.set) {
    const k = t.dataset.set;
    state.settings[k] = ['volume', 'fontScale', 'snooze', 'preRemind'].includes(k) ? Number(t.value) : t.value;
    save(); t.blur(); render();
    if (k === 'volume') playOnce(state.settings.defaultTone);
  } else if (t.id === 'timerAct') { timer().actId = t.value; save(); }
  else if (t.dataset.cat) {
    const c = state.categories.find(x => x.id === t.closest('[data-cid]').dataset.cid);
    c[t.dataset.cat] = t.value.trim() || c[t.dataset.cat]; save();
  } else if (t.id === 'avatarFile' && t.files[0]) readAvatar(t.files[0]);
  else if (t.id === 'toneFile' && t.files[0]) {
    const f = t.files[0];
    if (f.size > 8 * 1024 * 1024) return toast('الملف كبير، اختر أقل من 8 ميغا');
    try { await Files.set('tone', f); state.settings.defaultTone = 'custom'; save(); render(); tonesSheet(); toast('تم حفظ نغمتك'); }
    catch (err) { toast('تعذّر حفظ الملف'); }
  } else if (t.id === 'restoreFile' && t.files[0]) {
    try {
      const data = JSON.parse(await t.files[0].text());
      if (!Array.isArray(data.activities)) throw new Error('invalid');
      const backup = state;
      state = normalize(data); save(); render();
      toast('تمت الاستعادة', () => { state = backup; save(); render(); });
    } catch (err) { toast('الملف غير صالح'); }
    t.value = '';
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') Sheet.close();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.set-row[data-a]')) { e.preventDefault(); e.target.click(); }
});

/* ---------- swipe: right = done, left = delete (touch and mouse) ---------- */
(() => {
  let s = null;
  const reset = () => {
    if (!s) return;
    s.card.style.transform = ''; s.card.classList.remove('dragging');
    delete s.wrap.dataset.dir; delete s.wrap.dataset.armed;
    s = null;
  };
  document.addEventListener('pointerdown', e => {
    const wrap = e.target.closest('[data-swipe]');
    if (!wrap || e.button || e.target.closest('button')) return;
    s = { wrap, card: $('.act', wrap), x: e.clientX, y: e.clientY, dx: 0, axis: null };
  });
  document.addEventListener('pointermove', e => {
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.axis) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      s.axis = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y';
      if (s.axis === 'y') return reset();
      s.card.classList.add('dragging');
    }
    s.dx = dx;
    const eased = Math.sign(dx) * Math.min(Math.abs(dx), 90 + Math.max(0, Math.abs(dx) - 90) * .2);
    s.card.style.transform = `translateX(${eased}px)`;
    s.wrap.dataset.dir = dx > 0 ? 'done' : 'del';
    s.wrap.dataset.armed = Math.abs(dx) > 90;
  });
  document.addEventListener('pointerup', () => {
    if (!s) return;
    const { dx, axis, wrap } = s;
    reset();
    if (axis !== 'x') return;
    suppressClick = Date.now() + 250;
    const a = find(wrap.dataset.swipe);
    if (!a || Math.abs(dx) <= 90) return;
    if (dx > 0) toggleDone(a, view.day); else removeActivity(a.id);
  });
  document.addEventListener('pointercancel', reset);
})();

/* ---------- heartbeat ---------- */
function tick() {
  const now = new Date(), today = dateKey(now);
  if (today !== lastToday) { if (view.day === lastToday) view.day = today; lastToday = today; prune(); save(); }
  checkAlarms(now);
  if (ringing && Date.now() - ringing.since > 180000) endRing('missed');
  if (state.timer?.running) {
    const info = timerInfo();
    if (info.left <= 0) finishTimer(false);
    else if (state.ui.tab === 'focus') {
      $('#clock').textContent = clockText(info.left);
      const fg = $('#s-focus .ring.big .ring-fg');
      if (fg) { fg.style.opacity = 1; fg.style.strokeDashoffset = (Number(fg.getAttribute('stroke-dasharray')) * (1 - info.pct / 100)).toFixed(1); }
    }
    document.title = `${clockText(info.left)} · تركيز`;
  } else document.title = 'Gemini — منظّم الوقت';
  $$('[data-countdown]').forEach(el => { el.textContent = countdown(Number(el.dataset.countdown)); });
  const minute = `${today} ${now.getHours()}:${now.getMinutes()}`;
  if (minute !== lastMinute) { lastMinute = minute; if (!Sheet.isOpen && !$('.act.dragging')) render(); }
}

addEventListener('pointerdown', () => Sound.unlock(), { once: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); keepAwake(!!ringing || !!state.timer?.running); } });
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { state = normalize(JSON.parse(e.newValue)); render(); } });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);

prune();
render(); enter();
lastMinute = `${dateKey()} ${new Date().getHours()}:${new Date().getMinutes()}`;
tick();
setInterval(tick, 1000);
if (window.Auth) Auth.init();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('./sw.js').catch(() => {});
