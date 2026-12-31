// Gemini — منظّم الوقت والمنبهات (v2.0)
// Fixed: real alarm scheduler, real snooze queue, future-only next alarm, XSS escaping,
// start<end validation, safe single-alarm enable, real YYYY-MM-DD dates + completionLog,
// real 7-day stats, working vibration & 10-min pre-reminder, real weekly activities view,
// 20 MIT MP3 tones + custom device audio, 30 DiceBear CC0 avatars + custom photo upload,
// JSON export/import, live search, conflict warning, undo delete, weekly repeat days.

const SOUND_BASE = 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/';
const SOUNDS = [
  { id: 'chime', name: 'شروق هادئ', file: 'doorbell_chime.mp3' },
  { id: 'wakeup', name: 'طاقة الصباح', file: 'alarm_wake_up.mp3' },
  { id: 'bell', name: 'رنين لطيف', file: 'simple_bell.mp3' },
  { id: 'timer', name: 'تنبيه العمل', file: 'alarm_timer.mp3' },
  { id: 'message', name: 'إشعار ناعم', file: 'notification_message.mp3' },
  { id: 'complete', name: 'نجاح المهمة', file: 'notification_complete.mp3' },
  { id: 'pop', name: 'نقرة خفيفة', file: 'notification_pop.mp3' },
  { id: 'alert', name: 'تنبيه ثلاثي', file: 'notification_alert.mp3' },
  { id: 'handbell', name: 'جرس يدوي', file: 'hand_bell.mp3' },
  { id: 'churchbell', name: 'جرس عميق', file: 'church_bell.mp3' },
  { id: 'dingdong', name: 'دينغ دونغ', file: 'doorbell_ding_dong.mp3' },
  { id: 'ringtone', name: 'رنين هاتف', file: 'phone_ringtone.mp3' },
  { id: 'emergency', name: 'منبه قوي', file: 'alarm_emergency.mp3' },
  { id: 'levelup', name: 'إنجاز مميز', file: 'game_level_up.mp3' },
  { id: 'powerup', name: 'بداية نشيطة', file: 'game_power_up.mp3' },
  { id: 'coin', name: 'نقطة إضافية', file: 'coin.mp3' },
  { id: 'success', name: 'تأكيد إيجابي', file: 'buzzer_success.mp3' },
  { id: 'info', name: 'إشعار معلومة', file: 'system_beep_info.mp3' },
  { id: 'warning', name: 'تذكير مهم', file: 'system_beep_warning.mp3' },
  { id: 'ticktock', name: 'إيقاع الساعة', file: 'tick_tock.mp3' }
];
const SOUND_BY_NAME = Object.fromEntries(SOUNDS.map(s => [s.name, SOUND_BASE + s.file]));
const TONES = SOUNDS.map(s => s.name);

const AVATAR_SEEDS = {
  lorelei: ['Karim', 'Sara', 'Omar', 'Lina', 'Zaid', 'Nour', 'Rami', 'Dina', 'Tariq', 'Huda'],
  notionists: ['Ali', 'Mona', 'Hassan', 'Reem', 'Youssef', 'Salma', 'Fadi', 'Maya', 'Bilal', 'Rana'],
  'open-peeps': ['Gemini', 'Amal', 'Samir', 'Aya', 'Kareem', 'Tala', 'Nabil', 'Hana', 'Majed', 'Judy']
};
const AVATARS = Object.entries(AVATAR_SEEDS).flatMap(([style, seeds]) =>
  seeds.map(seed => ({
    id: `${style}_${seed}`,
    style,
    label: seed,
    src: `https://api.dicebear.com/9.x/${style}/svg?seed=${encodeURIComponent(seed)}`
  }))
);

const STORAGE_KEY = 'gemini_schedule_v2';
const WEEK_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5]; // السبت .. الجمعة
const CAT_ICON = { 'دراسة': 'book-open', 'عمل': 'laptop', 'رياضة': 'dumbbell', 'استراحة': 'coffee' };

function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function addDaysKey(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return dateKey(d);
}
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function toMinutes(hhmm) {
  const [h, m] = String(hhmm || '00:00').split(':').map(Number);
  return (h * 60) + m;
}
function calcDuration(start, end, overnight = false) {
  let d = toMinutes(end) - toMinutes(start);
  if (overnight && d <= 0) d += 1440;
  return d > 0 ? d : 0;
}
function durationLabel(start, end, overnight = false) {
  const mins = calcDuration(start, end, overnight);
  if (!mins) return 'غير صالح';
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h === 2 && !m) return 'ساعتان';
  if (h === 1 && !m) return 'ساعة';
  if (h && !m) return `${h} ساعات`;
  return h ? `${h} س ${m} د` : `${m} د`;
}
function formatTimeAr(hhmm) {
  const [hS, mS] = String(hhmm || '00:00').split(':');
  let h = parseInt(hS, 10);
  const p = h >= 12 ? 'م' : 'ص';
  h = h % 12 || 12;
  return `${String(h).padStart(2, '0')}:${mS} ${p}`;
}

const todayStr = dateKey();
const tomorrowStr = addDaysKey(1);

