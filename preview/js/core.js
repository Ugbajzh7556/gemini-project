// Core: state, storage, time and schedule logic (no DOM here)
'use strict';
const KEY = 'gemini_schedule_v3';
const OLD_KEY = 'gemini_schedule_v2';
const DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ORDER = [6, 0, 1, 2, 3, 4, 5];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const COLORS = ['#0A6CF0', '#7C3AED', '#10B981', '#F59E0B', '#EF4444', '#EC4899', '#0EA5E9', '#64748B'];
const ACCENTS = { blue: ['#0A6CF0', '#12C2F5'], violet: ['#6D28D9', '#A855F7'], emerald: ['#047857', '#10B981'], sunset: ['#EA580C', '#F59E0B'], rose: ['#BE185D', '#F43F5E'], graphite: ['#334155', '#64748B'] };
const CAT_ICONS = ['book-open', 'briefcase', 'laptop', 'dumbbell', 'coffee', 'heart', 'utensils', 'bed', 'code', 'users', 'car', 'shopping-cart', 'moon', 'bookmark', 'graduation-cap', 'music'];
const DEFAULT_CATS = [
  { id: 'study', name: 'دراسة', color: '#0A6CF0', icon: 'book-open', kind: 'focus' },
  { id: 'work', name: 'عمل', color: '#7C3AED', icon: 'laptop', kind: 'focus' },
  { id: 'sport', name: 'رياضة', color: '#10B981', icon: 'dumbbell', kind: 'other' },
  { id: 'rest', name: 'استراحة', color: '#F59E0B', icon: 'coffee', kind: 'rest' },
  { id: 'personal', name: 'شخصي', color: '#EC4899', icon: 'heart', kind: 'other' },
  { id: 'sleep', name: 'نوم', color: '#64748B', icon: 'bed', kind: 'rest' }
];

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fromKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const toMin = t => { const [h, m] = String(t || '00:00').split(':').map(Number); return h * 60 + m; };
const fromMin = n => `${pad(Math.floor(n / 60) % 24)}:${pad(n % 60)}`;
const isOvernight = a => toMin(a.end) <= toMin(a.start);
const durMin = a => (toMin(a.end) - toMin(a.start) + 1440) % 1440;
const atTime = (day, hhmm) => { const d = new Date(day); d.setHours(0, toMin(hhmm), 0, 0); return d; };

function act(title, start, end, cat, extra) {
  return { id: uid(), title, desc: '', cat, start, end, repeat: ALL.slice(), date: null, priority: 'normal', alarm: false, tone: 'sunrise', subtasks: [], since: dateKey(), ...extra };
}
const TEMPLATES = {
  student: { name: 'طالب', icon: 'graduation-cap', desc: 'دوام ومذاكرة ومراجعة ونوم منتظم', items: () => [
    act('استيقاظ وصلاة وفطور', '06:00', '07:00', 'personal', { alarm: true }),
    act('الدوام / المحاضرات', '08:00', '13:00', 'study', { repeat: [0, 1, 2, 3, 4], priority: 'high' }),
    act('غداء وقيلولة', '13:30', '15:00', 'rest'),
    act('مذاكرة مركزة', '16:00', '18:00', 'study', { alarm: true, priority: 'high', subtasks: [{ id: uid(), t: 'حل الواجبات' }, { id: uid(), t: 'تلخيص محاضرة اليوم' }] }),
    act('رياضة', '18:30', '19:15', 'sport', { repeat: [6, 1, 3] }),
    act('مراجعة خفيفة', '20:00', '21:00', 'study'),
    act('نوم', '23:00', '06:00', 'sleep', { alarm: true, tone: 'drops' })] },
  employee: { name: 'موظف', icon: 'briefcase', desc: 'دوام من الأحد إلى الخميس مع توازن', items: () => [
    act('استيقاظ وفطور', '06:30', '07:30', 'personal', { alarm: true }),
    act('الدوام', '08:00', '14:00', 'work', { repeat: [0, 1, 2, 3, 4], alarm: true, priority: 'high' }),
    act('غداء وراحة', '14:30', '16:00', 'rest'),
    act('تطوير مهارات', '17:00', '18:00', 'study', { alarm: true }),
    act('وقت العائلة', '19:00', '21:00', 'personal'),
    act('نوم', '23:00', '06:30', 'sleep')] },
  athlete: { name: 'رياضي', icon: 'dumbbell', desc: 'تمارين وتغذية واستشفاء', items: () => [
    act('مشي صباحي', '06:30', '07:15', 'sport', { alarm: true, tone: 'marimba' }),
    act('فطور صحي', '07:30', '08:00', 'rest'),
    act('تمرين القوة', '17:00', '18:30', 'sport', { repeat: [6, 1, 3], alarm: true, priority: 'high' }),
    act('تمرين الكارديو', '17:00', '17:45', 'sport', { repeat: [0, 2, 4], alarm: true }),
    act('تمدد واسترخاء', '21:30', '22:00', 'personal'),
    act('نوم', '22:30', '06:30', 'sleep')] }
};

