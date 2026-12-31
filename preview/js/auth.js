// Professional Auth UI + Supabase REST/Auth Sync client (Email, Phone OTP, Google OAuth, Guest)
'use strict';
const Auth = (() => {
  const SESSION_KEY = 'gemini_auth_session_v1';
  const CFG_KEY = 'gemini_supabase_config_v1';
  const GUEST_KEY = 'gemini_guest_mode_v1';

  let mode = 'login'; // 'login' | 'signup' | 'phone' | 'reset'
  let phoneStep = 'send'; // 'send' | 'verify'
  let pendingPhone = '';
  let busy = false;
  let showPass = false;
  let lastSync = null;
  let syncState = 'idle'; // 'idle' | 'syncing' | 'ok' | 'error'
  let session = loadJson(SESSION_KEY);
  let guest = localStorage.getItem(GUEST_KEY) === '1';

  function loadJson(k) {
    try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; }
  }
  function getConfig() {
    const saved = loadJson(CFG_KEY) || {};
    const base = window.GEMINI_CONFIG || {};
    const url = (saved.url || base.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const key = (saved.anonKey || base.SUPABASE_ANON_KEY || '').trim();
    const redirect = (saved.redirect || base.REDIRECT_URL || (location.origin + location.pathname)).trim();
    return { url, key, redirect, ok: Boolean(url && key && /^https:\/\/.+/.test(url)) };
  }
  function saveConfig(url, anonKey) {
    const clean = (url || '').trim().replace(/\/+$/, '');
    if (clean && !/^https:\/\/.+/.test(clean)) return { error: 'الرابط يجب أن يبدأ بـ https://' };
    localStorage.setItem(CFG_KEY, JSON.stringify({ url: clean, anonKey: (anonKey || '').trim() }));
    renderOverlay();
    return { ok: true };
  }

  function saveSession(data) {
    if (!data || !data.access_token) {
      session = null;
      localStorage.removeItem(SESSION_KEY);
      return;
    }
    session = {
      access_token: data.access_token,
      refresh_token: data.refresh_token || session?.refresh_token || '',
      expires_at: data.expires_at ? data.expires_at * 1000 : Date.now() + ((data.expires_in || 3600) * 1000),
      user: data.user || session?.user || null
    };
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    guest = false;
    localStorage.removeItem(GUEST_KEY);
    if (session.user?.user_metadata?.full_name && typeof state !== 'undefined') {
      state.profile.name = session.user.user_metadata.full_name;
      if (typeof save === 'function') save();
    }
  }

  function translateError(msg = '') {
    const m = String(msg).toLowerCase();
    if (m.includes('invalid login')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
    if (m.includes('already registered') || m.includes('already exists')) return 'هذا الحساب مسجّل مسبقاً، جرّب تسجيل الدخول';
    if (m.includes('email not confirmed')) return 'يرجى تأكيد بريدك الإلكتروني أولاً من صندوق الوارد';
    if (m.includes('phone provider') || m.includes('sms provider') || m.includes('unsupported phone')) return 'تسجيل الهاتف يحتاج ربط مزود SMS (مثل Twilio) في إعدادات Supabase';
    if (m.includes('provider is not enabled') || m.includes('google')) return 'دخول Google يحتاج إدخال Client ID وSecret في لوحة تحكم Supabase';
    if (m.includes('token has expired') || m.includes('invalid otp')) return 'رمز التحقق غير صحيح أو انتهت صلاحيته';
    if (m.includes('password should be at least')) return 'كلمة المرور يجب أن تكون 6 أحرف على الأقل';
    if (m.includes('rate limit')) return 'محاولات كثيرة، انتظر لحظة ثم أعد المحاولة';
    if (m.includes('failed to fetch') || m.includes('network')) return 'تعذّر الاتصال بالخادم، تحقق من الإنترنت أو رابط Supabase';
    return msg || 'حدث خطأ غير متوقع، حاول مرة أخرى';
  }

  async function api(path, opts = {}) {
    const cfg = getConfig();
    if (!cfg.ok) throw new Error('يرجى إعداد رابط ومفتاح Supabase أولاً');
    const headers = { apikey: cfg.key, 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (opts.auth && session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
    const res = await fetch(cfg.url + path, { ...opts, headers });
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch (e) {}
    if (!res.ok) throw new Error(translateError(json?.msg || json?.error_description || json?.message || res.statusText));
    return json;
  }

  async function ensureToken() {
    if (!session) return false;
    if (session.expires_at && Date.now() < session.expires_at - 60000) return true;
    if (!session.refresh_token) return false;
    try {
      const data = await api('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: session.refresh_token })
      });
      saveSession(data);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function signIn(email, password) {
    const data = await api('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    saveSession(data);
    closeOverlay();
    await pullState(true);
    if (typeof render === 'function') render();
    toast('أهلاً بعودتك! تم تسجيل الدخول');
  }

  async function signUp(name, email, password) {
    const data = await api('/auth/v1/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, data: { full_name: name } })
    });
    if (data.access_token) {
      saveSession(data);
      closeOverlay();
      await pushState(true);
      if (typeof render === 'function') render();
      toast('تم إنشاء حسابك وربطه بالسحابة 🎉');
    } else {
      setMsg('تم إنشاء الحساب! تحقق من بريدك الإلكتروني لتأكيد الدخول.', 'ok');
    }
  }

  async function sendPhoneOtp(phone) {
    await api('/auth/v1/otp', {
      method: 'POST',
      body: JSON.stringify({ phone, create_user: true })
    });
    pendingPhone = phone;
    phoneStep = 'verify';
    renderOverlay();
    setMsg(`أرسلنا رمز تحقق (OTP) إلى ${phone}`, 'ok');
  }

  async function verifyPhoneOtp(token) {
    const data = await api('/auth/v1/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: pendingPhone, token, type: 'sms' })
    });
    saveSession(data);
    phoneStep = 'send';
    closeOverlay();
    await pullState(true);
    if (typeof render === 'function') render();
    toast('تم تأكيد رقم الهاتف وتسجيل الدخول 🎉');
  }

  async function resetPassword(email) {
    const cfg = getConfig();
    await api('/auth/v1/recover', {
      method: 'POST',
      body: JSON.stringify({ email, redirect_to: cfg.redirect })
    });
    setMsg('أرسلنا رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.', 'ok');
  }

  function signInGoogle() {
    const cfg = getConfig();
    if (!cfg.ok) {
      setMsg('أضف رابط ومفتاح Supabase أولاً من زر «إعداد السحابة» بالأسفل لتفعيل دخول Google.', 'err');
      return;
    }
    const u = `${cfg.url}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(cfg.redirect)}`;
    location.href = u;
  }

  function continueAsGuest() {
    guest = true;
    localStorage.setItem(GUEST_KEY, '1');
    closeOverlay();
    if (typeof render === 'function') render();
    toast('دخلت كضيف — بياناتك محفوظة محلياً على الجهاز');
  }

  async function signOut() {
    try {
      if (session?.access_token && getConfig().ok) {
        await api('/auth/v1/logout', { method: 'POST', auth: true }).catch(() => {});
      }
    } finally {
      saveSession(null);
      localStorage.removeItem(GUEST_KEY);
      guest = false;
      syncState = 'idle';
      lastSync = null;
      if (typeof render === 'function') render();
      openOverlay('login');
      toast('تم تسجيل الخروج');
    }
  }

  async function pushState(silent = false) {
    if (!session || !getConfig().ok) return false;
    if (!(await ensureToken())) return false;
    syncState = 'syncing';
    if (!silent && typeof render === 'function') render();
    try {
      const uid = session.user?.id;
      if (!uid) throw new Error('جلسة غير مكتملة');
      await api('/rest/v1/user_sync_snapshots?on_conflict=user_id', {
        method: 'POST',
        auth: true,
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ user_id: uid, schema_version: 3, payload: state })
      });
      await api(`/rest/v1/profiles?id=eq.${encodeURIComponent(uid)}`, {
        method: 'PATCH',
        auth: true,
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ display_name: state.profile.name, bio: state.profile.bio })
      }).catch(() => {});
      syncState = 'ok';
      lastSync = new Date();
      if (!silent) toast('تمت المزامنة وحفظ بياناتك في Supabase');
      if (typeof render === 'function') render();
      return true;
    } catch (e) {
      syncState = 'error';
      if (!silent) toast('تعذّرت المزامنة: ' + e.message);
      if (typeof render === 'function') render();
      return false;
    }
  }

  async function pullState(silent = false) {
    if (!session || !getConfig().ok) return false;
    if (!(await ensureToken())) return false;
    syncState = 'syncing';
    try {
      const uid = session.user?.id;
      const rows = await api(`/rest/v1/user_sync_snapshots?user_id=eq.${encodeURIComponent(uid)}&select=payload,updated_at`, {
        method: 'GET',
        auth: true
      });
      if (rows && rows[0] && rows[0].payload) {
        state = normalize(rows[0].payload);
        save();
        if (typeof render === 'function') render();
        lastSync = new Date(rows[0].updated_at || Date.now());
        if (!silent) toast('تم جلب أحدث بياناتك من السحابة');
      } else {
        await pushState(true);
      }
      syncState = 'ok';
      if (typeof render === 'function') render();
      return true;
    } catch (e) {
      syncState = 'error';
      if (!silent) toast('تعذّر جلب البيانات: ' + e.message);
      if (typeof render === 'function') render();
      return false;
    }
  }

  function checkOAuthHash() {
    if (!location.hash || !location.hash.includes('access_token=')) return false;
    const p = new URLSearchParams(location.hash.slice(1));
    const access_token = p.get('access_token');
    if (!access_token) return false;
    saveSession({
      access_token,
      refresh_token: p.get('refresh_token') || '',
      expires_in: Number(p.get('expires_in') || 3600)
    });
    history.replaceState(null, '', location.pathname + location.search);
    api('/auth/v1/user', { method: 'GET', auth: true })
      .then(u => {
        if (session) { session.user = u; localStorage.setItem(SESSION_KEY, JSON.stringify(session)); }
        pullState(true);
      }).catch(() => {});
    return true;
  }

  /* ---------- UI Overlay ---------- */
  function setMsg(text, kind = '') {
    const el = $('#authMsg');
    if (!el) return;
    el.textContent = text;
    el.className = 'auth-msg' + (kind ? ' ' + kind : '');
    el.hidden = !text;
  }

  function passStrength(p) {
    let score = 0;
    if (p.length >= 6) score++;
    if (p.length >= 10) score++;
    if (/[A-Z0-9]/.test(p)) score++;
    if (/[^A-Za-z0-9]/.test(p)) score++;
    return score;
  }

  function googleIcon() {
    return `<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.27c0-.85-.07-1.47-.22-2.12H12v3.85h6.62c-.13.96-.85 2.4-2.46 3.37l-.02.15 3.57 2.71.25.02c2.27-2.06 3.54-5.09 3.54-7.98z"/><path fill="#34A853" d="M12 24c3.24 0 5.96-1.05 7.95-2.85l-3.79-2.88c-1.01.69-2.37 1.18-4.16 1.18-3.17 0-5.87-2.06-6.83-4.91l-.14.01-3.71 2.82-.05.13C3.25 21.37 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.17 14.54A7.18 7.18 0 0 1 4.78 12c0-.88.16-1.74.38-2.54l-.01-.17L1.4 6.43l-.12.06A11.9 11.9 0 0 0 0 12c0 1.94.47 3.77 1.28 5.51l3.89-2.97z"/><path fill="#EA4335" d="M12 4.55c2.25 0 3.77.96 4.64 1.76l3.38-3.24C17.95 1.16 15.24 0 12 0 7.31 0 3.25 2.63 1.28 6.49l3.88 2.97C6.13 6.61 8.83 4.55 12 4.55z"/></svg>`;
  }

  function renderOverlay() {
    const wrap = $('#authOverlay');
    if (!wrap) return;
    const cfg = getConfig();
    const isSignup = mode === 'signup', isPhone = mode === 'phone', isReset = mode === 'reset';
    const subtitle = isReset ? 'استعادة حسابك عبر البريد'
      : isPhone ? (phoneStep === 'verify' ? 'أدخل رمز التحقق المرسل لهاتفك' : 'سجّل دخولك برقم الهاتف (SMS OTP)')
      : isSignup ? 'أنشئ حسابك وابدأ بتنظيم يومك'
      : 'سجّل دخولك لمزامنة جدولك ومنبهاتك';

    const formBody = isPhone
      ? (phoneStep === 'send'
          ? `<label class="auth-field"><span>رقم الهاتف (مع رمز الدولة)</span><div class="auth-in">${ic('shield-check', 17)}<input id="authPhone" type="tel" dir="ltr" placeholder="+9647701234567" autocomplete="tel" required></div></label>`
          : `<label class="auth-field"><span>رمز التحقق (6 أرقام)</span><div class="auth-in">${ic('shield-check', 17)}<input id="authOtp" type="text" inputmode="numeric" dir="ltr" maxlength="6" placeholder="123456" autocomplete="one-time-code" required></div></label>
             <div class="auth-row"><button type="button" class="auth-link" data-auth="phone-back">تغيير الرقم</button></div>`)
      : `${isSignup ? `<label class="auth-field"><span>الاسم الكامل</span><div class="auth-in">${ic('user', 17)}<input id="authName" type="text" placeholder="مثلاً: محمد أحمد" autocomplete="name" required></div></label>` : ''}
         <label class="auth-field"><span>البريد الإلكتروني</span><div class="auth-in">${ic('info', 17)}<input id="authEmail" type="email" dir="ltr" placeholder="name@example.com" autocomplete="email" required></div></label>
         ${isReset ? '' : `<label class="auth-field"><span>كلمة المرور</span><div class="auth-in">${ic('shield-check', 17)}<input id="authPass" type="${showPass ? 'text' : 'password'}" dir="ltr" placeholder="••••••••" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required><button type="button" class="auth-eye" data-auth="eye" aria-label="إظهار كلمة المرور">${showPass ? 'إخفاء' : 'إظهار'}</button></div>${isSignup ? '<div class="pw-meter" id="pwMeter"><i></i></div>' : ''}</label>`}
         ${!isSignup && !isReset ? `<div class="auth-row"><button type="button" class="auth-link" data-auth="mode" data-v="reset">نسيت كلمة المرور؟</button></div>` : ''}`;

    const submitText = isReset ? 'إرسال رابط الاستعادة'
      : isPhone ? (phoneStep === 'verify' ? 'تأكيد الرمز والدخول' : 'إرسال رمز التحقق')
      : isSignup ? 'إنشاء الحساب' : 'دخول';

    wrap.innerHTML = `
      <div class="auth-bg" aria-hidden="true"><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i></div>
      <div class="auth-card" role="dialog" aria-labelledby="authTitle">
        <div class="auth-top">
          <div class="auth-logo">${ic('alarm-clock', 26)}</div>
          <h1 id="authTitle">Gemini</h1>
          <p>${subtitle}</p>
        </div>

        <div class="auth-status ${cfg.ok ? 'ok' : ''}">
          <i></i>${cfg.ok ? 'متصل بمشروع Supabase' : 'جاهز للربط بـ Supabase (أو ادخل كضيف)'}
        </div>

        ${isReset ? '' : `<div class="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected="${mode === 'login'}" class="${mode === 'login' ? 'on' : ''}" data-auth="mode" data-v="login">دخول</button>
          <button type="button" role="tab" aria-selected="${mode === 'signup'}" class="${mode === 'signup' ? 'on' : ''}" data-auth="mode" data-v="signup">حساب جديد</button>
          <button type="button" role="tab" aria-selected="${mode === 'phone'}" class="${mode === 'phone' ? 'on' : ''}" data-auth="mode" data-v="phone">هاتف</button>
        </div>`}

        <div class="auth-msg" id="authMsg" hidden></div>

        <form id="authForm" novalidate>
          ${formBody}
          <button type="submit" class="auth-submit" ${busy ? 'disabled' : ''}>
            ${busy ? '<span class="spin"></span>' : ''}${submitText}
          </button>
        </form>

        ${isReset ? `<button type="button" class="auth-link center" data-auth="mode" data-v="login">العودة لتسجيل الدخول</button>` : `
          <div class="auth-sep"><span>أو</span></div>
          <button type="button" class="auth-oauth" data-auth="google">${googleIcon()}<span>المتابعة بحساب Google</span></button>
        `}

        <button type="button" class="auth-guest" data-auth="guest">المتابعة كضيف (حفظ محلي على الجهاز)</button>

        <div class="auth-foot">
          <button type="button" class="auth-cfg-btn" data-auth="setup">${ic('settings', 14)} ${cfg.ok ? 'تعديل إعدادات Supabase' : 'إعداد رابط Supabase'}</button>
          ${session ? `<button type="button" class="auth-cfg-btn" data-auth="close">العودة للتطبيق</button>` : ''}
        </div>
      </div>
    `;
    bindForm(wrap);
  }

  function bindForm(wrap) {
    const form = $('#authForm', wrap);
    if (!form) return;
    const passEl = $('#authPass', wrap);
    if (passEl) {
      passEl.oninput = () => {
        const m = $('#pwMeter i', wrap);
        if (!m) return;
        const s = passStrength(passEl.value);
        m.style.width = `${s * 25}%`;
        m.style.background = s <= 1 ? 'var(--bad)' : s === 2 ? '#F59E0B' : 'var(--ok)';
      };
    }
    form.onsubmit = async e => {
      e.preventDefault();
      if (busy) return;
      if (!getConfig().ok) return setMsg('أضف رابط ومفتاح Supabase من «إعداد رابط Supabase» أو اضغط «المتابعة كضيف».', 'err');
      busy = true; setMsg('');
      const btn = $('.auth-submit', wrap);
      if (btn) btn.disabled = true;
      try {
        if (mode === 'phone') {
          if (phoneStep === 'send') {
            const phone = ($('#authPhone', wrap)?.value || '').trim();
            if (!/^\+\d{8,15}$/.test(phone)) throw new Error('اكتب الرقم بصيغة دولية مثل +9647701234567');
            await sendPhoneOtp(phone);
          } else {
            const otp = ($('#authOtp', wrap)?.value || '').trim();
            if (!/^\d{4,8}$/.test(otp)) throw new Error('أدخل رمز التحقق المكوّن من 6 أرقام');
            await verifyPhoneOtp(otp);
          }
        } else {
          const email = ($('#authEmail', wrap)?.value || '').trim();
          const pass = $('#authPass', wrap)?.value || '';
          const name = ($('#authName', wrap)?.value || '').trim();
          if (!email || !email.includes('@')) throw new Error('اكتب بريداً إلكترونياً صحيحاً');
          if (mode !== 'reset' && pass.length < 6) throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
          if (mode === 'signup' && !name) throw new Error('اكتب اسمك الكامل');
          if (mode === 'login') await signIn(email, pass);
          else if (mode === 'signup') await signUp(name, email, pass);
          else await resetPassword(email);
        }
      } catch (err) {
        setMsg(err.message, 'err');
      } finally {
        busy = false;
        if (btn) btn.disabled = false;
      }
    };
  }

  function setupSheet() {
    const cfg = getConfig();
    Sheet.open('إعداد ربط Supabase', `
      <p class="muted" style="margin-bottom:10px">انسخ القيم من <b>Supabase → Project Settings → API</b>. استخدم المفتاح العام <b>anon</b> فقط.</p>
      <label class="field"><span>Project URL</span><input id="sbUrl" dir="ltr" value="${esc(cfg.url)}" placeholder="https://xxxx.supabase.co"></label>
      <label class="field"><span>Anon Public Key</span><input id="sbKey" dir="ltr" value="${esc(cfg.key)}" placeholder="eyJhbGciOi..."></label>
      <button type="button" class="btn primary wide" data-a="sb-save">حفظ الإعدادات</button>
      <button type="button" class="btn wide" data-a="sb-clear">مسح الإعدادات</button>
      <p class="muted" style="margin-top:10px">المخطط الجاهز موجود في ملف <code>supabase/schema.sql</code> داخل المشروع.</p>
    `);
  }

  function openOverlay(nextMode = 'login') {
    mode = nextMode;
    renderOverlay();
    $('#authOverlay')?.classList.add('open');
  }
  function closeOverlay() {
    $('#authOverlay')?.classList.remove('open');
  }

  function statusSummary() {
    const cfg = getConfig();
    if (session?.user) {
      const labelId = session.user.email || session.user.phone || 'حساب متصل';
      const label = syncState === 'syncing' ? 'جارٍ المزامنة...' : syncState === 'error' ? 'فشلت آخر مزامنة' : lastSync ? `آخر مزامنة ${lastSync.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}` : 'متصل بالسحابة';
      return { signedIn: true, email: labelId, label, configured: cfg.ok, syncState };
    }
    return { signedIn: false, email: guest ? 'وضع الضيف (محلي)' : 'غير مسجّل', label: cfg.ok ? 'سجّل دخولك لمزامنة بياناتك' : 'اربط Supabase لتفعيل المزامنة', configured: cfg.ok, syncState };
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-auth]');
    if (!btn) return;
    const act = btn.dataset.auth;
    if (act === 'mode') { mode = btn.dataset.v; phoneStep = 'send'; setMsg(''); renderOverlay(); }
    else if (act === 'phone-back') { phoneStep = 'send'; setMsg(''); renderOverlay(); }
    else if (act === 'eye') { showPass = !showPass; renderOverlay(); }
    else if (act === 'google') signInGoogle();
    else if (act === 'guest') continueAsGuest();
    else if (act === 'setup') setupSheet();
    else if (act === 'close') closeOverlay();
  });

  function init() {
    checkOAuthHash();
    if (session) {
      ensureToken().then(ok => { if (ok) pullState(true); });
    } else if (!guest) {
      openOverlay('login');
    }
  }

  return { init, openOverlay, closeOverlay, signOut, pushState, pullState, saveConfig, setupSheet, statusSummary, isSignedIn: () => Boolean(session) };
})();
window.Auth = Auth;