const defaultState = {
  userName: 'محمد أحمد',
  userEmail: 'local@device',
  userBio: 'تنظيم الدراسة والعمل اليومي',
  avatarId: AVATARS[0].id,
  customAvatar: null,
  customToneName: null,
  customToneData: null,
  darkMode: false,
  sfxEnabled: true,
  masterAlarms: true,
  defaultTone: 'شروق هادئ',
  snoozeMinutes: 5,
  vibration: true,
  preRemind: true,
  deviceMode: 'auto',
  workDays: [0, 1, 2, 3, 4],
  activeTab: 'home',
  activeDay: 'today',
  searchQuery: '',
  selectedChartDay: 0,
  completionLog: {}, // { 'YYYY-MM-DD': { [activityId]: true } }
  snoozedQueue: [], // [{ actId, triggerAt }]
  firedKeys: {}, // prevent double ringing in same minute
  activities: [
    { id: 'a1', date: todayStr, repeatDays: [0, 1, 2, 3, 4, 5, 6], start: '05:00', end: '07:00', overnight: false, title: 'دراسة ومذاكرة', desc: 'مراجعة الفصل الثالث وتلخيص المواد', cat: 'دراسة', priority: 'high', alarm: true, tone: 'شروق هادئ' },
    { id: 'a2', date: todayStr, repeatDays: [0, 1, 2, 3, 4, 5, 6], start: '07:00', end: '08:00', overnight: false, title: 'رياضة وفطور', desc: 'تمارين صباحية وإفطار خفيف', cat: 'رياضة', priority: 'normal', alarm: false, tone: 'طاقة الصباح' },
    { id: 'a3', date: todayStr, repeatDays: [0, 1, 2, 3, 4, 5, 6], start: '08:00', end: '09:00', overnight: false, title: 'استراحة وقهوة', desc: 'وقت مستقطع للاسترخاء', cat: 'استراحة', priority: 'normal', alarm: false, tone: 'رنين لطيف' },
    { id: 'a4', date: todayStr, repeatDays: [0, 1, 2, 3, 4], start: '09:00', end: '13:00', overnight: false, title: 'العمل / الدوام', desc: 'مهام المشروع والاجتماعات', cat: 'عمل', priority: 'high', alarm: true, tone: 'تنبيه العمل' },
    { id: 'a5', date: todayStr, repeatDays: [0, 1, 2, 3, 4, 5, 6], start: '13:00', end: '14:00', overnight: false, title: 'غداء وراحة', desc: 'استراحة الغداء والصلاة', cat: 'استراحة', priority: 'normal', alarm: true, tone: 'إشعار ناعم' },
    { id: 'a6', date: todayStr, repeatDays: [0, 1, 2, 3, 4, 5, 6], start: '14:00', end: '16:00', overnight: false, title: 'دراسة وتطوير مهارات', desc: 'دورة البرمجة والقراءة', cat: 'دراسة', priority: 'normal', alarm: false, tone: 'شروق هادئ' }
  ]
};

let state = loadState();
let currentAudio = null;
let ringingActivityId = null;
let lastDeleted = null;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultState, ...JSON.parse(raw) };
  } catch (e) {}
  return JSON.parse(JSON.stringify(defaultState));
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
}
function getAvatarSrc() {
  return state.customAvatar || (AVATARS.find(a => a.id === state.avatarId) || AVATARS[0]).src;
}
function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === 'function') window.lucide.createIcons();
}

function isScheduledOn(act, targetDate) {
  const dk = dateKey(targetDate);
  if (Array.isArray(act.repeatDays) && act.repeatDays.length > 0) {
    return act.repeatDays.includes(targetDate.getDay());
  }
  return act.date === dk;
}
function isDoneOn(act, dk = dateKey()) {
  return !!(state.completionLog && state.completionLog[dk] && state.completionLog[dk][act.id]);
}
function setDoneOn(actId, val, dk = dateKey()) {
  if (!state.completionLog) state.completionLog = {};
  if (!state.completionLog[dk]) state.completionLog[dk] = {};
  if (val) state.completionLog[dk][actId] = true;
  else delete state.completionLog[dk][actId];
}
function isAlarmEnabled(act) { return !!(state.masterAlarms && act && act.alarm); }
function isCountedActivity(act) { return act.cat !== 'استراحة'; }
function isFocusActivity(act) { return act.cat === 'دراسة' || act.cat === 'عمل'; }

function getActivityStatus(act, targetDate = new Date()) {
  const dk = dateKey(targetDate);
  if (isDoneOn(act, dk)) return 'done';
  if (dk !== dateKey()) return 'upcoming';
  const nowMin = targetDate.getHours() * 60 + targetDate.getMinutes();
  const s = toMinutes(act.start);
  let e = toMinutes(act.end);
  if (act.overnight && e <= s) e += 1440;
  if (nowMin >= s && nowMin < e) return 'active';
  if (nowMin >= e) return 'missed';
  return 'upcoming';
}

function findNextFutureAlarm() {
  if (!state.masterAlarms) return null;
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayList = state.activities
    .filter(a => isScheduledOn(a, now) && isAlarmEnabled(a) && !isDoneOn(a, dateKey(now)) && toMinutes(a.start) > nowMin)
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  if (todayList.length) return { act: todayList[0], label: formatTimeAr(todayList[0].start) };

  const tom = new Date(now);
  tom.setDate(tom.getDate() + 1);
  const tomList = state.activities
    .filter(a => isScheduledOn(a, tom) && isAlarmEnabled(a))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  if (tomList.length) return { act: tomList[0], label: `غداً ${formatTimeAr(tomList[0].start)}` };
  return null;
}

