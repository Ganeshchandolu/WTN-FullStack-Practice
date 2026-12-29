'use strict';

window.Api = (() => {
  const TOKEN_KEY = 'driveflow_token';

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(token) {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  }

  async function request(path, options = {}) {
    const headers = {
      Accept: 'application/json',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(path, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }

    if (!res.ok) {
      const err = new Error(data?.error || `Request failed (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  return {
    getToken,
    setToken,
    health: () => request('/api/health'),
    register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
    verifyEmailCode: (payload) => request('/api/auth/verify-email-code', { method: 'POST', body: payload }),
    resendVerification: (email) => request('/api/auth/resend-verification', { method: 'POST', body: { email } }),
    login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
    requestPasswordReset: (email) => request('/api/auth/password-reset/request', { method: 'POST', body: { email } }),
    confirmPasswordReset: (payload) => request('/api/auth/password-reset/confirm', { method: 'POST', body: payload }),
    supabaseStatus: () => request('/api/auth/supabase/status'),
    requestSupabaseOtp: (payload) => request('/api/auth/supabase/otp/request', { method: 'POST', body: payload }),
    verifySupabaseOtp: (payload) => request('/api/auth/supabase/otp/verify', { method: 'POST', body: payload }),
    supabaseSession: (accessToken) => request('/api/auth/supabase/session', { method: 'POST', body: { accessToken } }),
    me: () => request('/api/auth/me'),

    getUsers: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/users${qs ? `?${qs}` : ''}`);
    },
    getUserSummary: (id) => request(`/api/users/${encodeURIComponent(id)}/summary`),
    updateUser: (id, payload) => request(`/api/users/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
    updateUserStatus: (id, status) => request(`/api/users/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),

    getVehicles: (params = {}) => {
      const clean = {};
      Object.entries(params).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) clean[k] = v;
      });
      const qs = new URLSearchParams(clean).toString();
      return request(`/api/vehicles${qs ? `?${qs}` : ''}`);
    },
    getVehicle: (id) => request(`/api/vehicles/${encodeURIComponent(id)}`),
    createVehicle: (payload) => request('/api/vehicles', { method: 'POST', body: payload }),
    updateVehicle: (id, payload) => request(`/api/vehicles/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
    updateVehicleStatus: (id, status) => request(`/api/vehicles/${encodeURIComponent(id)}/status`, { method: 'PATCH', body: { status } }),
    deleteVehicle: (id) => request(`/api/vehicles/${encodeURIComponent(id)}`, { method: 'DELETE' }),

    getAddons: () => request('/api/addons'),
    quoteBooking: (payload) => request('/api/bookings/quote', { method: 'POST', body: payload }),
    getBookings: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/bookings${qs ? `?${qs}` : ''}`);
    },
    getBookingStats: () => request('/api/bookings/stats'),
    createBooking: (payload) => request('/api/bookings', { method: 'POST', body: payload }),
    pickupBooking: (id, payload) => request(`/api/bookings/${encodeURIComponent(id)}/pickup`, { method: 'POST', body: payload }),
    returnBooking: (id, payload) => request(`/api/bookings/${encodeURIComponent(id)}/return`, { method: 'POST', body: payload }),
    cancelBooking: (id, reason) => request(`/api/bookings/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { reason } }),
    submitFeedback: (id, payload) => request(`/api/bookings/${encodeURIComponent(id)}/feedback`, { method: 'POST', body: payload }),

    getPayments: () => request('/api/payments'),
    createPayment: (payload) => request('/api/payments', { method: 'POST', body: payload }),
    getInvoice: (paymentId) => request(`/api/payments/${encodeURIComponent(paymentId)}/invoice`),
    refundPayment: (paymentId, reason) => request(`/api/payments/${encodeURIComponent(paymentId)}/refund`, { method: 'POST', body: { reason } }),

    getNotifications: (params = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request(`/api/notifications${qs ? `?${qs}` : ''}`);
    },
    getUnreadCount: () => request('/api/notifications/unread-count'),
    markRead: (id) => request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'PATCH' }),
    markAllRead: () => request('/api/notifications/read-all', { method: 'PATCH' }),
    submitEnquiry: (payload) => request('/api/notifications/enquiry', { method: 'POST', body: payload }),
  };
})();