function freshState() {
  return {
    v: 3,
    profile: { name: '', bio: '', avatar: 'avatars/av1.jpg' },
    settings: { theme: 'auto', accent: 'blue', fontScale: 1, hour12: true, digits: 'latn', defaultTone: 'sunrise', volume: 0.7, fade: true, vibrate: true, snooze: 5, preRemind: 10, challenge: false, master: true, reduceMotion: false, workDays: [0, 1, 2, 3, 4], focus: { work: 25, short: 5, long: 15, rounds: 4 }, goal: 120, timerChime: true },
    categories: clone(DEFAULT_CATS),
    activities: [],
    habits: [],
    done: {}, subDone: {}, skips: {}, habitLog: {}, notes: {}, focusLog: [], alarmLog: [], fired: {}, snoozes: [],
    timer: null, firstUse: dateKey(), ui: { tab: 'home', view: 'day', range: 7 }
  };
}

// Accept old v2 data, v3 backups, or damaged input without crashing
function normalize(raw) {
  const base = freshState();
  if (!raw || typeof raw !== 'object') return base;
  if (raw.v !== 3) raw = migrateV2(raw, base);
  const s = { ...base, ...raw };
  for (const k of ['profile', 'settings', 'ui']) s[k] = { ...base[k], ...(raw[k] || {}) };
  s.settings.focus = { ...base.settings.focus, ...(s.settings.focus || {}) };
  for (const k of ['categories', 'activities', 'habits', 'focusLog', 'alarmLog', 'snoozes']) if (!Array.isArray(s[k])) s[k] = base[k];
  for (const k of ['done', 'subDone', 'skips', 'habitLog', 'notes', 'fired']) if (!s[k] || typeof s[k] !== 'object') s[k] = {};
  if (!s.categories.length) s.categories = base.categories;
  const time = t => (/^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : '09:00');
  const safeId = id => (/^[\w-]{1,40}$/.test(id) ? id : uid());
  const color = c => (/^#[0-9a-fA-F]{6}$/.test(c) ? c : COLORS[0]);
  s.categories = s.categories.map(c => ({ ...c, id: safeId(c.id), color: color(c.color) }));
  s.activities = s.activities.filter(a => a && typeof a.title === 'string').map(a => ({ ...act('', '09:00', '10:00', 'study'), ...a, id: safeId(a.id), start: time(a.start), end: time(a.end), repeat: Array.isArray(a.repeat) ? a.repeat.filter(d => ALL.includes(d)) : ALL.slice(), subtasks: (Array.isArray(a.subtasks) ? a.subtasks : []).map(t => ({ id: safeId(t.id), t: String(t.t || '') })) }));
  s.habits = s.habits.filter(h => h && h.name).map(h => ({ ...h, id: safeId(h.id), color: color(h.color), target: Math.min(30, Math.max(1, Number(h.target) || 1)), days: Array.isArray(h.days) ? h.days : ALL.slice(), since: h.since || dateKey() }));
  const f = Number(s.settings.fontScale); s.settings.fontScale = f >= 0.85 && f <= 1.3 ? f : 1;
  if (!ACCENTS[s.settings.accent]) s.settings.accent = 'blue';
  if (typeof s.profile.avatar !== 'string') s.profile.avatar = base.profile.avatar;
  // backups and cloud payloads are untrusted: some values are printed into HTML
  const n = (v, min, max, d) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, +v)) : d);
  const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d);
  const st = s.settings;
  st.snooze = n(st.snooze, 1, 60, 5); st.preRemind = n(st.preRemind, 0, 120, 10); st.goal = n(st.goal, 15, 720, 120); st.volume = n(st.volume, 0, 1, .7);
  for (const k in base.settings.focus) st.focus[k] = n(st.focus[k], 1, 90, base.settings.focus[k]);
  if (!Array.isArray(st.workDays)) st.workDays = base.settings.workDays;
  st.workDays = st.workDays.filter(d => ALL.includes(d));
  s.profile.name = String(s.profile.name || '').slice(0, 40); s.profile.bio = String(s.profile.bio || '').slice(0, 100);
  s.categories = s.categories.map(c => ({ ...c, name: String(c.name || ''), icon: CAT_ICONS.includes(c.icon) ? c.icon : 'bookmark' }));
  s.activities.forEach(a => { a.date = isDate(a.date) ? a.date : null; a.since = isDate(a.since) ? a.since : dateKey(); a.title = a.title.slice(0, 80); a.desc = String(a.desc || '').slice(0, 160); });
  for (const day of Object.values(s.habitLog)) for (const k in day) day[k] = n(day[k], 0, 30, 0);
  s.focusLog = s.focusLog.filter(f => f && isDate(f.d)).map(f => ({ ...f, min: n(f.min, 0, 600, 0) }));
  if (!isDate(s.firstUse)) s.firstUse = dateKey();
  if (s.timer) s.timer.round = n(s.timer.round, 0, 999, 0);
  // drop the sample data shipped by earlier versions
  if (s.profile.name === 'محمد أحمد') { s.profile.name = ''; s.profile.bio = ''; }
  const demo = ['مراجعة الفصل الثالث وتلخيص المواد', 'تمارين صباحية وإفطار خفيف', 'وقت مستقطع للاسترخاء', 'مهام المشروع والاجتماعات', 'استراحة الغداء والصلاة', 'دورة البرمجة والقراءة'];
  s.activities = s.activities.filter(a => !demo.includes(a.desc));
  return s;
}
function migrateV2(o, base) {
  const catMap = { 'دراسة': 'study', 'عمل': 'work', 'رياضة': 'sport', 'استراحة': 'rest' };
  const out = { v: 3, profile: { ...base.profile }, settings: { ...base.settings }, ui: base.ui };
  if (o.userName) out.profile.name = o.userName;
  if (o.userBio != null) out.profile.bio = o.userBio;
  if (o.customAvatar) out.profile.avatar = o.customAvatar;
  Object.assign(out.settings, { theme: o.darkMode ? 'dark' : 'auto', snooze: o.snoozeMinutes || 5, vibrate: o.vibration !== false, preRemind: o.preRemind === false ? 0 : 10, master: o.masterAlarms !== false, reduceMotion: !!o.reduceMotion });
  if (Array.isArray(o.workDays)) out.settings.workDays = o.workDays;
  if (Array.isArray(o.activities)) out.activities = o.activities.map(a => ({ ...a, cat: catMap[a.cat] || 'personal', repeat: a.repeatDays && a.repeatDays.length ? a.repeatDays : [], date: a.repeatDays && a.repeatDays.length ? null : a.date, tone: 'sunrise', subtasks: [], since: dateKey() }));
  if (o.completionLog) { out.done = o.completionLog; const keys = Object.keys(o.completionLog).sort(); if (keys.length) { out.firstUse = keys[0]; (out.activities || []).forEach(a => { a.since = keys[0]; }); } }
  return out;
}