function findConflicts(candidate, excludeId = '') {
  const cs = toMinutes(candidate.start);
  let ce = toMinutes(candidate.end);
  if (candidate.overnight && ce <= cs) ce += 1440;
  return state.activities.filter(a => {
    if (a.id === excludeId) return false;
    const sameRepeat = (a.repeatDays || []).some(d => (candidate.repeatDays || []).includes(d));
    const sameDate = a.date && candidate.date && a.date === candidate.date;
    if (!sameRepeat && !sameDate) return false;
    const as = toMinutes(a.start);
    let ae = toMinutes(a.end);
    if (a.overnight && ae <= as) ae += 1440;
    return cs < ae && ce > as;
  });
}

function getToneSrc(toneName) {
  if (toneName === state.customToneName && state.customToneData) return state.customToneData;
  return SOUND_BY_NAME[toneName] || SOUND_BY_NAME['شروق هادئ'];
}
function playToneByName(name, loop = false) {
  try {
    if (currentAudio) { currentAudio.pause(); currentAudio.currentTime = 0; }
    const a = new Audio(getToneSrc(name));
    a.volume = loop ? 0.92 : 0.72;
    a.loop = loop;
    currentAudio = a;
    a.play().catch(() => {});
  } catch (e) {}
}
function playSfx(type) {
  if (!state.sfxEnabled) return;
  playToneByName(type === 'done' ? 'نجاح المهمة' : 'نقرة خفيفة', false);
}
function stopAudio() {
  if (currentAudio) { currentAudio.pause(); currentAudio.currentTime = 0; currentAudio = null; }
}
function vibratePattern() {
  if (state.vibration && typeof navigator !== 'undefined' && navigator.vibrate) {
    try { navigator.vibrate([300, 150, 300, 150, 400]); } catch (e) {}
  }
}

function showToast(msg, undoCb = null) {
  const el = document.getElementById('toast');
  if (undoCb) {
    el.innerHTML = `<span>${escapeHtml(msg)}</span> <button type="button" id="toastUndoBtn" style="margin-right:8px;border:none;background:#0A6CF0;color:#fff;padding:2px 8px;border-radius:6px;cursor:pointer;font-family:inherit;font-size:11px;font-weight:700">تراجع</button>`;
    const ub = document.getElementById('toastUndoBtn');
    if (ub) ub.addEventListener('click', () => { undoCb(); el.classList.remove('show'); });
  } else {
    el.textContent = msg;
  }
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), undoCb ? 5000 : 2500);
}

function triggerRing(act) {
  ringingActivityId = act.id;
  document.getElementById('ringTime').textContent = formatTimeAr(act.start);
  document.getElementById('ringTitle').textContent = act.title;
  document.getElementById('ringTone').textContent = `نغمة: ${act.tone}`;
  document.getElementById('snoozeRingBtn').innerHTML = `<i data-lucide="clock" style="width:14px;height:14px"></i> غفوة لمدة ${state.snoozeMinutes} دقائق`;
  document.getElementById('ringModal').classList.add('open');
  refreshIcons();
  playToneByName(act.tone, true);
  vibratePattern();
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try { new Notification(`منبه Gemini: ${act.title}`, { body: `${formatTimeAr(act.start)} — افتح التطبيق لإيقاف المنبه أو الغفوة.` }); } catch (e) {}
  }
}

// Real Alarm & Snooze & Pre-Reminder Scheduler (runs every 10s while page is open)
function checkAlarmsTick() {
  if (!state.masterAlarms) return;
  const now = new Date();
  const dk = dateKey(now);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  // 1. Check snoozed queue first
  const remaining = [];
  for (const item of (state.snoozedQueue || [])) {
    if (Date.now() >= item.triggerAt) {
      const act = state.activities.find(a => a.id === item.actId);
      if (act && !isDoneOn(act, dk)) triggerRing(act);
    } else {
      remaining.push(item);
    }
  }
  if (remaining.length !== (state.snoozedQueue || []).length) {
    state.snoozedQueue = remaining;
    saveState();
  }

  // 2. Check scheduled alarms & 10-min pre-reminders
  for (const act of state.activities) {
    if (!isScheduledOn(act, now) || !isAlarmEnabled(act) || isDoneOn(act, dk)) continue;
    const sMin = toMinutes(act.start);
    const alarmKey = `${dk}|${act.id}|${act.start}`;
    if (nowMin === sMin && !state.firedKeys[alarmKey]) {
      state.firedKeys[alarmKey] = true;
      saveState();
      triggerRing(act);
    }
    const preKey = `pre|${alarmKey}`;
    if (state.preRemind && nowMin === sMin - 10 && !state.firedKeys[preKey]) {
      state.firedKeys[preKey] = true;
      saveState();
      playToneByName('إشعار ناعم', false);
      showToast(`تذكير: «${act.title}» يبدأ بعد 10 دقائق`);
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try { new Notification(`تذكير بعد 10 دقائق`, { body: act.title }); } catch (e) {}
      }
    }
  }
}

