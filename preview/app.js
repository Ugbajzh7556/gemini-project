const ASSETS = {
  sounds: {
    chime: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/doorbell_chime.mp3',
    wakeup: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/alarm_wake_up.mp3',
    bell: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/simple_bell.mp3',
    timer: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/alarm_timer.mp3',
    message: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/notification_message.mp3',
    complete: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/notification_complete.mp3',
    pop: 'https://raw.githubusercontent.com/askrobots/dbbasic-sound/main/generated_sounds_mp3/notification_pop.mp3'
  },
  avatars: [
    { id: 'av1', label: 'كريم', src: 'https://api.dicebear.com/9.x/lorelei/svg?seed=Karim' },
    { id: 'av2', label: 'علي', src: 'https://api.dicebear.com/9.x/notionists/svg?seed=Ali' },
    { id: 'av3', label: 'سارة', src: 'https://api.dicebear.com/9.x/lorelei/svg?seed=Sara' },
    { id: 'av4', label: 'جيمناي', src: 'https://api.dicebear.com/9.x/open-peeps/svg?seed=Gemini' },
    { id: 'av5', label: 'نور', src: 'https://api.dicebear.com/9.x/notionists/svg?seed=Noor' },
    { id: 'av6', label: 'أمل', src: 'https://api.dicebear.com/9.x/open-peeps/svg?seed=Amal' }
  ]
};

const STORAGE_KEY = 'gemini_schedule_preview_v2';
const WEEK_DAYS = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
const TONE_MAP = { 'شروق هادئ': 'chime', 'طاقة الصباح': 'wakeup', 'رنين لطيف': 'bell', 'تنبيه العمل': 'timer', 'إشعار ناعم': 'message' };
const TONES = Object.keys(TONE_MAP);
const CAT_ICON = { 'دراسة': 'book-open', 'عمل': 'laptop', 'رياضة': 'dumbbell', 'استراحة': 'coffee' };

const defaultState = {
  userName: 'محمد أحمد', userEmail: 'local@device', userBio: 'تنظيم الدراسة والعمل اليومي',
  avatarId: 'av1', customAvatar: null, darkMode: false, sfxEnabled: true, masterAlarms: true,
  defaultTone: 'شروق هادئ', snoozeMinutes: 5, vibration: true, preRemind: true, deviceMode: 'auto',
  workDays: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],
  activeTab: 'home', activeDay: 'today', selectedChartDay: 0,
  weeklyStats: [100, 70, 70, 85, 40, 95, 35],
  activities: [
    { id: 'a1', day: 'today', start: '05:00', end: '07:00', title: 'دراسة ومذاكرة', desc: 'مراجعة الفصل الثالث وتلخيص المواد', cat: 'دراسة', priority: 'high', alarm: true, tone: 'شروق هادئ', done: false },
    { id: 'a2', day: 'today', start: '07:00', end: '08:00', title: 'رياضة وفطور', desc: 'تمارين صباحية وإفطار خفيف', cat: 'رياضة', priority: 'normal', alarm: false, tone: 'طاقة الصباح', done: true },
    { id: 'a3', day: 'today', start: '08:00', end: '09:00', title: 'استراحة وقهوة', desc: 'وقت مستقطع للاسترخاء', cat: 'استراحة', priority: 'normal', alarm: false, tone: 'رنين لطيف', done: false },
    { id: 'a4', day: 'today', start: '09:00', end: '13:00', title: 'العمل / الدوام', desc: 'مهام المشروع والاجتماعات', cat: 'عمل', priority: 'high', alarm: true, tone: 'تنبيه العمل', done: false },
    { id: 'a5', day: 'today', start: '13:00', end: '14:00', title: 'غداء وراحة', desc: 'استراحة الغداء والصلاة', cat: 'استراحة', priority: 'normal', alarm: true, tone: 'إشعار ناعم', done: false },
    { id: 'a6', day: 'today', start: '14:00', end: '16:00', title: 'دراسة وتطوير مهارات', desc: 'دورة البرمجة والقراءة', cat: 'دراسة', priority: 'normal', alarm: false, tone: 'شروق هادئ', done: false },
    { id: 't1', day: 'tomorrow', start: '06:00', end: '07:30', title: 'مراجعة سريعة', desc: 'تحضير ملاحظات الاجتماع الصباحي', cat: 'دراسة', priority: 'high', alarm: true, tone: 'شروق هادئ', done: false },
    { id: 't2', day: 'tomorrow', start: '09:00', end: '12:30', title: 'تطوير واجهة التطبيق', desc: 'تجهيز شاشات الجدول والمنبهات', cat: 'عمل', priority: 'high', alarm: true, tone: 'تنبيه العمل', done: false }
  ]
};

