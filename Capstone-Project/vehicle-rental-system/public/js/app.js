'use strict';

(() => {
  const fmtMoney = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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

  const STATE = {
    view: 'explore',
    adminTab: 'overview',
    user: null,
    unreadCount: 0,
    health: null,
    addons: [],
    vehicles: [],
    bookings: [],
    payments: [],
    notifications: [],
    users: [],
    bookingStats: null,
    filters: {
      search: '',
      category: 'all',
      transmission: 'all',
      fuelType: 'all',
      pickupDate: addDays(TODAY, 2),
      returnDate: addDays(TODAY, 5), // default 3 days!
      onlyAvailable: false,
      sort: 'recommended',
    },
    bookingStatusTab: 'all',
    notifUnreadOnly: false,
    caseStudy: {
      active: false,
      step: 0, // 0=search, 1=booked, 2=paid, 3=notified
      bookingId: null,
    },
  };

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

  function renderHeader() {
    document.getElementById('brand-icon').innerHTML = Icons.car;
    const nav = document.getElementById('main-nav');
    const items = [
      { id: 'explore', label: 'Explore Fleet', icon: Icons.search },
    ];
    if (STATE.user) {
      items.push({ id: 'bookings', label: 'My Bookings', icon: Icons.calendar });
      items.push({
        id: 'notifications',
        label: 'Notifications',
        icon: Icons.bell,
        badge: STATE.unreadCount > 0 ? STATE.unreadCount : 0,
      });
      items.push({ id: 'profile', label: 'Profile', icon: Icons.user });
      if (STATE.user.role === 'admin') {
        items.push({ id: 'admin', label: 'Admin Portal', icon: Icons.shield });
      }
    }

    nav.innerHTML = items.map((item) => `
      <button class="nav-btn ${STATE.view === item.id ? 'active' : ''}" data-nav="${item.id}">
        ${item.icon}
        <span>${item.label}</span>
        ${item.badge ? `<span class="nav-badge tabular">${item.badge}</span>` : ''}
      </button>
    `).join('');

    const actions = document.getElementById('topbar-actions');
    if (STATE.user) {
      const initials = (STATE.user.fullName || STATE.user.email || 'U')
        .split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
      actions.innerHTML = `
        <div class="user-chip">
          <span class="avatar ${STATE.user.role === 'admin' ? 'admin' : ''}">${esc(initials)}</span>
          <span class="user-name">${esc(STATE.user.fullName)}</span>
          <span class="role-tag ${STATE.user.role === 'admin' ? 'admin' : ''}">${esc(STATE.user.role)}</span>
        </div>
        <button class="btn btn-outline btn-sm" id="btn-logout" title="Sign Out">${Icons.logout} Sign Out</button>
      `;
      document.getElementById('btn-logout').onclick = logout;
    } else {
      actions.innerHTML = `
        <button class="btn btn-outline btn-sm" id="btn-signin">Sign In</button>
        <button class="btn btn-primary btn-sm" id="btn-register">Create Account</button>
      `;
      document.getElementById('btn-signin').onclick = () => showAuthModal('login');
      document.getElementById('btn-register').onclick = () => showAuthModal('register');
    }

    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.onclick = () => navigate(btn.dataset.nav);
    });
  }

  function renderCaseStudyStrip() {
    const el = document.getElementById('case-study-strip');
    if (!STATE.caseStudy.active) {
      el.innerHTML = '';
      return;
    }
    const s = STATE.caseStudy.step;
    el.innerHTML = `
      <div class="case-banner">
        <div class="case-banner-inner">
          <div style="display:flex;align-items:center;gap:10px;font-weight:600;font-size:0.9rem;">
            ${Icons.sparkles} <span>3-Day Case Study Walkthrough</span>
          </div>
          <div class="case-steps">
            <span class="case-step ${s > 0 ? 'done' : 'active'}">1. Search 3-Day Car</span>
            <span class="case-step ${s > 1 ? 'done' : (s === 1 ? 'active' : '')}">2. Reserve &amp; Price</span>
            <span class="case-step ${s > 2 ? 'done' : (s === 2 ? 'active' : '')}">3. Pay &amp; Invoice</span>
            <span class="case-step ${s >= 3 ? 'done' : ''}">4. Notification Sent</span>
          </div>
          <button class="btn btn-light btn-sm" id="close-case-strip">Dismiss</button>
        </div>
      </div>
    `;
    document.getElementById('close-case-strip').onclick = () => {
      STATE.caseStudy.active = false;
      renderCaseStudyStrip();
    };
  }

  function renderFooterStatus() {
    const el = document.getElementById('footer-status');
    if (!STATE.health) {
      el.innerHTML = '<span class="status-dot degraded"></span> Service health pending';
      return;
    }
    const online = (STATE.health.services || []).filter((s) => s.online).length;
    const total = (STATE.health.services || []).length;
    const dotCls = online === total ? '' : (online > 0 ? 'degraded' : 'offline');
    el.innerHTML = `<span class="status-dot ${dotCls}"></span> ${online}/${total} Microservices Healthy · Gateway :4000`;
  }

  async function refreshHealth() {
    try {
      STATE.health = await Api.health();
    } catch {
      STATE.health = { overallStatus: 'offline', services: [] };
    }
    renderFooterStatus();
  }

  async function refreshUnread() {
    if (!STATE.user) {
      STATE.unreadCount = 0;
      renderHeader();
      return;
    }
    try {
      const res = await Api.getUnreadCount();
      STATE.unreadCount = res.unreadCount || 0;
    } catch {
      STATE.unreadCount = 0;
    }
    renderHeader();
  }

  async function navigate(view) {
    if (['bookings', 'notifications', 'profile'].includes(view) && !STATE.user) {
      toast('Please sign in to access that page.', 'info');
      showAuthModal('login');
      return;
    }
    if (view === 'admin' && STATE.user?.role !== 'admin') {
      toast('Administrator access required.', 'error');
      return;
    }
    STATE.view = view;
    renderHeader();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    await renderView();
  }

  async function renderView() {
    const main = document.getElementById('main-content');
    main.innerHTML = '<div class="loading-state"><div class="spinner"></div><p>Loading…</p></div>';
    try {
      if (STATE.view === 'explore') await renderExplore(main);
      else if (STATE.view === 'bookings') await renderBookings(main);
      else if (STATE.view === 'notifications') await renderNotifications(main);
      else if (STATE.view === 'profile') await renderProfile(main);
      else if (STATE.view === 'admin') await renderAdmin(main);
    } catch (err) {
      main.innerHTML = `<div class="empty-state"><h3>Something went wrong</h3><p>${esc(err.message)}</p><button class="btn btn-primary" onclick="location.reload()">Reload</button></div>`;
    }
  }

  function logout() {
    Api.setToken('');
    STATE.user = null;
    STATE.unreadCount = 0;
    STATE.caseStudy = { active: false, step: 0, bookingId: null };
    renderCaseStudyStrip();
    toast('Signed out successfully.', 'info');
    navigate('explore');
  }

  /* ===================== AUTH MODAL ===================== */
  let otpCooldownTimer = null;

  function clearOtpTimer() {
    if (otpCooldownTimer) {
      clearInterval(otpCooldownTimer);
      otpCooldownTimer = null;
    }
  }

  function showAuthModal(mode = 'login') {
    clearOtpTimer();
    if (mode === 'otp') {
      return showSupabaseOtpModal();
    }
    const isLogin = mode === 'login';
    openModal(
      isLogin ? 'Sign in to Vehicle Rental Management System' : 'Create your customer account',
      `
      <div class="pill-group" style="margin-bottom:16px;">
        <button type="button" class="pill ${isLogin ? 'active' : ''}" id="tab-login">Sign In</button>
        <button type="button" class="pill ${!isLogin ? 'active' : ''}" id="tab-register">Register</button>
        <button type="button" class="pill" id="tab-otp">Supabase OTP</button>
      </div>
      <button type="button" class="btn btn-supabase btn-block" id="btn-supabase-otp">
        ${Icons.shield} <span>Continue with Supabase OTP (Email / SMS)</span>
      </button>
      <div class="auth-divider">or with email &amp; password</div>
      <form id="auth-form" class="form-grid">
        ${isLogin ? '' : `
          <div class="field full">
            <label>Full Name</label>
            <input class="input" name="fullName" placeholder="Jordan Taylor" required />
          </div>
        `}
        <div class="field full">
          <label>Email Address</label>
          <input class="input" type="email" name="email" id="auth-email" placeholder="you@example.com" required />
        </div>
        <div class="field full">
          <label>Password</label>
          <input class="input" type="password" name="password" id="auth-password" placeholder="${isLogin ? 'Enter password' : 'Minimum 6 characters'}" required />
        </div>
        ${isLogin ? '' : `
          <div class="field">
            <label>Phone Number</label>
            <input class="input" name="phone" placeholder="+1 (555) 123-4567" />
          </div>
          <div class="field">
            <label>Driver's License #</label>
            <input class="input" name="driverLicense" placeholder="DL-CA-123456" />
          </div>
          <div class="field full">
            <label>Address</label>
            <input class="input" name="address" placeholder="Street, City, State" />
          </div>
        `}
        <div class="full" style="margin-top:4px;">
          <button class="btn btn-primary btn-block" type="submit" id="auth-submit">${isLogin ? 'Sign In' : 'Create Account'}</button>
        </div>
      </form>
      <div class="demo-accounts">
        <p>Quick Demo Credentials</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="fill-cust">Customer: alex@driveflow.io</button>
          <button type="button" class="btn btn-outline btn-sm" id="fill-admin">Admin: admin@driveflow.io</button>
        </div>
      </div>
      `,
      {
        onMount: () => {
          document.getElementById('tab-login').onclick = () => showAuthModal('login');
          document.getElementById('tab-register').onclick = () => showAuthModal('register');
          document.getElementById('tab-otp').onclick = () => showAuthModal('otp');
          document.getElementById('btn-supabase-otp').onclick = () => showAuthModal('otp');
          document.getElementById('fill-cust').onclick = () => {
            if (!isLogin) return showAuthModal('login');
            document.getElementById('auth-email').value = 'alex@driveflow.io';
            document.getElementById('auth-password').value = 'Customer@123';
          };
          document.getElementById('fill-admin').onclick = () => {
            if (!isLogin) return showAuthModal('login');
            document.getElementById('auth-email').value = 'admin@driveflow.io';
            document.getElementById('auth-password').value = 'Admin@123';
          };
          document.getElementById('auth-form').onsubmit = async (e) => {
            e.preventDefault();
            const fd = new FormData(e.target);
            const payload = Object.fromEntries(fd.entries());
            const btn = document.getElementById('auth-submit');
            btn.disabled = true;
            try {
              const res = isLogin ? await Api.login(payload) : await Api.register(payload);
              Api.setToken(res.token);
              STATE.user = res.user;
              closeModal();
              toast(isLogin ? `Welcome back, ${res.user.fullName}!` : `Account created! Welcome, ${res.user.fullName}.`, 'success');
              await refreshUnread();
              renderHeader();
              renderView();
            } catch (err) {
              toast(err.message, 'error');
              btn.disabled = false;
            }
          };
        },
      }
    );
  }

  function showSupabaseOtpModal({ channel = 'email', email = '', phone = '', fullName = '', otpData = null } = {}) {
    clearOtpTimer();
    const isVerifyStep = Boolean(otpData);

    openModal(
      'Sign in with Supabase OTP',
      `
      <div class="pill-group" style="margin-bottom:16px;">
        <button type="button" class="pill" id="tab-login">Sign In</button>
        <button type="button" class="pill" id="tab-register">Register</button>
        <button type="button" class="pill active" id="tab-otp">Supabase OTP</button>
      </div>

      ${!isVerifyStep ? `
        <div class="otp-info-banner">
          <div style="font-weight:600;margin-bottom:2px;">Passwordless Supabase Verification</div>
          <div class="small">Choose Email or Phone SMS to receive a 6-digit OTP via Supabase Auth. New customers are registered automatically.</div>
        </div>
        <div class="channel-switch">
          <button type="button" class="channel-btn ${channel === 'email' ? 'active' : ''}" id="ch-email">Email OTP</button>
          <button type="button" class="channel-btn ${channel === 'sms' ? 'active' : ''}" id="ch-sms">Phone SMS OTP</button>
        </div>
        <form id="supa-otp-req-form" class="form-grid">
          ${channel === 'email' ? `
            <div class="field full">
              <label>Email Address</label>
              <input class="input" type="email" id="supa-email" value="${esc(email)}" placeholder="you@gmail.com" required autofocus />
            </div>
          ` : `
            <div class="field full">
              <label>Mobile Number (with Country Code)</label>
              <input class="input tabular" type="tel" id="supa-phone" value="${esc(phone)}" placeholder="+919876543210" required autofocus />
              <span class="xs muted">Use E.164 format, e.g. +919876543210 or +15551234567</span>
            </div>
          `}
          <div class="field full">
            <label>Full Name (optional — for new accounts)</label>
            <input class="input" type="text" id="supa-name" value="${esc(fullName)}" placeholder="Your name" />
          </div>
          <div class="full" style="margin-top:4px;">
            <button type="submit" class="btn btn-success btn-block" id="supa-send-btn">Send 6-Digit OTP</button>
          </div>
        </form>
      ` : `
        ${otpData.otpSent ? `
          <div class="otp-info-banner">
            Email sent via <strong>Supabase ${otpData.channel === 'sms' ? 'SMS' : 'Email'}</strong> to <strong>${esc(otpData.target)}</strong>.
            ${otpData.channel === 'email' ? '<div class="xs" style="margin-top:4px;">Click the <strong>Sign-In Link</strong> inside the email to log in instantly — or enter the 6–8 digit OTP code below (if Custom SMTP is enabled).</div>' : ''}
          </div>
        ` : `
          <div class="otp-dev-banner">
            <div><strong>Dev Mode:</strong> Add <code>SUPABASE_URL</code> &amp; <code>SUPABASE_ANON_KEY</code> to <code>.env</code> to send live OTPs. Click the code below to auto-fill for <strong>${esc(otpData.target)}</strong>:</div>
            <div class="otp-dev-code" id="supa-dev-code" title="Click to fill code">${esc(otpData.devOtp || '')}</div>
          </div>
        `}
        <form id="supa-otp-verify-form" class="form-grid">
          <div class="field full">
            <label>Enter OTP Code (from Email / SMS)</label>
            <input class="input otp-input" id="supa-code" inputmode="numeric" maxlength="8" autocomplete="one-time-code" placeholder="••••••" required autofocus />
          </div>
          <div class="full" style="margin-top:4px;">
            <button type="submit" class="btn btn-success btn-block" id="supa-verify-btn">Verify &amp; Sign In</button>
          </div>
        </form>
        <div class="otp-meta-row">
          <button type="button" class="btn btn-ghost btn-sm" id="supa-change">← Change ${otpData.channel === 'sms' ? 'number' : 'email'}</button>
          <button type="button" class="btn btn-ghost btn-sm" id="supa-resend" disabled>Resend in ${otpData.resendCooldownSeconds || 30}s</button>
        </div>
      `}
      `,
      {
        onMount: () => {
          document.getElementById('tab-login').onclick = () => showAuthModal('login');
          document.getElementById('tab-register').onclick = () => showAuthModal('register');
          document.getElementById('tab-otp').onclick = () => showSupabaseOtpModal({ channel, email, phone, fullName });

          if (!isVerifyStep) {
            document.getElementById('ch-email').onclick = () => showSupabaseOtpModal({ channel: 'email', email, phone, fullName: document.getElementById('supa-name')?.value || fullName });
            document.getElementById('ch-sms').onclick = () => showSupabaseOtpModal({ channel: 'sms', email, phone, fullName: document.getElementById('supa-name')?.value || fullName });

            document.getElementById('supa-otp-req-form').onsubmit = async (e) => {
              e.preventDefault();
              const nextEmail = document.getElementById('supa-email')?.value.trim() || email;
              const nextPhone = document.getElementById('supa-phone')?.value.trim() || phone;
              const nextName = document.getElementById('supa-name')?.value.trim() || '';
              const btn = document.getElementById('supa-send-btn');
              btn.disabled = true;
              btn.textContent = 'Sending OTP…';
              try {
                const res = await Api.requestSupabaseOtp({
                  channel,
                  email: channel === 'email' ? nextEmail : '',
                  phone: channel === 'sms' ? nextPhone : '',
                  fullName: nextName,
                });
                toast(res.otpSent ? `OTP sent via Supabase to ${res.target}!` : 'Dev OTP ready (add Supabase keys in .env for live delivery).', 'success');
                showSupabaseOtpModal({ channel, email: nextEmail, phone: nextPhone, fullName: nextName, otpData: res });
              } catch (err) {
                toast(err.message, 'error');
                btn.disabled = false;
                btn.textContent = 'Send 6-Digit OTP';
              }
            };
          } else {
            const codeInput = document.getElementById('supa-code');
            codeInput.oninput = () => {
              codeInput.value = codeInput.value.replace(/\D/g, '').slice(0, 8);
            };
            const devBadge = document.getElementById('supa-dev-code');
            if (devBadge) {
              devBadge.onclick = () => {
                codeInput.value = otpData.devOtp || '';
                codeInput.focus();
              };
            }

            let wait = otpData.resendCooldownSeconds || 30;
            const resendBtn = document.getElementById('supa-resend');
            otpCooldownTimer = setInterval(() => {
              wait -= 1;
              if (!document.getElementById('supa-resend')) {
                clearOtpTimer();
                return;
              }
              if (wait <= 0) {
                clearOtpTimer();
                resendBtn.disabled = false;
                resendBtn.textContent = 'Resend OTP';
              } else {
                resendBtn.textContent = `Resend in ${wait}s`;
              }
            }, 1000);

            document.getElementById('supa-change').onclick = () => {
              showSupabaseOtpModal({ channel: otpData.channel, email, phone, fullName, otpData: null });
            };

            resendBtn.onclick = async () => {
              resendBtn.disabled = true;
              resendBtn.textContent = 'Sending…';
              try {
                const res = await Api.requestSupabaseOtp({
                  channel: otpData.channel,
                  email: otpData.channel === 'email' ? email : '',
                  phone: otpData.channel === 'sms' ? phone : '',
                  fullName,
                });
                toast(res.otpSent ? 'New OTP sent!' : 'New dev OTP generated.', 'success');
                showSupabaseOtpModal({ channel: otpData.channel, email, phone, fullName, otpData: res });
              } catch (err) {
                toast(err.message, 'error');
                resendBtn.disabled = false;
                resendBtn.textContent = 'Resend OTP';
              }
            };

            document.getElementById('supa-otp-verify-form').onsubmit = async (e) => {
              e.preventDefault();
              const btn = document.getElementById('supa-verify-btn');
              btn.disabled = true;
              btn.textContent = 'Verifying…';
              try {
                const res = await Api.verifySupabaseOtp({
                  channel: otpData.channel,
                  email: otpData.channel === 'email' ? email : '',
                  phone: otpData.channel === 'sms' ? phone : '',
                  otp: codeInput.value,
                  fullName,
                });
                clearOtpTimer();
                Api.setToken(res.token);
                STATE.user = res.user;
                closeModal();
                toast(res.isNewUser ? `Verified & registered! Welcome, ${res.user.fullName}.` : `OTP verified! Welcome back, ${res.user.fullName}.`, 'success');
                await refreshUnread();
                renderHeader();
                renderView();
              } catch (err) {
                toast(err.message, 'error');
                btn.disabled = false;
                btn.textContent = 'Verify & Sign In';
              }
            };
          }
        },
      }
    );
  }

  /* ===================== 1. EXPLORE & SEARCH FLEET ===================== */
  async function renderExplore(main) {
    const f = STATE.filters;
    const data = await Api.getVehicles({
      search: f.search,
      category: f.category,
      transmission: f.transmission,
      fuelType: f.fuelType,
      pickupDate: f.pickupDate,
      returnDate: f.returnDate,
      onlyAvailable: f.onlyAvailable ? 'true' : '',
      sort: f.sort,
    });
    STATE.vehicles = data.vehicles || [];
    const availableCount = STATE.vehicles.filter((v) => v.availableForDates).length;
    const durationDays = (() => {
      const a = new Date(`${f.pickupDate}T00:00:00Z`);
      const b = new Date(`${f.returnDate}T00:00:00Z`);
      const d = Math.round((b - a) / 86400000);
      return Number.isFinite(d) && d > 0 ? d : 0;
    })();

    const categories = ['all', 'Sedan', 'SUV', 'Electric', 'Luxury', 'Compact', 'Van'];

    main.innerHTML = `
      <section class="hero">
        <div class="hero-top">
          <div>
            <span class="hero-eyebrow">${Icons.sparkles} Instant Microservices Availability</span>
            <h1>Find the right vehicle for your next trip</h1>
            <p>Search real-time availability across sedans, SUVs, electric vehicles, and vans. Enjoy automatic multi-day discounts (5% for 3+ days, 10% for 7+ days) and instant invoice confirmation.</p>
          </div>
          <button class="btn btn-light btn-sm" id="btn-case-study">
            ${Icons.sparkles} Try 3-Day Case Study
          </button>
        </div>

        <form class="search-panel" id="search-form">
          <div class="field">
            <label>Search Vehicle or Hub</label>
            <input class="input" id="f-search" placeholder="Toyota, Tesla, Downtown Hub…" value="${esc(f.search)}" />
          </div>
          <div class="field">
            <label>Pickup Date</label>
            <input class="input" type="date" id="f-pickup" value="${esc(f.pickupDate)}" min="${TODAY}" />
          </div>
          <div class="field">
            <label>Return Date</label>
            <input class="input" type="date" id="f-return" value="${esc(f.returnDate)}" min="${TODAY}" />
          </div>
          <div class="field">
            <label>Category</label>
            <select class="select" id="f-category">
              ${categories.map((c) => `<option value="${c}" ${f.category === c ? 'selected' : ''}>${c === 'all' ? 'All Categories' : c}</option>`).join('')}
            </select>
          </div>
          <div class="search-btn-wrap">
            <button type="submit" class="btn btn-primary" style="height:40px;width:100%;">${Icons.search} Check Availability</button>
          </div>
        </form>
      </section>

      <div class="filter-bar">
        <div class="pill-group">
          ${categories.map((c) => `<button class="pill ${f.category === c ? 'active' : ''}" data-cat="${c}">${c === 'all' ? 'All' : c}</button>`).join('')}
        </div>
        <div class="filter-right">
          <label class="checkbox-inline">
            <input type="checkbox" id="f-only-avail" ${f.onlyAvailable ? 'checked' : ''} />
            Available only (${availableCount})
          </label>
          <select class="select" id="f-sort" style="width:auto;padding:6px 10px;font-size:0.85rem;">
            <option value="recommended" ${f.sort === 'recommended' ? 'selected' : ''}>Sort: Recommended</option>
            <option value="price_asc" ${f.sort === 'price_asc' ? 'selected' : ''}>Price: Low to High</option>
            <option value="price_desc" ${f.sort === 'price_desc' ? 'selected' : ''}>Price: High to Low</option>
            <option value="rating" ${f.sort === 'rating' ? 'selected' : ''}>Highest Rated</option>
          </select>
        </div>
      </div>

      ${durationDays > 0 ? `
        <p class="small muted" style="margin:0 0 14px;">
          Showing <strong style="color:var(--text);">${STATE.vehicles.length}</strong> vehicles for
          <strong style="color:var(--text);">${fmtDate(f.pickupDate)} → ${fmtDate(f.returnDate)}</strong>
          (${durationDays} day${durationDays > 1 ? 's' : ''}${durationDays >= 7 ? ' · 10% weekly discount applies' : (durationDays >= 3 ? ' · 5% multi-day discount applies' : '')}).
        </p>
      ` : ''}

      ${STATE.vehicles.length === 0 ? `
        <div class="empty-state">
          <h3>No matching vehicles found</h3>
          <p>Try widening your filters or choosing different pickup/return dates.</p>
          <button class="btn btn-outline" id="btn-reset-filters">Reset Filters</button>
        </div>
      ` : `
        <div class="vehicle-grid">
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
                  <div class="price-tag tabular">
                    <strong>$${v.dailyRate}</strong><span>/day</span>
                    ${durationDays > 0 ? `<div class="xs muted">Est. ${fmtMoney(v.dailyRate * durationDays * (durationDays >= 7 ? 0.9 : (durationDays >= 3 ? 0.95 : 1)))} for ${durationDays}d</div>` : ''}
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-outline btn-sm" data-details="${v.id}">Details</button>
                    <button class="btn btn-primary btn-sm" data-book="${v.id}" ${v.availableForDates ? '' : 'disabled'}>
                      ${v.availableForDates ? 'Book Now' : 'Unavailable'}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          `).join('')}
        </div>
      `}
    `;

    document.getElementById('search-form').onsubmit = (e) => {
      e.preventDefault();
      STATE.filters.search = document.getElementById('f-search').value.trim();
      STATE.filters.pickupDate = document.getElementById('f-pickup').value;
      STATE.filters.returnDate = document.getElementById('f-return').value;
      STATE.filters.category = document.getElementById('f-category').value;
      renderView();
    };
    document.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.onclick = () => { STATE.filters.category = btn.dataset.cat; renderView(); };
    });
    document.getElementById('f-only-avail').onchange = (e) => { STATE.filters.onlyAvailable = e.target.checked; renderView(); };
    document.getElementById('f-sort').onchange = (e) => { STATE.filters.sort = e.target.value; renderView(); };
    const resetBtn = document.getElementById('btn-reset-filters');
    if (resetBtn) resetBtn.onclick = () => {
      STATE.filters = { ...STATE.filters, search: '', category: 'all', onlyAvailable: false };
      renderView();
    };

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

    document.querySelectorAll('[data-details]').forEach((btn) => {
      btn.onclick = () => showVehicleDetailsModal(btn.dataset.details);
    });
    document.querySelectorAll('[data-book]').forEach((btn) => {
      btn.onclick = () => openBookingModal(btn.dataset.book);
    });
  }

  async function showVehicleDetailsModal(vehicleId) {
    try {
      const { vehicle: v, reviews } = await Api.getVehicle(vehicleId);
      openModal(
        `${esc(v.make)} ${esc(v.model)} (${v.year})`,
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
          <div><div class="label">Daily Rate</div><div class="value tabular">$${v.dailyRate}/day</div></div>
          <div><div class="label">Deposit</div><div class="value tabular">$${v.deposit}</div></div>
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
          footerHtml: `
            <button class="btn btn-outline" id="det-close">Close</button>
            ${v.status === 'available' ? `<button class="btn btn-primary" id="det-book">Reserve This Vehicle</button>` : ''}
          `,
          onMount: () => {
            document.getElementById('det-close').onclick = closeModal;
            const b = document.getElementById('det-book');
            if (b) b.onclick = () => { closeModal(); openBookingModal(v.id); };
          },
        }
      );
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ===================== BOOKING & PRICING MODAL ===================== */
  async function openBookingModal(vehicleId) {
    if (!STATE.user) {
      toast('Please sign in or create an account to book a vehicle.', 'info');
      showAuthModal('login');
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

    openModal(
      `Reserve ${esc(v.make)} ${esc(v.model)}`,
      `
      <div class="booking-veh-row" style="margin-bottom:14px;padding:10px 12px;background:var(--surface-subtle);border:1px solid var(--border);border-radius:12px;">
        ${vehicleThumbHtml(v, 'vehicle-thumb-lg')}
        <div>
          <strong>${esc(v.make)} ${esc(v.model)}</strong>
          <div class="xs muted">${v.year} · ${esc(v.category)} · ${esc(v.transmission)} · ${esc(v.fuelType)} · ${v.seats} seats</div>
          <div class="small tabular" style="font-weight:700;color:var(--primary);margin-top:2px;">$${v.dailyRate}/day</div>
        </div>
      </div>
      <div class="form-grid" style="margin-bottom:14px;">
        <div class="field">
          <label>Pickup Date</label>
          <input class="input" type="date" id="bk-pickup" value="${pickupDate}" min="${TODAY}" />
        </div>
        <div class="field">
          <label>Return Date</label>
          <input class="input" type="date" id="bk-return" value="${returnDate}" min="${TODAY}" />
        </div>
        <div class="field full">
          <label>Pickup Hub</label>
          <select class="select" id="bk-location">
            <option value="${esc(v.location)}">${esc(v.location)} (Vehicle Home Hub)</option>
            <option value="Downtown Hub">Downtown Hub</option>
            <option value="Airport Terminal">Airport Terminal</option>
            <option value="Midtown Garage">Midtown Garage</option>
          </select>
        </div>
      </div>

      <div style="margin-bottom:14px;">
        <div class="small" style="font-weight:600;margin-bottom:8px;">Optional Protection &amp; Add-ons</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${STATE.addons.map((a) => `
            <div class="addon-item" data-addon="${a.id}">
              <div>
                <div class="small" style="font-weight:600;">${esc(a.name)}</div>
                <div class="xs muted">${esc(a.description)}</div>
              </div>
              <div class="small tabular" style="font-weight:600;">+$${a.pricePerDay}/day</div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="quote-box" id="quote-box">
        <div class="muted small">Calculating pricing breakdown…</div>
      </div>
      `,
      {
        large: true,
        footerHtml: `
          <button class="btn btn-outline" id="bk-cancel">Cancel</button>
          <button class="btn btn-primary" id="bk-confirm" disabled>Confirm Reservation &amp; Proceed to Payment</button>
        `,
        onMount: () => {
          document.getElementById('bk-cancel').onclick = closeModal;
          const confirmBtn = document.getElementById('bk-confirm');
          const quoteBox = document.getElementById('quote-box');

          async function refreshQuote() {
            pickupDate = document.getElementById('bk-pickup').value;
            returnDate = document.getElementById('bk-return').value;
            confirmBtn.disabled = true;
            try {
              const res = await Api.quoteBooking({
                vehicleId: v.id,
                pickupDate,
                returnDate,
                addons: [...selectedAddons],
              });
              const q = res.quote;
              quoteBox.innerHTML = `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <strong class="small">Price Breakdown (${q.days} day${q.days > 1 ? 's' : ''})</strong>
                  <span class="badge ${res.available ? 'badge-success' : 'badge-danger'}">${res.available ? 'Dates Available' : 'Dates Unavailable'}</span>
                </div>
                <div class="quote-line tabular"><span>Base Rental ($${q.dailyRate} × ${q.days} days)</span><span>${fmtMoney(q.baseRental)}</span></div>
                ${q.discountAmount > 0 ? `<div class="quote-line tabular" style="color:var(--success);"><span>${esc(q.discountLabel)}</span><span>−${fmtMoney(q.discountAmount)}</span></div>` : ''}
                ${q.addons.map((a) => `<div class="quote-line tabular"><span>${esc(a.name)} ($${a.pricePerDay} × ${a.days}d)</span><span>${fmtMoney(a.lineTotal)}</span></div>`).join('')}
                <div class="quote-line tabular"><span>Tax (${Math.round(q.taxRate * 100)}%)</span><span>${fmtMoney(q.tax)}</span></div>
                <div class="quote-line tabular"><span>Refundable Security Deposit</span><span>${fmtMoney(q.deposit)}</span></div>
                <div class="quote-line total tabular"><span>Total Due Now</span><span>${fmtMoney(q.grandTotal)}</span></div>
                <div class="xs muted" style="margin-top:6px;">Includes ${q.includedMiles} free miles. Deposit is refunded after clean return.</div>
              `;
              confirmBtn.disabled = !res.available;
            } catch (err) {
              quoteBox.innerHTML = `<div class="small" style="color:var(--danger);">${esc(err.message)}</div>`;
            }
          }

          document.getElementById('bk-pickup').onchange = refreshQuote;
          document.getElementById('bk-return').onchange = refreshQuote;
          document.querySelectorAll('[data-addon]').forEach((el) => {
            el.onclick = () => {
              const id = el.dataset.addon;
              if (selectedAddons.has(id)) {
                selectedAddons.delete(id);
                el.classList.remove('selected');
              } else {
                selectedAddons.add(id);
                el.classList.add('selected');
              }
              refreshQuote();
            };
          });

          confirmBtn.onclick = async () => {
            confirmBtn.disabled = true;
            try {
              const res = await Api.createBooking({
                vehicleId: v.id,
                pickupDate,
                returnDate,
                pickupLocation: document.getElementById('bk-location').value,
                addons: [...selectedAddons],
              });
              if (STATE.caseStudy.active) {
                STATE.caseStudy.step = 2;
                STATE.caseStudy.bookingId = res.booking.id;
                renderCaseStudyStrip();
              }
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

  /* ===================== PAYMENT MODAL ===================== */
  function openPaymentModal(booking) {
    let method = 'card';
    openModal(
      `Complete Payment — ${esc(booking.id)}`,
      `
      <div class="quote-box" style="margin-bottom:16px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
          <div class="booking-veh-row">
            ${vehicleThumbHtml(booking, 'vehicle-thumb')}
            <div>
              <strong>${esc(booking.vehicleName)}</strong>
              <div class="xs muted">${fmtDate(booking.pickupDate)} → ${fmtDate(booking.returnDate)} (${booking.pricing.days} days)</div>
            </div>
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

      <form id="pay-form">
        <div id="method-fields"></div>
        <p class="xs muted" style="margin:12px 0 0;">Simulated gateway: no real card is charged. Instant invoice and Email/SMS/In-App confirmation dispatched.</p>
      </form>
      `,
      {
        footerHtml: `
          <button class="btn btn-outline" id="pay-later">Pay Later</button>
          <button class="btn btn-success" id="pay-now">${Icons.creditCard} Pay ${fmtMoney(booking.pricing.grandTotal)}</button>
        `,
        onMount: () => {
          const fields = document.getElementById('method-fields');
          function renderMethodFields() {
            if (method === 'card') {
              fields.innerHTML = `
                <div class="form-grid">
                  <div class="field full"><label>Card Number (Demo)</label><input class="input tabular" id="p-card" value="4532 8910 2214 4242" /></div>
                  <div class="field"><label>Expiry</label><input class="input tabular" value="09/29" /></div>
                  <div class="field"><label>CVV</label><input class="input tabular" value="123" /></div>
                </div>`;
            } else if (method === 'upi') {
              fields.innerHTML = `<div class="field"><label>UPI ID</label><input class="input" id="p-upi" value="alex@okaxis" placeholder="name@bank" /></div>`;
            } else if (method === 'net_banking') {
              fields.innerHTML = `<div class="field"><label>Select Bank</label><select class="select" id="p-bank"><option>Chase Bank</option><option>Bank of America</option><option>HDFC Bank</option><option>CitiBank</option></select></div>`;
            } else {
              fields.innerHTML = `<div class="field"><label>Wallet Provider</label><select class="select" id="p-wallet"><option>Apple Pay</option><option>Google Pay</option><option>PayPal</option></select></div>`;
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

          document.getElementById('pay-later').onclick = () => {
            closeModal();
            navigate('bookings');
          };

          document.getElementById('pay-now').onclick = async () => {
            const btn = document.getElementById('pay-now');
            btn.disabled = true;
            btn.textContent = 'Processing…';
            try {
              const payload = { bookingId: booking.id, method };
              if (method === 'card') payload.cardNumber = document.getElementById('p-card')?.value || '';
              if (method === 'upi') payload.upiId = document.getElementById('p-upi')?.value || '';
              if (method === 'net_banking') payload.bankName = document.getElementById('p-bank')?.value || '';
              if (method === 'wallet') payload.walletName = document.getElementById('p-wallet')?.value || '';

              const res = await Api.createPayment(payload);
              await refreshUnread();
              if (STATE.caseStudy.active) {
                STATE.caseStudy.step = 3;
                renderCaseStudyStrip();
              }
              closeModal();
              toast(`Payment confirmed! Invoice ${res.payment.invoiceNumber} & notification sent.`, 'success');
              showInvoiceModal(res.payment.id);
              if (STATE.view === 'bookings' || STATE.view === 'notifications' || STATE.view === 'admin') {
                renderView();
              }
            } catch (err) {
              toast(err.message, 'error');
              btn.disabled = false;
              btn.innerHTML = `${Icons.creditCard} Pay ${fmtMoney(booking.pricing.grandTotal)}`;
            }
          };
        },
      }
    );
  }

  /* ===================== INVOICE MODAL ===================== */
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
              <div class="xs muted">${esc(inv.company.name)}</div>
              <div class="xs muted">${esc(inv.company.address)}</div>
              <div class="xs muted">${esc(inv.company.email)} · ${esc(inv.company.taxId)}</div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:1.1rem;font-weight:700;" class="tabular">${esc(inv.invoiceNumber)}</div>
              <div class="xs muted tabular">TXN: ${esc(inv.transactionId)}</div>
              <div class="xs muted">Issued: ${fmtDateTime(inv.issuedAt)}</div>
              <div style="margin-top:6px;">${statusBadge(inv.status)}</div>
            </div>
          </div>
          <div class="booking-meta" style="margin-bottom:16px;">
            <div><div class="label">Billed To</div><div class="value">${esc(inv.customer.name)}</div><div class="xs muted">${esc(inv.customer.email)}</div></div>
            <div><div class="label">Booking ID</div><div class="value tabular">${esc(inv.booking.id)}</div><div class="xs muted">${esc(inv.paymentMethod)}</div></div>
            <div><div class="label">Vehicle</div><div class="value">${esc(inv.booking.vehicleName)}</div><div class="xs muted">${fmtDate(inv.booking.pickupDate)} → ${fmtDate(inv.booking.returnDate)}</div></div>
          </div>
          <table style="margin-bottom:14px;">
            <thead><tr><th>Description</th><th style="text-align:right;">Amount</th></tr></thead>
            <tbody>
              <tr><td>Vehicle Rental (${b.days || 1} day(s) × $${b.dailyRate || 0}/day)</td><td style="text-align:right;" class="tabular">${fmtMoney(b.baseRental)}</td></tr>
              ${b.discountAmount > 0 ? `<tr><td style="color:var(--success);">${esc(b.discountLabel)}</td><td style="text-align:right;color:var(--success);" class="tabular">−${fmtMoney(b.discountAmount)}</td></tr>` : ''}
              ${(b.addons || []).map((a) => `<tr><td>${esc(a.name)} ($${a.pricePerDay} × ${a.days}d)</td><td style="text-align:right;" class="tabular">${fmtMoney(a.lineTotal)}</td></tr>`).join('')}
              <tr><td>Taxes (${Math.round((b.taxRate || 0.1) * 100)}%)</td><td style="text-align:right;" class="tabular">${fmtMoney(b.tax)}</td></tr>
              <tr><td>Refundable Security Deposit</td><td style="text-align:right;" class="tabular">${fmtMoney(b.deposit)}</td></tr>
              <tr style="background:var(--surface-subtle);"><td><strong>Total ${inv.status === 'refunded' ? 'Refunded' : 'Paid'}</strong></td><td style="text-align:right;" class="tabular"><strong>${fmtMoney(inv.amountPaid)}</strong></td></tr>
            </tbody>
          </table>
          <div class="xs muted">Thank you for choosing DriveFlow! Security deposit is automatically refunded upon timely vehicle return with no damages.</div>
        </div>
        `,
        {
          large: true,
          footerHtml: `
            <button class="btn btn-outline" id="inv-notif">${Icons.bell} View Confirmation Notification</button>
            <button class="btn btn-outline" id="inv-print">${Icons.printer} Print / Save PDF</button>
            <button class="btn btn-primary" id="inv-done">Done</button>
          `,
          onMount: () => {
            document.getElementById('inv-print').onclick = () => window.print();
            document.getElementById('inv-done').onclick = closeModal;
            document.getElementById('inv-notif').onclick = () => {
              closeModal();
              navigate('notifications');
            };
          },
        }
      );
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ===================== 2. MY BOOKINGS & HISTORY ===================== */
  function lifecycleStepper(status) {
    if (status === 'cancelled') {
      return `<div class="badge badge-danger" style="margin-bottom:12px;">Booking Cancelled</div>`;
    }
    const order = ['pending_payment', 'confirmed', 'picked_up', 'completed'];
    const labels = ['Reserved', 'Paid & Confirmed', 'Picked Up', 'Returned'];
    const idx = order.indexOf(status);
    return `
      <div class="stepper">
        ${labels.map((label, i) => {
          const cls = i < idx ? 'done' : (i === idx ? 'current' : '');
          return `<div class="step-item ${cls}"><span class="step-dot"></span><span>${label}</span></div>`;
        }).join('')}
      </div>
    `;
  }

  async function renderBookings(main) {
    const res = await Api.getBookings({ status: STATE.bookingStatusTab === 'all' ? '' : STATE.bookingStatusTab });
    STATE.bookings = res.bookings || [];
    const tabs = [
      ['all', 'All'],
      ['pending_payment', 'Pending Payment'],
      ['confirmed', 'Confirmed'],
      ['picked_up', 'Active Rentals'],
      ['completed', 'Completed'],
      ['cancelled', 'Cancelled'],
    ];

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>My Bookings &amp; History</h2>
          <p>Track reservations, pay pending invoices, download receipts, and rate completed rentals.</p>
        </div>
        <button class="btn btn-primary" id="bk-new-btn">${Icons.plus} Book a Vehicle</button>
      </div>

      <div class="pill-group" style="margin-bottom:18px;">
        ${tabs.map(([k, lbl]) => `<button class="pill ${STATE.bookingStatusTab === k ? 'active' : ''}" data-btab="${k}">${lbl}</button>`).join('')}
      </div>

      ${STATE.bookings.length === 0 ? `
        <div class="empty-state">
          <h3>No bookings in this category</h3>
          <p>Explore our available vehicles to reserve your next trip.</p>
          <button class="btn btn-primary" id="bk-explore-empty">Explore Fleet</button>
        </div>
      ` : `
        <div class="booking-list">
          ${STATE.bookings.map((b) => `
            <div class="booking-card">
              <div class="booking-top">
                <div class="booking-veh-row">
                  ${vehicleThumbHtml(b, 'vehicle-thumb-lg')}
                  <div>
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <h3 style="margin:0;">${esc(b.vehicleName)}</h3>
                      ${statusBadge(b.status)}
                    </div>
                    <div class="xs muted tabular" style="margin-top:3px;">Booking ID: <strong>${esc(b.id)}</strong> · Plate: ${esc(b.plateNumber)} · Booked ${fmtDate(b.createdAt)}</div>
                  </div>
                </div>
                <div style="text-align:right;">
                  <div class="tabular" style="font-size:1.25rem;font-weight:700;">${fmtMoney(b.pricing?.grandTotal)}</div>
                  <div class="xs muted">${b.pricing?.days || 1} day(s)${b.invoiceNumber ? ` · ${esc(b.invoiceNumber)}` : ''}</div>
                </div>
              </div>

              ${lifecycleStepper(b.status)}

              <div class="booking-meta">
                <div><div class="label">Pickup Date</div><div class="value">${fmtDate(b.pickupDate)}</div></div>
                <div><div class="label">Return Date</div><div class="value">${fmtDate(b.returnDate)}</div></div>
                <div><div class="label">Pickup Hub</div><div class="value">${esc(b.pickupLocation)}</div></div>
                <div><div class="label">Included Miles</div><div class="value tabular">${b.pricing?.includedMiles || 0} mi</div></div>
              </div>

              ${b.returnDetails ? `
                <div class="small muted" style="margin-bottom:12px;">
                  Returned ${fmtDateTime(b.returnDetails.timestamp)} · Driven: <strong class="tabular">${b.returnDetails.milesDriven} mi</strong>
                  ${b.returnDetails.extraCharges > 0 ? ` · Extra Charges: <strong style="color:var(--danger);">${fmtMoney(b.returnDetails.extraCharges)}</strong>` : ' · No extra charges'}
                </div>
              ` : ''}

              ${b.feedback ? `
                <div style="padding:10px 12px;border-radius:10px;background:var(--warning-soft);margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
                  <div class="small"><strong>Your Review:</strong> ${esc(b.feedback.comment || 'Great experience!')}</div>
                  <span class="rating-pill tabular" style="background:#fff;">${Icons.star} ${b.feedback.rating}.0</span>
                </div>
              ` : ''}

              <div class="booking-actions">
                <div class="xs muted">${b.pricing?.discountAmount > 0 ? `Saved ${fmtMoney(b.pricing.discountAmount)} with ${esc(b.pricing.discountLabel)}` : ''}</div>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                  ${b.status === 'pending_payment' ? `<button class="btn btn-success btn-sm" data-pay="${b.id}">${Icons.creditCard} Pay Now</button>` : ''}
                  ${b.paymentId ? `<button class="btn btn-outline btn-sm" data-invoice="${b.paymentId}">${Icons.receipt} View Invoice</button>` : ''}
                  ${b.status === 'completed' && !b.feedback ? `<button class="btn btn-primary btn-sm" data-review="${b.id}">${Icons.star} Leave Feedback</button>` : ''}
                  ${['pending_payment', 'confirmed'].includes(b.status) ? `<button class="btn btn-outline btn-sm" style="color:var(--danger);" data-cancel="${b.id}">Cancel</button>` : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}
    `;

    document.getElementById('bk-new-btn').onclick = () => navigate('explore');
    const emptyBtn = document.getElementById('bk-explore-empty');
    if (emptyBtn) emptyBtn.onclick = () => navigate('explore');
    document.querySelectorAll('[data-btab]').forEach((btn) => {
      btn.onclick = () => { STATE.bookingStatusTab = btn.dataset.btab; renderView(); };
    });
    document.querySelectorAll('[data-pay]').forEach((btn) => {
      btn.onclick = () => {
        const bk = STATE.bookings.find((x) => x.id === btn.dataset.pay);
        if (bk) openPaymentModal(bk);
      };
    });
    document.querySelectorAll('[data-invoice]').forEach((btn) => {
      btn.onclick = () => showInvoiceModal(btn.dataset.invoice);
    });
    document.querySelectorAll('[data-review]').forEach((btn) => {
      btn.onclick = () => openFeedbackModal(btn.dataset.review);
    });
    document.querySelectorAll('[data-cancel]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm(`Cancel booking ${btn.dataset.cancel}?`)) return;
        try {
          await Api.cancelBooking(btn.dataset.cancel, 'Cancelled by customer');
          await refreshUnread();
          toast('Booking cancelled.', 'info');
          renderView();
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });
  }

  function openFeedbackModal(bookingId) {
    let rating = 5;
    openModal(
      `Rate Your Experience (${esc(bookingId)})`,
      `
      <div class="field" style="margin-bottom:14px;">
        <label>Your Rating</label>
        <div class="star-picker" id="star-picker">
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="star-btn active" data-star="${n}">★</button>`).join('')}
        </div>
      </div>
      <div class="field">
        <label>Review Comment</label>
        <textarea class="textarea" id="fb-comment" placeholder="Share how the pickup, driving experience, and return went…"></textarea>
      </div>
      `,
      {
        footerHtml: `<button class="btn btn-outline" id="fb-cancel">Cancel</button><button class="btn btn-primary" id="fb-submit">Submit Feedback</button>`,
        onMount: () => {
          document.getElementById('fb-cancel').onclick = closeModal;
          document.querySelectorAll('[data-star]').forEach((btn) => {
            btn.onclick = () => {
              rating = Number(btn.dataset.star);
              document.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('active', Number(b.dataset.star) <= rating));
            };
          });
          document.getElementById('fb-submit').onclick = async () => {
            try {
              await Api.submitFeedback(bookingId, { rating, comment: document.getElementById('fb-comment').value });
              toast('Thank you for your feedback! Vehicle rating updated.', 'success');
              closeModal();
              renderView();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        },
      }
    );
  }

  /* ===================== 3. NOTIFICATIONS ===================== */
  async function renderNotifications(main) {
    const res = await Api.getNotifications({ unreadOnly: STATE.notifUnreadOnly ? 'true' : '' });
    STATE.notifications = res.notifications || [];

    const iconClass = (t) => {
      if (t === 'payment_confirmed' || t === 'vehicle_return') return 'success';
      if (t === 'booking_reserved') return 'warning';
      if (t === 'booking_cancelled' || t === 'payment_refunded') return 'danger';
      return '';
    };

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Notifications Center</h2>
          <p>Real-time alerts from NotificationService delivered across In-App, Email, and SMS channels.</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <label class="checkbox-inline">
            <input type="checkbox" id="nf-unread" ${STATE.notifUnreadOnly ? 'checked' : ''} /> Unread only
          </label>
          <button class="btn btn-outline btn-sm" id="nf-read-all">Mark all read</button>
        </div>
      </div>

      <div class="card">
        ${STATE.notifications.length === 0 ? `
          <div class="card-body empty-state" style="border:0;">
            <h3>You're all caught up</h3>
            <p>No notifications to display right now.</p>
          </div>
        ` : STATE.notifications.map((n) => `
          <div class="notif-item ${n.read ? '' : 'unread'}">
            <div class="notif-icon ${iconClass(n.type)}">${Icons.bell}</div>
            <div style="flex:1;min-width:0;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
                <strong>${esc(n.title)}</strong>
                <span class="xs muted tabular">${fmtDateTime(n.createdAt)}</span>
              </div>
              <p class="small" style="margin:4px 0 8px;color:var(--text-secondary);">${esc(n.message)}</p>
              <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <div style="display:flex;gap:6px;flex-wrap:wrap;">
                  ${(n.channels || ['in_app']).map((ch) => `<span class="badge badge-neutral">${esc(ch.replace('_', '-').toUpperCase())}</span>`).join('')}
                  ${STATE.user.role === 'admin' && n.recipientEmail ? `<span class="xs muted">To: ${esc(n.recipientEmail)}</span>` : ''}
                </div>
                ${n.read ? '<span class="xs muted">Read</span>' : `<button class="btn btn-ghost btn-sm" data-read="${n.id}">Mark read</button>`}
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;

    document.getElementById('nf-unread').onchange = (e) => { STATE.notifUnreadOnly = e.target.checked; renderView(); };
    document.getElementById('nf-read-all').onclick = async () => {
      await Api.markAllRead();
      await refreshUnread();
      toast('All notifications marked as read.', 'success');
      renderView();
    };
    document.querySelectorAll('[data-read]').forEach((btn) => {
      btn.onclick = async () => {
        await Api.markRead(btn.dataset.read);
        await refreshUnread();
        renderView();
      };
    });
  }

  /* ===================== 4. PROFILE ===================== */
  async function renderProfile(main) {
    const { user, stats } = await Api.getUserSummary(STATE.user.id);
    STATE.user = user;

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>My Profile</h2>
          <p>Manage your contact information and driver verification details stored in UserService.</p>
        </div>
      </div>

      <div class="profile-grid">
        <div class="card">
          <div class="card-body" style="text-align:center;">
            <div class="avatar ${user.role === 'admin' ? 'admin' : ''}" style="width:68px;height:68px;font-size:1.5rem;margin:0 auto 12px;">
              ${esc((user.fullName || 'U').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase())}
            </div>
            <h3 style="margin:0;">${esc(user.fullName)}</h3>
            <p class="small muted" style="margin:2px 0 10px;">${esc(user.email)}</p>
            <span class="role-tag ${user.role === 'admin' ? 'admin' : ''}">${esc(user.role)}</span>
            <hr style="border:0;border-top:1px solid var(--border);margin:18px 0;" />
            <div class="form-grid" style="text-align:left;">
              <div><div class="xs muted">Total Bookings</div><div class="tabular" style="font-size:1.25rem;font-weight:700;">${stats.totalBookings ?? stats.total ?? 0}</div></div>
              <div><div class="xs muted">Completed</div><div class="tabular" style="font-size:1.25rem;font-weight:700;">${stats.completedBookings ?? stats.completed ?? 0}</div></div>
              <div class="full"><div class="xs muted">Lifetime Spend</div><div class="tabular" style="font-size:1.25rem;font-weight:700;color:var(--primary);">${fmtMoney(stats.totalSpent || 0)}</div></div>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Account Details</h3></div>
          <div class="card-body">
            <form id="profile-form" class="form-grid">
              <div class="field full"><label>Full Name</label><input class="input" name="fullName" value="${esc(user.fullName)}" required /></div>
              <div class="field"><label>Email Address</label><input class="input" value="${esc(user.email)}" disabled /></div>
              <div class="field"><label>Phone Number</label><input class="input" name="phone" value="${esc(user.phone || '')}" /></div>
              <div class="field full"><label>Driver's License Number</label><input class="input" name="driverLicense" value="${esc(user.driverLicense || '')}" /></div>
              <div class="field full"><label>Address</label><input class="input" name="address" value="${esc(user.address || '')}" /></div>
              <div class="full"><button class="btn btn-primary" type="submit">Save Profile Changes</button></div>
            </form>
          </div>
        </div>
      </div>
    `;

    document.getElementById('profile-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = Object.fromEntries(new FormData(e.target).entries());
      try {
        const res = await Api.updateUser(user.id, fd);
        STATE.user = res.user;
        renderHeader();
        toast('Profile updated successfully.', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  /* ===================== 5. ADMIN PORTAL ===================== */
  async function renderAdmin(main) {
    const tabs = [
      ['overview', 'Overview'],
      ['vehicles', 'Fleet Management'],
      ['bookings', 'Bookings & Pickup/Return'],
      ['payments', 'Payments & Invoices'],
      ['customers', 'Customers'],
      ['architecture', 'Microservices Health'],
    ];

    main.innerHTML = `
      <div class="page-header">
        <div>
          <h2>Administrator Console</h2>
          <p>Manage fleet inventory, bookings, pickup/return inspections, payments, customers, and live microservices.</p>
        </div>
      </div>
      <div class="admin-tabs">
        ${tabs.map(([k, lbl]) => `<button class="admin-tab ${STATE.adminTab === k ? 'active' : ''}" data-atab="${k}">${lbl}</button>`).join('')}
      </div>
      <div id="admin-content"><div class="loading-state"><div class="spinner"></div></div></div>
    `;

    document.querySelectorAll('[data-atab]').forEach((btn) => {
      btn.onclick = () => { STATE.adminTab = btn.dataset.atab; renderAdmin(main); };
    });

    const box = document.getElementById('admin-content');
    if (STATE.adminTab === 'overview') await renderAdminOverview(box);
    else if (STATE.adminTab === 'vehicles') await renderAdminVehicles(box);
    else if (STATE.adminTab === 'bookings') await renderAdminBookings(box);
    else if (STATE.adminTab === 'payments') await renderAdminPayments(box);
    else if (STATE.adminTab === 'customers') await renderAdminCustomers(box);
    else if (STATE.adminTab === 'architecture') await renderAdminArchitecture(box);
  }

  async function renderAdminOverview(box) {
    const [vRes, bRes, pRes, sRes, uRes] = await Promise.all([
      Api.getVehicles(),
      Api.getBookings(),
      Api.getPayments(),
      Api.getBookingStats(),
      Api.getUsers({ role: 'customer' }),
    ]);
    const vehicles = vRes.vehicles || [];
    const bookings = bRes.bookings || [];
    const payments = pRes.payments || [];
    const revenue = payments.filter((p) => p.status === 'paid').reduce((a, p) => a + Number(p.amount || 0), 0);
    const catEntries = Object.entries(sRes.byCategory || {});
    const maxCat = Math.max(1, ...catEntries.map(([, c]) => c));

    box.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-label">Total Revenue</div><div class="stat-value tabular" style="color:var(--success);">${fmtMoney(revenue)}</div><div class="stat-sub">${payments.filter((p) => p.status === 'paid').length} paid invoices</div></div>
        <div class="stat-card"><div class="stat-label">Fleet Vehicles</div><div class="stat-value tabular">${vehicles.length}</div><div class="stat-sub">${vehicles.filter((v) => v.status === 'available').length} available · ${vehicles.filter((v) => v.status === 'maintenance').length} maintenance</div></div>
        <div class="stat-card"><div class="stat-label">Active Rentals</div><div class="stat-value tabular" style="color:var(--info);">${sRes.activeRentals}</div><div class="stat-sub">${sRes.upcomingConfirmed} upcoming confirmed</div></div>
        <div class="stat-card"><div class="stat-label">Registered Customers</div><div class="stat-value tabular">${(uRes.users || []).length}</div><div class="stat-sub">Avg rating: ${sRes.avgRating || '—'} ★</div></div>
      </div>

      <div class="two-col">
        <div class="card">
          <div class="card-header"><h3>Bookings by Vehicle Category</h3></div>
          <div class="card-body">
            ${catEntries.length === 0 ? '<p class="muted small">No bookings yet.</p>' : `
              <div class="bar-list">
                ${catEntries.map(([cat, count]) => `
                  <div class="bar-row">
                    <span>${esc(cat)}</span>
                    <div class="bar-track"><div class="bar-fill" style="width:${Math.round((count / maxCat) * 100)}%"></div></div>
                    <strong class="tabular" style="text-align:right;">${count}</strong>
                  </div>
                `).join('')}
              </div>
            `}
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Recent Activity</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Booking</th><th>Customer</th><th>Vehicle</th><th>Status</th></tr></thead>
              <tbody>
                ${bookings.slice(0, 6).map((b) => `
                  <tr>
                    <td class="tabular"><strong>${esc(b.id)}</strong></td>
                    <td>${esc(b.customerName)}</td>
                    <td><div class="table-veh-cell">${vehicleThumbHtml(b, 'vehicle-thumb')}<span>${esc(b.vehicleName)}</span></div></td>
                    <td>${statusBadge(b.status)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  }

  async function renderAdminVehicles(box) {
    const res = await Api.getVehicles();
    const vehicles = res.vehicles || [];
    box.innerHTML = `
      <div class="card">
        <div class="card-header">
          <h3>Fleet Inventory (${vehicles.length} vehicles)</h3>
          <button class="btn btn-primary btn-sm" id="adm-add-veh">${Icons.plus} Add Vehicle</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Vehicle</th><th>Category</th><th>Plate</th><th>Rate</th><th>Odometer</th><th>Rating</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${vehicles.map((v) => `
                <tr>
                  <td>
                    <div class="table-veh-cell">
                      ${vehicleThumbHtml(v, 'vehicle-thumb')}
                      <div><strong>${esc(v.make)} ${esc(v.model)}</strong><div class="xs muted">${v.year} · ${esc(v.location)}</div></div>
                    </div>
                  </td>
                  <td>${esc(v.category)}</td>
                  <td class="tabular">${esc(v.plateNumber)}</td>
                  <td class="tabular"><strong>$${v.dailyRate}</strong>/d</td>
                  <td class="tabular">${Number(v.mileage).toLocaleString()} mi</td>
                  <td class="tabular">★ ${Number(v.rating).toFixed(1)}</td>
                  <td>${statusBadge(v.status)}</td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" data-vedit="${v.id}">Edit</button>
                    <button class="btn btn-outline btn-sm" style="color:var(--danger);" data-vdel="${v.id}">Delete</button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.getElementById('adm-add-veh').onclick = () => openVehicleFormModal(null, () => renderAdminVehicles(box));
    document.querySelectorAll('[data-vedit]').forEach((btn) => {
      btn.onclick = () => {
        const v = vehicles.find((x) => x.id === btn.dataset.vedit);
        openVehicleFormModal(v, () => renderAdminVehicles(box));
      };
    });
    document.querySelectorAll('[data-vdel]').forEach((btn) => {
      btn.onclick = async () => {
        if (!confirm('Delete this vehicle from the fleet?')) return;
        try {
          await Api.deleteVehicle(btn.dataset.vdel);
          toast('Vehicle deleted.', 'success');
          renderAdminVehicles(box);
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });
  }

  function openVehicleFormModal(vehicle, onSaved) {
    const isEdit = Boolean(vehicle);
    const v = vehicle || {
      make: '', model: '', year: 2025, category: 'Sedan', plateNumber: '',
      transmission: 'Automatic', fuelType: 'Petrol', seats: 5, dailyRate: 75, deposit: 200,
      location: 'Downtown Hub', mileage: 0, status: 'available', color: '#2563EB', imageUrl: '',
      features: [], description: '',
    };
    openModal(
      isEdit ? `Edit ${esc(v.make)} ${esc(v.model)}` : 'Add New Fleet Vehicle',
      `
      <form id="veh-form" class="form-grid">
        <div class="field"><label>Make</label><input class="input" name="make" value="${esc(v.make)}" required /></div>
        <div class="field"><label>Model</label><input class="input" name="model" value="${esc(v.model)}" required /></div>
        <div class="field"><label>Category</label>
          <select class="select" name="category">
            ${['Sedan', 'SUV', 'Electric', 'Luxury', 'Compact', 'Van'].map((c) => `<option ${v.category === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="field"><label>Year</label><input class="input tabular" type="number" name="year" value="${v.year}" required /></div>
        <div class="field"><label>Plate Number</label><input class="input" name="plateNumber" value="${esc(v.plateNumber)}" required /></div>
        <div class="field"><label>Location Hub</label><input class="input" name="location" value="${esc(v.location)}" required /></div>
        <div class="field"><label>Transmission</label>
          <select class="select" name="transmission"><option ${v.transmission === 'Automatic' ? 'selected' : ''}>Automatic</option><option ${v.transmission === 'Manual' ? 'selected' : ''}>Manual</option></select>
        </div>
        <div class="field"><label>Fuel Type</label>
          <select class="select" name="fuelType">${['Petrol', 'Hybrid', 'Electric', 'Diesel'].map((ft) => `<option ${v.fuelType === ft ? 'selected' : ''}>${ft}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Seats</label><input class="input tabular" type="number" name="seats" value="${v.seats}" min="2" max="15" required /></div>
        <div class="field"><label>Daily Rate ($)</label><input class="input tabular" type="number" step="0.01" name="dailyRate" value="${v.dailyRate}" required /></div>
        <div class="field"><label>Security Deposit ($)</label><input class="input tabular" type="number" name="deposit" value="${v.deposit}" required /></div>
        <div class="field"><label>Mileage (mi)</label><input class="input tabular" type="number" name="mileage" value="${v.mileage}" required /></div>
        <div class="field"><label>Status</label>
          <select class="select" name="status">${['available', 'maintenance', 'retired'].map((s) => `<option value="${s}" ${v.status === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
        </div>
        <div class="field"><label>Illustration Color</label><input class="input" type="color" name="color" value="${esc(v.color || '#2563EB')}" style="height:40px;padding:3px;" /></div>
        <div class="field full"><label>Photo URL (optional)</label><input class="input" name="imageUrl" value="${esc(v.imageUrl || '')}" placeholder="/images/veh-101.jpg or https://..." /></div>
        <div class="field full"><label>Features (comma separated)</label><input class="input" name="features" value="${esc((v.features || []).join(', '))}" placeholder="Apple CarPlay, AWD, Backup Camera" /></div>
        <div class="field full"><label>Description</label><textarea class="textarea" name="description">${esc(v.description || '')}</textarea></div>
      </form>
      `,
      {
        large: true,
        footerHtml: `<button class="btn btn-outline" id="vf-cancel">Cancel</button><button class="btn btn-primary" id="vf-save">${isEdit ? 'Save Changes' : 'Add Vehicle'}</button>`,
        onMount: () => {
          document.getElementById('vf-cancel').onclick = closeModal;
          document.getElementById('vf-save').onclick = async () => {
            const fd = Object.fromEntries(new FormData(document.getElementById('veh-form')).entries());
            try {
              if (isEdit) await Api.updateVehicle(v.id, fd);
              else await Api.createVehicle(fd);
              toast(isEdit ? 'Vehicle updated.' : 'Vehicle added to fleet.', 'success');
              closeModal();
              onSaved();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        },
      }
    );
  }

  async function renderAdminBookings(box) {
    const res = await Api.getBookings();
    const bookings = res.bookings || [];
    box.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>All Bookings &amp; Pickup / Return Desk (${bookings.length})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Booking</th><th>Customer</th><th>Vehicle</th><th>Dates</th><th>Total</th><th>Status</th><th>Operations</th></tr></thead>
            <tbody>
              ${bookings.map((b) => `
                <tr>
                  <td class="tabular"><strong>${esc(b.id)}</strong><div class="xs muted">${esc(b.invoiceNumber || 'Unpaid')}</div></td>
                  <td>${esc(b.customerName)}<div class="xs muted">${esc(b.customerEmail)}</div></td>
                  <td>
                    <div class="table-veh-cell">
                      ${vehicleThumbHtml(b, 'vehicle-thumb')}
                      <div>${esc(b.vehicleName)}<div class="xs muted">${esc(b.plateNumber)}</div></div>
                    </div>
                  </td>
                  <td class="small tabular">${fmtDate(b.pickupDate)}<br/>→ ${fmtDate(b.returnDate)}</td>
                  <td class="tabular"><strong>${fmtMoney(b.pricing?.grandTotal)}</strong></td>
                  <td>${statusBadge(b.status)}</td>
                  <td style="white-space:nowrap;">
                    ${b.status === 'confirmed' ? `<button class="btn btn-primary btn-sm" data-pickup="${b.id}">Record Pickup</button>` : ''}
                    ${b.status === 'picked_up' ? `<button class="btn btn-success btn-sm" data-return="${b.id}">Record Return</button>` : ''}
                    ${b.paymentId ? `<button class="btn btn-outline btn-sm" data-inv="${b.paymentId}">Invoice</button>` : ''}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    document.querySelectorAll('[data-pickup]').forEach((btn) => {
      btn.onclick = () => openPickupModal(bookings.find((x) => x.id === btn.dataset.pickup), () => renderAdminBookings(box));
    });
    document.querySelectorAll('[data-return]').forEach((btn) => {
      btn.onclick = () => openReturnModal(bookings.find((x) => x.id === btn.dataset.return), () => renderAdminBookings(box));
    });
    document.querySelectorAll('[data-inv]').forEach((btn) => {
      btn.onclick = () => showInvoiceModal(btn.dataset.inv);
    });
  }

  function openPickupModal(b, onDone) {
    openModal(
      `Record Vehicle Pickup — ${esc(b.id)}`,
      `
      <p class="small muted" style="margin-top:0;">Check out <strong>${esc(b.vehicleName)}</strong> (${esc(b.plateNumber)}) to <strong>${esc(b.customerName)}</strong>.</p>
      <form id="pu-form" class="form-grid">
        <div class="field"><label>Starting Odometer (mi)</label><input class="input tabular" type="number" name="odometer" value="12500" required /></div>
        <div class="field"><label>Fuel / Charge Level</label><select class="select" name="fuelLevel"><option>100%</option><option>90%</option><option>75%</option><option>50%</option></select></div>
        <div class="field full"><label>Inspection Notes</label><textarea class="textarea" name="notes" placeholder="Exterior condition, key handoff notes…">Vehicle clean, no visible damage. Keys handed over.</textarea></div>
      </form>
      `,
      {
        footerHtml: `<button class="btn btn-outline" id="pu-cancel">Cancel</button><button class="btn btn-primary" id="pu-save">Confirm Pickup</button>`,
        onMount: () => {
          document.getElementById('pu-cancel').onclick = closeModal;
          document.getElementById('pu-save').onclick = async () => {
            const fd = Object.fromEntries(new FormData(document.getElementById('pu-form')).entries());
            try {
              await Api.pickupBooking(b.id, fd);
              toast(`Pickup recorded for ${b.id}. Customer notified!`, 'success');
              closeModal();
              onDone();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        },
      }
    );
  }

  function openReturnModal(b, onDone) {
    const startOdo = b.pickupDetails?.odometer || 0;
    openModal(
      `Record Vehicle Return — ${esc(b.id)}`,
      `
      <p class="small muted" style="margin-top:0;">Check in <strong>${esc(b.vehicleName)}</strong> from <strong>${esc(b.customerName)}</strong>. Pickup odometer: <strong class="tabular">${startOdo} mi</strong> (Included: ${b.pricing?.includedMiles || 0} mi).</p>
      <form id="rt-form" class="form-grid">
        <div class="field"><label>Return Odometer (mi)</label><input class="input tabular" type="number" name="odometer" value="${startOdo + 180}" min="${startOdo}" required /></div>
        <div class="field"><label>Fuel / Charge Level</label><select class="select" name="fuelLevel"><option>100%</option><option>90%</option><option>75%</option><option>50%</option><option>25%</option></select></div>
        <div class="field"><label>Late Days (1.5× daily rate)</label><input class="input tabular" type="number" name="lateDays" value="0" min="0" /></div>
        <div class="field"><label>Damage Fee ($)</label><input class="input tabular" type="number" name="damageFee" value="0" min="0" step="0.01" /></div>
        <div class="field full"><label>Return Inspection Notes</label><textarea class="textarea" name="notes">Returned on time in good condition.</textarea></div>
      </form>
      `,
      {
        footerHtml: `<button class="btn btn-outline" id="rt-cancel">Cancel</button><button class="btn btn-success" id="rt-save">Complete Return</button>`,
        onMount: () => {
          document.getElementById('rt-cancel').onclick = closeModal;
          document.getElementById('rt-save').onclick = async () => {
            const fd = Object.fromEntries(new FormData(document.getElementById('rt-form')).entries());
            try {
              const res = await Api.returnBooking(b.id, fd);
              const extra = res.booking.returnDetails?.extraCharges || 0;
              toast(`Return complete! ${extra > 0 ? `Extra charges: ${fmtMoney(extra)}` : 'No extra charges.'}`, 'success');
              closeModal();
              onDone();
            } catch (err) {
              toast(err.message, 'error');
            }
          };
        },
      }
    );
  }

  async function renderAdminPayments(box) {
    const res = await Api.getPayments();
    const payments = res.payments || [];
    box.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Payments &amp; Invoices Ledger (${payments.length})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Invoice</th><th>Transaction</th><th>Customer</th><th>Booking</th><th>Method</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${payments.map((p) => `
                <tr>
                  <td class="tabular"><strong>${esc(p.invoiceNumber)}</strong></td>
                  <td class="tabular xs muted">${esc(p.transactionId)}</td>
                  <td>${esc(p.customerName)}</td>
                  <td class="tabular">${esc(p.bookingId)}</td>
                  <td class="small">${esc(p.methodDetail)}</td>
                  <td class="tabular"><strong>${fmtMoney(p.amount)}</strong></td>
                  <td>${statusBadge(p.status)}</td>
                  <td style="white-space:nowrap;">
                    <button class="btn btn-outline btn-sm" data-inv="${p.id}">Invoice</button>
                    ${p.status === 'paid' ? `<button class="btn btn-outline btn-sm" style="color:var(--danger);" data-refund="${p.id}">Refund</button>` : ''}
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
        if (!confirm('Issue a full refund for this payment?')) return;
        try {
          await Api.refundPayment(btn.dataset.refund, 'Refund processed by admin');
          toast('Refund issued and customer notified.', 'success');
          renderAdminPayments(box);
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });
  }

  async function renderAdminCustomers(box) {
    const res = await Api.getUsers();
    const users = res.users || [];
    box.innerHTML = `
      <div class="card">
        <div class="card-header"><h3>Customer &amp; User Directory (${users.length})</h3></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>License</th><th>Role</th><th>Bookings</th><th>Total Spend</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              ${users.map((u) => `
                <tr>
                  <td><strong>${esc(u.fullName)}</strong><div class="xs muted">${esc(u.phone || 'No phone')}</div></td>
                  <td>${esc(u.email)}</td>
                  <td class="tabular small">${esc(u.driverLicense || '—')}</td>
                  <td><span class="role-tag ${u.role === 'admin' ? 'admin' : ''}">${esc(u.role)}</span></td>
                  <td class="tabular">${u.totalBookings || 0}</td>
                  <td class="tabular"><strong>${fmtMoney(u.totalSpent || 0)}</strong></td>
                  <td>${statusBadge(u.status)}</td>
                  <td>
                    ${u.role !== 'admin' ? `
                      <button class="btn btn-outline btn-sm" data-ustatus="${u.id}" data-next="${u.status === 'active' ? 'suspended' : 'active'}">
                        ${u.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                    ` : '<span class="xs muted">Protected</span>'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;
    document.querySelectorAll('[data-ustatus]').forEach((btn) => {
      btn.onclick = async () => {
        try {
          await Api.updateUserStatus(btn.dataset.ustatus, btn.dataset.next);
          toast(`User marked ${btn.dataset.next}.`, 'success');
          renderAdminCustomers(box);
        } catch (err) {
          toast(err.message, 'error');
        }
      };
    });
  }

  async function renderAdminArchitecture(box) {
    await refreshHealth();
    const services = STATE.health?.services || [];
    box.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <div class="card-header">
          <h3>Microservices Topology &amp; Inter-Service Communication</h3>
          <button class="btn btn-outline btn-sm" id="arch-refresh">${Icons.refresh} Ping All Services</button>
        </div>
        <div class="card-body">
          <div class="arch-diagram">
            <svg viewBox="0 0 860 270" xmlns="http://www.w3.org/2000/svg">
              <defs>
                <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                  <path d="M0,0 L8,4 L0,8 Z" fill="#60a5fa"/>
                </marker>
              </defs>
              <!-- Gateway -->
              <rect x="20" y="95" width="160" height="78" rx="12" fill="#2563eb"/>
              <text x="100" y="128" fill="#fff" text-anchor="middle" font-size="14" font-weight="700">API Gateway</text>
              <text x="100" y="148" fill="#dbeafe" text-anchor="middle" font-size="11">Port 4000 · SPA + Proxy</text>
              <!-- Edges from Gateway -->
              <g stroke="#60a5fa" stroke-width="1.6" fill="none" marker-end="url(#arrow)" opacity="0.75">
                <path d="M180 112 L255 46"/>
                <path d="M180 124 L255 134"/>
                <path d="M180 144 L255 222"/>
                <path d="M180 134 L505 46" stroke-dasharray="4 4"/>
                <path d="M180 134 L505 134" stroke-dasharray="4 4"/>
                <path d="M180 134 L505 222" stroke-dasharray="4 4"/>
              </g>
              <!-- Left Column Services -->
              <rect x="260" y="16" width="175" height="60" rx="10" fill="#1e293b" stroke="#3b82f6" stroke-width="1.5"/>
              <text x="347" y="42" fill="#fff" text-anchor="middle" font-size="13" font-weight="700">AuthService</text>
              <text x="347" y="60" fill="#94a3b8" text-anchor="middle" font-size="11">:4001 · auth-db.json</text>

              <rect x="260" y="104" width="175" height="60" rx="10" fill="#1e293b" stroke="#10b981" stroke-width="1.5"/>
              <text x="347" y="130" fill="#fff" text-anchor="middle" font-size="13" font-weight="700">UserService</text>
              <text x="347" y="148" fill="#94a3b8" text-anchor="middle" font-size="11">:4002 · user-db.json</text>

              <rect x="260" y="192" width="175" height="60" rx="10" fill="#1e293b" stroke="#f59e0b" stroke-width="1.5"/>
              <text x="347" y="218" fill="#fff" text-anchor="middle" font-size="13" font-weight="700">VehicleService</text>
              <text x="347" y="236" fill="#94a3b8" text-anchor="middle" font-size="11">:4003 · vehicle-db.json</text>

              <!-- Right Column Services -->
              <rect x="510" y="16" width="185" height="60" rx="10" fill="#1e293b" stroke="#818cf8" stroke-width="1.5"/>
              <text x="602" y="42" fill="#fff" text-anchor="middle" font-size="13" font-weight="700">BookingService</text>
              <text x="602" y="60" fill="#94a3b8" text-anchor="middle" font-size="11">:4004 · booking-db.json</text>

              <rect x="510" y="104" width="185" height="60" rx="10" fill="#1e293b" stroke="#34d399" stroke-width="1.5"/>
              <text x="602" y="130" fill="#fff" text-anchor="middle" font-size="13" font-weight="700">PaymentService</text>
              <text x="602" y="148" fill="#94a3b8" text-anchor="middle" font-size="11">:4005 · payment-db.json</text>

              <rect x="510" y="192" width="185" height="60" rx="10" fill="#1e293b" stroke="#f472b6" stroke-width="1.5"/>
              <text x="602" y="218" fill="#fff" text-anchor="middle" font-size="13" font-weight="700">NotificationService</text>
              <text x="602" y="236" fill="#94a3b8" text-anchor="middle" font-size="11">:4006 · notification-db.json</text>

              <!-- Internal arrows -->
              <g stroke="#94a3b8" stroke-width="1.2" fill="none" marker-end="url(#arrow)">
                <path d="M347 76 L347 100"/>
                <path d="M435 215 L506 58"/>
                <path d="M602 104 L602 80"/>
                <path d="M602 164 L602 188"/>
              </g>
              <text x="720" y="128" fill="#cbd5e1" font-size="11" font-weight="600">Case Study Flow:</text>
              <text x="720" y="146" fill="#94a3b8" font-size="10">1. Vehicle → Booking</text>
              <text x="720" y="162" fill="#94a3b8" font-size="10">2. Booking → Quote</text>
              <text x="720" y="178" fill="#94a3b8" font-size="10">3. Payment → Booking</text>
              <text x="720" y="194" fill="#94a3b8" font-size="10">4. Payment → Notify</text>
            </svg>
          </div>
        </div>
      </div>

      <div class="service-grid">
        ${services.map((s) => `
          <div class="service-card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong>${esc(s.service)}</strong>
              <span class="badge ${s.online ? 'badge-success' : 'badge-danger'}">${s.online ? 'Healthy' : 'Offline'}</span>
            </div>
            <div class="xs muted tabular">${esc(s.url)} · Latency: <strong>${s.latencyMs} ms</strong></div>
            <div class="xs muted" style="margin-top:6px;">
              Uptime: ${s.uptimeSeconds ?? 0}s
              ${s.accountsCount !== undefined ? ` · Accounts: ${s.accountsCount}` : ''}
              ${s.usersCount !== undefined ? ` · Users: ${s.usersCount}` : ''}
              ${s.vehiclesCount !== undefined ? ` · Vehicles: ${s.vehiclesCount}` : ''}
              ${s.bookingsCount !== undefined ? ` · Bookings: ${s.bookingsCount}` : ''}
              ${s.paymentsCount !== undefined ? ` · Payments: ${s.paymentsCount}` : ''}
              ${s.notificationsCount !== undefined ? ` · Notifications: ${s.notificationsCount}` : ''}
            </div>
          </div>
        `).join('')}
      </div>
    `;
    document.getElementById('arch-refresh').onclick = () => renderAdminArchitecture(box);
  }

  /* ===================== BOOTSTRAP ===================== */
  async function handleSupabaseMagicLinkHash() {
    const hash = window.location.hash || '';
    if (!hash.includes('access_token=')) return false;
    const params = new URLSearchParams(hash.slice(1));
    const accessToken = params.get('access_token');
    if (!accessToken) return false;
    // Clean token from URL bar immediately
    history.replaceState(null, '', window.location.pathname + window.location.search);
    try {
      const res = await Api.supabaseSession(accessToken);
      Api.setToken(res.token);
      STATE.user = res.user;
      toast(res.isNewUser ? `Email verified! Welcome, ${res.user.fullName}.` : `Signed in via Supabase! Welcome back, ${res.user.fullName}.`, 'success');
      return true;
    } catch (err) {
      toast(err.message || 'Sign-in link expired or invalid.', 'error');
      return false;
    }
  }

  async function init() {
    renderHeader();
    const signedInFromLink = await handleSupabaseMagicLinkHash();
    if (!signedInFromLink && Api.getToken()) {
      try {
        const res = await Api.me();
        STATE.user = res.user;
      } catch {
        Api.setToken('');
        STATE.user = null;
      }
    }
    try { STATE.addons = (await Api.getAddons()).addons || []; } catch {}
    await Promise.all([refreshHealth(), refreshUnread()]);
    renderHeader();
    await renderView();
  }

  init();
})();