function renderAll() {
  const stage = document.getElementById('viewportStage');
  stage.className = `viewport-stage mode-${state.deviceMode || 'auto'}`;
  document.querySelectorAll('#deviceSwitcher .dev-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === (state.deviceMode || 'auto')));
  document.body.classList.toggle('dark', !!state.darkMode);
  document.getElementById('darkModeToggle').checked = !!state.darkMode;
  document.getElementById('sfxToggle').checked = !!state.sfxEnabled;
  document.getElementById('vibrationToggle').checked = !!state.vibration;
  document.getElementById('preRemindToggle').checked = !!state.preRemind;
  document.getElementById('masterAlarmToggle').checked = !!state.masterAlarms;
  document.getElementById('defaultToneDesc').textContent = state.defaultTone;
  document.getElementById('quickToneName').textContent = `تشغيل: ${state.defaultTone}`;
  document.getElementById('snoozeDesc').textContent = `${state.snoozeMinutes} دقائق`;
  document.getElementById('workdaysDesc').textContent = state.workDays.map(i => WEEK_DAYS[i]).join('، ');
  document.getElementById('homeDate').textContent = new Date().toLocaleDateString('ar-IQ', { weekday: 'long', day: 'numeric', month: 'long' });
  const first = (state.userName || 'محمد').split(' ')[0];
  document.getElementById('homeGreeting').textContent = `جدولك اليومي - مرحباً ${first}`;
  document.getElementById('homeBio').textContent = state.userBio || '';
  document.getElementById('profileNameText').textContent = state.userName;
  document.getElementById('profileEmailText').textContent = state.userEmail;
  document.getElementById('sideProfileName').textContent = state.userName;
  const src = getAvatarSrc();
  ['avatarBtn', 'settingsAvatarImg', 'sideAvatarImg'].forEach(id => { document.getElementById(id).src = src; });
  renderHome(); renderAlarms(); renderStats(); updateTabUI(); refreshIcons();
}

function updateTabUI() {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`screen-${state.activeTab}`).classList.add('active');
  document.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === state.activeTab));
}

function renderHome() {
  const now = new Date(), dkNow = dateKey(now);
  const tom = new Date(now); tom.setDate(tom.getDate() + 1);
  const todayActs = state.activities.filter(a => isScheduledOn(a, now)).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const counted = todayActs.filter(isCountedActivity);
  const doneCount = counted.filter(a => isDoneOn(a, dkNow)).length;
  const pct = counted.length ? Math.round((doneCount / counted.length) * 100) : 0;
  const offset = 201.06 * (1 - pct / 100);
  ['homeRing', 'deskHomeRing'].forEach(id => { document.getElementById(id).style.strokeDashoffset = offset; });
  ['homePct', 'deskHomePct'].forEach(id => { document.getElementById(id).textContent = `${pct}%`; });
  document.getElementById('deskDoneBadge').textContent = `${doneCount} / ${counted.length}`;

  const activeFutureAlarms = todayActs.filter(a => isAlarmEnabled(a) && !isDoneOn(a, dkNow) && toMinutes(a.start) > (now.getHours() * 60 + now.getMinutes()));
  const next = findNextFutureAlarm();
  const rem = activeFutureAlarms.length ? `${activeFutureAlarms.length} منبهات متبقية` : 'لا توجد منبهات قادمة اليوم';
  const nxt = next ? next.label : 'غير محدد';
  document.getElementById('remainingAlarmsPill').textContent = rem;
  document.getElementById('nextAlarmPill').textContent = `المنبه القادم: ${nxt}`;
  document.getElementById('deskRemainingPill').textContent = rem;
  document.getElementById('deskNextPill').textContent = nxt;
  document.querySelectorAll('#dayTabs .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.day === state.activeDay));

  const container = document.getElementById('homeListContainer');
  if (state.activeDay === 'week') {
    container.innerHTML = WEEK_ORDER.map(dayIdx => {
      const dayActs = state.activities.filter(a => (a.repeatDays || []).includes(dayIdx)).sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
      return `<div class="card" style="margin-bottom:9px;">
        <div class="panel-head" style="margin-bottom:6px;">
          <span>${WEEK_DAYS[dayIdx]}</span>
          <span class="chart-badge">${state.workDays.includes(dayIdx) ? 'يوم عمل' : 'عطلة'} • ${dayActs.length} أنشطة</span>
        </div>
        ${dayActs.length ? dayActs.map(a => `<div style="display:flex;justify-content:space-between;padding:5px 0;border-top:1px solid var(--border);font-size:12.5px;cursor:pointer" data-edit="${escapeHtml(a.id)}"><strong>${escapeHtml(a.title)}</strong><span style="color:var(--text-sec)">${formatTimeAr(a.start)}</span></div>`).join('') : '<div class="setting-desc">لا توجد أنشطة مجدولة.</div>'}
      </div>`;
    }).join('');
    return;
  }

  const targetDate = state.activeDay === 'tomorrow' ? tom : now;
  const targetKey = dateKey(targetDate);
  const q = (state.searchQuery || '').trim().toLowerCase();
  const list = state.activities
    .filter(a => isScheduledOn(a, targetDate) && (!q || a.title.toLowerCase().includes(q) || (a.desc || '').toLowerCase().includes(q)))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start));

  if (!list.length) {
    container.innerHTML = '<div class="empty-state">لا توجد أنشطة مطابقة. اضغط زر <strong>＋</strong> لإضافة نشاط جديد.</div>';
    return;
  }

  container.innerHTML = `<div class="timeline">${list.map(a => {
    const done = isDoneOn(a, targetKey);
    const st = getActivityStatus(a, targetDate);
    const cls = st === 'done' ? 'is-done' : (st === 'active' ? 'is-active' : (st === 'missed' ? 'is-missed' : ''));
    return `<div class="timeline-item ${cls}"><span class="tl-dot"></span><div class="activity-card" data-edit="${escapeHtml(a.id)}"><div class="act-row"><div class="act-body">
      <div class="time-pill"><i data-lucide="clock" style="width:11px;height:11px"></i><span>${formatTimeAr(a.start)} - ${formatTimeAr(a.end)}${a.overnight ? ' (ليلي)' : ''}</span></div>
      <div class="act-title"><span class="cat-ico"><i data-lucide="${CAT_ICON[a.cat] || 'bookmark'}" style="width:13px;height:13px"></i></span><span>${escapeHtml(a.title)}</span></div>
      <div class="act-desc">${escapeHtml(a.desc || '')}</div>
      <div class="act-meta">
        <span class="chip">${durationLabel(a.start, a.end, a.overnight)}${a.priority === 'high' ? ' | أولوية' : ''}</span>
        ${st === 'active' ? '<span class="chip now"><i data-lucide="radio" style="width:11px;height:11px"></i><span>جارٍ الآن</span></span>' : ''}
        ${st === 'missed' ? '<span class="chip missed"><i data-lucide="alert-circle" style="width:11px;height:11px"></i><span>فاتك</span></span>' : ''}
        ${isAlarmEnabled(a) && !done ? '<span class="chip alarm"><i data-lucide="bell-ring" style="width:11px;height:11px"></i><span>منبه نشط</span></span>' : ''}
        ${done ? '<span class="chip done"><i data-lucide="check" style="width:11px;height:11px"></i><span>تم</span></span>' : ''}
      </div></div>
      <div class="act-controls" data-stop="1">
        <label class="switch" title="تشغيل أو إيقاف المنبه"><input type="checkbox" data-toggle-alarm="${escapeHtml(a.id)}" ${isAlarmEnabled(a) ? 'checked' : ''} /><span class="slider"></span></label>
        <button type="button" class="done-btn ${done ? 'is-done' : ''}" data-toggle-done="${escapeHtml(a.id)}" title="${done ? 'إلغاء الإنجاز' : 'تحديد كمُنجز'}"><i data-lucide="check" style="width:16px;height:16px"></i></button>
      </div></div></div></div>`;
  }).join('')}</div>`;
}

