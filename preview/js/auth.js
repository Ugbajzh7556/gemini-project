// Professional Auth UI + Supabase REST/Auth Sync client (Email, Phone OTP, Google OAuth, Guest)
'use strict';
const Auth = (() => {
  const SESSION_KEY = 'gemini_auth_session_v1';
  const OWNER = 'gemini_owner', DIRTY = 'gemini_dirty', PKCE = 'gemini_pkce';
  let applying = false, pushTimer = null, refreshing = null, notice = null;

  let mode = 'login'; // 'login' | 'signup' | 'phone' | 'reset' | 'newpass'
  let phoneStep = 'send'; // 'send' | 'verify'
  let pendingPhone = '';
  let busy = false;
  let showPass = false;
  let lastSync = null;
  let syncState = 'idle'; // 'idle' | 'syncing' | 'ok' | 'error'
  let session = loadJson(SESSION_KEY);
  localStorage.removeItem('gemini_supabase_config_v1');
  localStorage.removeItem('gemini_guest_mode_v1');

  function loadJson(k) {
    try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; }
  }
  // config comes only from the deployed file, so nobody can repoint the app to another server
  function getConfig() {
    const base = window.GEMINI_CONFIG || {};
    const url = (base.SUPABASE_URL || '').replace(/\/+$/, '');
    const key = base.SUPABASE_ANON_KEY || '';
    return { url, key, redirect: location.origin + location.pathname, ok: Boolean(key && url.startsWith('https://')) };
  }

  function quiet(fn) { applying = true; try { fn(); } finally { applying = false; } }
  // local edits are uploaded shortly after saving, so a later pull never overwrites them
  function changed() {
    if (!session || applying) return;
    localStorage.setItem(DIRTY, '1');
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => pushState(true), 2000);
  }
  const sync = () => (localStorage.getItem(DIRTY) ? pushState(true) : pullState(true));

  async function pkce(kind) {
    const b64 = a => btoa(String.fromCharCode(...new Uint8Array(a))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
    localStorage.setItem(PKCE, JSON.stringify({ verifier, kind }));
    return { code_challenge: b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))), code_challenge_method: 's256' };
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
    claim();
  }

  // data left on this device by another account must never reach this one
  function claim() {
    const uid = session?.user?.id;
    if (!uid) return;
    const owner = localStorage.getItem(OWNER);
    quiet(() => {
      if (owner && owner !== uid) { state = freshState(); localStorage.removeItem(DIRTY); }
      if (!state.profile.name) state.profile.name = String(session.user.user_metadata?.full_name || '').slice(0, 40);
      save();
    });
    localStorage.setItem(OWNER, uid);
  }

  function translateError(msg = '') {
    const m = String(msg).toLowerCase();
    if (m.includes('invalid login')) return 'البريد الإلكتروني أو كلمة المرور غير صحيحة';
    if (m.includes('already registered') || m.includes('already exists')) return 'هذا الحساب مسجّل مسبقاً، جرّب تسجيل الدخول';
    if (m.includes('email not confirmed')) return 'يرجى تأكيد بريدك الإلكتروني أولاً من صندوق الوارد';
    if (m.includes('phone provider') || m.includes('sms provider') || m.includes('unsupported phone')) return 'تسجيل الهاتف يحتاج ربط مزود SMS (مثل Twilio) في إعدادات Supabase';
    if (m.includes('provider is not enabled') || m.includes('google')) return 'دخول Google يحتاج إدخال Client ID وSecret في لوحة تحكم Supabase';
    if (m.includes('token has expired') || m.includes('invalid otp')) return 'رمز التحقق غير صحيح أو انتهت صلاحيته';
    if (m.includes('password should be at least')) return 'كلمة المرور يجب أن تكون 8 أحرف على الأقل';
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
    if (!res.ok) throw Object.assign(new Error(translateError(json?.msg || json?.error_description || json?.message || res.statusText)), { status: res.status });
    return json;
  }

  async function ensureToken() {
    if (!session) return false;
    if (session.expires_at && Date.now() < session.expires_at - 60000) return true;
    refreshing ||= api('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: session.refresh_token }) })
      .then(d => { saveSession(d); return true; })
      .catch(e => {
        if ([400, 401, 403].includes(e.status)) { saveSession(null); openOverlay('login'); setMsg('انتهت جلستك، سجّل دخولك من جديد', 'err'); }
        return false;
      })
      .finally(() => { refreshing = null; });
    return refreshing;
  }

  async function signIn(email, password) {
    const data = await api('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    saveSession(data);
    closeOverlay();
    await sync();
    render();
    toast('أهلاً بعودتك! تم تسجيل الدخول');
  }

  async function signUp(name, email, password) {
    const data = await api(`/auth/v1/signup?redirect_to=${encodeURIComponent(getConfig().redirect)}`, {
      method: 'POST',
      body: JSON.stringify({ email, password, data: { full_name: name }, ...(await pkce('signup')) })
    });
    if (data.access_token) {
      saveSession(data);
      closeOverlay();
      await sync();
      render();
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
    await api(`/auth/v1/recover?redirect_to=${encodeURIComponent(cfg.redirect)}`, {
      method: 'POST',
      body: JSON.stringify({ email, ...(await pkce('recovery')) })
    });
    setMsg('إذا كان البريد مسجّلاً فسيصلك رابط. افتحه من نفس المتصفح.', 'ok');
  }

  async function signInGoogle() {
    const cfg = getConfig();
    const q = new URLSearchParams({ provider: 'google', redirect_to: cfg.redirect, ...(await pkce('oauth')) });
    location.href = `${cfg.url}/auth/v1/authorize?${q}`;
  }

  async function updatePassword(password) {
    if (!(await ensureToken())) throw new Error('انتهت صلاحية الرابط، اطلب رابطاً جديداً');
    await api('/auth/v1/user', { method: 'PUT', auth: true, body: JSON.stringify({ password }) });
    mode = 'login'; closeOverlay(); await sync(); render();
    toast('تم تغيير كلمة المرور');
  }

  async function signOut() {
    if (localStorage.getItem(DIRTY) && !(await pushState(true)) && !confirm('بعض التغييرات لم تُرفع للسحابة وستُحذف. تسجيل الخروج؟')) return;
    if (session) await api('/auth/v1/logout?scope=local', { method: 'POST', auth: true }).catch(() => {});
    clearTimeout(pushTimer);
    saveSession(null);
    quiet(() => { state = freshState(); save(); });
    [OWNER, DIRTY, PKCE, OLD_KEY].forEach(k => localStorage.removeItem(k));
    syncState = 'idle'; lastSync = null;
    render();
    openOverlay('login');
    toast('تم تسجيل الخروج');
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
      localStorage.removeItem(DIRTY);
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
        quiet(() => { state = normalize(rows[0].payload); save(); });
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

  // only codes that this browser asked for are accepted; tokens pasted into a link are ignored
  async function handleRedirect() {
    const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
    const code = q.get('code'), failed = q.get('error_description') || h.get('error_description');
    if (!code && !failed && !h.has('access_token')) return;
    history.replaceState(null, '', location.pathname);
    if (failed) { notice = ['تعذّر الدخول: ' + translateError(failed), 'err']; return; }
    const saved = loadJson(PKCE);
    if (!code || !saved) { notice = ['إذا كنت تؤكد بريدك فقد تم، سجّل دخولك الآن.', 'ok']; return; }
    localStorage.removeItem(PKCE);
    try {
      saveSession(await api('/auth/v1/token?grant_type=pkce', { method: 'POST', body: JSON.stringify({ auth_code: code, code_verifier: saved.verifier }) }));
      if (saved.kind === 'recovery') mode = 'newpass';
    } catch (e) { notice = [e.message, 'err']; }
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
    const signup = mode === 'signup', phone = mode === 'phone', reset = mode === 'reset', newpass = mode === 'newpass';
    const verify = phone && phoneStep === 'verify';
    const title = newpass ? 'كلمة مرور جديدة' : reset ? 'استعادة الحساب' : verify ? 'رمز التحقق' : signup ? 'أنشئ حسابك' : 'أهلاً بعودتك';
    const field = (label, icon, attrs, extra = '') => `<label class="auth-field"><span>${label}</span><div class="auth-in">${ic(icon, 18)}<input dir="auto" ${attrs} required>${extra}</div></label>`;
    const passField = field('كلمة المرور', 'shield-check', `id="authPass" type="${showPass ? 'text' : 'password'}" autocomplete="${signup || newpass ? 'new-password' : 'current-password'}" maxlength="72"`,
      `<button type="button" class="auth-eye" data-auth="eye">${showPass ? 'إخفاء' : 'إظهار'}</button>`) + (signup || newpass ? '<div class="pw-meter" id="pwMeter"><i></i></div><small class="auth-hint">8 أحرف على الأقل</small>' : '');
    const body = verify ? field('الرمز المرسل لهاتفك', 'shield-check', 'id="authOtp" inputmode="numeric" maxlength="6" autocomplete="one-time-code"') + '<button type="button" class="auth-link" data-auth="phone-back">تغيير الرقم</button>'
      : phone ? field('رقم الهاتف مع رمز الدولة', 'user', 'id="authPhone" type="tel" placeholder="+9665XXXXXXXX" autocomplete="tel"')
      : newpass ? passField
      : (signup ? field('الاسم', 'user', 'id="authName" autocomplete="name" maxlength="40"') : '')
        + field('البريد الإلكتروني', 'info', 'id="authEmail" type="email" placeholder="name@example.com" autocomplete="email"')
        + (reset ? '' : passField)
        + (mode === 'login' ? '<button type="button" class="auth-link" data-auth="mode" data-v="reset">نسيت كلمة المرور؟</button>' : '');
    const submit = newpass ? 'حفظ كلمة المرور' : reset ? 'إرسال رابط الاستعادة' : verify ? 'تأكيد الرمز' : phone ? 'إرسال الرمز' : signup ? 'إنشاء الحساب' : 'تسجيل الدخول';
    const tab = (v, t) => `<button type="button" class="${mode === v ? 'on' : ''}" aria-pressed="${mode === v}" data-auth="mode" data-v="${v}">${t}</button>`;
    wrap.innerHTML = `
      <div class="auth-card" role="dialog" aria-labelledby="authTitle">
        <div class="auth-hero">
          <b>Gemini</b>
          <div class="auth-dial" aria-hidden="true">${ic('alarm-clock', 34)}</div>
          <p>رتّب يومك ساعة بساعة</p>
        </div>
        <div class="auth-panel">
          <h1 id="authTitle">${title}</h1>
          ${reset || newpass ? '' : `<div class="auth-tabs">${tab('login', 'دخول')}${tab('signup', 'حساب جديد')}${tab('phone', 'بالهاتف')}</div>`}
          <div class="auth-msg" id="authMsg" role="alert" hidden></div>
          <form id="authForm" novalidate>${body}<button type="submit" class="auth-submit">${submit}</button></form>
          ${reset ? '<button type="button" class="auth-link center" data-auth="mode" data-v="login">العودة لتسجيل الدخول</button>'
            : newpass ? '' : `<div class="auth-sep"><span>أو</span></div><button type="button" class="auth-oauth" data-auth="google">${googleIcon()}<span>المتابعة بحساب Google</span></button>`}
        </div>
      </div>`;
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
      if (!getConfig().ok) return setMsg('الخدمة غير مهيأة حالياً', 'err');
      busy = true; setMsg('');
      const btn = $('.auth-submit', wrap);
      if (btn) btn.disabled = true;
      try {
        if (mode === 'newpass') {
          const p = $('#authPass', wrap).value;
          if (p.length < 8) throw new Error('كلمة المرور يجب أن تكون 8 أحرف على الأقل');
          await updatePassword(p);
        } else if (mode === 'phone') {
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
          if (mode !== 'reset' && pass.length < (mode === 'signup' ? 8 : 6)) throw new Error(mode === 'signup' ? 'كلمة المرور يجب أن تكون 8 أحرف على الأقل' : 'كلمة المرور قصيرة');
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

  function openOverlay(nextMode = 'login') {
    mode = nextMode;
    renderOverlay();
    $('#authOverlay')?.classList.add('open');
    $('.app').inert = true;
  }
  function closeOverlay() {
    $('#authOverlay')?.classList.remove('open');
    $('.app').inert = false;
  }

  function statusSummary() {
    const cfg = getConfig();
    if (session?.user) {
      const labelId = session.user.email || session.user.phone || 'حساب متصل';
      const label = syncState === 'syncing' ? 'جارٍ المزامنة...' : syncState === 'error' ? 'فشلت آخر مزامنة' : lastSync ? `آخر مزامنة ${lastSync.toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' })}` : 'متصل بالسحابة';
      return { signedIn: true, email: labelId, label, configured: cfg.ok, syncState };
    }
    return { signedIn: false, email: 'غير مسجّل', label: 'سجّل دخولك لمزامنة بياناتك', configured: cfg.ok, syncState };
  }

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-auth]');
    if (!btn) return;
    const act = btn.dataset.auth;
    if (act === 'mode') { mode = btn.dataset.v; phoneStep = 'send'; setMsg(''); renderOverlay(); }
    else if (act === 'phone-back') { phoneStep = 'send'; setMsg(''); renderOverlay(); }
    else if (act === 'eye') { showPass = !showPass; renderOverlay(); }
    else if (act === 'google') signInGoogle().catch(err => setMsg(err.message, 'err'));
  });

  async function init() {
    if (!session) openOverlay('login');
    await handleRedirect();
    if (!session) { openOverlay(mode); if (notice) setMsg(...notice); return; }
    claim();
    if (mode === 'newpass') return openOverlay('newpass');
    closeOverlay();
    if (!session.user) session.user = await api('/auth/v1/user', { auth: true }).catch(() => null);
    if (await ensureToken()) await sync();
  }
  addEventListener('online', () => { if (session) sync(); });

  return { init, changed, openOverlay, closeOverlay, signOut, pushState, pullState, statusSummary, isSignedIn: () => Boolean(session) };
})();
window.Auth = Auth;