let state = load();
let saveFailed = false;
function load() {
  try {
    const raw = localStorage.getItem(KEY) || localStorage.getItem(OLD_KEY);
    if (raw) return normalize(JSON.parse(raw));
  } catch (e) { /* storage blocked or corrupt: start clean */ }
  return freshState();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); saveFailed = false; window.Auth?.changed(); }
  catch (e) { if (!saveFailed && window.toast) window.toast('تعذّر الحفظ: مساحة التخزين ممتلئة أو محظورة'); saveFailed = true; }
}

/* ---------- formatting ---------- */
function num(v) { const s = String(v); return state.settings.digits === 'arab' ? s.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : s; }
function fmtTime(t) {
  let [h, m] = t.split(':').map(Number);
  if (!state.settings.hour12) return num(`${pad(h)}:${pad(m)}`);
  const p = h >= 12 ? 'م' : 'ص'; h = h % 12 || 12;
  return `${num(`${h}:${pad(m)}`)} ${p}`;
}
function fmtDur(min) {
  min = Math.round(min);
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return `${num(m)} د`;
  const hs = h === 1 ? 'ساعة' : h === 2 ? 'ساعتان' : `${num(h)} ${h <= 10 ? 'ساعات' : 'ساعة'}`;
  return m ? `${hs} و${num(m)} د` : hs;
}
const fmtDate = (d, o) => d.toLocaleDateString(state.settings.digits === 'arab' ? 'ar-IQ-u-nu-arab' : 'ar-IQ-u-nu-latn', o);