let state = loadState();
let currentAudio = null;

function loadState() {
  try { const raw = localStorage.getItem(STORAGE_KEY); if (raw) return { ...defaultState, ...JSON.parse(raw) }; } catch (e) {}
  return JSON.parse(JSON.stringify(defaultState));
}
function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {} }
function getAvatarSrc() { return state.customAvatar || (ASSETS.avatars.find(a => a.id === state.avatarId) || ASSETS.avatars[0]).src; }
function refreshIcons() { if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); }
function isAlarmActive(act) { return !!(state.masterAlarms && act && act.alarm && !act.done); }
function isCountedActivity(act) { return act.cat !== 'استراحة'; }
function isFocusActivity(act) { return act.cat === 'دراسة' || act.cat === 'عمل'; }
function toMinutes(hhmm) { const [h, m] = (hhmm || '00:00').split(':').map(Number); return h * 60 + m; }
function getActivityStatus(act) {
  if (act.done) return 'done';
  if (act.day !== 'today') return 'upcoming';
  const now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes();
  const s = toMinutes(act.start), e = toMinutes(act.end);
  if (nowMin >= s && nowMin < e) return 'active';
  if (nowMin >= e) return 'missed';
  return 'upcoming';
}
function calcMinutes(s, e) { const d = toMinutes(e) - toMinutes(s); return d > 0 ? d : 60; }
function formatTimeAr(hhmm) { const [hS, mS] = hhmm.split(':'); let h = parseInt(hS, 10); const p = h >= 12 ? 'م' : 'ص'; h = h % 12 || 12; return `${String(h).padStart(2, '0')}:${mS} ${p}`; }
function durationLabel(s, e) { const mins = calcMinutes(s, e), h = Math.floor(mins / 60), m = mins % 60; if (h === 2 && !m) return 'ساعتان'; if (h === 1 && !m) return 'ساعة'; if (h && !m) return `${h} ساعات`; return h ? `${h} س ${m} د` : `${m} د`; }
function playMp3(key, loop = false) {
  try {
    if (currentAudio) { currentAudio.pause(); currentAudio.currentTime = 0; }
    const a = new Audio(ASSETS.sounds[key] || ASSETS.sounds.chime);
    a.volume = loop ? 0.9 : 0.72; a.loop = loop; currentAudio = a; a.play().catch(() => {});
  } catch (e) {}
}
function playSfx(t) { if (state.sfxEnabled) playMp3(t === 'done' ? 'complete' : 'pop', false); }
function playToneByName(n, loop = false) { playMp3(TONE_MAP[n] || 'chime', loop); }
function stopAudio() { if (currentAudio) { currentAudio.pause(); currentAudio.currentTime = 0; currentAudio = null; } }
function showToast(msg) { const el = document.getElementById('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2200); }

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
  document.getElementById('workdaysDesc').textContent = state.workDays.join('، ');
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
  const todayActs = state.activities.filter(a => a.day === 'today').sort((a, b) => a.start.localeCompare(b.start));
  const counted = todayActs.filter(isCountedActivity);
  const doneCount = counted.filter(a => a.done).length;
  const pct = counted.length ? Math.round((doneCount / counted.length) * 100) : 0;
  const offset = 201.06 * (1 - pct / 100);
  ['homeRing', 'deskHomeRing'].forEach(id => { document.getElementById(id).style.strokeDashoffset = offset; });
  ['homePct', 'deskHomePct'].forEach(id => { document.getElementById(id).textContent = `${pct}%`; });
  document.getElementById('deskDoneBadge').textContent = `${doneCount} / ${counted.length}`;
  const activeAlarms = todayActs.filter(isAlarmActive);
  const rem = activeAlarms.length ? `${activeAlarms.length} منبهات متبقية` : 'لا توجد منبهات متبقية';
  const nxt = activeAlarms.length ? formatTimeAr(activeAlarms[0].start) : 'غير محدد';
  document.getElementById('remainingAlarmsPill').textContent = rem;
  document.getElementById('nextAlarmPill').textContent = `المنبه القادم: ${nxt}`;
  document.getElementById('deskRemainingPill').textContent = rem;
  document.getElementById('deskNextPill').textContent = nxt;
  document.querySelectorAll('#dayTabs .seg-tab').forEach(b => b.classList.toggle('active', b.dataset.day === state.activeDay));
  const container = document.getElementById('homeListContainer');
  if (state.activeDay === 'week') {
    container.innerHTML = WEEK_DAYS.map((d, i) => `<div class="card week-day-card"><div><div class="week-day-name">${d}</div><div class="week-day-sub">${state.workDays.includes(d) ? 'يوم عمل' : 'عطلة'}</div></div><span class="chart-badge">${state.weeklyStats[i]}%</span></div>`).join('');
    return;
  }
  const list = state.activities.filter(a => a.day === state.activeDay).sort((a, b) => a.start.localeCompare(b.start));
  if (!list.length) { container.innerHTML = '<div class="empty-state">لا توجد أنشطة مجدولة بعد.</div>'; return; }
  container.innerHTML = `<div class="timeline">${list.map(a => {
    const st = getActivityStatus(a);
    const cls = st === 'done' ? 'is-done' : (st === 'active' ? 'is-active' : (st === 'missed' ? 'is-missed' : ''));
    return `<div class="timeline-item ${cls}"><span class="tl-dot"></span><div class="activity-card" data-edit="${a.id}"><div class="act-row"><div class="act-body">
      <div class="time-pill"><i data-lucide="clock" style="width:11px;height:11px"></i><span>${formatTimeAr(a.start)} - ${formatTimeAr(a.end)}</span></div>
      <div class="act-title"><span class="cat-ico"><i data-lucide="${CAT_ICON[a.cat] || 'bookmark'}" style="width:13px;height:13px"></i></span><span>${a.title}</span></div>
      <div class="act-desc">${a.desc || ''}</div>
      <div class="act-meta">
        <span class="chip">${durationLabel(a.start, a.end)}${a.priority === 'high' ? ' | أولوية' : ''}</span>
        ${st === 'active' ? '<span class="chip now"><i data-lucide="radio" style="width:11px;height:11px"></i><span>جارٍ الآن</span></span>' : ''}
        ${st === 'missed' ? '<span class="chip missed"><i data-lucide="alert-circle" style="width:11px;height:11px"></i><span>فاتك</span></span>' : ''}
        ${isAlarmActive(a) ? '<span class="chip alarm"><i data-lucide="bell-ring" style="width:11px;height:11px"></i><span>منبه نشط</span></span>' : ''}
        ${a.done ? '<span class="chip done"><i data-lucide="check" style="width:11px;height:11px"></i><span>تم</span></span>' : ''}
      </div></div>
      <div class="act-controls" data-stop="1">
        <label class="switch"><input type="checkbox" data-toggle-alarm="${a.id}" ${state.masterAlarms && a.alarm ? 'checked' : ''} /><span class="slider"></span></label>
        <button type="button" class="done-btn ${a.done ? 'is-done' : ''}" data-toggle-done="${a.id}"><i data-lucide="check" style="width:16px;height:16px"></i></button>
      </div></div></div></div>`;
  }).join('')}</div>`;
}

function renderAlarms() {
  const list = [...state.activities].sort((a, b) => a.start.localeCompare(b.start));
  document.getElementById('alarmsList').innerHTML = list.map(a => `<div class="card alarm-card" style="opacity:${state.masterAlarms && a.alarm ? 1 : 0.72}">
    <button class="icon-btn" data-ring="${a.id}"><i data-lucide="play" style="width:14px;height:14px"></i></button>
    <div class="alarm-main" data-edit="${a.id}"><div class="alarm-time">${formatTimeAr(a.start)}</div><div class="alarm-name">${a.title}</div><div class="alarm-tone"><i data-lucide="music" style="width:11px;height:11px"></i><span>${a.tone} • ${a.day === 'today' ? 'اليوم' : 'غداً'}</span></div></div>
    <label class="switch"><input type="checkbox" data-toggle-alarm="${a.id}" ${state.masterAlarms && a.alarm ? 'checked' : ''} /><span class="slider"></span></label>
  </div>`).join('');
}

function renderStats() {
  const avg = Math.round(state.weeklyStats.reduce((a, b) => a + b, 0) / state.weeklyStats.length);
  document.getElementById('statsPct').textContent = `${avg}%`;
  document.getElementById('statsRingTxt').textContent = `${avg}%`;
  document.getElementById('statsRing').style.strokeDashoffset = 201.06 * (1 - avg / 100);
  let focusDoneMin = 0, swMin = 0, brMin = 0;
  state.activities.filter(a => a.day === 'today').forEach(a => {
    const m = calcMinutes(a.start, a.end);
    if (a.cat === 'استراحة') brMin += m; else swMin += m;
    if (a.done && isFocusActivity(a)) focusDoneMin += m;
  });
  document.getElementById('studyWorkHours').textContent = `${(swMin / 60).toFixed(swMin % 60 ? 1 : 0)} ساعة دراسة وعمل اليوم`;
  document.getElementById('breakHours').textContent = `${(brMin / 60).toFixed(brMin % 60 ? 1 : 0)} ساعة استراحة اليوم`;
  document.getElementById('focusHoursVal').textContent = `${(focusDoneMin / 60).toFixed(focusDoneMin % 60 ? 1 : 0)} ساعة`;
  const counted = state.activities.filter(a => a.day === 'today' && isCountedActivity(a));
  document.getElementById('completedRatioBadge').textContent = `${counted.filter(a => a.done).length}/${counted.length} اليوم (دون الاستراحات)`;
  document.getElementById('weeklyBarChart').innerHTML = WEEK_DAYS.map((d, i) => `<div class="bar-col ${state.selectedChartDay === i ? 'selected' : ''}" data-bar-idx="${i}"><div class="bar-val">${state.weeklyStats[i]}%</div><div class="bar-track"><div class="bar-fill" style="height:${state.weeklyStats[i]}%"></div></div><div class="bar-day">${d}</div></div>`).join('');
  document.getElementById('chartSelectedBadge').textContent = `${WEEK_DAYS[state.selectedChartDay]}: ${state.weeklyStats[state.selectedChartDay]}%`;
}

function openActivityModal(act = null) {
  document.getElementById('editId').value = act ? act.id : '';
  document.getElementById('modalTitleText').textContent = act ? 'تعديل النشاط' : 'إضافة نشاط ومنبه جديد';
  document.getElementById('actTitleInput').value = act ? act.title : '';
  document.getElementById('actDescInput').value = act ? (act.desc || '') : '';
  document.getElementById('actStartInput').value = act ? act.start : '16:00';
  document.getElementById('actEndInput').value = act ? act.end : '17:00';
  document.getElementById('actDayInput').value = act ? act.day : (state.activeDay === 'tomorrow' ? 'tomorrow' : 'today');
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
  openInfoModal('تعديل الحساب المحلي', `
    <div class="avatar-grid">${ASSETS.avatars.map(av => `<div class="avatar-choice ${!customData && pickedId === av.id ? 'active' : ''}" data-pick-av="${av.id}"><img src="${av.src}" alt="${av.label}"/><span>${av.label}</span></div>`).join('')}</div>
    <div class="field"><label>الاسم</label><input id="accNameInput" value="${state.userName}"/></div>
    <div class="field"><label>الهدف اليومي</label><input id="accBioInput" value="${state.userBio || ''}"/></div>
    <button class="btn-primary" id="saveAccountBtn">حفظ</button>`);
  document.querySelectorAll('[data-pick-av]').forEach(el => el.addEventListener('click', () => { pickedId = el.dataset.pickAv; customData = null; document.querySelectorAll('[data-pick-av]').forEach(x => x.classList.remove('active')); el.classList.add('active'); }));
  document.getElementById('saveAccountBtn').addEventListener('click', () => { state.userName = document.getElementById('accNameInput').value.trim() || state.userName; state.userBio = document.getElementById('accBioInput').value.trim(); state.avatarId = pickedId; saveState(); document.getElementById('infoModal').classList.remove('open'); renderAll(); });
}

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
document.getElementById('vibrationToggle').addEventListener('change', e => { state.vibration = e.target.checked; saveState(); });
document.getElementById('preRemindToggle').addEventListener('change', e => { state.preRemind = e.target.checked; saveState(); });

document.getElementById('appFrame').addEventListener('change', e => {
  const id = e.target.dataset.toggleAlarm;
  if (id) { const a = state.activities.find(x => x.id === id); if (a) { a.alarm = e.target.checked; if (a.alarm) state.masterAlarms = true; saveState(); renderAll(); playSfx('pop'); } }
});
document.getElementById('appFrame').addEventListener('click', e => {
  const d = e.target.closest('[data-toggle-done]');
  if (d) { const a = state.activities.find(x => x.id === d.dataset.toggleDone); if (a) { a.done = !a.done; saveState(); renderAll(); playSfx(a.done ? 'done' : 'pop'); } return; }
  if (e.target.closest('[data-stop]')) return;
  const bar = e.target.closest('[data-bar-idx]');
  if (bar) { state.selectedChartDay = Number(bar.dataset.barIdx); saveState(); renderStats(); return; }
  const rb = e.target.closest('[data-ring]');
  if (rb) { const a = state.activities.find(x => x.id === rb.dataset.ring); if (a) { document.getElementById('ringTime').textContent = formatTimeAr(a.start); document.getElementById('ringTitle').textContent = a.title; document.getElementById('ringTone').textContent = `نغمة: ${a.tone}`; document.getElementById('snoozeRingBtn').textContent = `غفوة لمدة ${state.snoozeMinutes} دقائق`; document.getElementById('ringModal').classList.add('open'); playToneByName(a.tone, true); } return; }
  const ed = e.target.closest('[data-edit]');
  if (ed) { const a = state.activities.find(x => x.id === ed.dataset.edit); if (a) openActivityModal(a); }
});
document.getElementById('activityForm').addEventListener('submit', e => {
  e.preventDefault();
  const id = document.getElementById('editId').value;
  const p = { title: document.getElementById('actTitleInput').value.trim(), desc: document.getElementById('actDescInput').value.trim(), start: document.getElementById('actStartInput').value, end: document.getElementById('actEndInput').value, day: document.getElementById('actDayInput').value, cat: document.getElementById('actCatInput').value, priority: document.getElementById('actPriorityInput').value, tone: document.getElementById('actToneInput').value, alarm: document.getElementById('actAlarmInput').checked };
  if (id) { const i = state.activities.findIndex(x => x.id === id); if (i >= 0) state.activities[i] = { ...state.activities[i], ...p }; }
  else state.activities.push({ id: 'a' + Date.now(), ...p, done: false });
  saveState(); document.getElementById('activityModal').classList.remove('open'); renderAll();
});
document.getElementById('toggleDoneBtn').addEventListener('click', () => { const a = state.activities.find(x => x.id === document.getElementById('editId').value); if (a) { a.done = !a.done; saveState(); document.getElementById('activityModal').classList.remove('open'); renderAll(); } });
document.getElementById('deleteActivityBtn').addEventListener('click', () => { const id = document.getElementById('editId').value; state.activities = state.activities.filter(x => x.id !== id); saveState(); document.getElementById('activityModal').classList.remove('open'); renderAll(); });
document.getElementById('setToneRow').addEventListener('click', () => {
  openInfoModal('نغمات المنبه (MIT)', TONES.map(t => `<div class="tone-row"><button class="btn-ghost" data-pick-tone="${t}" style="flex:1;justify-content:flex-start">${t}${t === state.defaultTone ? ' ✓' : ''}</button><button class="icon-btn" data-play-tone="${t}"><i data-lucide="play" style="width:14px;height:14px"></i></button></div>`).join(''));
  document.querySelectorAll('[data-play-tone]').forEach(b => b.addEventListener('click', () => playToneByName(b.dataset.playTone, false)));
  document.querySelectorAll('[data-pick-tone]').forEach(b => b.addEventListener('click', () => { state.defaultTone = b.dataset.pickTone; saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); }));
});
document.getElementById('setSnoozeRow').addEventListener('click', () => {
  openInfoModal('مدة الغفوة', [5, 10, 15].map(m => `<button class="btn-ghost" data-pick-snooze="${m}" style="margin-bottom:7px">${m} دقائق${m === state.snoozeMinutes ? ' ✓' : ''}</button>`).join(''));
  document.querySelectorAll('[data-pick-snooze]').forEach(b => b.addEventListener('click', () => { state.snoozeMinutes = Number(b.dataset.pickSnooze); saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); }));
});
document.getElementById('setWorkdaysRow').addEventListener('click', () => {
  openInfoModal('أيام العمل', `<div class="days-grid">${WEEK_DAYS.map(d => `<button type="button" class="day-pill ${state.workDays.includes(d) ? 'active' : ''}" data-wday="${d}">${d}</button>`).join('')}</div><button class="btn-primary" id="saveWorkdaysBtn">حفظ</button>`);
  document.querySelectorAll('[data-wday]').forEach(b => b.addEventListener('click', () => b.classList.toggle('active')));
  document.getElementById('saveWorkdaysBtn').addEventListener('click', () => { state.workDays = [...document.querySelectorAll('[data-wday].active')].map(b => b.dataset.wday); saveState(); renderAll(); document.getElementById('infoModal').classList.remove('open'); });
});
document.getElementById('exportDataRow').addEventListener('click', () => openInfoModal('تصدير JSON', `<textarea readonly rows="7" style="width:100%;direction:ltr">${JSON.stringify(state, null, 2)}</textarea>`));
document.getElementById('faqRow').addEventListener('click', () => openInfoModal('المصادر والرخص', '<div style="font-size:12.5px;line-height:1.7">الأيقونات: Lucide Icons • الخط: Cairo • النغمات (7 حالياً): askrobots/dbbasic-sound (MIT) • الصور الشخصية في هذه النسخة: روابط DiceBear CC0 (مؤقتة لحين تضمين 30 صورة محلياً).</div>'));
document.getElementById('stopRingBtn').addEventListener('click', () => { stopAudio(); document.getElementById('ringModal').classList.remove('open'); showToast('تم إيقاف المنبه'); });
document.getElementById('snoozeRingBtn').addEventListener('click', () => { stopAudio(); document.getElementById('ringModal').classList.remove('open'); showToast(`غفوة ${state.snoozeMinutes} دقائق`); });

renderAll();
