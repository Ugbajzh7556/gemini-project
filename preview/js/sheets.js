// Bottom-sheet forms: activity, habit, account, tones, categories, templates
'use strict';
const val = id => $('#' + id).value.trim();
const pills = (days, sel) => `<div class="pills">${ORDER.map(d => `<button type="button" class="pill ${sel.includes(d) ? 'on' : ''}" data-a="pill" data-v="${d}">${DAYS[d]}</button>`).join('')}</div>`;
const pickedDays = () => $$('#sheetBody .pill.on').map(b => Number(b.dataset.v));
const subRow = (t = { id: uid(), t: '' }) => `<div class="sub-edit" data-sid="${esc(t.id)}"><input value="${esc(t.t)}" placeholder="مهمة فرعية" maxlength="80"><button type="button" class="mini" data-a="sub-del" aria-label="حذف">${ic('x', 14)}</button></div>`;
const toneSelect = sel => `<select id="fTone">${Object.entries(TONES).map(([k, t]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${t.name}</option>`).join('')}<option value="custom" ${sel === 'custom' ? 'selected' : ''}>نغمتي الخاصة</option></select>`;

function activitySheet(a, preset = {}) {
  const isNew = !a;
  const now = new Date(), h = Math.min(22, now.getHours() + 1);
  a = a || act('', preset.start || `${pad(h)}:00`, preset.end || `${pad(h + 1)}:00`, state.categories[0].id, { alarm: true, tone: state.settings.defaultTone, repeat: ALL.slice() });
  const once = !a.repeat.length;
  Sheet.open(isNew ? 'نشاط جديد' : 'تعديل النشاط', `
    <form id="actForm" data-id="${isNew ? '' : a.id}" novalidate>
      <label class="field"><span>العنوان</span><input id="fTitle" value="${esc(a.title)}" maxlength="80" placeholder="مثلاً: مذاكرة رياضيات"></label>
      <label class="field"><span>وصف (اختياري)</span><input id="fDesc" value="${esc(a.desc)}" maxlength="160"></label>
      <div class="cat-pick">${state.categories.map(c => `<button type="button" class="cat ${c.id === catOf(a).id ? 'on' : ''}" style="--c:${c.color}" data-a="cat-pick" data-v="${c.id}">${ic(c.icon, 15)} ${esc(c.name)}</button>`).join('')}</div>
      <div class="two"><label class="field"><span>من</span><input type="time" id="fStart" value="${a.start}" required></label><label class="field"><span>إلى</span><input type="time" id="fEnd" value="${a.end}" required></label></div>
      <p class="muted" id="fHint"></p>
      <div class="seg"><button type="button" class="${once ? '' : 'on'}" data-a="rep" data-v="week">متكرر</button><button type="button" class="${once ? 'on' : ''}" data-a="rep" data-v="once">مرة واحدة</button></div>
      <div id="repWeek" ${once ? 'hidden' : ''}>${pills(a.repeat, once ? ALL : a.repeat)}<div class="row small"><button type="button" class="link" data-a="days-set" data-v="all">كل يوم</button><button type="button" class="link" data-a="days-set" data-v="work">أيام العمل</button></div></div>
      <label class="field" id="repOnce" ${once ? '' : 'hidden'}><span>التاريخ</span><input type="date" id="fDate" value="${a.date || (view.day >= dateKey() ? view.day : dateKey())}"></label>
      <div class="two"><label class="field"><span>الأولوية</span><select id="fPrio"><option value="normal">عادية</option><option value="high" ${a.priority === 'high' ? 'selected' : ''}>مهمة</option></select></label>
      <label class="field"><span>النغمة</span><span class="with-btn">${toneSelect(a.tone)}<button type="button" class="icon-btn" data-a="preview-tone" aria-label="استماع">${ic('play', 14)}</button></span></label></div>
      <label class="set-row"><span class="set-text"><b>تفعيل المنبه</b></span><input type="checkbox" class="native-switch" id="fAlarm" ${a.alarm ? 'checked' : ''}></label>
      <div class="field"><span>المهام الفرعية</span><div id="subList">${a.subtasks.map(subRow).join('')}</div><button type="button" class="link" data-a="sub-add">+ أضف مهمة</button></div>
      <button type="submit" class="btn primary wide">حفظ</button>
      ${isNew ? '' : `<div class="row"><button type="button" class="btn" data-a="dup" data-id="${a.id}">${ic('copy', 14)} تكرار</button><button type="button" class="btn" data-a="skip" data-id="${a.id}">${ic('skip-forward', 14)} ${isSkipped(a, view.day) ? 'إلغاء التخطي' : 'تخطّي'}</button><button type="button" class="btn danger" data-a="delete" data-id="${a.id}">${ic('trash-2', 14)} حذف</button></div>`}
    </form>`, () => Sound.stop());
  timeHint();
}
function timeHint() {
  const s = $('#fStart'), e = $('#fEnd');
  if (!s || !s.value || !e.value) return;
  const a = { start: s.value, end: e.value };
  $('#fHint').textContent = s.value === e.value ? 'وقت البداية والنهاية متطابقان' : `المدة ${fmtDur(durMin(a))}${isOvernight(a) ? ' · ينتهي في اليوم التالي' : ''}`;
}
function saveActivity(form) {
  const id = form.dataset.id, old = state.activities.find(x => x.id === id);
  const title = val('fTitle'), start = val('fStart'), end = val('fEnd');
  if (!title) return toast('اكتب عنوان النشاط');
  if (!start || !end || start === end) return toast('حدد وقت بداية ونهاية مختلفين');
  const once = !$('#repOnce').hidden;
  const repeat = once ? [] : pickedDays();
  if (!once && !repeat.length) return toast('اختر يوماً واحداً على الأقل');
  if (once && !val('fDate')) return toast('اختر التاريخ');
  const data = {
    title, desc: val('fDesc'), start, end, repeat, date: once ? val('fDate') : null,
    cat: ($('#sheetBody .cat.on') || {}).dataset?.v || state.categories[0].id,
    priority: val('fPrio'), tone: val('fTone'), alarm: $('#fAlarm').checked,
    subtasks: $$('#subList .sub-edit').map(r => ({ id: r.dataset.sid, t: $('input', r).value.trim() })).filter(t => t.t)
  };
  const clash = conflicts(data, id);
  const item = old ? Object.assign(old, data) : { id: uid(), since: dateKey(), ...data };
  if (!old) state.activities.push(item);
  markPassed(item);
  save(); Sheet.close(); render();
  toast(clash.length ? `حُفظ، لكنه يتعارض مع «${clash[0].title}»` : 'تم الحفظ');
  if (data.alarm) askNotify();
}

function habitSheet(h) {
  const isNew = !h;
  h = h || { id: '', name: '', icon: 'droplet', color: COLORS[0], target: 1, days: ALL.slice() };
  const icons = ['droplet', 'book-open', 'footprints', 'dumbbell', 'moon', 'heart', 'brain', 'sprout', 'code', 'pencil', 'sun', 'zap'];
  Sheet.open(isNew ? 'عادة جديدة' : 'تعديل العادة', `<form id="habitForm" data-id="${h.id}" novalidate>
    <label class="field"><span>اسم العادة</span><input id="hName" value="${esc(h.name)}" maxlength="50" placeholder="مثلاً: قراءة 10 صفحات"></label>
    <div class="icon-pick">${icons.map(i => `<button type="button" class="${h.icon === i ? 'on' : ''}" data-a="icon-pick" data-v="${i}" aria-label="${i}">${ic(i)}</button>`).join('')}</div>
    <div class="swatches big">${COLORS.map(c => `<button type="button" class="${h.color === c ? 'on' : ''}" style="background:${c}" data-a="color-pick" data-v="${c}" aria-label="${c}"></button>`).join('')}</div>
    <label class="field"><span>كم مرة في اليوم؟</span><input type="number" id="hTarget" min="1" max="30" value="${h.target}"></label>
    ${pills(h.days, h.days)}
    <button type="submit" class="btn primary wide">حفظ</button>
    ${isNew ? '' : `<button type="button" class="btn danger wide" data-a="habit-del" data-id="${h.id}">حذف العادة</button>`}</form>`);
}
function saveHabit(form) {
  const name = val('hName'), days = pickedDays();
  if (!name) return toast('اكتب اسم العادة');
  if (!days.length) return toast('اختر يوماً واحداً على الأقل');
  const data = { name, days, icon: $('.icon-pick .on').dataset.v, color: $('.swatches .on')?.dataset.v || COLORS[0], target: Math.min(30, Math.max(1, Number(val('hTarget')) || 1)) };
  const old = state.habits.find(x => x.id === form.dataset.id);
  if (old) Object.assign(old, data); else state.habits.push({ id: uid(), since: dateKey(), ...data });
  save(); Sheet.close(); render();
}

function accountSheet() {
  const cur = state.profile.avatar;
  const choices = [1, 2, 3, 4, 5, 6].map(i => `avatars/av${i}.jpg`).concat(COLORS.map(c => 'grad:' + c));
  Sheet.open('حسابي', `<div class="avatars">${choices.map(v => {
    const inner = v.startsWith('grad:') ? `<span class="avatar lg" style="background:${v.slice(5)}">${esc(state.profile.name.charAt(0))}</span>` : `<img class="avatar lg" src="${(window.ASSETS && window.ASSETS[v]) || v}" alt="">`;
    return `<button type="button" class="${cur === v ? 'on' : ''}" data-a="avatar" data-v="${v}">${inner}</button>`;
  }).join('')}</div>
    <label class="btn wide">${ic('upload', 14)} صورة من جهازك<input type="file" id="avatarFile" accept="image/*" hidden></label>
    <label class="field"><span>الاسم</span><input id="accName" value="${esc(state.profile.name)}" maxlength="40"></label>
    <label class="field"><span>هدفك</span><input id="accBio" value="${esc(state.profile.bio)}" maxlength="100"></label>
    <button class="btn primary wide" data-a="save-account">حفظ</button>`);
}
// shrink uploads to 256px so they never fill up local storage
function readAvatar(file) {
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const s = Math.min(img.width, img.height);
    c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
    state.profile.avatar = c.toDataURL('image/jpeg', .85);
    URL.revokeObjectURL(url); save(); render(); accountSheet(); toast('تم تحديث الصورة');
  };
  img.onerror = () => toast('تعذّرت قراءة الصورة');
  img.src = url;
}

function tonesSheet() {
  const list = Object.entries(TONES).map(([k, t]) => [k, t.name]).concat([['custom', 'نغمتي الخاصة']]);
  Sheet.open('نغمة المنبه', `${list.map(([k, n]) => `<div class="tone ${state.settings.defaultTone === k ? 'on' : ''}"><button data-a="tone" data-v="${k}">${ic(state.settings.defaultTone === k ? 'circle-check' : 'music', 16)} ${n}</button><button class="icon-btn" data-a="play-tone" data-v="${k}" aria-label="استماع">${ic('play', 14)}</button></div>`).join('')}
    <label class="btn wide">${ic('upload', 14)} اختر ملف صوتي من جهازك<input type="file" id="toneFile" accept="audio/*" hidden></label>
    <label class="set-row"><span class="set-text"><b>تطبيق على كل الأنشطة</b><small>عند اختيار نغمة</small></span><input type="checkbox" class="native-switch" id="toneAll"></label>`, () => Sound.stop());
}

function workdaysSheet() {
  Sheet.open('أيام العمل', `${pills(state.settings.workDays, state.settings.workDays)}<button class="btn primary wide" data-a="save-workdays">حفظ</button>`);
}
function catsSheet() {
  Sheet.open('التصنيفات', `${state.categories.map(c => `<div class="cat-row" data-cid="${c.id}"><input type="color" value="${c.color}" data-cat="color" aria-label="اللون"><select data-cat="icon" aria-label="الأيقونة">${CAT_ICONS.map((i, n) => `<option value="${i}" ${c.icon === i ? 'selected' : ''}>${['كتاب', 'حقيبة', 'حاسوب', 'رياضة', 'قهوة', 'قلب', 'طعام', 'سرير', 'برمجة', 'ناس', 'سيارة', 'تسوق', 'قمر', 'علامة', 'تخرج', 'موسيقى'][n]}</option>`).join('')}</select><input value="${esc(c.name)}" data-cat="name" maxlength="24" aria-label="الاسم"><select data-cat="kind" aria-label="النوع">${[['focus', 'تركيز'], ['other', 'عام'], ['rest', 'راحة']].map(([v, l]) => `<option value="${v}" ${c.kind === v ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="mini" data-a="cat-del" data-id="${c.id}" aria-label="حذف">${ic('trash-2', 14)}</button></div>`).join('')}
    <button class="btn wide" data-a="cat-add">${ic('plus', 14)} تصنيف جديد</button><p class="muted">أنشطة «الراحة» لا تُحسب ضمن نسبة الإنجاز.</p>`, () => render());
}
function templatesSheet() {
  Sheet.open('قوالب جاهزة', `${Object.entries(TEMPLATES).map(([k, t]) => `<div class="card template"><span class="act-icon">${ic(t.icon)}</span><div><b>${t.name}</b><small>${t.desc}</small></div><div class="row"><button class="btn" data-a="tpl" data-v="${k}" data-mode="add">إضافة</button><button class="btn primary" data-a="tpl" data-v="${k}" data-mode="replace">استبدال</button></div></div>`).join('')}<p class="muted">«استبدال» يغيّر جدولك الحالي، ويمكنك التراجع بعده.</p>`);
}
function copyDaySheet(from) {
  Sheet.open(`نسخ جدول ${DAYS[from]}`, `<p class="muted">اختر الأيام التي تريد أن تتكرر فيها أنشطة هذا اليوم.</p>${pills(ALL.filter(d => d !== from), [])}<button class="btn primary wide" data-a="do-copy" data-v="${from}">نسخ</button>`);
}
function aboutSheet() {
  Sheet.open('عن التطبيق', `<div class="about"><p><b>Gemini — منظّم الوقت والمنبهات 3.0</b></p><p>بياناتك محفوظة على جهازك فقط، ولا تُرسل لأي خادم.</p><p>الأيقونات: Lucide (ISC). الاحتفال: canvas-confetti (ISC). خط Cairo (OFL). النغمات مولّدة داخل التطبيق.</p><p>المنبه داخل المتصفح يعمل والصفحة مفتوحة. للرنين المضمون استخدم تصدير التقويم أو نسخة Flutter لاحقاً.</p></div>`);
}