/* ---------- schedule ---------- */
const catOf = a => state.categories.find(c => c.id === a.cat) || state.categories[0];
function isOn(a, day) {
  if (a.repeat && a.repeat.length) return a.repeat.includes(day.getDay());
  return a.date === dateKey(day);
}
// history views only count an activity from the day it was created
const existed = (a, day) => isOn(a, day) && (!a.since || dateKey(day) >= a.since);
const actsOn = day => state.activities.filter(a => isOn(a, day)).sort((x, y) => toMin(x.start) - toMin(y.start));
const getFlag = (map, dk, id) => !!(state[map][dk] && state[map][dk][id]);
function setFlag(map, dk, id, val) {
  if (!state[map][dk]) state[map][dk] = {};
  if (val) state[map][dk][id] = true; else delete state[map][dk][id];
  if (!Object.keys(state[map][dk]).length) delete state[map][dk];
}
const isDone = (a, dk) => getFlag('done', dk, a.id);
const isSkipped = (a, dk) => getFlag('skips', dk, a.id);
const counted = a => catOf(a).kind !== 'rest';
function status(a, day, now = new Date()) {
  const dk = dateKey(day);
  if (isDone(a, dk)) return 'done';
  if (isSkipped(a, dk)) return 'skipped';
  const s = atTime(day, a.start), e = new Date(s.getTime() + (durMin(a) || 1440) * 60000);
  if (now >= s && now < e) return 'active';
  return now >= e ? 'missed' : 'upcoming';
}
// the activity running right now, including one that started yesterday and crosses midnight
function currentActivity(now = new Date()) {
  for (const day of [now, addDays(now, -1)]) {
    const a = actsOn(day).find(x => status(x, day, now) === 'active');
    if (a) return { a, day, end: new Date(atTime(day, a.start).getTime() + durMin(a) * 60000) };
  }
  return null;
}
function nextAlarm(now = new Date()) {
  if (!state.settings.master) return null;
  for (let i = 0; i < 8; i++) {
    const day = addDays(now, i), dk = dateKey(day);
    for (const a of actsOn(day)) {
      const when = atTime(day, a.start);
      if (a.alarm && when > now && !isDone(a, dk) && !isSkipped(a, dk)) return { a, day, when, offset: i };
    }
  }
  return null;
}
// overlap test on a weekly minute line, so overnight activities are handled
function segments(a) {
  const days = a.repeat && a.repeat.length ? a.repeat : [fromKey(a.date || dateKey()).getDay()];
  return days.flatMap(d => { const s = d * 1440 + toMin(a.start), e = s + durMin(a); return e > 10080 ? [[s, 10080], [0, e - 10080]] : [[s, e]]; });
}
function conflicts(c, skipId) {
  const mine = segments(c);
  return state.activities.filter(a => {
    if (a.id === skipId) return false;
    const aOnce = !a.repeat.length, cOnce = !c.repeat.length;
    if (aOnce && cOnce && a.date !== c.date && !isOvernight(a) && !isOvernight(c)) return false;
    return segments(a).some(([s, e]) => mine.some(([x, y]) => x < e && y > s));
  });
}
function dayProgress(day, list) {
  const dk = dateKey(day);
  const items = (list || actsOn(day)).filter(a => counted(a) && !isSkipped(a, dk));
  const done = items.filter(a => isDone(a, dk)).length;
  return { done, total: items.length, pct: items.length ? Math.round(done / items.length * 100) : 0 };
}
function streaks() {
  let cur = 0, best = 0, run = 0;
  const start = fromKey(state.firstUse), today = new Date(), todayKey = dateKey(today);
  for (let d = start, i = 0; dateKey(d) <= todayKey && i < 800; d = addDays(d, 1), i++) {
    const p = dayProgress(d, state.activities.filter(a => existed(a, d)));
    if (!p.total) continue;
    if (p.done === p.total) { run++; best = Math.max(best, run); }
    else if (dateKey(d) !== todayKey) run = 0;
  }
  cur = run;
  return { cur, best };
}
const focusMinOn = dk => state.focusLog.filter(f => f.d === dk).reduce((s, f) => s + f.min, 0);
const habitCount = (h, dk) => (state.habitLog[dk] && state.habitLog[dk][h.id]) || 0;
function habitStreak(h) {
  let n = 0;
  for (let i = 0; i < 800; i++) {
    const d = addDays(new Date(), -i), dk = dateKey(d);
    if (dk < h.since) break;
    if (!h.days.includes(d.getDay())) continue;
    if (habitCount(h, dk) >= h.target) n++; else if (i) break;
  }
  return n;
}
function prune() {
  const cut = Date.now() - 3 * 864e5;
  for (const k in state.fired) if (state.fired[k] < cut) delete state.fired[k];
  state.alarmLog = state.alarmLog.slice(-500);
  state.focusLog = state.focusLog.slice(-2000);
}