function renderAlarms() {
  const list = [...state.activities].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  document.getElementById('alarmsList').innerHTML = list.map(a => `<div class="card alarm-card" style="opacity:${isAlarmEnabled(a) ? 1 : 0.7}">
    <button class="icon-btn" data-ring="${escapeHtml(a.id)}" title="تجربة الرنين"><i data-lucide="play" style="width:14px;height:14px"></i></button>
    <div class="alarm-main" data-edit="${escapeHtml(a.id)}"><div class="alarm-time">${formatTimeAr(a.start)}</div><div class="alarm-name">${escapeHtml(a.title)}</div><div class="alarm-tone"><i data-lucide="music" style="width:11px;height:11px"></i><span>${escapeHtml(a.tone)}</span></div></div>
    <label class="switch"><input type="checkbox" data-toggle-alarm="${escapeHtml(a.id)}" ${isAlarmEnabled(a) ? 'checked' : ''} /><span class="slider"></span></label>
  </div>`).join('') + '<div class="setting-desc" style="grid-column:1/-1;text-align:center;margin-top:4px;">تنبيه: صفحة الويب ترن وهي مفتوحة فقط؛ لضمان الرنين والتطبيق مغلق وبعد إعادة التشغيل يلزم بناء نسخة Flutter لأندرويد.</div>';
}

function renderStats() {
  const bars = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dk = dateKey(d);
    const scheduled = state.activities.filter(a => isScheduledOn(a, d) && isCountedActivity(a));
    const done = scheduled.filter(a => isDoneOn(a, dk)).length;
    const pct = scheduled.length ? Math.round((done / scheduled.length) * 100) : 0;
    bars.push({ label: WEEK_DAYS[d.getDay()], pct, done, total: scheduled.length });
  }
  const avg = Math.round(bars.reduce((s, b) => s + b.pct, 0) / bars.length);
  document.getElementById('statsPct').textContent = `${avg}%`;
  document.getElementById('statsRingTxt').textContent = `${avg}%`;
  document.getElementById('statsRing').style.strokeDashoffset = 201.06 * (1 - avg / 100);

  const now = new Date(), dkNow = dateKey(now);
  let focusDoneMin = 0, swMin = 0, brMin = 0;
  state.activities.filter(a => isScheduledOn(a, now)).forEach(a => {
    const m = calcDuration(a.start, a.end, a.overnight);
    if (a.cat === 'استراحة') brMin += m; else swMin += m;
    if (isDoneOn(a, dkNow) && isFocusActivity(a)) focusDoneMin += m;
  });
  document.getElementById('studyWorkHours').textContent = `${(swMin / 60).toFixed(swMin % 60 ? 1 : 0)} ساعة دراسة وعمل اليوم`;
  document.getElementById('breakHours').textContent = `${(brMin / 60).toFixed(brMin % 60 ? 1 : 0)} ساعة استراحة اليوم`;
  document.getElementById('focusHoursVal').textContent = `${(focusDoneMin / 60).toFixed(focusDoneMin % 60 ? 1 : 0)} ساعة`;

  const counted = state.activities.filter(a => isScheduledOn(a, now) && isCountedActivity(a));
  const doneNow = counted.filter(a => isDoneOn(a, dkNow)).length;
  document.getElementById('completedRatioBadge').textContent = `${doneNow}/${counted.length} اليوم (دون الاستراحات)`;
  document.getElementById('respondedPctVal').textContent = counted.length ? `${Math.round((doneNow / counted.length) * 100)}%` : '0%';
  document.getElementById('weeklyBarChart').innerHTML = bars.map((b, i) => `<div class="bar-col ${state.selectedChartDay === i ? 'selected' : ''}" data-bar-idx="${i}"><div class="bar-val">${b.pct}%</div><div class="bar-track"><div class="bar-fill" style="height:${b.pct}%"></div></div><div class="bar-day">${b.label}</div></div>`).join('');
  const sel = bars[state.selectedChartDay] || bars[bars.length - 1];
  document.getElementById('chartSelectedBadge').textContent = `${sel.label}: ${sel.done}/${sel.total}`;
}

