'use strict';

(() => {
  const fmtMoney = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtDate = (iso) => {
    if (!iso) return '—';
    const d = iso.length === 10 ? new Date(`${iso}T00:00:00`) : new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const fmtDateTime = (iso) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function addDays(dateStr, days) {
    const d = new Date(`${dateStr}T00:00:00`);
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }
  const TODAY = new Date().toISOString().slice(0, 10);

  const HUB_LOCATIONS = [
    'Vijayawada',
    'Guntur',
    'Tirupati',
    'Visakhapatnam',
    'Chittoor',
    'Hyderabad',
    'Bangalore',
    'Chennai',
    'Nellore',
    'Kurnool',
    'Rajahmundry',
    'Kakinada',
    'Warangal',
    'Pune',
  ];

  const STATE = {
    view: 'dashboard',
    authMode: 'login', // 'login' | 'register' | 'otp'
    guestBrowse: false,
    darkMode: localStorage.getItem('vr_theme') === 'dark',
    user: null,
    unreadCount: 0,
    health: null,
    addons: [],
    vehicles: [],
    selectedVehicleId: 'veh-101',
    bookings: [],
    payments: [],
    notifications: [],
    users: [],
    filters: {
      search: '',
      category: 'all',
      pickupDate: addDays(TODAY, 2),
      returnDate: addDays(TODAY, 5),
      onlyAvailable: false,
      sort: 'recommended',
    },
    bookingStatusTab: 'all',
    notifUnreadOnly: false,
    caseStudy: { active: false, step: 0, bookingId: null },
  };

  let otpCooldownTimer = null;
  function clearOtpTimer() {
    if (otpCooldownTimer) {
      clearInterval(otpCooldownTimer);
      otpCooldownTimer = null;
    }
  }

  function applyTheme() {
    document.body.classList.toggle('theme-dark', STATE.darkMode);
    localStorage.setItem('vr_theme', STATE.darkMode ? 'dark' : 'light');
  }

  function toast(message, type = 'info') {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span>${type === 'success' ? Icons.check : (type === 'error' ? Icons.x : Icons.sparkles)}</span><span>${esc(message)}</span>`;
    root.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3600);
  }

  function closeModal() {
    clearOtpTimer();
    document.getElementById('modal-root').innerHTML = '';
  }

  function openModal(title, bodyHtml, { footerHtml = '', large = false, onMount = null } = {}) {
    const root = document.getElementById('modal-root');
    root.innerHTML = `
      <div class="modal-backdrop" id="modal-backdrop">
        <div class="modal ${large ? 'modal-lg' : ''}" role="dialog" aria-modal="true">
          <div class="modal-header">
            <h3>${title}</h3>
            <button class="modal-close" id="modal-close-btn" aria-label="Close">${Icons.x}</button>
          </div>
          <div class="modal-body">${bodyHtml}</div>
          ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
        </div>
      </div>
    `;
    document.getElementById('modal-close-btn').onclick = closeModal;
    document.getElementById('modal-backdrop').onclick = (e) => {
      if (e.target.id === 'modal-backdrop') closeModal();
    };
    if (onMount) onMount();
  }

  function getVehicleImageUrl(vehicleOrId) {
    if (!vehicleOrId) return '';
    if (typeof vehicleOrId === 'object') {
      if (vehicleOrId.imageUrl) return vehicleOrId.imageUrl;
      const id = vehicleOrId.id || vehicleOrId.vehicleId;
      if (id && /^veh-10\d$|^veh-110$/.test(id)) return `/images/${id}.jpg`;
      return '';
    }
    const found = STATE.vehicles.find((v) => v.id === vehicleOrId);
    if (found?.imageUrl) return found.imageUrl;
    if (/^veh-10\d$|^veh-110$/.test(vehicleOrId)) return `/images/${vehicleOrId}.jpg`;
    return '';
  }

  function vehicleMediaHtml(vehicle, cls = 'vehicle-photo') {
    const url = getVehicleImageUrl(vehicle);
    const alt = esc(`${vehicle.make || ''} ${vehicle.model || vehicle.vehicleName || 'Vehicle'}`.trim());
    const fallback = window.vehicleIllustration(vehicle.category || vehicle.vehicleCategory || 'Sedan', vehicle.color || '#2563EB');
    if (url) {
      return `
        <img src="${esc(url)}" alt="${alt}" class="${cls}" loading="lazy" onerror="this.style.display='none';if(this.nextElementSibling)this.nextElementSibling.style.display='block';" />
        <div style="display:none;width:100%;height:100%;align-items:center;justify-content:center;">${fallback}</div>
      `;
    }
    return fallback;
  }

  function vehicleThumbHtml(vehicleOrBooking, cls = 'vehicle-thumb') {
    const url = getVehicleImageUrl(vehicleOrBooking.vehicleId ? vehicleOrBooking.vehicleId : vehicleOrBooking);
    const alt = esc(vehicleOrBooking.vehicleName || `${vehicleOrBooking.make || ''} ${vehicleOrBooking.model || ''}`.trim() || 'Vehicle');
    if (!url) return '';
    return `<img src="${esc(url)}" alt="${alt}" class="${cls}" loading="lazy" onerror="this.style.display='none';" />`;
  }

  function userAvatarHtml(user, extraClass = '') {
    const isAdmin = user?.role === 'admin';
    const initials = user
      ? (user.fullName || user.email || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
      : 'G';
    if (user?.avatarUrl) {
      return `<span class="avatar ${isAdmin ? 'admin' : ''} ${extraClass}"><img src="${esc(user.avatarUrl)}" alt="${esc(user.fullName || 'Avatar')}" /></span>`;
    }
    return `<span class="avatar ${isAdmin ? 'admin' : ''} ${extraClass}">${esc(initials)}</span>`;
  }

  function statusBadge(status) {
    const map = {
      pending_payment: ['badge-warning', 'Pending Payment'],
      confirmed: ['badge-primary', 'Confirmed'],
      picked_up: ['badge-info', 'Picked Up'],
      completed: ['badge-success', 'Completed'],
      cancelled: ['badge-danger', 'Cancelled'],
      available: ['badge-success', 'Available'],
      maintenance: ['badge-warning', 'Maintenance'],
      retired: ['badge-neutral', 'Retired'],
      paid: ['badge-success', 'Paid'],
      refunded: ['badge-danger', 'Refunded'],
      active: ['badge-success', 'Active'],
      suspended: ['badge-danger', 'Suspended'],
    };
    const [cls, label] = map[status] || ['badge-neutral', status];
    return `<span class="badge ${cls}">${esc(label)}</span>`;
  }

  async function refreshHealth() {
    try { STATE.health = await Api.health(); }
    catch { STATE.health = { overallStatus: 'offline', services: [] }; }
    const foot = document.getElementById('sidebar-health');
    if (foot) {
      const online = (STATE.health.services || []).filter((s) => s.online).length;
      const total = (STATE.health.services || []).length;
      const cls = online === total ? '' : (online > 0 ? 'degraded' : 'offline');
      foot.innerHTML = `<span class="status-dot ${cls}"></span> <span>${online}/${total} Microservices Online</span>`;
    }
  }

  async function refreshUnread() {
    if (!STATE.user) { STATE.unreadCount = 0; return; }
    try { STATE.unreadCount = (await Api.getUnreadCount()).unreadCount || 0; }
    catch { STATE.unreadCount = 0; }
  }

  function logout() {
    Api.setToken('');
    STATE.user = null;
    STATE.guestBrowse = false;
    STATE.unreadCount = 0;
    STATE.authMode = 'login';
    STATE.caseStudy = { active: false, step: 0, bookingId: null };
    toast('Signed out successfully.', 'info');
    renderApp();
  }

  /* ===================== 1. SPLIT-SCREEN AUTH (CarEmpire Style) ===================== */
  function renderAuthSplitScreen(otpState = null) {
    clearOtpTimer();
    const app = document.getElementById('app');
    const mode = STATE.authMode;
    const isVerifyStep = mode === 'otp' && Boolean(otpState?.otpData);

    let formHtml = '';
    if (mode === 'login') {
      const unverifiedEmail = otpState?.unverifiedEmail || '';
      const prefillEmail = otpState?.email || STATE.prefillEmail || '';
      formHtml = `
        <h2>Sign in to your account</h2>
        <p class="auth-sub">Enter your credentials to access Vehicle Rental Management System.</p>
        <div class="pill-group" style="margin-bottom:16px;">
          <button type="button" class="pill active" id="auth-tab-login">Sign In</button>
          <button type="button" class="pill" id="auth-tab-register">Create Account</button>
          <button type="button" class="pill" id="auth-tab-otp">OTP</button>
        </div>
        ${unverifiedEmail ? `
          <div class="otp-info-banner" style="margin-bottom:14px;">
            <div><strong>Email verification required:</strong> Please check <strong>${esc(unverifiedEmail)}</strong> and click <em>Accept &amp; Verify Account</em>.</div>
            <button type="button" class="btn btn-outline btn-sm" id="login-resend-verify" style="margin-top:8px;">Resend Verification Email</button>
          </div>
        ` : ''}
        <button type="button" class="btn btn-supabase btn-block" id="btn-otp-quick">
          ${Icons.shield} <span>Continue with OTP (Email / SMS)</span>
        </button>
        <div class="auth-divider">or with email &amp; password</div>
        <form id="split-login-form" class="form-grid">
          <div class="field full">
            <label>Email</label>
            <input class="input" type="email" name="email" id="sl-email" value="${esc(prefillEmail)}" placeholder="alex@driveflow.io" required />
          </div>
          <div class="field full">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <label style="margin:0;">Password</label>
              <button type="button" class="link-btn" id="go-reset" style="font-size:0.82rem;">Forgot password?</button>
            </div>
            <input class="input" type="password" name="password" id="sl-pass" placeholder="Enter your password" required />
          </div>
          <div class="full" style="margin-top:4px;">
            <button type="submit" class="btn btn-primary btn-block" id="sl-submit">Sign In</button>
          </div>
        </form>
        <div class="auth-footer-link">
          Don't have an account? <button type="button" class="link-btn" id="go-register">Register Now</button>
          · <button type="button" class="link-btn" id="go-guest">Browse Fleet</button>
        </div>
      `;
    } else if (mode === 'register') {
      const pendingReg = otpState?.pendingVerification || null;
      formHtml = pendingReg ? `
        <h2>Verify your email</h2>
        <p class="auth-sub">One last step to activate your Vehicle Rental account.</p>
        <div class="pill-group" style="margin-bottom:16px;">
          <button type="button" class="pill" id="auth-tab-login">Sign In</button>
          <button type="button" class="pill active" id="auth-tab-register">Create Account</button>
          <button type="button" class="pill" id="auth-tab-otp">OTP</button>
        </div>
        <div class="otp-info-banner" style="margin-bottom:16px;">
          <div>We sent an activation email to <strong>${esc(pendingReg.email)}</strong>.</div>
          <div style="margin-top:6px;">Click <strong>Accept &amp; Verify Account</strong> in your email, or enter the <strong>6-digit code</strong> from your email below:</div>
        </div>
        ${pendingReg.devVerifyUrl ? `
          <div class="otp-dev-banner" style="margin-bottom:16px;">
            <div><strong>Dev Mode:</strong> Code <strong>${esc(pendingReg.devVerifyCode || '')}</strong> · <a href="${esc(pendingReg.devVerifyUrl)}" class="link-btn">Accept &amp; Verify Account</a></div>
          </div>
        ` : ''}
        <form id="reg-verify-code-form" class="form-grid" autocomplete="off" style="margin-bottom:14px;">
          <div class="field full">
            <label>6-Digit Verification Code</label>
            <input class="input otp-input" id="reg-verify-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="" placeholder="••••••" required autofocus />
          </div>
          <div class="full">
            <button type="submit" class="btn btn-primary btn-block" id="reg-verify-submit">Verify &amp; Activate Account</button>
          </div>
        </form>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button type="button" class="btn btn-outline btn-block" id="reg-resend-verify">Resend Verification Email</button>
          <button type="button" class="btn btn-ghost btn-block" id="reg-go-login">Continue to Sign In</button>
        </div>
      ` : `
        <h2>Create your account</h2>
        <p class="auth-sub">Enter your details. We'll send an activation link to your email.</p>
        <div class="pill-group" style="margin-bottom:16px;">
          <button type="button" class="pill" id="auth-tab-login">Sign In</button>
          <button type="button" class="pill active" id="auth-tab-register">Create Account</button>
          <button type="button" class="pill" id="auth-tab-otp">OTP</button>
        </div>
        <form id="split-reg-form" class="form-grid">
          <div class="field full">
            <label>Full Name</label>
            <input class="input" name="fullName" placeholder="Jordan Taylor" required />
          </div>
          <div class="field">
            <label>Phone Number</label>
            <input class="input" name="phone" placeholder="+91 7396941335" />
          </div>
          <div class="field">
            <label>Driver's License</label>
            <input class="input" name="driverLicense" placeholder="DL-AP-123456" />
          </div>
          <div class="field full">
            <label>Email</label>
            <input class="input" type="email" name="email" placeholder="you@gmail.com" required />
          </div>
          <div class="field full">
            <label>Password</label>
            <input class="input" type="password" name="password" placeholder="Minimum 6 characters" required />
          </div>
          <div class="full" style="margin-top:4px;">
            <button type="submit" class="btn btn-primary btn-block" id="sr-submit">Register Now</button>
          </div>
        </form>
        <div class="auth-footer-link">
          Already have an account? <button type="button" class="link-btn" id="go-login">Sign in</button>
        </div>
      `;
    } else if (mode === 'reset') {
      const resetData = otpState?.resetData || null;
      const resetEmail = otpState?.email || '';
      formHtml = `
        <h2>Reset your password</h2>
        <p class="auth-sub">Enter your registered email to receive a 6-digit password reset code.</p>
        <div class="pill-group" style="margin-bottom:16px;">
          <button type="button" class="pill" id="auth-tab-login">Sign In</button>
          <button type="button" class="pill" id="auth-tab-register">Create Account</button>
          <button type="button" class="pill" id="auth-tab-otp">OTP</button>
        </div>
        ${!resetData ? `
          <form id="split-reset-req" class="form-grid">
            <div class="field full">
              <label>Registered Email Address</label>
              <input class="input" type="email" id="rst-email" value="${esc(resetEmail)}" placeholder="you@gmail.com" required autofocus />
            </div>
            <div class="full" style="margin-top:4px;">
              <button type="submit" class="btn btn-primary btn-block" id="rst-send-btn">Send 6-Digit Reset Code</button>
            </div>
          </form>
        ` : `
          ${resetData.emailSent ? `
            <div class="otp-info-banner">
              A 6-digit reset code was sent to <strong>${esc(resetEmail)}</strong>.
            </div>
          ` : `
            <div class="otp-dev-banner">
              <div><strong>Dev Mode Reset Code:</strong></div>
              <div class="otp-dev-code" id="rst-dev-code">${esc(resetData.devCode || '')}</div>
            </div>
          `}
          <form id="split-reset-confirm" class="form-grid" autocomplete="off">
            <div class="field full">
              <label>6-Digit Reset Code</label>
              <input class="input otp-input" id="rst-code" name="resetCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" value="" placeholder="••••••" required autofocus />
            </div>
            <div class="field full">
              <label>New Password</label>
              <input class="input" type="password" id="rst-pass" name="newPassword" autocomplete="new-password" placeholder="Minimum 6 characters" required />
            </div>
            <div class="field full">
              <label>Confirm New Password</label>
              <input class="input" type="password" id="rst-pass2" name="confirmPassword" autocomplete="new-password" placeholder="Re-enter new password" required />
            </div>
            <div class="full" style="margin-top:4px;">
              <button type="submit" class="btn btn-primary btn-block" id="rst-confirm-btn">Update Password</button>
            </div>
          </form>
          <div class="otp-meta-row">
            <button type="button" class="btn btn-ghost btn-sm" id="rst-change-email">← Change email</button>
            <button type="button" class="btn btn-ghost btn-sm" id="rst-resend">Resend Code</button>
          </div>
        `}
        <div class="auth-footer-link">
          Remembered your password? <button type="button" class="link-btn" id="go-login">Back to Sign in</button>
        </div>
      `;
    } else {
      const ch = otpState?.channel || 'email';
      const preEmail = otpState?.email || '';
      const prePhone = otpState?.phone || '';
      const preName = otpState?.fullName || '';
      const otpData = otpState?.otpData || null;
      formHtml = `
        <h2>Sign in with OTP</h2>
        <p class="auth-sub">Passwordless 6-digit verification via Email or Phone SMS.</p>
        <div class="pill-group" style="margin-bottom:16px;">
          <button type="button" class="pill" id="auth-tab-login">Sign In</button>
          <button type="button" class="pill" id="auth-tab-register">Create Account</button>
          <button type="button" class="pill active" id="auth-tab-otp">OTP</button>
        </div>
        ${!isVerifyStep ? `
          <div class="channel-switch">
            <button type="button" class="channel-btn ${ch === 'email' ? 'active' : ''}" id="ch-email">Email OTP</button>
            <button type="button" class="channel-btn ${ch === 'sms' ? 'active' : ''}" id="ch-sms">Phone SMS OTP</button>
          </div>
          <form id="split-otp-req" class="form-grid">
            ${ch === 'email' ? `
              <div class="field full">
                <label>Email Address</label>
                <input class="input" type="email" id="supa-email" value="${esc(preEmail)}" placeholder="you@gmail.com" required autofocus />
              </div>
            ` : `
              <div class="field full">
                <label>Mobile Number (with Country Code)</label>
                <input class="input tabular" type="tel" id="supa-phone" value="${esc(prePhone)}" placeholder="+919876543210" required autofocus />
              </div>
            `}
            <div class="field full">
              <label>Full Name (optional)</label>
              <input class="input" type="text" id="supa-name" value="${esc(preName)}" placeholder="Your name" />
            </div>
            <div class="full" style="margin-top:4px;">
              <button type="submit" class="btn btn-primary btn-block" id="supa-send-btn">Send 6-Digit OTP</button>
            </div>
          </form>
        ` : `
          ${otpData.otpSent ? `
            <div class="otp-info-banner">
              Verification sent via <strong>${otpData.channel === 'sms' ? 'SMS' : 'Email'}</strong> to <strong>${esc(otpData.target)}</strong>.
            </div>
          ` : `
            <div class="otp-dev-banner">
              <div><strong>Dev Mode:</strong> Click to fill OTP for <strong>${esc(otpData.target)}</strong>:</div>
              <div class="otp-dev-code" id="supa-dev-code">${esc(otpData.devOtp || '')}</div>
            </div>
          `}
          <form id="split-otp-ver" class="form-grid">
            <div class="field full">
              <label>Enter 6-Digit OTP Code</label>
              <input class="input otp-input" id="supa-code" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="••••••" required autofocus />
            </div>
            <div class="full" style="margin-top:4px;">
              <button type="submit" class="btn btn-primary btn-block" id="supa-verify-btn">Verify &amp; Sign In</button>
            </div>
          </form>
          <div class="otp-meta-row">
            <button type="button" class="btn btn-ghost btn-sm" id="supa-change">← Change ${otpData.channel === 'sms' ? 'number' : 'email'}</button>
            <button type="button" class="btn btn-ghost btn-sm" id="supa-resend" disabled>Resend in ${otpData.resendCooldownSeconds || 30}s</button>
          </div>
        `}
        <div class="auth-footer-link">
          Prefer password login? <button type="button" class="link-btn" id="go-login">Sign in</button>
        </div>
      `;
    }

    app.innerHTML = `
      <div class="auth-split">
        <section class="auth-hero-pane">
          <div style="display:flex;align-items:center;gap:10px;position:relative;z-index:1;">
            <span class="brand-mark" style="background:rgba(255,255,255,0.2);">${Icons.car}</span>
            <strong style="font-size:1.1rem;">Vehicle Rental Management System</strong>
          </div>
          <div class="auth-hero-center">
            <div class="auth-hero-badge">${Icons.car}</div>
            <h1>Hello<br/>Vehicle Rental!</h1>
            <p>Streamline fleet reservations, real-time availability, multi-day pricing, digital invoices, and customer pickup &amp; return tracking — powered by 6 microservices.</p>
          </div>
          <div class="auth-hero-foot">
            <span>© 2026 Vehicle Rental Management System.</span>
          </div>
        </section>

        <section class="auth-form-pane">
          <div class="auth-card">
            <div class="auth-brand-row">
              <span class="brand-mark">${Icons.car}</span>
              <div>
                <strong style="display:block;line-height:1.1;">Vehicle Rental</strong>
                <small class="muted">Management System</small>
              </div>
            </div>
            ${formHtml}
          </div>
        </section>
      </div>
    `;

    [['auth-tab-login', 'login'], ['auth-tab-register', 'register'], ['auth-tab-otp', 'otp']].forEach(([id, nextMode]) => {
      const tab = document.getElementById(id);
      if (tab) tab.onclick = () => { STATE.authMode = nextMode; renderAuthSplitScreen(); };
    });

    const goReg = document.getElementById('go-register');
    if (goReg) goReg.onclick = () => { STATE.authMode = 'register'; renderAuthSplitScreen(); };
    const goLog = document.getElementById('go-login');
    if (goLog) goLog.onclick = () => { STATE.authMode = 'login'; renderAuthSplitScreen(); };
    const goGuest = document.getElementById('go-guest');
    if (goGuest) goGuest.onclick = () => { STATE.guestBrowse = true; STATE.view = 'dashboard'; renderApp(); };

    if (mode === 'login') {
      document.getElementById('btn-otp-quick').onclick = () => { STATE.authMode = 'otp'; renderAuthSplitScreen(); };
      document.getElementById('go-reset').onclick = () => {
        STATE.authMode = 'reset';
        renderAuthSplitScreen({ email: document.getElementById('sl-email')?.value.trim() || '' });
      };
      const resendLoginBtn = document.getElementById('login-resend-verify');
      if (resendLoginBtn) {
        resendLoginBtn.onclick = async () => {
          resendLoginBtn.disabled = true;
          try {
            const res = await Api.resendVerification(otpState.unverifiedEmail);
            toast(res.message, 'success');
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            resendLoginBtn.disabled = false;
          }
        };
      }
      document.getElementById('split-login-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const btn = document.getElementById('sl-submit');
        btn.disabled = true;
        try {
          const res = await Api.login(fd);
          Api.setToken(res.token);
          STATE.user = res.user;
          STATE.prefillEmail = '';
          toast(`Welcome back, ${res.user.fullName}!`, 'success');
          await refreshUnread();
          renderApp();
        } catch (err) {
          toast(err.message, 'error');
          if (err.data?.needsVerification) {
            renderAuthSplitScreen({ unverifiedEmail: err.data.email || fd.email, email: fd.email });
            return;
          }
          btn.disabled = false;
        }
      };
    } else if (mode === 'register') {
      const pendingReg = otpState?.pendingVerification || null;
      if (pendingReg) {
        const regCodeEl = document.getElementById('reg-verify-code');
        regCodeEl.oninput = () => { regCodeEl.value = regCodeEl.value.replace(/\D/g, '').slice(0, 6); };
        document.getElementById('reg-verify-code-form').onsubmit = async (e) => {
          e.preventDefault();
          const vBtn = document.getElementById('reg-verify-submit');
          vBtn.disabled = true;
          vBtn.textContent = 'Verifying…';
          try {
            const res = await Api.verifyEmailCode({ email: pendingReg.email, code: regCodeEl.value });
            Api.setToken(res.token);
            STATE.user = res.user;
            toast(`Account verified! Welcome, ${res.user.fullName}.`, 'success');
            await refreshUnread();
            renderApp();
          } catch (err) {
            toast(err.message, 'error');
            vBtn.disabled = false;
            vBtn.textContent = 'Verify & Activate Account';
          }
        };
        document.getElementById('reg-go-login').onclick = () => {
          STATE.authMode = 'login';
          STATE.prefillEmail = pendingReg.email;
          renderAuthSplitScreen({ email: pendingReg.email });
        };
        document.getElementById('reg-resend-verify').onclick = async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          try {
            const res = await Api.resendVerification(pendingReg.email);
            toast(res.message, 'success');
          } catch (err) {
            toast(err.message, 'error');
          } finally {
            btn.disabled = false;
          }
        };
      } else {
        document.getElementById('split-reg-form').onsubmit = async (e) => {
          e.preventDefault();
          const fd = Object.fromEntries(new FormData(e.target).entries());
          const btn = document.getElementById('sr-submit');
          btn.disabled = true;
          btn.textContent = 'Creating Account…';
          try {
            const res = await Api.register(fd);
            if (res.requiresVerification) {
              toast(res.message || 'Verification email sent!', 'success');
              renderAuthSplitScreen({ pendingVerification: res });
              return;
            }
            Api.setToken(res.token);
            STATE.user = res.user;
            toast(`Account created! Welcome, ${res.user.fullName}.`, 'success');
            await refreshUnread();
            renderApp();
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
            btn.textContent = 'Register Now';
          }
        };
      }
    } else if (mode === 'reset') {
      const resetData = otpState?.resetData || null;
      const resetEmail = otpState?.email || '';
      if (!resetData) {
        document.getElementById('split-reset-req').onsubmit = async (e) => {
          e.preventDefault();
          const nextEmail = document.getElementById('rst-email').value.trim();
          const btn = document.getElementById('rst-send-btn');
          btn.disabled = true;
          btn.textContent = 'Sending Code…';
          try {
            const res = await Api.requestPasswordReset(nextEmail);
            toast(res.message, 'success');
            renderAuthSplitScreen({ email: nextEmail, resetData: res });
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
            btn.textContent = 'Send 6-Digit Reset Code';
          }
        };
      } else {
        const codeEl = document.getElementById('rst-code');
        codeEl.oninput = () => { codeEl.value = codeEl.value.replace(/\D/g, '').slice(0, 6); };
        const devCode = document.getElementById('rst-dev-code');
        if (devCode) devCode.onclick = () => { codeEl.value = resetData.devCode || ''; codeEl.focus(); };

        document.getElementById('rst-change-email').onclick = () => renderAuthSplitScreen({ email: resetEmail });
        document.getElementById('rst-resend').onclick = async (e) => {
          const btn = e.currentTarget;
          btn.disabled = true;
          try {
            const res = await Api.requestPasswordReset(resetEmail);
            toast(res.message, 'success');
            renderAuthSplitScreen({ email: resetEmail, resetData: res });
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
          }
        };
        document.getElementById('split-reset-confirm').onsubmit = async (e) => {
          e.preventDefault();
          const newPassword = document.getElementById('rst-pass').value;
          const confirmPass = document.getElementById('rst-pass2').value;
          if (newPassword !== confirmPass) {
            toast('Passwords do not match.', 'error');
            return;
          }
          const btn = document.getElementById('rst-confirm-btn');
          btn.disabled = true;
          btn.textContent = 'Updating…';
          try {
            const res = await Api.confirmPasswordReset({ email: resetEmail, code: codeEl.value, newPassword });
            toast(res.message, 'success');
            STATE.authMode = 'login';
            STATE.prefillEmail = resetEmail;
            renderAuthSplitScreen({ email: resetEmail });
          } catch (err) {
            toast(err.message, 'error');
            btn.disabled = false;
            btn.textContent = 'Update Password';
          }
        };
      }
    } else if (!isVerifyStep) {
      const ch = otpState?.channel || 'email';
      const preEmail = otpState?.email || '';
      const prePhone = otpState?.phone || '';
      const preName = otpState?.fullName || '';
      document.getElementById('ch-email').onclick = () => renderAuthSplitScreen({ channel: 'email', email: preEmail, phone: prePhone, fullName: document.getElementById('supa-name')?.value || preName });
      document.getElementById('ch-sms').onclick = () => renderAuthSplitScreen({ channel: 'sms', email: preEmail, phone: prePhone, fullName: document.getElementById('supa-name')?.value || preName });
      document.getElementById('split-otp-req').onsubmit = async (e) => {
        e.preventDefault();
        const nextEmail = document.getElementById('supa-email')?.value.trim() || preEmail;
        const nextPhone = document.getElementById('supa-phone')?.value.trim() || prePhone;
        const nextName = document.getElementById('supa-name')?.value.trim() || '';
        const btn = document.getElementById('supa-send-btn');
        btn.disabled = true;
        btn.textContent = 'Sending OTP…';
        try {
          const res = await Api.requestSupabaseOtp({
            channel: ch,
            email: ch === 'email' ? nextEmail : '',
            phone: ch === 'sms' ? nextPhone : '',
            fullName: nextName,
          });
          toast(res.otpSent ? `OTP sent to ${res.target}!` : 'Dev OTP ready.', 'success');
          renderAuthSplitScreen({ channel: ch, email: nextEmail, phone: nextPhone, fullName: nextName, otpData: res });
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Send 6-Digit OTP';
        }
      };
    } else {
      const codeInput = document.getElementById('supa-code');
      codeInput.oninput = () => { codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 8); };
      const devBadge = document.getElementById('supa-dev-code');
      if (devBadge) devBadge.onclick = () => { codeInput.value = otpState.otpData.devOtp || ''; codeInput.focus(); };

      let wait = otpState.otpData.resendCooldownSeconds || 30;
      const resendBtn = document.getElementById('supa-resend');
      otpCooldownTimer = setInterval(() => {
        wait -= 1;
        if (!document.getElementById('supa-resend')) { clearOtpTimer(); return; }
        if (wait <= 0) { clearOtpTimer(); resendBtn.disabled = false; resendBtn.textContent = 'Resend OTP'; }
        else resendBtn.textContent = `Resend in ${wait}s`;
      }, 1000);

      document.getElementById('supa-change').onclick = () => renderAuthSplitScreen({ channel: otpState.otpData.channel, email: otpState.email, phone: otpState.phone, fullName: otpState.fullName });
      resendBtn.onclick = async () => {
        resendBtn.disabled = true;
        try {
          const res = await Api.requestSupabaseOtp({
            channel: otpState.otpData.channel,
            email: otpState.otpData.channel === 'email' ? otpState.email : '',
            phone: otpState.otpData.channel === 'sms' ? otpState.phone : '',
            fullName: otpState.fullName,
          });
          toast('New OTP sent!', 'success');
          renderAuthSplitScreen({ ...otpState, otpData: res });
        } catch (err) {
          toast(err.message, 'error');
          resendBtn.disabled = false;
        }
      };

      document.getElementById('split-otp-ver').onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('supa-verify-btn');
        btn.disabled = true;
        btn.textContent = 'Verifying…';
        try {
          const res = await Api.verifySupabaseOtp({
            channel: otpState.otpData.channel,
            email: otpState.otpData.channel === 'email' ? otpState.email : '',
            phone: otpState.otpData.channel === 'sms' ? otpState.phone : '',
            otp: codeInput.value,
            fullName: otpState.fullName,
          });
          clearOtpTimer();
          Api.setToken(res.token);
          STATE.user = res.user;
          toast(res.isNewUser ? `Verified & registered! Welcome, ${res.user.fullName}.` : `Welcome back, ${res.user.fullName}!`, 'success');
          await refreshUnread();
          renderApp();
        } catch (err) {
          toast(err.message, 'error');
          btn.disabled = false;
          btn.textContent = 'Verify & Sign In';
        }
      };
    }
  }

  /* ===================== 2. SAAS SHELL (Sidebar + Topbar) ===================== */
  function renderSaasShell() {
    const isAdmin = STATE.user?.role === 'admin';
    const menuItems = [
      { id: 'dashboard', label: 'Dashboard', icon: Icons.dashboard },
      { id: 'listing', label: 'Listing', icon: Icons.car },
      ...(STATE.user ? [
        { id: 'bookings', label: 'Calendar', icon: Icons.calendar },
        { id: 'tracking', label: 'Tracking', icon: Icons.tracking },
        { id: 'transactions', label: 'Transaction', icon: Icons.receipt },
      ] : []),
      { id: 'statistics', label: 'Statistics', icon: Icons.chart },
    ];

    const otherItems = [
      ...(STATE.user ? [
        { id: 'notifications', label: 'Notifications', icon: Icons.bell, badge: STATE.unreadCount },
        { id: 'profile', label: 'Settings', icon: Icons.settings },
      ] : []),
      ...(isAdmin ? [
        { id: 'admin-fleet', label: 'Fleet Admin', icon: Icons.shield },
        { id: 'admin-customers', label: 'Customers', icon: Icons.users },
      ] : []),
      { id: 'help', label: 'Help Center', icon: Icons.help },
    ];

    const initials = STATE.user
      ? (STATE.user.fullName || STATE.user.email || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
      : 'G';

    document.getElementById('app').innerHTML = `
      <div class="saas-shell">
        <aside class="sidebar" id="sidebar">
          <button class="brand" data-nav="dashboard">
            <span class="brand-mark">${Icons.car}</span>
            <span class="brand-text">
              <strong>Vehicle Rental</strong>
              <small>Management System</small>
            </span>
          </button>

          <div class="sidebar-section">Menu</div>
          <nav class="side-nav">
            ${menuItems.map((m) => `
              <button class="side-btn ${STATE.view === m.id ? 'active' : ''}" data-nav="${m.id}">
                ${m.icon}<span>${m.label}</span>
              </button>
            `).join('')}
          </nav>

          <div class="sidebar-section">Other Menu</div>
          <nav class="side-nav">
            ${otherItems.map((m) => `
              <button class="side-btn ${STATE.view === m.id ? 'active' : ''}" data-nav="${m.id}">
                ${m.icon}<span>${m.label}</span>
                ${m.badge ? `<span class="nav-badge tabular">${m.badge}</span>` : ''}
              </button>
            `).join('')}
          </nav>

          <div class="sidebar-foot" id="sidebar-health">
            <span class="status-dot"></span><span>Connecting…</span>
          </div>
        </aside>

        <div class="workspace-area">
          <header class="topbar">
            <div class="topbar-left">
              <button class="mobile-menu-btn" id="mobile-menu-btn" aria-label="Menu">${Icons.menu}</button>
              <div class="global-search">
                ${Icons.search}
                <input id="global-search-input" placeholder="Type here to search vehicles, hubs…" value="${esc(STATE.filters.search)}" />
                <span class="kbd-hint">⌘K</span>
              </div>
            </div>
            <div class="topbar-right">
              <div class="theme-pill">
                <button type="button" class="theme-opt ${!STATE.darkMode ? 'active' : ''}" id="theme-light">Light</button>
                <button type="button" class="theme-opt ${STATE.darkMode ? 'active' : ''}" id="theme-dark">Dark</button>
              </div>
              ${STATE.user ? `
                <button class="icon-btn" data-nav="notifications" title="Notifications">
                  ${Icons.bell}
                  ${STATE.unreadCount > 0 ? '<span class="icon-dot"></span>' : ''}
                </button>
                <div class="user-chip">
                  ${userAvatarHtml(STATE.user)}
                  <span class="user-name">${esc(STATE.user.fullName)}</span>
                  <span class="role-tag ${isAdmin ? 'admin' : ''}">${esc(STATE.user.role)}</span>
                </div>
                <button class="btn btn-outline btn-sm" id="btn-logout">${Icons.logout} Sign Out</button>
              ` : `
                <button class="btn btn-primary btn-sm" id="btn-open-auth">Sign In / OTP</button>
              `}
            </div>
          </header>

          <div id="case-study-strip"></div>

          <main class="main-content" id="main-content">
            <div class="loading-state"><div class="spinner"></div><p>Loading…</p></div>
          </main>
        </div>
      </div>
    `;

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => {
        document.getElementById('sidebar')?.classList.remove('open');
        navigate(btn.dataset.nav);
      };
    });
    document.getElementById('mobile-menu-btn').onclick = () => {
      document.getElementById('sidebar')?.classList.toggle('open');
    };
    document.getElementById('theme-light').onclick = () => { STATE.darkMode = false; applyTheme(); renderSaasShell(); renderView(); };
    document.getElementById('theme-dark').onclick = () => { STATE.darkMode = true; applyTheme(); renderSaasShell(); renderView(); };

    const gInput = document.getElementById('global-search-input');
    gInput.oninput = () => {
      STATE.filters.search = gInput.value;
      const dashSearch = document.getElementById('f-search');
      if (dashSearch) dashSearch.value = gInput.value;
    };
    gInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        STATE.filters.search = gInput.value.trim();
        if (!['dashboard', 'listing'].includes(STATE.view)) STATE.view = 'dashboard';
        renderSaasShell();
        renderView();
      }
    };

    const logoutBtn = document.getElementById('btn-logout');
    if (logoutBtn) logoutBtn.onclick = logout;
    const authBtn = document.getElementById('btn-open-auth');
    if (authBtn) authBtn.onclick = () => { STATE.guestBrowse = false; STATE.authMode = 'login'; renderAuthSplitScreen(); };

    renderCaseStudyStrip();
    refreshHealth();
  }

  function renderCaseStudyStrip() {
    const el = document.getElementById('case-study-strip');
    if (!el) return;
    if (!STATE.caseStudy.active) { el.innerHTML = ''; return; }
    const s = STATE.caseStudy.step;
    el.innerHTML = `
      <div class="case-banner">
        <div style="display:flex;align-items:center;gap:8px;font-weight:600;font-size:0.88rem;">${Icons.sparkles} 3-Day Case Study</div>
        <div class="case-steps">
          <span class="case-step ${s > 0 ? 'done' : 'active'}">1. Search 3-Day Car</span>
          <span class="case-step ${s > 1 ? 'done' : (s === 1 ? 'active' : '')}">2. Reserve &amp; Price</span>
          <span class="case-step ${s > 2 ? 'done' : (s === 2 ? 'active' : '')}">3. Pay &amp; Invoice</span>
          <span class="case-step ${s >= 3 ? 'done' : ''}">4. Notification Sent</span>
        </div>
        <button class="btn btn-light btn-sm" id="close-case-strip">Dismiss</button>
      </div>
    `;
    document.getElementById('close-case-strip').onclick = () => { STATE.caseStudy.active = false; renderCaseStudyStrip(); };
  }

  async function navigate(view) {
    if (['bookings', 'tracking', 'transactions', 'notifications', 'profile'].includes(view) && !STATE.user) {
      toast('Please sign in to access this section.', 'info');
      STATE.guestBrowse = false;
      STATE.authMode = 'login';
      renderAuthSplitScreen();
      return;
    }
    if (['admin-fleet', 'admin-customers'].includes(view) && STATE.user?.role !== 'admin') {
      toast('Administrator access required.', 'error');
      return;
    }
    STATE.view = view;
    renderSaasShell();
    await renderView();
  }

  async function renderView() {
    const main = document.getElementById('main-content');
    if (!main) return;
    main.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading…</p></div>';
    try {
      if (STATE.view === 'dashboard') await renderDashboard(main);
      else if (STATE.view === 'listing') await renderListing(main);
      else if (STATE.view === 'bookings') await renderBookings(main);
      else if (STATE.view === 'tracking') await renderTracking(main);
      else if (STATE.view === 'transactions') await renderTransactions(main);
      else if (STATE.view === 'statistics') await renderStatistics(main);
      else if (STATE.view === 'notifications') await renderNotifications(main);
      else if (STATE.view === 'profile') await renderProfile(main);
      else if (STATE.view === 'admin-fleet') await renderAdminVehicles(main);
      else if (STATE.view === 'admin-customers') await renderAdminCustomers(main);
      else if (STATE.view === 'help') renderHelpCenter(main);
    } catch (err) {
      main.innerHTML = `<div class="empty-state"><h3>Something went wrong</h3><p>${esc(err.message)}</p><button class="btn btn-primary" onclick="location.reload()">Reload</button></div>`;
    }
  }

  /* ===================== DASHBOARD VIEW (CarEmpire 2-Col + Right Activity & Car Info) ===================== */
  async function renderDashboard(main) {
    const f = STATE.filters;
    const [vRes, bRes] = await Promise.all([
      Api.getVehicles({
        search: f.search,
        category: f.category,
        pickupDate: f.pickupDate,
        returnDate: f.returnDate,
        onlyAvailable: f.onlyAvailable ? 'true' : '',
        sort: f.sort,
      }),
      STATE.user ? Api.getBookings().catch(() => ({ bookings: [] })) : Promise.resolve({ bookings: [] }),
    ]);

    STATE.vehicles = vRes.vehicles || [];
    STATE.bookings = bRes.bookings || [];
    const selected = STATE.vehicles.find((v) => v.id === STATE.selectedVehicleId) || STATE.vehicles[0];
    if (selected) STATE.selectedVehicleId = selected.id;

    const categories = ['all', 'Sedan', 'SUV', 'Electric', 'Luxury', 'Compact', 'Van'];
    const durationDays = Math.max(1, Math.round((new Date(`${f.returnDate}T00:00:00Z`) - new Date(`${f.pickupDate}T00:00:00Z`)) / 86400000) || 3);

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Dashboard</h2>
          <p>Get your latest vehicle availability, bookings, and fleet activity.</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn btn-outline btn-sm" id="btn-case-study">${Icons.sparkles} Try 3-Day Case Study</button>
          <button class="btn btn-primary btn-sm" data-goto="listing">View All Cars</button>
        </div>
      </div>

      <form class="dash-filter-bar" id="dash-search-form">
        <div class="field">
          <label>Search Vehicle or Hub</label>
          <input class="input" id="f-search" placeholder="Toyota, Tesla, Downtown Hub…" value="${esc(f.search)}" />
        </div>
        <div class="field">
          <label>Pick-up Date</label>
          <input class="input" type="date" id="f-pickup" value="${esc(f.pickupDate)}" min="${TODAY}" />
        </div>
        <div class="field">
          <label>Drop-off Date</label>
          <input class="input" type="date" id="f-return" value="${esc(f.returnDate)}" min="${TODAY}" />
        </div>
        <div class="field">
          <label>Category</label>
          <select class="select" id="f-category">
            ${categories.map((c) => `<option value="${c}" ${f.category === c ? 'selected' : ''}>${c === 'all' ? 'All Categories' : c}</option>`).join('')}
          </select>
        </div>
        <button type="submit" class="btn btn-primary" style="height:39px;">${Icons.search} Filter</button>
      </form>

      <div class="dash-grid">
        <div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
            <h3 style="margin:0;font-size:1.05rem;">Available Cars (${STATE.vehicles.length})</h3>
            <span class="xs muted">${fmtDate(f.pickupDate)} → ${fmtDate(f.returnDate)} (${durationDays}d${durationDays >= 3 ? ' · multi-day discount' : ''})</span>
          </div>

          <div class="dash-cars-grid">
            ${STATE.vehicles.length === 0 ? `
              <div class="empty-state" style="grid-column:1 / -1;">
                <h3>No matching vehicles found</h3>
                <p>No vehicles matched "${esc(f.search || f.category)}". Try clearing or broadening your search.</p>
                <button class="btn btn-outline" id="dash-reset-search">Show All Vehicles</button>
              </div>
            ` : ((f.search || (f.category && f.category !== 'all')) ? STATE.vehicles : STATE.vehicles.slice(0, 9)).map((v) => `
              <article class="vehicle-card" style="${selected?.id === v.id ? 'border-color:var(--primary);box-shadow:0 0 0 2px rgba(37,99,235,0.16);' : ''}">
                <div class="vehicle-visual" style="cursor:pointer;" data-inspect="${v.id}">
                  <div class="visual-top">
                    <span class="badge ${v.availableForDates ? 'badge-success' : 'badge-warning'}">${esc(v.availabilityReason)}</span>
                    <span class="badge badge-neutral">${esc(v.category)}</span>
                  </div>
                  ${vehicleMediaHtml(v, 'vehicle-photo')}
                </div>
                <div class="vehicle-body">
                  <div class="vehicle-head">
                    <div>
                      <h3>${esc(v.make)} ${esc(v.model)}</h3>
                      <div class="vehicle-sub">${v.year} · ${esc(v.location)}</div>
                    </div>
                    <div class="rating-pill tabular">${Icons.star} ${Number(v.rating).toFixed(1)}</div>
                  </div>
                  <div class="spec-row">
                    <span class="spec-chip">${Icons.seats} ${v.seats}</span>
                    <span class="spec-chip">${Icons.gear} ${esc(v.transmission)}</span>
                    <span class="spec-chip">${Icons.fuel} ${esc(v.fuelType)}</span>
                  </div>
                  <div class="vehicle-foot">
                    <div class="price-tag tabular"><strong>₹${v.dailyRate}</strong><span>/day</span></div>
                    <div style="display:flex;gap:6px;">
                      <button class="btn btn-outline btn-sm" data-details="${v.id}">Details</button>
                      <button class="btn btn-primary btn-sm" data-book="${v.id}" ${v.availableForDates ? '' : 'disabled'}>Book Now</button>
                    </div>
                  </div>
                </div>
              </article>
            `).join('')}
          </div>
        </div>

        <aside class="activity-card">
          <div class="card">
            <div class="card-header"><h3>Recent Activity</h3><span class="xs muted">${STATE.bookings.length} total</span></div>
            <div class="card-body" style="display:flex;flex-direction:column;gap:8px;">
              ${STATE.bookings.length === 0 ? `<p class="small muted" style="margin:0;">${STATE.user ? 'No bookings yet. Select a car to book!' : 'Sign in to view your recent bookings.'}</p>` : STATE.bookings.slice(0, 3).map((b) => `
                <div class="mini-activity-item">
                  ${vehicleThumbHtml(b, 'vehicle-thumb')}
                  <div style="min-width:0;flex:1;">
                    <div class="small" style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(b.vehicleName)}</div>
                    <div class="xs muted">${fmtDate(b.pickupDate)} · ${fmtMoney(b.pricing?.grandTotal)}</div>
                  </div>
                  ${statusBadge(b.status)}
                </div>
              `).join('')}
            </div>
          </div>

          ${selected ? `
            <div class="card">
              <div class="card-header"><h3>Car Info</h3><span class="badge badge-neutral">${esc(selected.plateNumber)}</span></div>
              <div class="card-body">
                <div class="vehicle-visual" style="border-radius:10px;border:1px solid var(--border);margin-bottom:12px;">
                  ${vehicleMediaHtml(selected, 'vehicle-photo')}
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;">
                  <strong>${esc(selected.make)} ${esc(selected.model)}</strong>
                  <span class="rating-pill tabular">${Icons.star} ${Number(selected.rating).toFixed(1)}</span>
                </div>
                <div class="xs muted" style="margin-top:2px;">${esc(selected.location)} · ${selected.year}</div>
                <div class="car-info-grid">
                  <div class="car-info-stat"><div class="lbl">Daily Rate</div><div class="val tabular">₹${selected.dailyRate}/day</div></div>
                  <div class="car-info-stat"><div class="lbl">Odometer</div><div class="val tabular">${Number(selected.mileage).toLocaleString()} mi</div></div>
                  <div class="car-info-stat"><div class="lbl">Fuel Type</div><div class="val">${esc(selected.fuelType)}</div></div>
                  <div class="car-info-stat"><div class="lbl">Capacity</div><div class="val">${selected.seats} Seats</div></div>
                </div>
                <div style="display:flex;gap:8px;margin-top:14px;">
                  <button class="btn btn-outline btn-sm" style="flex:1;" data-details="${selected.id}">Full Specs</button>
                  <button class="btn btn-primary btn-sm" style="flex:1;" data-book="${selected.id}" ${selected.availableForDates ? '' : 'disabled'}>Book Now</button>
                </div>
              </div>
            </div>
          ` : ''}
        </aside>
      </div>
    `;

    document.getElementById('dash-search-form').onsubmit = (e) => {
      e.preventDefault();
      STATE.filters.search = document.getElementById('f-search').value.trim();
      const gInputEl = document.getElementById('global-search-input');
      if (gInputEl) gInputEl.value = STATE.filters.search;
      STATE.filters.pickupDate = document.getElementById('f-pickup').value;
      STATE.filters.returnDate = document.getElementById('f-return').value;
      STATE.filters.category = document.getElementById('f-category').value;
      renderView();
    };
    const fSearchEl = document.getElementById('f-search');
    if (fSearchEl) {
      fSearchEl.oninput = () => {
        STATE.filters.search = fSearchEl.value;
        const gInputEl = document.getElementById('global-search-input');
        if (gInputEl) gInputEl.value = fSearchEl.value;
      };
    }
    const dashResetBtn = document.getElementById('dash-reset-search');
    if (dashResetBtn) {
      dashResetBtn.onclick = () => {
        STATE.filters.search = '';
        STATE.filters.category = 'all';
        renderSaasShell();
        renderView();
      };
    }
    document.querySelector('[data-goto="listing"]').onclick = () => navigate('listing');
    document.getElementById('btn-case-study').onclick = () => {
      STATE.caseStudy = { active: true, step: 0, bookingId: null };
      STATE.filters.pickupDate = addDays(TODAY, 2);
      STATE.filters.returnDate = addDays(TODAY, 5);
      STATE.filters.category = 'all';
      STATE.filters.onlyAvailable = true;
      renderCaseStudyStrip();
      toast('Showing available cars for a 3-day rental. Click "Book Now" on any car!', 'info');
      renderView();
    };
    document.querySelectorAll('[data-inspect]').forEach((el) => {
      el.onclick = () => { STATE.selectedVehicleId = el.dataset.inspect; renderView(); };
    });
    document.querySelectorAll('[data-details]').forEach((btn) => { btn.onclick = () => showVehicleDetailsModal(btn.dataset.details); });
    document.querySelectorAll('[data-book]').forEach((btn) => { btn.onclick = () => openBookingModal(btn.dataset.book); });
  }

  /* ===================== LISTING VIEW ===================== */
  async function renderListing(main) {
    const f = STATE.filters;
    const data = await Api.getVehicles({
      search: f.search,
      category: f.category,
      pickupDate: f.pickupDate,
      returnDate: f.returnDate,
      onlyAvailable: f.onlyAvailable ? 'true' : '',
      sort: f.sort,
    });
    STATE.vehicles = data.vehicles || [];
    const availableCount = STATE.vehicles.filter((v) => v.availableForDates).length;
    const categories = ['all', 'Sedan', 'SUV', 'Electric', 'Luxury', 'Compact', 'Van'];

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Listing</h2>
          <p>Browse all ${STATE.vehicles.length} vehicles with real-time availability for ${fmtDate(f.pickupDate)} → ${fmtDate(f.returnDate)}.</p>
        </div>
      </div>

      <div class="filter-bar">
        <div class="pill-group">
          ${categories.map((c) => `<button class="pill ${f.category === c ? 'active' : ''}" data-cat="${c}">${c === 'all' ? 'All' : c}</button>`).join('')}
        </div>
        <div class="filter-right">
          <label class="checkbox-inline">
            <input type="checkbox" id="f-only-avail" ${f.onlyAvailable ? 'checked' : ''} /> Available only (${availableCount})
          </label>
          <select class="select" id="f-sort" style="width:auto;padding:6px 10px;font-size:0.84rem;">
            <option value="recommended" ${f.sort === 'recommended' ? 'selected' : ''}>Recommended</option>
            <option value="price_asc" ${f.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
            <option value="price_desc" ${f.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
            <option value="rating" ${f.sort === 'rating' ? 'selected' : ''}>Highest Rated</option>
          </select>
        </div>
      </div>

      ${STATE.vehicles.length === 0 ? `
        <div class="empty-state">
          <h3>No matching vehicles found</h3>
          <p>Try clearing your search or category filter.</p>
          <button class="btn btn-outline" id="btn-reset-filters">Reset Filters</button>
        </div>
      ` : `
        <div class="dash-cars-grid">
          ${STATE.vehicles.map((v) => `
            <article class="vehicle-card">
              <div class="vehicle-visual">
                <div class="visual-top">
                  <span class="badge ${v.availableForDates ? 'badge-success' : 'badge-warning'}">${esc(v.availabilityReason)}</span>
                  <span class="badge badge-neutral">${esc(v.category)}</span>
                </div>
                ${vehicleMediaHtml(v, 'vehicle-photo')}
              </div>
              <div class="vehicle-body">
                <div class="vehicle-head">
                  <div>
                    <h3>${esc(v.make)} ${esc(v.model)}</h3>
                    <div class="vehicle-sub">${v.year} · ${Icons.pin} ${esc(v.location)} · ${esc(v.plateNumber)}</div>
                  </div>
                  <div class="rating-pill tabular">${Icons.star} ${Number(v.rating).toFixed(1)}</div>
                </div>
                <div class="spec-row">
                  <span class="spec-chip">${Icons.seats} ${v.seats} Seats</span>
                  <span class="spec-chip">${Icons.gear} ${esc(v.transmission)}</span>
                  <span class="spec-chip">${Icons.fuel} ${esc(v.fuelType)}</span>
                </div>
                <div class="vehicle-foot">
                  <div class="price-tag tabular"><strong>$${v.dailyRate}</strong><span>/day</span></div>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-outline btn-sm" data-details="${v.id}">Details</button>
                    <button class="btn btn-primary btn-sm" data-book="${v.id}" ${v.availableForDates ? '' : 'disabled'}>${v.availableForDates ? 'Book Now' : 'Unavailable'}</button>
                  </div>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `}
    `;

    document.querySelectorAll('[data-cat]').forEach((btn) => { btn.onclick = () => { STATE.filters.category = btn.dataset.cat; renderView(); }; });
    document.getElementById('f-only-avail').onchange = (e) => { STATE.filters.onlyAvailable = e.target.checked; renderView(); };
    document.getElementById('f-sort').onchange = (e) => { STATE.filters.sort = e.target.value; renderView(); };
    const resetBtn = document.getElementById('btn-reset-filters');
    if (resetBtn) resetBtn.onclick = () => { STATE.filters = { ...STATE.filters, search: '', category: 'all', onlyAvailable: false }; renderSaasShell(); renderView(); };
    document.querySelectorAll('[data-details]').forEach((btn) => { btn.onclick = () => showVehicleDetailsModal(btn.dataset.details); });
    document.querySelectorAll('[data-book]').forEach((btn) => { btn.onclick = () => openBookingModal(btn.dataset.book); });
  }

  /* ===================== VEHICLE DETAILS MODAL ===================== */
  async function showVehicleDetailsModal(vehicleId) {
    try {
      const { vehicle: v, reviews } = await Api.getVehicle(vehicleId);
      openModal(
        `Car Information — ${esc(v.make)} ${esc(v.model)} (${v.year})`,
        `
        <div class="vehicle-visual" style="border-radius:12px;border:1px solid var(--border);margin-bottom:16px;">
          <div class="visual-top">
            <span class="badge ${v.status === 'available' ? 'badge-success' : 'badge-warning'}">${esc(v.status)}</span>
            <span class="badge badge-neutral">${esc(v.plateNumber)}</span>
          </div>
          ${vehicleMediaHtml(v, 'vehicle-photo')}
        </div>
        <p style="margin:0 0 12px;color:var(--text-secondary);">${esc(v.description || 'Well-maintained rental vehicle.')}</p>
        <div class="booking-meta">
          <div><div class="label">Category</div><div class="value">${esc(v.category)}</div></div>
          <div><div class="label">Daily Rate</div><div class="value tabular">₹${v.dailyRate}/day</div></div>
          <div><div class="label">Deposit</div><div class="value tabular">₹${v.deposit}</div></div>
          <div><div class="label">Odometer</div><div class="value tabular">${Number(v.mileage).toLocaleString()} mi</div></div>
          <div><div class="label">Transmission</div><div class="value">${esc(v.transmission)}</div></div>
          <div><div class="label">Fuel Type</div><div class="value">${esc(v.fuelType)}</div></div>
          <div><div class="label">Capacity</div><div class="value">${v.seats} Seats</div></div>
          <div><div class="label">Location</div><div class="value">${esc(v.location)}</div></div>
        </div>
        <div style="margin-bottom:16px;">
          <div class="small" style="font-weight:600;margin-bottom:8px;">Included Features</div>
          <div class="spec-row">${(v.features || []).map((ft) => `<span class="spec-chip">${Icons.check} ${esc(ft)}</span>`).join('') || '<span class="muted small">Standard package</span>'}</div>
        </div>
        <div>
          <div class="small" style="font-weight:600;margin-bottom:8px;">Customer Reviews (${reviews.length})</div>
          ${reviews.length === 0 ? '<p class="muted small">No reviews yet for this vehicle.</p>' : reviews.map((r) => `
            <div style="padding:10px 12px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <strong class="small">${esc(r.customerName)}</strong>
                <span class="rating-pill tabular">${Icons.star} ${r.rating}.0</span>
              </div>
              <p class="small muted" style="margin:4px 0 0;">${esc(r.comment || 'Great ride!')}</p>
            </div>
          `).join('')}
        </div>
        `,
        {
          large: true,
          footerHtml: `<button class="btn btn-outline" id="det-close">Close</button>${v.status === 'available' ? `<button class="btn btn-primary" id="det-book">Reserve This Vehicle</button>` : ''}`,
          onMount: () => {
            document.getElementById('det-close').onclick = closeModal;
            const b = document.getElementById('det-book');
            if (b) b.onclick = () => { closeModal(); openBookingModal(v.id); };
          },
        }
      );
    } catch (err) { toast(err.message, 'error'); }
  }

  /* ===================== BOOKING, PAYMENT & INVOICE MODALS ===================== */
  async function openBookingModal(vehicleId) {
    if (!STATE.user) {
      toast('Please sign in to reserve a vehicle.', 'info');
      STATE.guestBrowse = false;
      STATE.authMode = 'login';
      renderAuthSplitScreen();
      return;
    }
    const v = STATE.vehicles.find((x) => x.id === vehicleId);
    if (!v) return;
    if (STATE.addons.length === 0) {
      try { STATE.addons = (await Api.getAddons()).addons || []; } catch {}
    }
    const selectedAddons = new Set();
    let pickupDate = STATE.filters.pickupDate || addDays(TODAY, 2);
    let returnDate = STATE.filters.returnDate || addDays(TODAY, 5);

    const hubs = [...new Set([v.location, ...HUB_LOCATIONS].filter(Boolean))];
    const defaultDropHub = hubs.find((h) => h !== v.location) || HUB_LOCATIONS[1];

    openModal(
      `Reserve ${esc(v.make)} ${esc(v.model)}`,
      `
      <div class="booking-veh-row" style="margin-bottom:14px;padding:10px 12px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:12px;">
        ${vehicleThumbHtml(v, 'vehicle-thumb-lg')}
        <div>
          <strong>${esc(v.make)} ${esc(v.model)}</strong>
          <div class="xs muted">${v.year} · ${esc(v.category)} · ${esc(v.transmission)} · ${esc(v.fuelType)} · ${v.seats} seats</div>
          <div class="small tabular" style="font-weight:700;color:var(--primary);margin-top:2px;">₹${v.dailyRate}/day</div>
        </div>
      </div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="field"><label>Pickup Date</label><input class="input" type="date" id="bk-pickup" value="${pickupDate}" min="${TODAY}" /></div>
        <div class="field"><label>Return Date</label><input class="input" type="date" id="bk-return" value="${returnDate}" min="${TODAY}" /></div>
        <div class="field">
          <label>Pickup Hub</label>
          <select class="select" id="bk-location">
            ${hubs.map((h) => `<option value="${esc(h)}" ${h === v.location ? 'selected' : ''}>${esc(h)}${h === v.location ? ' (Home Hub)' : ''}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label>Drop Hub</label>
          <select class="select" id="bk-return-location">
            ${hubs.map((h) => `<option value="${esc(h)}" ${h === defaultDropHub ? 'selected' : ''} ${h === v.location ? 'disabled' : ''}>${esc(h)}${h === v.location ? ' (Same as Pickup)' : ''}</option>`).join('')}
          </select>
        </div>
      </div>
      <div style="margin-bottom:14px;">
        <div class="small" style="font-weight:600;margin-bottom:8px;">Optional Protection &amp; Add-ons</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${STATE.addons.map((a) => `
            <div class="addon-item" data-addon="${a.id}">
              <div><div class="small" style="font-weight:600;">${esc(a.name)}</div><div class="xs muted">${esc(a.description)}</div></div>
              <div class="small tabular" style="font-weight:600;">+₹${a.pricePerDay}/day</div>
            </div>
          `).join('')}
        </div>
      </div>
      <div class="quote-box" id="quote-box"><div class="muted small">Calculating pricing breakdown…</div></div>
      `,
      {
        large: true,
        footerHtml: `<button class="btn btn-outline" id="bk-cancel">Cancel</button><button class="btn btn-primary" id="bk-confirm" disabled>Confirm Reservation &amp; Proceed to Payment</button>`,
        onMount: () => {
          document.getElementById('bk-cancel').onclick = closeModal;
          const confirmBtn = document.getElementById('bk-confirm');
          const quoteBox = document.getElementById('quote-box');

          async function refreshQuote() {
            pickupDate = document.getElementById('bk-pickup').value;
            returnDate = document.getElementById('bk-return').value;
            confirmBtn.disabled = true;
            try {
              const res = await Api.quoteBooking({ vehicleId: v.id, pickupDate, returnDate, addons: [...selectedAddons] });
              const q = res.quote;
              quoteBox.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong class="small">Price Breakdown (${q.days} day${q.days > 1 ? 's' : ''})</strong>
                  <span class="badge ${res.available ? 'badge-success' : 'badge-danger'}">${res.available ? 'Dates Available' : 'Dates Unavailable'}</span>
                </div>
                <div class="quote-line tabular"><span>Base Rental (₹${q.dailyRate} × ${q.days} days)</span><span>${fmtMoney(q.baseRental)}</span></div>
                ${q.discountAmount > 0 ? `<div class="quote-line tabular" style="color:var(--success);"><span>${esc(q.discountLabel)}</span><span>−${fmtMoney(q.discountAmount)}</span></div>` : ''}
                ${q.addons.map((a) => `<div class="quote-line tabular"><span>${esc(a.name)} (₹${a.pricePerDay} × ${a.days}d)</span><span>${fmtMoney(a.lineTotal)}</span></div>`).join('')}
                <div class="quote-line tabular"><span>Tax (${Math.round(q.taxRate * 100)}%)</span><span>${fmtMoney(q.tax)}</span></div>
                <div class="quote-line tabular"><span>Refundable Security Deposit</span><span>${fmtMoney(q.deposit)}</span></div>
                <div class="quote-line total tabular"><span>Total Due Now</span><span>${fmtMoney(q.grandTotal)}</span></div>
              `;
              confirmBtn.disabled = !res.available;
            } catch (err) {
              quoteBox.innerHTML = `<div class="small" style="color:var(--danger);">${esc(err.message)}</div>`;
            }
          }

          const pickupSel = document.getElementById('bk-location');
          const dropSel = document.getElementById('bk-return-location');
          function syncHubOptions() {
            const pVal = pickupSel.value;
            for (const opt of dropSel.options) {
              const same = opt.value === pVal;
              opt.disabled = same;
              opt.textContent = same ? `${opt.value} (Same as Pickup)` : opt.value;
            }
            if (dropSel.value === pVal) {
              const alt = [...dropSel.options].find((o) => !o.disabled);
              if (alt) dropSel.value = alt.value;
            }
          }
          pickupSel.onchange = syncHubOptions;
          syncHubOptions();

          document.getElementById('bk-pickup').onchange = refreshQuote;
          document.getElementById('bk-return').onchange = refreshQuote;
          document.querySelectorAll('[data-addon]').forEach((el) => {
            el.onclick = () => {
              const id = el.dataset.addon;
              if (selectedAddons.has(id)) { selectedAddons.delete(id); el.classList.remove('selected'); }
              else { selectedAddons.add(id); el.classList.add('selected'); }
              refreshQuote();
            };
          });
          confirmBtn.onclick = async () => {
            const pLoc = pickupSel.value;
            const dLoc = dropSel.value;
            if (pLoc === dLoc) {
              toast('Drop Hub must be different from Pickup Hub.', 'error');
              return;
            }
            confirmBtn.disabled = true;
            try {
              const res = await Api.createBooking({
                vehicleId: v.id, pickupDate, returnDate,
                pickupLocation: pLoc,
                returnLocation: dLoc,
                addons: [...selectedAddons],
              });
              if (STATE.caseStudy.active) { STATE.caseStudy.step = 2; STATE.caseStudy.bookingId = res.booking.id; renderCaseStudyStrip(); }
              await refreshUnread();
              toast(`Reservation ${res.booking.id} created! Complete payment to confirm.`, 'success');
              closeModal();
              openPaymentModal(res.booking);
            } catch (err) {
              toast(err.message, 'error');
              confirmBtn.disabled = false;
            }
          };
          refreshQuote();
        },
      }
    );
  }

  function openPaymentModal(booking) {
    let method = 'card';
    openModal(
      `Complete Payment — ${esc(booking.id)}`,
      `
      <div class="quote-box" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div class="booking-veh-row">
            ${vehicleThumbHtml(booking, 'vehicle-thumb')}
            <div><strong>${esc(booking.vehicleName)}</strong><div class="xs muted">${fmtDate(booking.pickupDate)} → ${fmtDate(booking.returnDate)} (${booking.pricing.days} days)</div></div>
          </div>
          <div class="tabular" style="font-size:1.3rem;font-weight:700;color:var(--primary);">${fmtMoney(booking.pricing.grandTotal)}</div>
        </div>
      </div>
      <div class="small" style="font-weight:600;margin-bottom:8px;">Select Payment Method</div>
      <div class="method-grid">
        <button type="button" class="method-card active" data-method="card">Card</button>
        <button type="button" class="method-card" data-method="upi">UPI</button>
        <button type="button" class="method-card" data-method="net_banking">Net Banking</button>
        <button type="button" class="method-card" data-method="wallet">Wallet</button>
      </div>
      <form id="pay-form"><div id="method-fields"></div></form>
      `,
      {
        footerHtml: `<button class="btn btn-outline" id="pay-later">Pay Later</button><button class="btn btn-success" id="pay-now">${Icons.creditCard} Pay ${fmtMoney(booking.pricing.grandTotal)}</button>`,
        onMount: () => {
          const fields = document.getElementById('method-fields');
          function renderMethodFields() {
            if (method === 'card') {
              fields.innerHTML = `<div class="form-grid"><div class="field full"><label>Card Number (Demo)</label><input class="input tabular" id="p-card" value="4532 8910 2214 4242" /></div><div class="field"><label>Expiry</label><input class="input tabular" value="09/29" /></div><div class="field"><label>CVV</label><input class="input tabular" value="123" /></div></div>`;
            } else if (method === 'upi') {
              fields.innerHTML = `<div class="field"><label>UPI ID</label><input class="input" id="p-upi" value="alex@okaxis" /></div>`;
            } else if (method === 'net_banking') {
              fields.innerHTML = `<div class="field"><label>Select Bank</label><select class="select" id="p-bank"><option>Chase Bank</option><option>HDFC Bank</option><option>ICICI Bank</option></select></div>`;
            } else {
              fields.innerHTML = `<div class="field"><label>Wallet</label><select class="select" id="p-wallet"><option>Apple Pay</option><option>Google Pay</option></select></div>`;
            }
          }
          renderMethodFields();
          document.querySelectorAll('[data-method]').forEach((btn) => {
            btn.onclick = () => {
              method = btn.dataset.method;
              document.querySelectorAll('[data-method]').forEach((b) => b.classList.toggle('active', b.dataset.method === method));
              renderMethodFields();
            };
          });
          document.getElementById('pay-later').onclick = () => { closeModal(); navigate('bookings'); };
          document.getElementById('pay-now').onclick = async () => {
            const btn = document.getElementById('pay-now');
            btn.disabled = true; btn.textContent = 'Processing…';
            try {
              const payload = { bookingId: booking.id, method };
              if (method === 'card') payload.cardNumber = document.getElementById('p-card')?.value || '';
              if (method === 'upi') payload.upiId = document.getElementById('p-upi')?.value || '';
              if (method === 'net_banking') payload.bankName = document.getElementById('p-bank')?.value || '';
              if (method === 'wallet') payload.walletName = document.getElementById('p-wallet')?.value || '';
              const res = await Api.createPayment(payload);
              await refreshUnread();
              if (STATE.caseStudy.active) { STATE.caseStudy.step = 3; renderCaseStudyStrip(); }
              closeModal();
              toast(`Payment confirmed! Invoice ${res.payment.invoiceNumber} & notification sent.`, 'success');
              showInvoiceModal(res.payment.id);
              renderView();
            } catch (err) {
              toast(err.message, 'error');
              btn.disabled = false; btn.innerHTML = `${Icons.creditCard} Pay ${fmtMoney(booking.pricing.grandTotal)}`;
            }
          };
        },
      }
    );
  }

  async function showInvoiceModal(paymentId) {
    try {
      const { invoice: inv } = await Api.getInvoice(paymentId);
      const b = inv.breakdown || {};
      openModal(
        `Invoice ${esc(inv.invoiceNumber)}`,
        `
        <div class="invoice-sheet" id="invoice-print-area">
          <div class="invoice-head">
            <div>
              <h2 style="margin:0;color:var(--primary);">Vehicle Rental Management System</h2>
              <div class="xs muted">${esc(inv.company.name)} · ${esc(inv.company.email)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:1.05rem;font-weight:700;" class="tabular">${esc(inv.invoiceNumber)}</div>
              <div class="xs muted tabular">TXN: ${esc(inv.transactionId)}</div>
              <div style="margin-top:4px;">${statusBadge(inv.status)}</div>
            </div>
          </div>
          <div class="booking-meta" style="margin-bottom:14px;">
            <div><div class="label">Billed To</div><div class="value">${esc(inv.customer.name)}</div><div class="xs muted">${esc(inv.customer.email)}</div></div>
            <div><div class="label">Booking ID</div><div class="value tabular">${esc(inv.booking.id)}</div><div class="xs muted">${esc(inv.paymentMethod)}</div></div>
            <div><div class="label">Vehicle</div><div class="value">${esc(inv.booking.vehicleName)}</div><div class="xs muted">${fmtDate(inv.booking.pickupDate)} → ${fmtDate(inv.booking.returnDate)}</div></div>
          </div>
          <table>
            <thead><tr><th>Description</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>
              <tr><td>Vehicle Rental (${b.days || 1} day(s) × ₹${b.dailyRate || 0}/day)</td><td style="text-align:right;" class="tabular">${fmtMoney(b.baseRental)}</td></tr>
              ${b.discountAmount > 0 ? `<tr><td style="color:var(--success);">${esc(b.discountLabel)}</td><td style="text-align:right;color:var(--success);" class="tabular">−${fmtMoney(b.discountAmount)}</td></tr>` : ''}
              ${(b.addons || []).map((a) => `<tr><td>${esc(a.name)}</td><td style="text-align:right;" class="tabular">${fmtMoney(a.lineTotal)}</td></tr>`).join('')}
              <tr><td>Taxes (${Math.round((b.taxRate || 0.1) * 100)}%)</td><td style="text-align:right;" class="tabular">${fmtMoney(b.tax)}</td></tr>
              <tr><td>Refundable Security Deposit</td><td style="text-align:right;" class="tabular">${fmtMoney(b.deposit)}</td></tr>
              <tr><td><strong>Total ${inv.status === 'refunded' ? 'Refunded' : 'Paid'}</strong></td><td style="text-align:right;" class="tabular"><strong>${fmtMoney(inv.amountPaid)}</strong></td></tr>
            </tbody>
          </table>
        </div>
        `,
        {
          large: true,
          footerHtml: `<button class="btn btn-outline" id="inv-notif">${Icons.bell} View Notification</button><button class="btn btn-outline" id="inv-print">${Icons.printer} Print</button><button class="btn btn-primary" id="inv-done">Done</button>`,
          onMount: () => {
            document.getElementById('inv-print').onclick = () => window.print();
            document.getElementById('inv-done').onclick = closeModal;
            document.getElementById('inv-notif').onclick = () => { closeModal(); navigate('notifications'); };
          },
        }
      );
    } catch (err) { toast(err.message, 'error'); }
  }

  /* ===================== CALENDAR / BOOKINGS VIEW ===================== */
  function lifecycleStepper(status) {
    if (status === 'cancelled') return `<div class="badge badge-danger" style="margin-bottom:12px;">Booking Cancelled</div>`;
    const order = ['pending_payment', 'confirmed', 'picked_up', 'completed'];
    const labels = ['Reserved', 'Paid & Confirmed', 'Picked Up', 'Returned'];
    const idx = order.indexOf(status);
    return `<div class="stepper">${labels.map((l, i) => `<div class="step-item ${i < idx ? 'done' : (i === idx ? 'current' : '')}"><span class="step-dot"></span><span>${l}</span></div>`).join('')}</div>`;
  }

  async function renderBookings(main) {
    const res = await Api.getBookings({ status: STATE.bookingStatusTab === 'all' ? '' : STATE.bookingStatusTab });
    STATE.bookings = res.bookings || [];
    const tabs = [['all', 'All'], ['pending_payment', 'Pending Payment'], ['confirmed', 'Confirmed'], ['picked_up', 'Active Rentals'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];

    main.innerHTML = `
      <div class="page-header">
        <div><h2>Calendar &amp; Bookings</h2><p>Manage reservations, payments, invoices, and trip feedback.</p></div>
        <button class="btn btn-primary" id="bk-new-btn">${Icons.plus} Book a Vehicle</button>
      </div>
      <div class="pill-group" style="margin-bottom:16px;">
        ${tabs.map(([k, lbl]) => `<button class="pill ${STATE.bookingStatusTab === k ? 'active' : ''}" data-btab="${k}">${lbl}</button>`).join('')}
      </div>
      ${STATE.bookings.length === 0 ? `<div class="empty-state"><h3>No bookings found</h3><p>Explore available vehicles to book your next trip.</p></div>` : `
        <div class="booking-list">
          ${STATE.bookings.map((b) => `
            <div class="booking-card">
              <div class="booking-top">
                <div class="booking-veh-row">
                  ${vehicleThumbHtml(b, 'vehicle-thumb-lg')}
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><h3 style="margin:0;">${esc(b.vehicleName)}</h3>${statusBadge(b.status)}</div>
                    <div class="xs muted tabular" style="margin-top:3px;">${esc(b.id)} · ${esc(b.customerName)} · ${esc(b.plateNumber)}</div>
                  </div>
                </div>
                <div style="text-align:right;">
                  <div class="tabular" style="font-size:1.2rem;font-weight:700;color:var(--primary);">${fmtMoney(b.pricing?.grandTotal)}</div>
                  <div class="xs muted">${b.pricing?.days || 1} day(s)${b.invoiceNumber ? ` · ${esc(b.invoiceNumber)}` : ''}</div>
                </div>
              </div>
              ${lifecycleStepper(b.status)}
              <div class="booking-meta">
                <div><div class="label">Pickup Date</div><div class="value">${fmtDate(b.pickupDate)}</div></div>
                <div><div class="label">Return Date</div><div class="value">${fmtDate(b.returnDate)}</div></div>
                <div><div class="label">Pickup Hub</div><div class="value">${esc(b.pickupLocation)}</div></div>
                <div><div class="label">Drop Hub</div><div class="value">${esc(b.returnLocation || b.pickupLocation)}</div></div>
                <div><div class="label">Included Miles</div><div class="value tabular">${b.pricing?.includedMiles || 0} mi</div></div>
              </div>
              <div class="booking-actions">
                <div class="xs muted">
                  ${b.status === 'cancelled' && (b.refundStatus === 'refunded' || b.paymentId)
                    ? `<span class="badge badge-success">Refunded ${fmtMoney(b.refundAmount || b.pricing?.grandTotal)}</span>`
                    : (b.feedback ? `Rated ★ ${b.feedback.rating || 5}.0 — "${esc(b.feedback.comment)}"` : '')}
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${b.status === 'pending_payment' ? `<button class="btn btn-success btn-sm" data-pay="${b.id}">${Icons.creditCard} Pay Now</button>` : ''}
                  ${b.paymentId ? `<button class="btn btn-outline btn-sm" data-invoice="${b.paymentId}">${Icons.receipt} Invoice</button>` : ''}
                  ${b.status === 'completed' && !b.feedback ? `<button class="btn btn-primary btn-sm" data-review="${b.id}">${Icons.star} Feedback</button>` : ''}
                  ${['pending_payment', 'confirmed'].includes(b.status) ? `<button class="btn btn-outline btn-sm" style="color:var(--danger);" data-cancel="${b.id}">Cancel</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    `;

    document.getElementById('bk-new-btn').onclick = () => navigate('listing');
    document.querySelectorAll('[data-btab]').forEach((btn) => { btn.onclick = () => { STATE.bookingStatusTab = btn.dataset.btab; renderView(); }; });
    document.querySelectorAll('[data-pay]').forEach((btn) => { btn.onclick = () => { const bk = STATE.bookings.find((x) => x.id === btn.dataset.pay); if (bk) openPaymentModal(bk); }; });
    document.querySelectorAll('[data-invoice]').forEach((btn) => { btn.onclick = () => showInvoiceModal(btn.dataset.invoice); });
    document.querySelectorAll('[data-review]').forEach((btn) => { btn.onclick = () => openFeedbackModal(btn.dataset.review); });
    document.querySelectorAll('[data-cancel]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm(`Cancel booking ${btn.dataset.cancel}? Any paid amount will be refunded automatically.`)) return;
        try {
          const res = await Api.cancelBooking(btn.dataset.cancel, 'Cancelled by user');
          await refreshUnread();
          toast(
            res.refund
              ? `Booking cancelled & ${fmtMoney(res.refund.amount)} refunded!`
              : 'Booking cancelled.',
            res.refund ? 'success' : 'info'
          );
          renderView();
        }
        catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  function openFeedbackModal(bookingId) {
    let rating = 5;
    openModal(`Rate Your Trip (${esc(bookingId)})`, `
      <div class="field" style="margin-bottom:12px;"><label>Star Rating</label><div class="star-picker">${[1,2,3,4,5].map((n) => `<button type="button" class="star-btn active" data-star="${n}">★</button>`).join('')}</div></div>
      <div class="field"><label>Review</label><textarea class="textarea" id="fb-comment" placeholder="How was the vehicle and service?"></textarea></div>
    `, {
      footerHtml: `<button class="btn btn-outline" id="fb-cancel">Cancel</button><button class="btn btn-primary" id="fb-submit">Submit Feedback</button>`,
      onMount: () => {
        document.getElementById('fb-cancel').onclick = closeModal;
        document.querySelectorAll('[data-star]').forEach((btn) => {
          btn.onclick = () => { rating = Number(btn.dataset.star); document.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('active', Number(b.dataset.star) <= rating)); };
        });
        document.getElementById('fb-submit').onclick = async () => {
          try { await Api.submitFeedback(bookingId, { rating, comment: document.getElementById('fb-comment').value }); toast('Feedback submitted!', 'success'); closeModal(); renderView(); }
          catch (err) { toast(err.message, 'error'); }
        };
      },
    });
  }

  /* ===================== TRACKING VIEW (Pickup & Return Desk + Route Map) ===================== */
  async function renderTracking(main) {
    const res = await Api.getBookings();
    const bookings = (res.bookings || []).filter((b) => ['confirmed', 'picked_up', 'completed'].includes(b.status));
    const active = bookings.find((b) => b.status === 'picked_up') || bookings[0];
    const isAdmin = STATE.user?.role === 'admin';

    main.innerHTML = `
      <div class="page-header">
        <div><h2>Tracking</h2><p>Vehicle pickup, active trip odometer/fuel tracking, and return inspection desk.</p></div>
      </div>
      <div class="dash-grid">
        <div class="card">
          <div class="card-header"><h3>Active &amp; Scheduled Trips (${bookings.length})</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Vehicle</th><th>Customer</th><th>Dates</th><th>Status</th>${isAdmin ? '<th>Desk Action</th>' : ''}</tr></thead>
              <tbody>
                ${bookings.map((b) => `
                  <tr>
                    <td><div class="table-veh-cell">${vehicleThumbHtml(b, 'vehicle-thumb')}<div><strong>${esc(b.vehicleName)}</strong><div class="xs muted">${esc(b.id)} · ${esc(b.pickupLocation)} → ${esc(b.returnLocation || b.pickupLocation)}</div></div></div></td>
                    <td>${esc(b.customerName)}</td>
                    <td class="small tabular">${fmtDate(b.pickupDate)} → ${fmtDate(b.returnDate)}</td>
                    <td>${statusBadge(b.status)}</td>
                    ${isAdmin ? `<td style="white-space:nowrap;">
                      ${b.status === 'confirmed' ? `<button class="btn btn-primary btn-sm" data-pickup="${b.id}">Record Pickup</button>` : ''}
                      ${b.status === 'picked_up' ? `<button class="btn btn-success btn-sm" data-return="${b.id}">Record Return</button>` : ''}
                    </td>` : ''}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Route &amp; Hub Status</h3></div>
          <div class="card-body">
            ${active ? `
              <div class="booking-veh-row" style="margin-bottom:12px;">
                ${vehicleThumbHtml(active, 'vehicle-thumb-lg')}
                <div><strong>${esc(active.vehicleName)}</strong><div class="xs muted">${esc(active.pickupLocation)} → ${esc(active.returnLocation || active.pickupLocation)} · ${statusBadge(active.status)}</div></div>
              </div>
              <div class="route-map-box">
                <svg viewBox="0 0 300 160" style="width:100%;height:auto;" xmlns="http://www.w3.org/2000/svg">
                  <path d="M25 130 Q 110 40 270 35" stroke="#2563eb" stroke-width="4" stroke-dasharray="7 5" fill="none"/>
                  <circle cx="25" cy="130" r="8" fill="#10b981"/>
                  <text x="40" y="135" font-size="11" fill="#0f172a" font-weight="700">${esc(active.pickupLocation)}</text>
                  <circle cx="270" cy="35" r="8" fill="#2563eb"/>
                  <text x="155" y="25" font-size="11" fill="#0f172a" font-weight="700">${esc(active.returnLocation || active.pickupLocation)}</text>
                </svg>
              </div>
              <div class="car-info-grid">
                <div class="car-info-stat"><div class="lbl">Pickup Odometer</div><div class="val tabular">${active.pickupDetails?.odometer ? `${active.pickupDetails.odometer} mi` : 'Pending'}</div></div>
                <div class="car-info-stat"><div class="lbl">Fuel / Charge</div><div class="val">${esc(active.pickupDetails?.fuelLevel || '100%')}</div></div>
              </div>
            ` : '<p class="small muted">No active trips to track yet.</p>'}
          </div>
        </div>
      </div>
    `;

    if (isAdmin) {
      document.querySelectorAll('[data-pickup]').forEach((btn) => { btn.onclick = () => openPickupModal(bookings.find((x) => x.id === btn.dataset.pickup), () => renderView()); });
      document.querySelectorAll('[data-return]').forEach((btn) => { btn.onclick = () => openReturnModal(bookings.find((x) => x.id === btn.dataset.return), () => renderView()); });
    }
  }

  function openPickupModal(b, onDone) {
    openModal(`Record Pickup — ${esc(b.id)}`, `
      <form id="pu-form" class="form-grid">
        <div class="field"><label>Starting Odometer (mi)</label><input class="input tabular" type="number" name="odometer" value="12500" required /></div>
        <div class="field"><label>Fuel / Charge</label><select class="select" name="fuelLevel"><option>100%</option><option>90%</option><option>75%</option></select></div>
        <div class="field full"><label>Inspection Notes</label><textarea class="textarea" name="notes">Vehicle clean, keys handed over.</textarea></div>
      </form>
    `, {
      footerHtml: `<button class="btn btn-outline" id="pu-cancel">Cancel</button><button class="btn btn-primary" id="pu-save">Confirm Pickup</button>`,
      onMount: () => {
        document.getElementById('pu-cancel').onclick = closeModal;
        document.getElementById('pu-save').onclick = async () => {
          const fd = Object.fromEntries(new FormData(document.getElementById('pu-form')).entries());
          try { await Api.pickupBooking(b.id, fd); toast('Pickup recorded!', 'success'); closeModal(); onDone(); }
          catch (err) { toast(err.message, 'error'); }
        };
      },
    });
  }

  function openReturnModal(b, onDone) {
    const startOdo = b.pickupDetails?.odometer || 0;
    openModal(`Record Return — ${esc(b.id)}`, `
      <form id="rt-form" class="form-grid">
        <div class="field"><label>Return Odometer (mi)</label><input class="input tabular" type="number" name="odometer" value="${startOdo + 180}" min="${startOdo}" required /></div>
        <div class="field"><label>Fuel / Charge</label><select class="select" name="fuelLevel"><option>100%</option><option>90%</option><option>75%</option><option>50%</option></select></div>
        <div class="field"><label>Late Days</label><input class="input tabular" type="number" name="lateDays" value="0" min="0" /></div>
        <div class="field"><label>Damage Fee (₹)</label><input class="input tabular" type="number" name="damageFee" value="0" min="0" step="0.01" /></div>
        <div class="field full"><label>Notes</label><textarea class="textarea" name="notes">Returned in good condition.</textarea></div>
      </form>
    `, {
      footerHtml: `<button class="btn btn-outline" id="rt-cancel">Cancel</button><button class="btn btn-success" id="rt-save">Complete Return</button>`,
      onMount: () => {
        document.getElementById('rt-cancel').onclick = closeModal;
        document.getElementById('rt-save').onclick = async () => {
          const fd = Object.fromEntries(new FormData(document.getElementById('rt-form')).entries());
          try { await Api.returnBooking(b.id, fd); toast('Return completed!', 'success'); closeModal(); onDone(); }
          catch (err) { toast(err.message, 'error'); }
        };
      },
    });
  }

  /* ===================== TRANSACTIONS VIEW ===================== */
  async function renderTransactions(main) {
    const res = await Api.getPayments();
    const payments = res.payments || [];
    const isAdmin = STATE.user?.role === 'admin';
    main.innerHTML = `
      <div class="page-header"><div><h2>Transaction &amp; Invoices</h2><p>Payment ledger across Card, UPI, Net Banking, and Wallets.</p></div></div>
      <div class="card">
        <div class="table-wrap">
          <table>
            <thead><tr><th>Invoice</th><th>Transaction</th><th>Vehicle</th><th>Method</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${payments.length === 0 ? '<tr><td colspan="7" class="muted">No transactions yet.</td></tr>' : payments.map((p) => `
                <tr>
                  <td class="tabular"><strong>${esc(p.invoiceNumber)}</strong></td>
                  <td class="tabular xs muted">${esc(p.transactionId)}</td>
                  <td>${esc(p.vehicleName)}<div class="xs muted">${esc(p.customerName)}</div></td>
                  <td class="small">${esc(p.methodDetail)}</td>
                  <td class="tabular"><strong>${fmtMoney(p.amount)}</strong></td>
                  <td>${statusBadge(p.status)}</td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" data-inv="${p.id}">Invoice</button>
                    ${isAdmin && p.status === 'paid' ? `<button class="btn btn-outline btn-sm" style="color:var(--danger);" data-refund="${p.id}">Refund</button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.querySelectorAll('[data-inv]').forEach((btn) => { btn.onclick = () => showInvoiceModal(btn.dataset.inv); });
    document.querySelectorAll('[data-refund]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Issue full refund?')) return;
        try { await Api.refundPayment(btn.dataset.refund, 'Refund processed'); toast('Refund issued.', 'success'); renderView(); }
        catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  /* ===================== STATISTICS & MICROSERVICES HEALTH VIEW ===================== */
  async function renderStatistics(main) {
    await refreshHealth();
    const services = STATE.health?.services || [];
    const vRes = await Api.getVehicles();
    const vehicles = vRes.vehicles || [];
    const catCounts = {};
    for (const v of vehicles) catCounts[v.category] = (catCounts[v.category] || 0) + 1;
    const catEntries = Object.entries(catCounts);
    const maxCat = Math.max(1, ...catEntries.map(([, c]) => c));

    main.innerHTML = `
      <div class="page-header">
        <div><h2>Statistics &amp; Microservices</h2><p>Fleet analytics and live health across all 6 backend microservices.</p></div>
        <button class="btn btn-outline btn-sm" id="arch-refresh">${Icons.refresh} Ping Microservices</button>
      </div>

      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">Total Fleet</div><div class="stat-value tabular">${vehicles.length}</div><div class="stat-sub">${vehicles.filter((v) => v.status === 'available').length} available</div></div>
        <div class="stat-card"><div class="stat-label">Categories</div><div class="stat-value tabular">${catEntries.length}</div><div class="stat-sub">Sedan, SUV, Electric, Luxury, Compact, Van</div></div>
        <div class="stat-card"><div class="stat-label">Microservices Online</div><div class="stat-value tabular" style="color:var(--success);">${services.filter((s) => s.online).length}/${services.length}</div><div class="stat-sub">Gateway :4000</div></div>
      </div>

      <div class="two-col" style="margin-bottom:18px;">
        <div class="card">
          <div class="card-header"><h3>Fleet Breakdown by Category</h3></div>
          <div class="card-body">
            <div class="bar-list">
              ${catEntries.map(([cat, count]) => `
                <div class="bar-row"><span>${esc(cat)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round((count / maxCat) * 100)}%"></div></div><strong class="tabular" style="text-align:right;">${count}</strong></div>
              `).join('')}
            </div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><h3>Service Latency</h3></div>
          <div class="card-body">
            <div class="bar-list">
              ${services.map((s) => `
                <div class="bar-row"><span style="white-space:nowrap;">${esc(s.service.replace('Service', ''))}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.max(12, s.latencyMs))}%"></div></div><strong class="tabular" style="text-align:right;">${s.latencyMs}ms</strong></div>
              `).join('')}
            </div>
          </div>
        </div>
      </div>

      <div class="service-grid">
        ${services.map((s) => `
          <div class="service-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
              <strong>${esc(s.service)}</strong>
              <span class="badge ${s.online ? 'badge-success' : 'badge-danger'}">${s.online ? 'Healthy' : 'Offline'}</span>
            </div>
            <div class="xs muted tabular">${esc(s.url)} · ${s.latencyMs} ms</div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('arch-refresh').onclick = () => renderView();
  }

  /* ===================== NOTIFICATIONS, PROFILE, ADMIN, HELP ===================== */
  async function renderNotifications(main) {
    const res = await Api.getNotifications({ unreadOnly: STATE.notifUnreadOnly ? 'true' : '' });
    STATE.notifications = res.notifications || [];
    main.innerHTML = `
      <div class="page-header">
        <div><h2>Notifications</h2><p>In-App, Email, and SMS alerts from NotificationService.</p></div>
        <div style="display:flex;gap:8px;align-items:center;">
          <label class="checkbox-inline"><input type="checkbox" id="nf-unread" ${STATE.notifUnreadOnly ? 'checked' : ''} /> Unread only</label>
          <button class="btn btn-outline btn-sm" id="nf-read-all">Mark all read</button>
        </div>
      </div>
      <div class="card">
        ${STATE.notifications.length === 0 ? '<div class="card-body empty-state" style="border:0;"><h3>All caught up</h3></div>' : STATE.notifications.map((n) => `
          <div class="notif-item ${n.read ? '' : 'unread'}">
            <div class="notif-icon">${Icons.bell}</div>
            <div style="flex:1;">
              <div style="display:flex;justify-content:space-between;gap:8px;"><strong>${esc(n.title)}</strong><span class="xs muted">${fmtDateTime(n.createdAt)}</span></div>
              <p class="small" style="margin:4px 0 6px;color:var(--text-secondary);">${esc(n.message)}</p>
              ${n.read ? '<span class="xs muted">Read</span>' : `<button class="btn btn-ghost btn-sm" data-read="${n.id}">Mark read</button>`}
            </div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('nf-unread').onchange = (e) => { STATE.notifUnreadOnly = e.target.checked; renderView(); };
    document.getElementById('nf-read-all').onclick = async () => { await Api.markAllRead(); await refreshUnread(); renderSaasShell(); renderView(); };
    document.querySelectorAll('[data-read]').forEach((btn) => { btn.onclick = async () => { await Api.markRead(btn.dataset.read); await refreshUnread(); renderSaasShell(); renderView(); }; });
  }

  async function renderProfile(main) {
    const { user, stats } = await Api.getUserSummary(STATE.user.id);
    STATE.user = user;
    main.innerHTML = `
      <div class="page-header"><div><h2>Settings &amp; Profile</h2><p>Manage your driver profile and photo stored in UserService.</p></div></div>
      <div class="profile-grid">
        <div class="card"><div class="card-body" style="text-align:center;">
          ${userAvatarHtml(user, 'avatar-xl')}
          <div style="display:flex;justify-content:center;gap:8px;margin-bottom:12px;">
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              Upload Photo
              <input type="file" id="profile-photo-input" accept="image/*" style="display:none;" />
            </label>
            ${user.avatarUrl ? '<button type="button" class="btn btn-outline btn-sm" id="profile-photo-remove" style="color:var(--danger);">Remove</button>' : ''}
          </div>
          <h3>${esc(user.fullName)}</h3><p class="small muted">${esc(user.email)}</p>
          <span class="role-tag ${user.role === 'admin' ? 'admin' : ''}">${esc(user.role)}</span>
          <hr style="border:0;border-top:1px solid var(--border);margin:16px 0;" />
          <div class="form-grid" style="text-align:left;">
            <div><div class="xs muted">Bookings</div><div class="tabular" style="font-size:1.2rem;font-weight:700;">${stats.totalBookings ?? stats.total ?? 0}</div></div>
            <div><div class="xs muted">Spend</div><div class="tabular" style="font-size:1.2rem;font-weight:700;color:var(--primary);">${fmtMoney(stats.totalSpent || 0)}</div></div>
          </div>
        </div></div>
        <div class="card"><div class="card-header"><h3>Account Details</h3></div><div class="card-body">
          <form id="profile-form" class="form-grid">
            <div class="field full"><label>Full Name</label><input class="input" name="fullName" value="${esc(user.fullName)}" required /></div>
            <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(user.phone || '')}" /></div>
            <div class="field"><label>Driver's License</label><input class="input" name="driverLicense" value="${esc(user.driverLicense || '')}" /></div>
            <div class="field full"><label>Address</label><input class="input" name="address" value="${esc(user.address || '')}" /></div>
            <div class="full"><button class="btn btn-primary" type="submit">Save Changes</button></div>
          </form>
        </div></div>
      </div>
    `;
    const photoInput = document.getElementById('profile-photo-input');
    photoInput.onchange = () => {
      const file = photoInput.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = async () => {
          const max = 256;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          try {
            const res = await Api.updateUser(user.id, { avatarUrl: dataUrl });
            STATE.user = res.user;
            toast('Profile photo updated!', 'success');
            renderSaasShell();
            renderView();
          } catch (err) { toast(err.message, 'error'); }
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    };
    const removeBtn = document.getElementById('profile-photo-remove');
    if (removeBtn) {
      removeBtn.onclick = async () => {
        try {
          const res = await Api.updateUser(user.id, { avatarUrl: '' });
          STATE.user = res.user;
          toast('Profile photo removed.', 'info');
          renderSaasShell();
          renderView();
        } catch (err) { toast(err.message, 'error'); }
      };
    }
    document.getElementById('profile-form').onsubmit = async (e) => {
      e.preventDefault();
      try { const res = await Api.updateUser(user.id, Object.fromEntries(new FormData(e.target).entries())); STATE.user = res.user; renderSaasShell(); toast('Profile saved.', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    };
  }

  async function renderAdminVehicles(main) {
    const vehicles = (await Api.getVehicles()).vehicles || [];
    main.innerHTML = `
      <div class="page-header"><div><h2>Fleet Admin</h2><p>Add, edit, or delete fleet vehicles.</p></div><button class="btn btn-primary btn-sm" id="adm-add-veh">${Icons.plus} Add Vehicle</button></div>
      <div class="card"><div class="table-wrap"><table>
        <thead><tr><th>Vehicle</th><th>Category</th><th>Plate</th><th>Rate</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>
          ${vehicles.map((v) => `
            <tr>
              <td><div class="table-veh-cell">${vehicleThumbHtml(v, 'vehicle-thumb')}<div><strong>${esc(v.make)} ${esc(v.model)}</strong><div class="xs muted">${v.year} · ${esc(v.location)}</div></div></div></td>
              <td>${esc(v.category)}</td><td class="tabular">${esc(v.plateNumber)}</td><td class="tabular">₹${v.dailyRate}/d</td><td>${statusBadge(v.status)}</td>
              <td style="white-space:nowrap;"><button class="btn btn-outline btn-sm" data-vedit="${v.id}">Edit</button> <button class="btn btn-outline btn-sm" style="color:var(--danger);" data-vdel="${v.id}">Delete</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table></div></div>
    `;
    document.getElementById('adm-add-veh').onclick = () => openVehicleFormModal(null, () => renderView());
    document.querySelectorAll('[data-vedit]').forEach((b) => { b.onclick = () => openVehicleFormModal(vehicles.find((x) => x.id === b.dataset.vedit), () => renderView()); });
    document.querySelectorAll('[data-vdel]').forEach((b) => { b.onclick = async () => { if (!confirm('Delete vehicle?')) return; try { await Api.deleteVehicle(b.dataset.vdel); toast('Deleted.', 'success'); renderView(); } catch (err) { toast(err.message, 'error'); } }; });
  }

  function openVehicleFormModal(vehicle, onSaved) {
    const isEdit = Boolean(vehicle);
    const v = vehicle || { make: '', model: '', year: 2025, category: 'Sedan', plateNumber: '', transmission: 'Automatic', fuelType: 'Petrol', seats: 5, dailyRate: 75, deposit: 200, location: 'Downtown Hub', mileage: 0, status: 'available', color: '#2563EB', imageUrl: '', features: [], description: '' };
    openModal(isEdit ? `Edit ${esc(v.make)} ${esc(v.model)}` : 'Add Vehicle', `
      <form id="veh-form" class="form-grid">
        <div class="field"><label>Make</label><input class="input" name="make" value="${esc(v.make)}" required /></div>
        <div class="field"><label>Model</label><input class="input" name="model" value="${esc(v.model)}" required /></div>
        <div class="field"><label>Category</label><select class="select" name="category">${['Sedan','SUV','Electric','Luxury','Compact','Van'].map((c) => `<option ${v.category===c?'selected':''}>${c}</option>`).join('')}</select></div>
        <div class="field"><label>Year</label><input class="input" type="number" name="year" value="${v.year}" required /></div>
        <div class="field"><label>Plate</label><input class="input" name="plateNumber" value="${esc(v.plateNumber)}" required /></div>
        <div class="field"><label>Rate (₹/d)</label><input class="input" type="number" name="dailyRate" value="${v.dailyRate}" required /></div>
        <div class="field full"><label>Photo URL</label><input class="input" name="imageUrl" value="${esc(v.imageUrl || '')}" placeholder="/images/veh-101.jpg" /></div>
      </form>
    `, {
      footerHtml: `<button class="btn btn-outline" id="vf-cancel">Cancel</button><button class="btn btn-primary" id="vf-save">Save</button>`,
      onMount: () => {
        document.getElementById('vf-cancel').onclick = closeModal;
        document.getElementById('vf-save').onclick = async () => {
          const fd = Object.fromEntries(new FormData(document.getElementById('veh-form')).entries());
          try { if (isEdit) await Api.updateVehicle(v.id, fd); else await Api.createVehicle(fd); toast('Saved.', 'success'); closeModal(); onSaved(); }
          catch (err) { toast(err.message, 'error'); }
        };
      },
    });
  }

  async function renderAdminCustomers(main) {
    const users = (await Api.getUsers()).users || [];
    main.innerHTML = `
      <div class="page-header"><div><h2>Customers</h2><p>Manage registered customers and account status.</p></div></div>
      <div class="card"><div class="table-wrap"><table>
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Bookings</th><th>Spend</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>
          ${users.map((u) => `
            <tr>
              <td><strong>${esc(u.fullName)}</strong></td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td class="tabular">${u.totalBookings || 0}</td><td class="tabular">${fmtMoney(u.totalSpent || 0)}</td><td>${statusBadge(u.status)}</td>
              <td>${u.role !== 'admin' ? `<button class="btn btn-outline btn-sm" data-ustatus="${u.id}" data-next="${u.status === 'active' ? 'suspended' : 'active'}">${u.status === 'active' ? 'Suspend' : 'Activate'}</button>` : '—'}</td>
            </tr>
          `).join('')}
        </tbody>
      </table></div></div>
    `;
    document.querySelectorAll('[data-ustatus]').forEach((b) => { b.onclick = async () => { await Api.updateUserStatus(b.dataset.ustatus, b.dataset.next); toast('Updated.', 'success'); renderView(); }; });
  }

  function renderHelpCenter(main) {
    const faqs = [
      {
        q: "I can't find my confirmation email. What should I do?",
        a: 'Check your Spam or Promotions folder for emails from Vehicle Rental Management System. You can also view every booking confirmation and download your invoice directly from the Calendar or Transaction tabs.',
      },
      {
        q: 'If I need to cancel my booking, will I pay a fee?',
        a: 'No! Pending and confirmed bookings can be cancelled anytime before pickup with zero cancellation fee, and any paid amount is automatically refunded.',
      },
      {
        q: 'Can I cancel the booking?',
        a: 'Yes. Open Calendar in the left sidebar, locate your reservation, and click Cancel. Your refund and cancellation email are triggered immediately.',
      },
      {
        q: 'Why have I been charged?',
        a: 'Your total includes the daily rental rate (with automatic 5% discount for 3+ days or 10% for 7+ days), selected add-ons, 10% tax, and a refundable security deposit.',
      },
      {
        q: 'Can I make a reservation without a credit card?',
        a: 'Yes! During checkout you can pay using UPI, Net Banking, Digital Wallets (Apple Pay / Google Pay), or Debit/Credit Cards.',
      },
      {
        q: 'Can I select a different Pickup Hub and Drop Hub?',
        a: 'Yes. We support 14 city hubs including Vijayawada, Guntur, Tirupati, Visakhapatnam, Chittoor, Hyderabad, Bangalore, Chennai, and more. For one-way trips, Drop Hub must be different from Pickup Hub.',
      },
      {
        q: 'When will I receive my security deposit refund?',
        a: 'Your security deposit is automatically released when the vehicle is returned on time without excess mileage or damage charges.',
      },
      {
        q: 'Is there any penalty if I return the vehicle late?',
        a: 'Late returns are billed at 1.5× the daily rental rate per extra day, and excess mileage beyond 150 free miles/day is billed at ₹0.35/mile.',
      },
      {
        q: 'Can I get a refund on a cancelled paid reservation?',
        a: 'Yes. Cancelling a paid reservation automatically refunds 100% of the paid amount via PaymentService and sends a refund receipt to your email.',
      },
    ];

    if (!STATE.helpChat) {
      STATE.helpChat = [
        {
          role: 'bot',
          text: 'Hi! Ask any doubt about bookings, Pickup/Drop hubs, ₹ pricing, OTP login, refunds, or PDF invoices. You can also send your doubt directly to ganeshchandolu9@gmail.com.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
    }

    function getSupportReply(question) {
      const q = question.toLowerCase();
      if (q.includes('refund') || q.includes('cancel')) {
        return 'Cancelling a paid reservation automatically refunds 100% of the paid amount via PaymentService and emails a refund receipt to your registered Gmail.';
      }
      if (q.includes('hub') || q.includes('pickup') || q.includes('drop') || q.includes('location') || q.includes('city')) {
        return 'We operate across 14 Indian city hubs (including Vijayawada, Guntur, Tirupati, Visakhapatnam, Chittoor, Hyderabad, Bengaluru, Chennai, and more). Please select a different Drop Hub from your Pickup Hub.';
      }
      if (q.includes('otp') || q.includes('login') || q.includes('sign')) {
        return 'Use the 6-digit OTP sent to your email to sign in. If you do not see it, check Spam/Promotions or click Resend OTP.';
      }
      if (q.includes('price') || q.includes('discount') || q.includes('fee') || q.includes('charge') || q.includes('cost') || q.includes('rupee') || q.includes('₹')) {
        return 'All rates are shown in Indian Rupees (₹). Rentals of 3+ days get 10% off and 7+ days get 15% off. Late returns are billed at 1.5× the daily rate per extra day.';
      }
      if (q.includes('invoice') || q.includes('pdf') || q.includes('receipt')) {
        return 'You can view and print/save a clean single-page PDF invoice anytime from the Calendar or Transaction tabs.';
      }
      if (q.includes('contact') || q.includes('phone') || q.includes('email') || q.includes('call') || q.includes('gmail')) {
        return 'You can reach support directly at ganeshchandolu9@gmail.com or call +91 7396941335, or click "Send Chat Doubt to Email" below.';
      }
      return 'Thanks for your question! For specific booking assistance or custom requests, click "Send Chat Doubt to Email" below or reach us at ganeshchandolu9@gmail.com / +91 7396941335.';
    }

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Help Center &amp; Support</h2>
          <p>Frequently asked questions, live support chat box, direct contact details, and quick enquiry form.</p>
        </div>
        <button class="btn btn-outline btn-sm" id="help-start-case">${Icons.sparkles} Launch 3-Day Case Study</button>
      </div>

      <div class="help-grid">
        <div class="help-left-col">
          <div class="card">
            <div class="card-header"><h3>Frequently Asked Questions</h3></div>
            <div class="card-body">
              <div class="faq-list">
                ${faqs.map((item, idx) => `
                  <div class="faq-item ${idx === 0 ? 'open' : ''}">
                    <button type="button" class="faq-q" data-faq="${idx}">
                      <span>${esc(item.q)}</span>
                      <svg class="faq-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m6 9 6 6 6-6"/></svg>
                    </button>
                    <div class="faq-a">${esc(item.a)}</div>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>

          <div class="card chat-box-card">
            <div class="card-header">
              <h3>Support Chat Box</h3>
              <button type="button" class="btn btn-outline btn-sm" id="chat-clear-btn">Clear Chat</button>
            </div>
            <div class="card-body">
              <div class="chat-messages" id="help-chat-messages">
                ${STATE.helpChat.map((m) => `
                  <div class="chat-msg ${m.role === 'user' ? 'user' : 'bot'}">
                    <div>${esc(m.text)}</div>
                    <div class="chat-msg-meta">${m.role === 'user' ? 'You' : 'Support'} · ${esc(m.time || '')}</div>
                  </div>
                `).join('')}
              </div>

              <div class="chat-quick-chips">
                <button type="button" class="chat-chip" data-chip="How do Pickup & Drop hubs work?">Pickup &amp; Drop Hubs</button>
                <button type="button" class="chat-chip" data-chip="How does refund work if I cancel?">Refund Policy</button>
                <button type="button" class="chat-chip" data-chip="I need help with OTP login">OTP Login</button>
                <button type="button" class="chat-chip" data-chip="What are the rental discounts and pricing?">Pricing &amp; Discounts</button>
                <button type="button" class="chat-chip" data-chip="Where can I download my PDF invoice?">Invoice PDF</button>
              </div>

              <form id="help-chat-form" class="chat-input-row">
                <input class="input" id="help-chat-input" placeholder="Type your doubt or question here..." autocomplete="off" required />
                <button type="submit" class="btn btn-primary">Send</button>
              </form>

              <div class="chat-footer-actions">
                <span style="font-size:0.78rem;color:var(--text-muted);">Need personal follow-up? Forward your chat doubts to <strong>ganeshchandolu9@gmail.com</strong></span>
                <button type="button" class="btn btn-outline btn-sm" id="chat-send-email-btn">Send Chat Doubt to Email</button>
              </div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Contact</h3></div>
          <div class="card-body">
            <div class="contact-panel">
              <div class="contact-info-box">
                <div class="contact-row">
                  <span class="contact-icon">📞</span>
                  <span class="tabular">+91 7396941335</span>
                </div>
                <div class="contact-row">
                  <span class="contact-icon">✉️</span>
                  <span>ganeshchandolu9@gmail.com</span>
                </div>
              </div>

              <div>
                <h4 style="margin:0 0 10px;font-size:0.95rem;">Enquiry Form</h4>
                <form id="enquiry-form" style="display:flex;flex-direction:column;gap:10px;">
                  <input class="input" name="name" placeholder="Name" value="${esc(STATE.user?.fullName || '')}" required />
                  <input class="input" name="city" placeholder="City of Residence" />
                  <input class="input" type="email" name="email" placeholder="Email" value="${esc(STATE.user?.email || '')}" required />
                  <div class="phone-input-group">
                    <span class="phone-prefix">🇮🇳 +91</span>
                    <input type="tel" name="phone" placeholder="Phone Number" value="${esc((STATE.user?.phone || '').replace(/^\+91\s*/, ''))}" required />
                  </div>
                  <textarea class="textarea" name="message" placeholder="How can we help you?" style="min-height:74px;"></textarea>
                  <button type="submit" class="btn btn-primary btn-block" id="enq-submit">Submit</button>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const chatBoxEl = document.getElementById('help-chat-messages');
    if (chatBoxEl) chatBoxEl.scrollTop = chatBoxEl.scrollHeight;

    function pushChatMessage(text) {
      const clean = String(text || '').trim();
      if (!clean) return;
      const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      STATE.helpChat.push({ role: 'user', text: clean, time: now });
      STATE.helpChat.push({ role: 'bot', text: getSupportReply(clean), time: now });
      renderHelpCenter(main);
    }

    document.getElementById('help-chat-form').onsubmit = (e) => {
      e.preventDefault();
      const input = document.getElementById('help-chat-input');
      pushChatMessage(input.value);
    };

    document.querySelectorAll('[data-chip]').forEach((chip) => {
      chip.onclick = () => pushChatMessage(chip.dataset.chip);
    });

    document.getElementById('chat-clear-btn').onclick = () => {
      STATE.helpChat = [
        {
          role: 'bot',
          text: 'Chat cleared. Type your doubt below or contact ganeshchandolu9@gmail.com / +91 7396941335.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ];
      renderHelpCenter(main);
    };

    document.getElementById('chat-send-email-btn').onclick = async () => {
      const userMsgs = STATE.helpChat.filter((m) => m.role === 'user').map((m) => m.text);
      if (!userMsgs.length) {
        toast('Type a doubt in the chat box first.', 'error');
        return;
      }
      const btn = document.getElementById('chat-send-email-btn');
      btn.disabled = true;
      btn.textContent = 'Sending…';
      try {
        const res = await Api.submitEnquiry({
          name: STATE.user?.fullName || 'Guest User',
          city: '',
          email: STATE.user?.email || 'ganeshchandolu9@gmail.com',
          phone: STATE.user?.phone || '7396941335',
          message: `Support Chat Doubt:\n- ${userMsgs.join('\n- ')}`,
        });
        toast(`Doubt forwarded (${res.enquiryId})!`, 'success');
        await refreshUnread();
        renderSaasShell();
        renderView();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Send Chat Doubt to Email';
      }
    };

    document.getElementById('help-start-case').onclick = () => { STATE.caseStudy = { active: true, step: 0, bookingId: null }; navigate('dashboard'); };

    document.querySelectorAll('[data-faq]').forEach((btn) => {
      btn.onclick = () => {
        const item = btn.closest('.faq-item');
        item.classList.toggle('open');
      };
    });

    document.getElementById('enquiry-form').onsubmit = async (e) => {
      e.preventDefault();
      const btn = document.getElementById('enq-submit');
      btn.disabled = true;
      btn.textContent = 'Submitting…';
      try {
        const fd = Object.fromEntries(new FormData(e.target).entries());
        const res = await Api.submitEnquiry(fd);
        toast(`Enquiry ${res.enquiryId} submitted!${res.emailSent ? ' Confirmation sent to your email.' : ''}`, 'success');
        e.target.reset();
        await refreshUnread();
        renderSaasShell();
        renderView();
      } catch (err) {
        toast(err.message, 'error');
        btn.disabled = false;
        btn.textContent = 'Submit';
      }
    };
  }

  /* ===================== BOOTSTRAP ===================== */
  async function handleMagicLinkHash() {
    const hash = window.location.hash || '';
    if (!hash.includes('access_token=')) return false;
    const accessToken = new URLSearchParams(hash.slice(1)).get('access_token');
    if (!accessToken) return false;
    history.replaceState(null, '', window.location.pathname + window.location.search);
    try {
      const res = await Api.supabaseSession(accessToken);
      Api.setToken(res.token);
      STATE.user = res.user;
      toast(`Signed in! Welcome, ${res.user.fullName}.`, 'success');
      return true;
    } catch (err) {
      toast(err.message || 'Sign-in link expired.', 'error');
      return false;
    }
  }

  async function renderApp() {
    applyTheme();
    if (!STATE.user && !STATE.guestBrowse) {
      renderAuthSplitScreen();
      return;
    }
    renderSaasShell();
    await renderView();
  }

  async function init() {
    applyTheme();
    const qs = new URLSearchParams(window.location.search || '');
    if (qs.get('verified') === '1') {
      const verifiedEmail = qs.get('email') || '';
      if (verifiedEmail) STATE.prefillEmail = verifiedEmail;
      STATE.authMode = 'login';
      history.replaceState(null, '', window.location.pathname);
      toast('Email verified! Your account is now active — please sign in.', 'success');
    }
    const fromLink = await handleMagicLinkHash();
    if (!fromLink && Api.getToken()) {
      try { STATE.user = (await Api.me()).user; }
      catch { Api.setToken(''); STATE.user = null; }
    }
    try { STATE.addons = (await Api.getAddons()).addons || []; } catch {}
    await refreshUnread();
    await renderApp();
  }

  init();
})();
