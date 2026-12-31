// Screen templates. Pure functions of state -> HTML (patched in by morph)
'use strict';
const view = { day: dateKey(), query: '', expanded: new Set() };

const ring = (pct, size, stroke, inner, cls = '') => {
  const r = (100 - stroke) / 2, c = 2 * Math.PI * r;
  return `<div class="ring ${cls}" style="width:${size}px;height:${size}px"><svg viewBox="0 0 100 100"><circle class="ring-bg" cx="50" cy="50" r="${r}" stroke-width="${stroke}"/><circle class="ring-fg" cx="50" cy="50" r="${r}" stroke-width="${stroke}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - Math.min(100, pct) / 100)).toFixed(1)}" style="opacity:${pct > 0 ? 1 : 0}"/></svg><div class="ring-in">${inner}</div></div>`;
};
const avatarHtml = (cls = '') => {
  const v = state.profile.avatar;
  if (v.startsWith('grad:') && /^grad:#[0-9a-fA-F]{6}$/.test(v)) return `<span class="avatar ${cls}" style="background:${v.slice(5)}">${esc((state.profile.name || '?').trim().charAt(0))}</span>`;
  const src = (window.ASSETS && window.ASSETS[v]) || (/^(avatars\/av[1-6]\.jpg|data:image\/)/.test(v) ? v : 'icons/icon-192.png');
  return `<img class="avatar ${cls}" src="${esc(src)}" alt="الصورة الشخصية">`;
};
const header = (title, sub, extra = '') => `<header class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="head-actions">${extra}<button class="icon-btn" data-a="tab" data-v="settings" aria-label="الإعدادات">${ic('settings')}</button></div></header>`;
const sw = (checked, action, id, label) => `<button type="button" role="switch" aria-checked="${checked}" aria-label="${esc(label)}" class="switch ${checked ? 'on' : ''}" data-a="${action}" data-id="${esc(id || '')}"><i></i></button>`;
const daysText = a => !a.repeat.length ? `مرة واحدة: ${fmtDate(fromKey(a.date || dateKey()), { day: 'numeric', month: 'short' })}` : a.repeat.length === 7 ? 'كل يوم' : ORDER.filter(d => a.repeat.includes(d)).map(d => DAYS[d].replace('ال', '')).join('، ');
const toneName = id => (id === 'custom' ? 'نغمتي الخاصة' : (TONES[id] || TONES.sunrise).name);
const cd = ts => `<span data-countdown="${ts}">${countdown(ts)}</span>`;
function countdown(ts) {
  const s = Math.max(0, Math.round((ts - Date.now()) / 1000));
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  if (d) return num(`${d} يوم ${h} س`);
  return num(h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`);
}

/* ---------- home ---------- */
function hero() {
  const now = new Date(), p = dayProgress(now), cur = currentActivity(now), next = nextAlarm(now);
  let main;
  if (cur) {
    const c = catOf(cur.a), total = durMin(cur.a) * 60000, gone = total - (cur.end - now);
    main = `<div class="hero-kicker"><i class="live"></i>جارٍ الآن</div><div class="hero-title">${esc(cur.a.title)}</div>
      <div class="hero-sub">${esc(c.name)} · يتبقى ${cd(cur.end.getTime())}</div>
      <div class="hero-bar"><i style="width:${Math.max(2, Math.min(100, gone / total * 100)).toFixed(1)}%"></i></div>
      <div class="hero-actions"><button data-a="focus-on" data-id="${esc(cur.a.id)}">${ic('play', 14)} ابدأ التركيز</button><button data-a="done" data-id="${esc(cur.a.id)}" data-day="${dateKey(cur.day)}">${ic('check', 14)} أنجزته</button></div>`;
  } else {
    const upcoming = actsOn(now).find(a => status(a, now, now) === 'upcoming');
    main = upcoming
      ? `<div class="hero-kicker">التالي</div><div class="hero-title">${esc(upcoming.title)}</div><div class="hero-sub">${fmtTime(upcoming.start)} · بعد ${cd(atTime(now, upcoming.start).getTime())}</div>`
      : `<div class="hero-kicker">يومك</div><div class="hero-title">${p.total && p.done === p.total ? 'أنجزت كل شيء 🎉' : 'لا شيء متبقٍ اليوم'}</div><div class="hero-sub">${next ? `المنبه القادم ${next.offset === 1 ? 'غداً ' : next.offset ? DAYS[next.day.getDay()] + ' ' : ''}${fmtTime(next.a.start)}` : 'لا توجد منبهات قادمة'}</div>`;
  }
  const s = streaks();
  return `<section class="hero" data-key="hero"><div class="hero-main">${main}</div><div class="hero-side">${ring(p.pct, 84, 9, `<b>${num(p.pct)}%</b><small>${num(p.done)} من ${num(p.total)}</small>`)}<span class="streak">${ic('flame', 13)} ${num(s.cur)} يوم</span></div></section>`;
}
function activityCard(a, day, i) {
  const dk = dateKey(day), st = status(a, day), c = catOf(a);
  const subs = a.subtasks, doneSubs = subs.filter(t => getFlag('subDone', dk, t.id)).length;
  const open = view.expanded.has(a.id);
  return `<article class="tl-item st-${st}" data-key="${a.id}" data-flip="${a.id}" style="--i:${i};--c:${c.color}">
    <span class="tl-dot"></span>
    <div class="swipe" data-swipe="${a.id}"><div class="swipe-bg"><span class="sb-done">${ic('check')} تم</span><span class="sb-del">حذف ${ic('trash-2')}</span></div>
    <div class="act" data-a="edit" data-id="${a.id}">
      <div class="act-icon">${ic(c.icon, 18)}</div>
      <div class="act-body">
        <div class="act-time">${fmtTime(a.start)} – ${fmtTime(a.end)}${isOvernight(a) ? ' · لليوم التالي' : ''}</div>
        <div class="act-title">${esc(a.title)}</div>
        ${a.desc ? `<div class="act-desc">${esc(a.desc)}</div>` : ''}
        <div class="chips"><span class="chip">${fmtDur(durMin(a))}</span>
          ${a.priority === 'high' ? '<span class="chip warn">مهم</span>' : ''}
          ${st === 'active' ? '<span class="chip now">الآن</span>' : ''}${st === 'missed' ? '<span class="chip warn">فاتك</span>' : ''}${st === 'skipped' ? '<span class="chip">متخطّى</span>' : ''}
          ${subs.length ? `<button type="button" class="chip btn" data-a="expand" data-id="${a.id}">${ic('list-checks', 12)} ${num(doneSubs)}/${num(subs.length)}</button>` : ''}
        </div>
        ${open && subs.length ? `<div class="subs">${subs.map(t => `<button type="button" class="sub ${getFlag('subDone', dk, t.id) ? 'on' : ''}" data-a="sub" data-id="${t.id}" data-day="${dk}"><i>${ic('check', 11)}</i><span>${esc(t.t)}</span></button>`).join('')}</div>` : ''}
      </div>
      <div class="act-side">
        <button type="button" class="check ${st === 'done' ? 'on' : ''}" data-a="done" data-id="${a.id}" data-day="${dk}" aria-label="تحديد كمنجز" aria-pressed="${st === 'done'}"><svg viewBox="0 0 24 24"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
        <button type="button" class="bell ${a.alarm ? 'on' : ''}" data-a="alarm" data-id="${a.id}" aria-label="المنبه" aria-pressed="${a.alarm}">${ic(a.alarm ? 'bell-ring' : 'bell-off', 15)}</button>
      </div>
    </div></div></article>`;
}
function timeline(day) {
  const q = view.query.trim().toLowerCase();
  const list = actsOn(day).filter(a => !q || (a.title + ' ' + a.desc + ' ' + catOf(a).name).toLowerCase().includes(q));
  if (!list.length) return `<div class="empty" data-key="empty">${ic(q ? 'search' : 'calendar-plus', 40)}<b>${q ? 'لا توجد نتائج' : 'يومك فارغ'}</b><p>${q ? 'جرّب كلمة أخرى' : 'أضف نشاطاً أو ابدأ من قالب جاهز'}</p>${q ? '' : '<div class="row"><button class="btn primary" data-a="new">إضافة نشاط</button><button class="btn" data-a="templates">القوالب</button></div>'}</div>`;
  let out = '', end = null, i = 0;
  for (const a of list) {
    const s = toMin(a.start);
    if (!q && end !== null && s - end >= 45) out += `<button type="button" class="gap" data-key="gap-${end}" data-flip="gap-${end}" data-a="new" data-start="${fromMin(end)}" data-end="${a.start}">${ic('plus', 13)} وقت فارغ ${fmtDur(s - end)}</button>`;
    out += activityCard(a, day, i++);
    end = Math.max(end ?? 0, isOvernight(a) ? 1440 : toMin(a.end));
  }
  return out;
}
function weekView() {
  return ORDER.map((d, i) => {
    let day = new Date(); while (day.getDay() !== d) day = addDays(day, 1);
    const list = actsOn(day), total = list.reduce((s, a) => s + (counted(a) ? durMin(a) : 0), 0);
    return `<div class="card week-day ${dateKey(day) === dateKey() ? 'today' : ''}" data-key="w${d}" style="--i:${i}" data-flip="w${d}">
      <div class="card-head"><b>${DAYS[d]}</b><span>${state.settings.workDays.includes(d) ? 'دوام' : 'عطلة'} · ${fmtDur(total)}</span><button class="mini" data-a="copy-day" data-v="${d}" aria-label="نسخ اليوم">${ic('copy', 14)}</button></div>
      ${list.length ? list.map(a => `<button class="week-row" data-a="edit" data-id="${a.id}" style="--c:${catOf(a).color}"><i></i><b>${esc(a.title)}</b><span>${fmtTime(a.start)}</span></button>`).join('') : '<p class="muted">لا توجد أنشطة</p>'}</div>`;
  }).join('');
}
function habitMini() {
  const dk = dateKey(), list = state.habits.filter(h => h.days.includes(new Date().getDay()));
  if (!list.length) return '';
  return `<div class="card" data-key="hmini"><div class="card-head"><b>عادات اليوم</b><button class="link" data-a="tab" data-v="habits">الكل</button></div><div class="habit-strip">${list.map(h => {
    const n = habitCount(h, dk);
    return `<button class="habit-bubble ${n >= h.target ? 'full' : ''}" data-key="hb${h.id}" data-a="habit-inc" data-id="${h.id}" style="--c:${h.color}">${ring(n / h.target * 100, 50, 10, ic(h.icon, 18))}<small>${esc(h.name)}</small></button>`;
  }).join('')}</div></div>`;
}
function homeView() {
  const now = new Date(), today = dateKey(), day = fromKey(view.day), week = state.ui.view === 'week';
  const hour = now.getHours();
  const hello = hour < 12 ? 'صباح الخير' : hour < 17 ? 'نهارك سعيد' : 'مساء الخير';
  const strip = Array.from({ length: 15 }, (_, i) => {
    const d = addDays(now, i - 1), k = dateKey(d);
    return `<button class="day ${k === view.day ? 'on' : ''} ${k === today ? 'today' : ''}" data-key="d${k}" data-a="day" data-v="${k}"><small>${k === today ? 'اليوم' : DAYS[d.getDay()].replace('ال', '')}</small><b>${num(d.getDate())}</b></button>`;
  }).join('');
  return `<header class="page-head" data-key="head"><button class="who" data-a="account">${avatarHtml()}<span><p>${fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' })}</p><h1>${hello}، ${esc((state.profile.name || '').split(' ')[0])}</h1></span></button><div class="head-actions"><button class="icon-btn" data-a="tab" data-v="settings" aria-label="الإعدادات">${ic('settings')}</button></div></header>
  <div class="home-grid" data-key="grid"><div class="home-main">
    ${hero()}
    <div class="seg" data-key="seg"><button class="${week ? '' : 'on'}" data-a="view" data-v="day">يومي</button><button class="${week ? 'on' : ''}" data-a="view" data-v="week">أسبوعي</button></div>
    ${week ? `<div class="week" data-key="week">${weekView()}</div>` : `
    <div class="days-strip" data-key="strip">${strip}</div>
    <label class="search" data-key="search">${ic('search', 16)}<input type="search" id="q" placeholder="ابحث عن نشاط..." value="${esc(view.query)}"></label>
    <div class="timeline" data-key="tl-${view.day}">${timeline(day)}</div>
    <div class="card note" data-key="note-${view.day}"><div class="card-head"><b>${ic('sticky-note', 15)} ملاحظة اليوم</b></div><textarea id="note" rows="2" placeholder="اكتب فكرة أو تذكيراً لهذا اليوم...">${esc(state.notes[view.day] || '')}</textarea></div>`}
  </div><aside class="home-aside">${habitMini()}</aside></div>`;
}

/* ---------- alarms ---------- */
function alarmsView() {
  const next = nextAlarm(), on = state.settings.master;
  const list = [...state.activities].sort((a, b) => toMin(a.start) - toMin(b.start));
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  return `${header('المنبهات', `${num(list.filter(a => a.alarm).length)} مفعّلة من ${num(list.length)}`)}
  <section class="hero center" data-key="next">${next ? `<div class="hero-kicker">المنبه القادم ${next.offset === 0 ? '' : next.offset === 1 ? 'غداً' : DAYS[next.day.getDay()]}</div><div class="big-time">${fmtTime(next.a.start)}</div><div class="hero-title">${esc(next.a.title)}</div><div class="hero-sub">بعد ${cd(next.when.getTime())}</div><div class="hero-actions center"><button data-a="skip-next" data-id="${next.a.id}" data-day="${dateKey(next.day)}">${ic('skip-forward', 14)} تخطَّ هذه المرة</button></div>` : `<div class="hero-title">لا يوجد منبه قادم</div><div class="hero-sub">${on ? 'فعّل الجرس على أي نشاط' : 'كل المنبهات متوقفة'}</div>`}</section>
  <div class="card row-card" data-key="master"><b>تفعيل كل المنبهات</b>${sw(on, 'master', '', 'تفعيل كل المنبهات')}</div>
  <div class="card tip" data-key="tip">${ic('info', 18)}<div><b>حتى يرن والتطبيق مغلق</b><p>المتصفح يرن فقط والصفحة مفتوحة. أضف جدولك إلى تقويم الهاتف ليذكّرك دائماً.</p><div class="row"><button class="btn primary" data-a="ics">${ic('calendar-plus', 14)} إضافة للتقويم</button>${perm === 'default' ? `<button class="btn" data-a="notif">${ic('bell', 14)} تفعيل الإشعارات</button>` : ''}</div></div></div>
  <div class="grid2" data-key="list">${list.map((a, i) => `<div class="card alarm-row ${a.alarm && on ? '' : 'off'}" data-key="${a.id}" data-flip="al${a.id}" style="--i:${i};--c:${catOf(a).color}">
    <button class="alarm-info" data-a="edit" data-id="${a.id}"><strong>${fmtTime(a.start)}</strong><b><i></i>${esc(a.title)}</b><small>${esc(daysText(a))} · ${esc(toneName(a.tone))}</small></button>
    <button class="icon-btn" data-a="test-ring" data-id="${a.id}" aria-label="تجربة">${ic('play', 14)}</button>
    ${sw(a.alarm && on, 'alarm', a.id, 'منبه ' + a.title)}</div>`).join('')}</div>
  <button class="btn primary wide" data-key="add" data-a="new">${ic('plus', 16)} منبه جديد</button>`;
}

/* ---------- focus ---------- */
const MODES = { work: 'تركيز', short: 'استراحة قصيرة', long: 'استراحة طويلة' };
function timerInfo() {
  const t = state.timer || { mode: 'work', running: false, round: 0, actId: '' };
  const total = state.settings.focus[t.mode] * 60000;
  const full = t.total || total;
  const left = t.running ? Math.max(0, t.endAt - Date.now()) : (t.remaining ?? total);
  return { ...t, total: full, left, pct: (1 - left / full) * 100 };
}
const clockText = ms => { const s = Math.ceil(ms / 1000); return num(`${pad(Math.floor(s / 60))}:${pad(s % 60)}`); };
function focusView() {
  const t = timerInfo(), f = state.settings.focus, mins = focusMinOn(dateKey()), goal = state.settings.goal;
  const step = (key, label, val) => `<div class="stepper"><small>${label}</small><div><button data-a="step" data-v="${key}" data-d="-1" aria-label="إنقاص">−</button><b>${num(val)}</b><button data-a="step" data-v="${key}" data-d="1" aria-label="زيادة">+</button></div></div>`;
  return `${header('مؤقت التركيز', 'بومودورو: ركّز ثم استرح')}
  <div class="seg" data-key="modes">${Object.entries(MODES).map(([k, v]) => `<button class="${t.mode === k ? 'on' : ''}" data-a="mode" data-v="${k}">${v}</button>`).join('')}</div>
  <div class="timer" data-key="timer">${ring(t.pct, 236, 5, `<b id="clock">${clockText(t.left)}</b><small>${MODES[t.mode]}</small>`, 'big ' + (t.mode === 'work' ? '' : 'rest'))}
    <div class="dots">${Array.from({ length: f.rounds }, (_, i) => `<i class="${i < (t.round % f.rounds) ? 'on' : ''}"></i>`).join('')}</div>
    <div class="timer-controls"><button class="icon-btn lg" data-a="timer-reset" aria-label="إعادة">${ic('rotate-ccw')}</button><button class="play-btn" data-a="timer-toggle" aria-label="${t.running ? 'إيقاف مؤقت' : 'بدء'}">${ic(t.running ? 'pause' : 'play', 30)}</button><button class="icon-btn lg" data-a="timer-skip" aria-label="تخطي">${ic('skip-forward')}</button></div></div>
  <div class="card" data-key="link"><label class="field"><span>على ماذا تعمل؟</span><select id="timerAct"><option value="">بدون ربط</option>${actsOn(new Date()).filter(counted).map(a => `<option value="${a.id}" ${t.actId === a.id ? 'selected' : ''}>${esc(a.title)}</option>`).join('')}</select></label></div>
  <div class="card" data-key="goal"><div class="card-head"><b>${ic('target', 15)} هدف التركيز اليومي</b><span>${fmtDur(mins)} من ${fmtDur(goal)}</span></div><div class="meter"><i style="width:${Math.min(100, mins / goal * 100)}%"></i></div></div>
  <div class="card steppers" data-key="steps">${step('work', 'تركيز', f.work)}${step('short', 'قصيرة', f.short)}${step('long', 'طويلة', f.long)}${step('goal', 'الهدف', goal)}</div>`;
}

/* ---------- habits ---------- */
function habitsView() {
  const dk = dateKey();
  const done = state.habits.filter(h => h.days.includes(new Date().getDay()) && habitCount(h, dk) >= h.target).length;
  const total = state.habits.filter(h => h.days.includes(new Date().getDay())).length;
  return `${header('العادات', total ? `أكملت ${num(done)} من ${num(total)} اليوم` : 'ابنِ عاداتك خطوة خطوة')}
  <div class="grid2" data-key="habits">${state.habits.map((h, i) => {
    const n = habitCount(h, dk);
    return `<div class="card habit ${n >= h.target ? 'full' : ''}" data-key="${h.id}" data-flip="h${h.id}" style="--i:${i};--c:${h.color}">
      <div class="habit-top"><button class="habit-main" data-a="habit-edit" data-id="${h.id}"><span class="act-icon">${ic(h.icon)}</span><span><b>${esc(h.name)}</b><small>${ic('flame', 12)} ${num(habitStreak(h))} يوم متتالٍ</small></span></button>
      ${n ? `<button class="mini" data-a="habit-dec" data-id="${h.id}" aria-label="إنقاص">−</button>` : ''}
      <button class="habit-add" data-a="habit-inc" data-id="${h.id}" aria-label="تسجيل">${ring(n / h.target * 100, 52, 9, n >= h.target ? ic('check', 20) : `<b>${num(n)}/${num(h.target)}</b>`)}</button></div>
      <div class="week-dots">${Array.from({ length: 7 }, (_, j) => { const d = addDays(new Date(), j - 6), v = habitCount(h, dateKey(d)) / h.target; return `<span><i style="--f:${Math.min(1, v)}" class="${h.days.includes(d.getDay()) ? '' : 'na'}"></i><small>${DAYS[d.getDay()].replace('ال', '').charAt(0)}</small></span>`; }).join('')}</div></div>`;
  }).join('')}</div>
  <button class="btn primary wide" data-key="add" data-a="habit-edit" data-id="">${ic('plus', 16)} عادة جديدة</button>`;
}

/* ---------- statistics ---------- */
function collect(range) {
  const days = [];
  for (let i = range - 1; i >= 0; i--) {
    const d = addDays(new Date(), -i), k = dateKey(d);
    days.push({ d, k, ...dayProgress(d, state.activities.filter(a => existed(a, d))), focus: focusMinOn(k) });
  }
  return days;
}
function heatmap() {
  const today = new Date(), start = addDays(today, -((today.getDay() + 1) % 7) - 7 * 15);
  let cells = '';
  for (let d = start; dateKey(d) <= dateKey(today); d = addDays(d, 1)) {
    const p = dayProgress(d, state.activities.filter(a => existed(a, d)));
    const lvl = !p.done ? 0 : p.pct < 34 ? 1 : p.pct < 67 ? 2 : p.pct < 100 ? 3 : 4;
    cells += `<i class="l${lvl}" title="${dateKey(d)}: ${p.pct}%"></i>`;
  }
  return `<div class="heat">${cells}</div>`;
}
function statsView() {
  const range = state.ui.range, days = collect(range);
  const active = days.filter(d => d.total && d.k >= state.firstUse);
  const avg = active.length ? Math.round(active.reduce((s, d) => s + d.pct, 0) / active.length) : 0;
  const focus = days.reduce((s, d) => s + d.focus, 0), s = streaks();
  const keys = new Set(days.map(d => d.k));
  const rings = state.alarmLog.filter(l => keys.has(l.d));
  const resp = rings.length ? `${num(Math.round(rings.filter(l => l.action === 'stopped').length / rings.length * 100))}%` : '—';
  let top = null;
  for (const a of state.activities.filter(counted)) {
    const n = days.filter(d => existed(a, d.d) && isDone(a, d.k)).length;
    if (n && (!top || n > top.n)) top = { a, n };
  }
  // planned time per category over the next 7 days
  const byCat = new Map();
  for (let i = 0; i < 7; i++) for (const a of actsOn(addDays(new Date(), i))) byCat.set(catOf(a), (byCat.get(catOf(a)) || 0) + durMin(a));
  const totalPlan = [...byCat.values()].reduce((x, y) => x + y, 0) || 1;
  let acc = 0;
  const donut = [...byCat].sort((a, b) => b[1] - a[1]);
  const gradient = donut.map(([c, v]) => { const from = acc; acc += v / totalPlan * 100; return `${c.color} ${from}% ${acc}%`; }).join(',');
  const maxF = Math.max(30, ...days.map(d => d.focus));
  const chart = (val, max, label) => `<div class="bars r${range}">${days.map((d, i) => `<button class="bar" data-key="b${d.k}" data-a="bar" data-tip="${esc(fmtDate(d.d, { weekday: 'long', day: 'numeric', month: 'short' }) + ': ' + label(d))}" aria-label="${esc(label(d))}"><span><i style="height:${Math.max(val(d) / max * 100, val(d) ? 4 : 0)}%;--i:${i}"></i></span><small>${range === 7 ? DAYS[d.d.getDay()].replace('ال', '') : (i % 5 === 4 ? num(d.d.getDate()) : '')}</small></button>`).join('')}</div>`;
  const badges = [
    ['sprout', 'البداية', 'أول نشاط منجز', Object.keys(state.done).length > 0],
    ['flame', 'ثلاثة متتالية', '3 أيام كاملة متتالية', s.best >= 3],
    ['trophy', 'أسبوع ذهبي', '7 أيام كاملة متتالية', s.best >= 7],
    ['brain', 'عقل مركّز', '5 ساعات تركيز', state.focusLog.reduce((x, f) => x + f.min, 0) >= 300],
    ['star', 'صاحب عادة', 'عادة 7 أيام متتالية', state.habits.some(h => habitStreak(h) >= 7)],
    ['award', 'مثابر', '30 يوم فيها إنجاز', Object.keys(state.done).length >= 30]
  ];
  const kpi = (icon, label, value) => `<div class="card kpi"><span>${ic(icon, 16)}</span><small>${label}</small><b>${value}</b></div>`;
  return `${header('الإحصائيات', 'محسوبة من سجلك الفعلي')}
  <div class="seg" data-key="range"><button class="${range === 7 ? 'on' : ''}" data-a="range" data-v="7">7 أيام</button><button class="${range === 30 ? 'on' : ''}" data-a="range" data-v="30">30 يوماً</button></div>
  <section class="hero" data-key="avg"><div class="hero-main"><div class="hero-kicker">معدل الالتزام</div><div class="big-time">${num(avg)}%</div><div class="hero-sub">${avg >= 80 ? 'أداء ممتاز، استمر' : avg >= 50 ? 'جيد، تقدر ترفعه أكثر' : 'ابدأ بنشاط واحد اليوم'}</div></div><div class="hero-side">${ring(avg, 92, 10, ic('target', 26))}</div></section>
  <div class="kpis" data-key="kpis">${kpi('flame', 'السلسلة الحالية', num(s.cur) + ' يوم')}${kpi('trophy', 'أفضل سلسلة', num(s.best) + ' يوم')}${kpi('timer', 'وقت التركيز', fmtDur(focus))}${kpi('bell-ring', 'الاستجابة للمنبه', resp)}</div>
  <div class="grid2" data-key="charts">
    <div class="card" data-key="c1"><div class="card-head"><b>نسبة الإنجاز</b><span class="tipbox">اضغط على عمود</span></div>${chart(d => d.pct, 100, d => `${num(d.done)}/${num(d.total)} (${num(d.pct)}%)`)}</div>
    <div class="card" data-key="c2"><div class="card-head"><b>دقائق التركيز</b><span class="tipbox">اضغط على عمود</span></div>${chart(d => d.focus, maxF, d => fmtDur(d.focus))}</div>
    <div class="card" data-key="c3"><div class="card-head"><b>خريطة الالتزام</b><span>16 أسبوعاً</span></div>${heatmap()}</div>
    <div class="card" data-key="c4"><div class="card-head"><b>توزيع وقتك المخطط</b><span>أسبوع</span></div><div class="donut-wrap"><div class="donut" style="background:conic-gradient(${gradient || 'var(--muted) 0 100%'})"></div><ul>${donut.map(([c, v]) => `<li style="--c:${c.color}"><i></i>${esc(c.name)}<b>${num(Math.round(v / totalPlan * 100))}%</b></li>`).join('')}</ul></div></div>
  </div>
  <div class="card row-card" data-key="top"><div><small class="muted">أكثر نشاط ملتزم به</small><b>${top ? esc(top.a.title) : '—'}</b></div><span class="chip">${top ? num(top.n) + ' مرة' : 'لا سجل بعد'}</span></div>
  <div class="card" data-key="badges"><div class="card-head"><b>${ic('award', 15)} الأوسمة</b><span>${num(badges.filter(b => b[3]).length)}/${num(badges.length)}</span></div><div class="badges">${badges.map(([i, n, d, got]) => `<div class="badge ${got ? 'got' : ''}"><span>${ic(i, 22)}</span><b>${n}</b><small>${d}</small></div>`).join('')}</div></div>
  <button class="btn wide" data-key="csv" data-a="csv">${ic('download', 15)} تصدير التقرير (CSV)</button>`;
}

/* ---------- settings ---------- */
function settingsView() {
  const s = state.settings;
  const row = (icon, name, desc, action, control = '') => `<div class="set-row" ${control ? '' : `role="button" tabindex="0" data-a="${action}"`}><span class="set-icon">${ic(icon, 16)}</span><span class="set-text"><b>${name}</b><small>${desc}</small></span>${control || ic('chevron-left', 15)}</div>`;
  const pick = (key, options) => `<select data-set="${key}">${options.map(([v, l]) => `<option value="${v}" ${String(s[key]) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const tog = (key, label) => sw(!!s[key], 'toggle', key, label);
  const group = (title, body) => `<div class="card set-group" data-key="${title}"><h3>${title}</h3>${body}</div>`;
  const au = window.Auth ? Auth.statusSummary() : { signedIn: false, email: 'محلي', label: '', configured: false };
  const cloudGroup = group('الحساب والمزامنة السحابية',
    row('user', au.signedIn ? esc(au.email) : 'تسجيل الدخول / إنشاء حساب', esc(au.label), au.signedIn ? 'auth-sync' : 'auth-open',
      au.signedIn ? `<span class="cloud-pill ok">متصل</span>` : `<span class="cloud-pill">محلي</span>`) +
    (au.signedIn ? row('repeat', 'مزامنة الآن', 'حفظ واسترجاع من Supabase', 'auth-sync') + row('shield-check', 'تسجيل الخروج', 'العودة إلى شاشة الدخول', 'auth-logout') : '') +
    row('settings', 'إعداد رابط Supabase', au.configured ? 'مضبوط وجاهز' : 'أضف Project URL و Anon Key', 'sb-setup'));
  return `<header class="page-head"><div><h1>الإعدادات</h1><p>كل شيء محفوظ على جهازك</p></div></header>
  <button class="card profile" data-key="profile" data-a="account">${avatarHtml('lg')}<span><b>${esc(state.profile.name)}</b><small>${esc(state.profile.bio)}</small></span>${ic('pencil', 16)}</button>
  <div class="grid2" data-key="groups">
  ${cloudGroup}
  ${group('المظهر', row('moon', 'السمة', 'فاتح أو داكن أو حسب الجهاز', '', pick('theme', [['auto', 'تلقائي'], ['light', 'فاتح'], ['dark', 'داكن']])) +
    `<div class="set-row"><span class="set-icon">${ic('palette', 16)}</span><span class="set-text"><b>اللون</b></span><span class="swatches">${Object.entries(ACCENTS).map(([k, v]) => `<button class="${s.accent === k ? 'on' : ''}" style="background:linear-gradient(135deg,${v[0]},${v[1]})" data-a="accent" data-v="${k}" aria-label="${k}"></button>`).join('')}</span></div>` +
    row('type', 'حجم الخط', '', '', pick('fontScale', [[0.9, 'صغير'], [1, 'عادي'], [1.12, 'كبير'], [1.25, 'أكبر']])) +
    row('clock', 'نظام 12 ساعة', 'ص / م', '', tog('hour12', 'نظام 12 ساعة')) +
    row('calculator', 'الأرقام', '', '', pick('digits', [['latn', '123'], ['arab', '١٢٣']])) +
    row('wind', 'تقليل الحركة', 'يوقف الأنيميشن', '', tog('reduceMotion', 'تقليل الحركة')))}
  ${group('المنبه', row('music', 'النغمة الافتراضية', toneName(s.defaultTone), 'tones') +
    row('volume-2', 'مستوى الصوت', 'للمنبه فقط', '', `<input type="range" min="0.1" max="1" step="0.05" value="${s.volume}" data-set="volume" aria-label="مستوى الصوت">`) +
    row('sunrise', 'تصاعد تدريجي', 'يبدأ هادئاً', '', tog('fade', 'تصاعد تدريجي')) +
    row('vibrate', 'الاهتزاز', '', '', tog('vibrate', 'الاهتزاز')) +
    row('hourglass', 'مدة الغفوة', '', '', pick('snooze', [[5, '5 د'], [10, '10 د'], [15, '15 د']])) +
    row('bell', 'تذكير مسبق', 'إشعار صامت', '', pick('preRemind', [[0, 'بدون'], [5, '5 د'], [10, '10 د'], [15, '15 د'], [30, '30 د']])) +
    row('brain', 'تحدي الإيقاف', 'حل مسألة لإيقاف المنبه', '', tog('challenge', 'تحدي الإيقاف')) +
    row('timer', 'نغمة نهاية المؤقت', 'رنة واحدة هادئة', '', tog('timerChime', 'نغمة نهاية المؤقت')))}
  ${group('الجدول', row('calendar-days', 'أيام العمل', ORDER.filter(d => s.workDays.includes(d)).map(d => DAYS[d]).join('، ') || 'لا شيء', 'workdays') +
    row('bookmark', 'التصنيفات', num(state.categories.length) + ' تصنيفات', 'cats') +
    row('layout-template', 'قوالب جاهزة', 'طالب · موظف · رياضي', 'templates'))}
  ${group('البيانات', row('calendar-plus', 'إضافة إلى تقويم الهاتف', 'ملف ‎.ics', 'ics') +
    row('download', 'نسخة احتياطية', 'تنزيل ملف', 'backup') +
    row('upload', 'استعادة نسخة', 'من ملف', 'restore') +
    row('trash-2', 'مسح كل البيانات', 'البدء من جديد', 'wipe') +
    row('info', 'عن التطبيق', 'الإصدار 3.0', 'about'))}
  </div>`;
}
const VIEWS = { home: homeView, alarms: alarmsView, focus: focusView, habits: habitsView, stats: statsView, settings: settingsView };
