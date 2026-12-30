(function () {
  'use strict';

  /* ---------------------------------------------------------------
     ADMIN STATE
     Constants, shared state, the DOM map, escaping, session storage,
     toasts, alerts and apiRequest, extracted from admin.html (DEBT-08)
     with no behavior change. Creates window.LuminosityAdmin; the admin
     secret is a let private to this file, read only by apiRequest, so
     the other admin files set it through N.setSecret(value) and can
     never read it back (T-11-18).
  --------------------------------------------------------------- */
  const N = window.LuminosityAdmin = window.LuminosityAdmin || {};

  const SESSION_ADMIN_SECRET_KEY = 'luminosity:admin_secret';
  const STUDIO_ID_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;
  const PASSWORD_MIN_ERROR = 'Password must be at least 8 characters. Enter a longer password and try again.';

  const EYE_OPEN_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF_SVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

  // The admin secret stays private to this file (T-11-18): apiRequest is
  // its only reader; admin/users.js and admin/app.js set or clear it with
  // N.setSecret(value). There is no getter on the namespace.
  let secret = '';
  const state = {
    users: [],
    loadingUsers: false,
    activeResetUser: null,
    activeDeleteUser: null
  };

  const dom = {
    adminGateView: document.getElementById('adminGateView'),
    adminConsoleView: document.getElementById('adminConsoleView'),
    adminGateForm: document.getElementById('adminGateForm'),
    adminSecretInput: document.getElementById('adminSecretInput'),
    toggleAdminKeyBtn: document.getElementById('toggleAdminKeyBtn'),
    adminGateError: document.getElementById('adminGateError'),
    unlockBtn: document.getElementById('unlockBtn'),
    adminUserCountPill: document.getElementById('adminUserCountPill'),
    lockConsoleBtn: document.getElementById('lockConsoleBtn'),
    createUserForm: document.getElementById('createUserForm'),
    newStudioUserId: document.getElementById('newStudioUserId'),
    newDisplayName: document.getElementById('newDisplayName'),
    newPassword: document.getElementById('newPassword'),
    toggleCreatePassBtn: document.getElementById('toggleCreatePassBtn'),
    createUserError: document.getElementById('createUserError'),
    createUserBtn: document.getElementById('createUserBtn'),
    refreshUsersBtn: document.getElementById('refreshUsersBtn'),
    usersTableWrapper: document.getElementById('usersTableWrapper'),
    usersTableBody: document.getElementById('usersTableBody'),
    usersEmptyState: document.getElementById('usersEmptyState'),
    resetPasswordModalOverlay: document.getElementById('resetPasswordModalOverlay'),
    resetTargetStudioId: document.getElementById('resetTargetStudioId'),
    closeResetModalBtn: document.getElementById('closeResetModalBtn'),
    resetPasswordForm: document.getElementById('resetPasswordForm'),
    resetNewPassword: document.getElementById('resetNewPassword'),
    toggleResetPassBtn: document.getElementById('toggleResetPassBtn'),
    resetPasswordError: document.getElementById('resetPasswordError'),
    cancelResetPasswordBtn: document.getElementById('cancelResetPasswordBtn'),
    confirmResetPasswordBtn: document.getElementById('confirmResetPasswordBtn'),
    deleteUserModalOverlay: document.getElementById('deleteUserModalOverlay'),
    closeDeleteModalBtn: document.getElementById('closeDeleteModalBtn'),
    deleteUserMessage: document.getElementById('deleteUserMessage'),
    cancelDeleteUserBtn: document.getElementById('cancelDeleteUserBtn'),
    confirmDeleteUserBtn: document.getElementById('confirmDeleteUserBtn'),
    toastContainer: document.getElementById('toastContainer')
  };

  function escapeHTML(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function safeSessionGet(key) {
    try { return window.sessionStorage.getItem(key) || ''; } catch (_) { return ''; }
  }

  function safeSessionSet(key, val) {
    try { window.sessionStorage.setItem(key, val); } catch (_) {}
  }

  function safeSessionRemove(key) {
    try { window.sessionStorage.removeItem(key); } catch (_) {}
  }

  function showToast(message, type) {
    const toast = document.createElement('div');
    toast.className = 'toast' + (type ? ' ' + type : '');
    toast.textContent = message;
    dom.toastContainer.appendChild(toast);
    requestAnimationFrame(function () {
      toast.classList.add('show');
    });
    setTimeout(function () {
      toast.classList.remove('show');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 240);
    }, 3200);
  }

  function wirePasswordToggle(btn, input, showLabel, hideLabel) {
    btn.addEventListener('click', function () {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      const label = showing ? showLabel : hideLabel;
      btn.setAttribute('aria-label', label);
      btn.title = label;
      btn.innerHTML = showing ? EYE_OPEN_SVG : EYE_OFF_SVG;
    });
  }

  function showAlert(el, message, inputEl) {
    el.textContent = message;
    el.classList.add('visible');
    if (inputEl) {
      inputEl.classList.remove('is-error');
      void inputEl.offsetWidth;
      inputEl.classList.add('is-error');
      inputEl.setAttribute('aria-invalid', 'true');
      inputEl.focus();
    }
  }

  function clearAlert(el, inputs) {
    el.textContent = '';
    el.classList.remove('visible');
    (inputs || []).forEach(function (inp) {
      if (inp) {
        inp.classList.remove('is-error');
        inp.removeAttribute('aria-invalid');
      }
    });
  }

  function formatDateOnly(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return String(isoStr).slice(0, 10) || '—';
    return d.toISOString().slice(0, 10);
  }

  async function apiRequest(method, body) {
    const opts = {
      method: method,
      headers: {
        'x-admin-secret': secret
      }
    };
    if (body !== undefined) {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
    const res = await fetch('/api/admin/users', opts);
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    return { status: res.status, ok: res.ok, data: data || {} };
  }

  /* The only write path to the secret (T-11-18): admin/users.js and
     admin/app.js call N.setSecret(value). Deliberately no getter —
     window.LuminosityAdmin never returns the secret value. */
  N.setSecret = function (value) {
    secret = value;
  };

  /* Namespace exports for the other admin files. */
  N.SESSION_ADMIN_SECRET_KEY = SESSION_ADMIN_SECRET_KEY;
  N.STUDIO_ID_RE = STUDIO_ID_RE;
  N.PASSWORD_MIN_ERROR = PASSWORD_MIN_ERROR;
  N.EYE_OPEN_SVG = EYE_OPEN_SVG;
  N.state = state;
  N.dom = dom;
  N.escapeHTML = escapeHTML;
  N.safeSessionGet = safeSessionGet;
  N.safeSessionSet = safeSessionSet;
  N.safeSessionRemove = safeSessionRemove;
  N.showToast = showToast;
  N.wirePasswordToggle = wirePasswordToggle;
  N.showAlert = showAlert;
  N.clearAlert = clearAlert;
  N.formatDateOnly = formatDateOnly;
  N.apiRequest = apiRequest;
})();