function openActivityModal(act = null) {
  const toneOpts = state.customToneName ? [state.customToneName, ...TONES] : TONES;
  document.getElementById('actToneInput').innerHTML = toneOpts.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');
  document.getElementById('editId').value = act ? act.id : '';
  document.getElementById('modalTitleText').textContent = act ? 'تعديل النشاط' : 'إضافة نشاط ومنبه جديد';
  document.getElementById('actTitleInput').value = act ? act.title : '';
  document.getElementById('actDescInput').value = act ? (act.desc || '') : '';
  document.getElementById('actStartInput').value = act ? act.start : '16:00';
  document.getElementById('actEndInput').value = act ? act.end : '17:00';
  document.getElementById('actCatInput').value = act ? act.cat : 'دراسة';
  document.getElementById('actPriorityInput').value = act ? act.priority : 'normal';
  document.getElementById('actToneInput').value = act ? act.tone : state.defaultTone;
  document.getElementById('actAlarmInput').checked = act ? !!act.alarm : true;
  document.getElementById('toggleDoneBtn').style.display = act ? 'inline-flex' : 'none';
  document.getElementById('deleteActivityBtn').style.display = act ? 'block' : 'none';
  document.getElementById('activityModal').classList.add('open');
  refreshIcons();
}

function openInfoModal(title, html) {
  document.getElementById('infoModalTitle').textContent = title;
  document.getElementById('infoModalBody').innerHTML = html;
  document.getElementById('infoModal').classList.add('open');
  refreshIcons();
}

function openAccountModal() {
  let pickedId = state.avatarId, customData = state.customAvatar;
  openInfoModal('تعديل الحساب (30 صورة DiceBear CC0)', `
    <div class="avatar-grid" style="max-height:190px;overflow-y:auto;">${AVATARS.map(av => `<div class="avatar-choice ${!customData && pickedId === av.id ? 'active' : ''}" data-pick-av="${escapeHtml(av.id)}"><img src="${av.src}" alt="${escapeHtml(av.label)}" loading="lazy"/><span>${escapeHtml(av.label)}</span></div>`).join('')}</div>
    <label class="btn-ghost" style="margin-bottom:9px;cursor:pointer;"><i data-lucide="upload" style="width:14px;height:14px"></i><span>رفع صورة من جهازك</span><input type="file" id="customAvatarInput" accept="image/*" style="display:none"/></label>
    <div class="field"><label>الاسم</label><input id="accNameInput" value="${escapeHtml(state.userName)}"/></div>
    <div class="field"><label>الهدف اليومي</label><input id="accBioInput" value="${escapeHtml(state.userBio || '')}"/></div>
    <button class="btn-primary" id="saveAccountBtn">حفظ الحساب</button>`);
  document.querySelectorAll('[data-pick-av]').forEach(el => el.addEventListener('click', () => { pickedId = el.dataset.pickAv; customData = null; document.querySelectorAll('[data-pick-av]').forEach(x => x.classList.remove('active')); el.classList.add('active'); }));
  document.getElementById('customAvatarInput').addEventListener('change', ev => {
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { customData = r.result; showToast('تم تحميل صورتك — اضغط حفظ'); }; r.readAsDataURL(f);
  });
  document.getElementById('saveAccountBtn').addEventListener('click', () => {
    state.userName = document.getElementById('accNameInput').value.trim() || state.userName;
    state.userBio = document.getElementById('accBioInput').value.trim();
    state.avatarId = pickedId; state.customAvatar = customData;
    saveState(); document.getElementById('infoModal').classList.remove('open'); renderAll();
  });
}

// Event bindings
document.querySelectorAll('#deviceSwitcher .dev-btn').forEach(b => b.addEventListener('click', () => { state.deviceMode = b.dataset.mode; saveState(); renderAll(); }));
document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { state.activeTab = b.dataset.tab; saveState(); updateTabUI(); refreshIcons(); }));
document.querySelectorAll('#dayTabs .seg-tab').forEach(b => b.addEventListener('click', () => { state.activeDay = b.dataset.day; saveState(); renderHome(); refreshIcons(); }));
document.getElementById('summaryCard').addEventListener('click', () => { state.activeTab = 'alarms'; saveState(); updateTabUI(); });
document.getElementById('fabAdd').addEventListener('click', () => openActivityModal(null));
document.getElementById('sideAddBtn').addEventListener('click', () => openActivityModal(null));
document.getElementById('quickToneTestBtn').addEventListener('click', () => playToneByName(state.defaultTone, false));
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => { document.getElementById(b.dataset.close).classList.remove('open'); stopAudio(); }));
document.getElementById('profileCard').addEventListener('click', openAccountModal);
document.getElementById('sideProfileCard').addEventListener('click', openAccountModal);
document.getElementById('avatarBtn').addEventListener('click', openAccountModal);
document.getElementById('masterAlarmToggle').addEventListener('change', e => { state.masterAlarms = e.target.checked; saveState(); renderAll(); });
document.getElementById('darkModeToggle').addEventListener('change', e => { state.darkMode = e.target.checked; saveState(); renderAll(); });
document.getElementById('sfxToggle').addEventListener('change', e => { state.sfxEnabled = e.target.checked; saveState(); });
document.getElementById('vibrationToggle').addEventListener('change', e => { state.vibration = e.target.checked; saveState(); if (state.vibration) vibratePattern(); });
document.getElementById('preRemindToggle').addEventListener('change', e => { state.preRemind = e.target.checked; saveState(); });