/* ---------- calendar export: lets the phone's own calendar ring while the app is closed ---------- */
function buildICS() {
  const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const BY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Gemini Time Organizer//AR', 'CALSCALE:GREGORIAN'];
  let count = 0;
  for (const a of state.activities) {
    let first;
    if (a.repeat.length) { for (let i = 0; i < 7; i++) if (a.repeat.includes(addDays(new Date(), i).getDay())) { first = addDays(new Date(), i); break; } }
    else if (a.date >= dateKey()) first = fromKey(a.date);
    if (!first) continue;
    const s = atTime(first, a.start), e = new Date(s.getTime() + durMin(a) * 60000);
    lines.push('BEGIN:VEVENT', `UID:${a.id}@gemini.local`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(s)}`, `DTEND:${stamp(e)}`, `SUMMARY:${esc(a.title)}`);
    if (a.desc) lines.push(`DESCRIPTION:${esc(a.desc)}`);
    if (a.repeat.length) lines.push(`RRULE:FREQ=WEEKLY;BYDAY=${a.repeat.map(d => BY[d]).join(',')}`);
    if (a.alarm) lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(a.title)}`, 'TRIGGER:PT0M', 'END:VALARM');
    lines.push('END:VEVENT');
    count++;
  }
  lines.push('END:VCALENDAR');
  return { text: lines.join('\r\n'), count };
}