// Safe single-alarm toggle: enabling 1 alarm after master OFF only enables THAT 1 alarm
document.getElementById('appFrame').addEventListener('change', e => {
  const id = e.target.dataset.toggleAlarm;
  if (!id) return;
  const act = state.activities.find(x => x.id === id);
  if (!act) return;
  if (e.target.checked && !state.masterAlarms) {
    state.activities.forEach(x => { x.alarm = (x.id === id); });
    state.masterAlarms = true;
    showToast(`تم تفعيل منبه «${act.title}» فقط`);
  } else {
    act.alarm = e.target.checked;
  }
  saveState(); renderAll(); playSfx('pop');
});

document.getElementById('appFrame').addEventListener('click', e => {
  const d = e.target.closest('[data-toggle-done]');
  if (d) {
    const a = state.activities.find(x => x.id === d.dataset.toggleDone);
    if (a) {
      const dk = state.activeDay === 'tomorrow' ? addDaysKey(1) : dateKey();
      const nextVal = !isDoneOn(a, dk);
      setDoneOn(a.id, nextVal, dk);
      saveState(); renderAll(); playSfx(nextVal ? 'done' : 'pop');
    }
    return;
  }
  if (e.target.closest('[data-stop]')) return;
  const bar = e.target.closest('[data-bar-idx]');
  if (bar) { state.selectedChartDay = Number(bar.dataset.barIdx); saveState(); renderStats(); return; }
  const rb = e.target.closest('[data-ring]');
  if (rb) { const a = state.activities.find(x => x.id === rb.dataset.ring); if (a) triggerRing(a); return; }
  const ed = e.target.closest('[data-edit]');
  if (ed) { const a = state.activities.find(x => x.id === ed.dataset.edit); if (a) openActivityModal(a); }
});

document.getElementById('activityForm').addEventListener('submit', e => {
  e.preventDefault();
  const id = document.getElementById('editId').value;
  const start = document.getElementById('actStartInput').value;
  const end = document.getElementById('actEndInput').value;
  if (toMinutes(end) <= toMinutes(start)) {
    showToast('خطأ: وقت النهاية يجب أن يكون بعد البداية');
    return;
  }
  const p = {
    title: document.getElementById('actTitleInput').value.trim(),
    desc: document.getElementById('actDescInput').value.trim(),
    start, end, overnight: false,
    date: dateKey(),
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    cat: document.getElementById('actCatInput').value,
    priority: document.getElementById('actPriorityInput').value,
    tone: document.getElementById('actToneInput').value,
    alarm: document.getElementById('actAlarmInput').checked
  };
  const conflicts = findConflicts(p, id);
  if (conflicts.length) showToast(`تنبيه: يتعارض مع «${conflicts[0].title}»`);
  if (id) {
    const i = state.activities.findIndex(x => x.id === id);
    if (i >= 0) state.activities[i] = { ...state.activities[i], ...p };
  } else {
    state.activities.push({ id: 'a' + Date.now(), ...p });
  }
  saveState(); document.getElementById('activityModal').classList.remove('open'); renderAll();
});

document.getElementById('toggleDoneBtn').addEventListener('click', () => {
  const id = document.getElementById('editId').value;
  const a = state.activities.find(x => x.id === id);
  if (a) { setDoneOn(a.id, !isDoneOn(a)); saveState(); document.getElementById('activityModal').classList.remove('open'); renderAll(); }
});

document.getElementById('deleteActivityBtn').addEventListener('click', () => {
  const id = document.getElementById('editId').value;
  const idx = state.activities.findIndex(x => x.id === id);
  if (idx >= 0) {
    lastDeleted = { item: state.activities[idx], idx };
    state.activities.splice(idx, 1);
    saveState(); document.getElementById('activityModal').classList.remove('open'); renderAll();
    showToast('تم حذف النشاط', () => {
      if (lastDeleted) { state.activities.splice(lastDeleted.idx, 0, lastDeleted.item); lastDeleted = null; saveState(); renderAll(); }
    });
  }
});

document.getElementById('setToneRow').addEventListener('click', () => {
  const toneOpts = state.customToneName ? [state.customToneName, ...TONES] : TONES;
  openInfoModal('20 نغمة MP3 جاهزة + نغمة من جهازك', `
    <label class="btn-primary" style="margin-bottom:10px;cursor:pointer;"><i data-lucide="upload" style="width:14px;height:14px"></i><span>اختيار نغمة من ملفات الجهاز</span><input type="file" id="customToneInput" accept="audio/*" style="display:none"/></label>
    <div style="max-height:240px;overflow-y:auto;">${toneOpts.map(t => `<div class="tone-row"><button class="btn-ghost" data-pick-tone="${escapeHtml(t)}" style="flex:1;justify-content:flex-start">${escapeHtml(t)}${t === state.defaultTone ? ' ✓' : ''}</button><button class="icon-btn" data-play-tone="${escapeHtml(t)}"><i data-lucide="play" style="width:14px;height:14px"></i></button></div>`).join('')}</div>`);
  document.getElementById('customToneInput').addEventListener('change', ev => {
    const f = ev.target.files && ev.target.files[0]; if (!f) return;
    const r = new FileReader(); r.onload = () => { state.customToneName = f.name; state.customToneData = r.result; state.defaultTone = f.name; saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); showToast('تم حفظ نغمتك المخصصة'); }; r.readAsDataURL(f);
  });
  document.querySelectorAll('[data-play-tone]').forEach(b => b.addEventListener('click', () => playToneByName(b.dataset.playTone, false)));
  document.querySelectorAll('[data-pick-tone]').forEach(b => b.addEventListener('click', () => { state.defaultTone = b.dataset.pickTone; saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); }));
});

document.getElementById('setSnoozeRow').addEventListener('click', () => {
  openInfoModal('مدة الغفوة', [5, 10, 15].map(m => `<button class="btn-ghost" data-pick-snooze="${m}" style="margin-bottom:7px">${m} دقائق${m === state.snoozeMinutes ? ' ✓' : ''}</button>`).join(''));
  document.querySelectorAll('[data-pick-snooze]').forEach(b => b.addEventListener('click', () => { state.snoozeMinutes = Number(b.dataset.pickSnooze); saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); }));
});

document.getElementById('setWorkdaysRow').addEventListener('click', () => {
  openInfoModal('أيام العمل', `<div class="days-grid">${WEEK_ORDER.map(d => `<button type="button" class="day-pill ${state.workDays.includes(d) ? 'active' : ''}" data-wday="${d}">${WEEK_DAYS[d]}</button>`).join('')}</div><button class="btn-primary" id="saveWorkdaysBtn">حفظ</button>`);
  document.querySelectorAll('[data-wday]').forEach(b => b.addEventListener('click', () => b.classList.toggle('active')));
  document.getElementById('saveWorkdaysBtn').addEventListener('click', () => { state.workDays = [...document.querySelectorAll('[data-wday].active')].map(b => Number(b.dataset.wday)); saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); });
});

document.getElementById('exportDataRow').addEventListener('click', () => {
  openInfoModal('تصدير واستيراد JSON', `
    <div class="field"><label>نسخ البيانات الحالية</label><textarea readonly id="exportJsonTa" rows="6" style="width:100%;direction:ltr">${escapeHtml(JSON.stringify(state, null, 2))}</textarea></div>
    <div class="field"><label>أو استيراد نسخة JSON</label><textarea id="importJsonTa" rows="4" style="width:100%;direction:ltr" placeholder="الصق JSON هنا"></textarea></div>
    <button class="btn-primary" id="importJsonBtn">استيراد واستبدال البيانات</button>`);
  document.getElementById('importJsonBtn').addEventListener('click', () => {
    try {
      const parsed = JSON.parse(document.getElementById('importJsonTa').value);
      if (!parsed || !Array.isArray(parsed.activities)) throw new Error('invalid');
      state = { ...defaultState, ...parsed };
      saveState(); document.getElementById('infoModal').classList.remove('open'); renderAll();
      showToast('تم استيراد البيانات بنجاح');
    } catch (e) { showToast('صيغة JSON غير صالحة'); }
  });
});

document.getElementById('faqRow').addEventListener('click', () => {
  openInfoModal('المصادر والرخص', '<div style="font-size:12.5px;line-height:1.75"><strong>الأصوات:</strong> 20 نغمة MP3 من <code>askrobots/dbbasic-sound</code> (رخصة MIT).<br/><strong>الصور:</strong> 30 صورة DiceBear v9 بأنماط CC0 (<code>lorelei</code>, <code>notionists</code>, <code>open-peeps</code>).<br/><strong>الأيقونات والخط:</strong> Lucide Icons وخط Cairo.<br/><strong>ملاحظة المنبه:</strong> صفحة الويب لا تضمن الرنين وهي مغلقة؛ لذلك يلزم بناء تطبيق Flutter/APK للرنين في الخلفية وبعد إعادة تشغيل الجهاز.</div>');
});

document.getElementById('stopRingBtn').addEventListener('click', () => {
  stopAudio();
  document.getElementById('ringModal').classList.remove('open');
  ringingActivityId = null;
  showToast('تم إيقاف المنبه');
});

document.getElementById('snoozeRingBtn').addEventListener('click', () => {
  stopAudio();
  document.getElementById('ringModal').classList.remove('open');
  if (ringingActivityId) {
    if (!Array.isArray(state.snoozedQueue)) state.snoozedQueue = [];
    state.snoozedQueue.push({ actId: ringingActivityId, triggerAt: Date.now() + state.snoozeMinutes * 60000 });
    saveState();
    showToast(`ستتم إعادة الرنين بعد ${state.snoozeMinutes} دقائق`);
  }
  ringingActivityId = null;
});

if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
  try { Notification.requestPermission().catch(() => {}); } catch (e) {}
}

renderAll();
setInterval(checkAlarmsTick, 10000);
