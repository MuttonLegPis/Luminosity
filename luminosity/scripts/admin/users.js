(function () {
  'use strict';

  /* ---------------------------------------------------------------
     ADMIN USERS
     User table rendering, fetch, lock, modals and the status toggle,
     extracted from admin.html (DEBT-08). Extends window.LuminosityAdmin
     created by admin/state.js.
  --------------------------------------------------------------- */
  const N = window.LuminosityAdmin;

  function renderLoadingRow() {
    N.dom.usersEmptyState.classList.add('hidden');
    N.dom.usersTableWrapper.classList.remove('hidden');
    N.dom.usersTableBody.innerHTML = '<tr><td colspan="5" class="table-loading-cell">Loading studio accounts...</td></tr>';
  }

  function updateCountPill() {
    const count = N.state.users.length;
    N.dom.adminUserCountPill.textContent = count === 1 ? '1 User' : count + ' Users';
  }

  function renderUsersTable() {
    updateCountPill();
    if (!N.state.users.length) {
      N.dom.usersTableWrapper.classList.add('hidden');
      N.dom.usersEmptyState.classList.remove('hidden');
      N.dom.usersTableBody.innerHTML = '';
      return;
    }

    N.dom.usersEmptyState.classList.add('hidden');
    N.dom.usersTableWrapper.classList.remove('hidden');

    const mobile = typeof N.isMobile === 'function' && N.isMobile();

    N.dom.usersTableBody.innerHTML = N.state.users.map(function (u) {
      const safeId = N.escapeHTML(u.id);
      const safeHandle = N.escapeHTML(u.studioUserId);
      const safeDisplay = N.escapeHTML(u.displayName || '—');
      const statusBadge = u.isActive
        ? '<span class="badge-chip success">Active</span>'
        : '<span class="badge-chip muted">' + (mobile ? 'Suspended' : 'Disabled') + '</span>';
      const safeDate = N.escapeHTML(N.formatDateOnly(u.createdAt));

      const toggleLabel = u.isActive
        ? (mobile ? 'Suspend' : 'Disable')
        : (mobile ? 'Activate' : 'Enable');

      return (
        '<tr>' +
          '<td class="user-handle">' + safeHandle + '</td>' +
          '<td class="user-name"><span class="user-display-name" title="' + safeDisplay + '">' + safeDisplay + '</span></td>' +
          '<td class="user-status">' + statusBadge + '</td>' +
          '<td class="user-created">' + safeDate + '</td>' +
          '<td class="user-actions">' +
            '<div class="row-actions">' +
              '<button type="button" class="btn btn-sm" data-action="reset-password" data-user-id="' + safeId + '" data-studio-id="' + safeHandle + '">Reset Password</button>' +
              '<button type="button" class="btn btn-sm" data-action="toggle-status" data-user-id="' + safeId + '" data-studio-id="' + safeHandle + '" data-is-active="' + (u.isActive ? 'true' : 'false') + '">' + toggleLabel + '</button>' +
              '<button type="button" class="btn btn-sm btn-danger" data-action="delete-user" data-user-id="' + safeId + '" data-studio-id="' + safeHandle + '">Delete User</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  async function fetchUsersList() {
    N.state.loadingUsers = true;
    renderLoadingRow();
    try {
      const resp = await N.apiRequest('GET');
      if (resp.status === 401) {
        lockConsole(resp.data.error || 'Admin session expired or invalid. Unlock the admin console and try again.');
        return false;
      }
      if (!resp.ok) {
        N.showToast(resp.data.error || 'Failed to load studio accounts.', 'error');
        renderUsersTable();
        return false;
      }
      N.state.users = Array.isArray(resp.data.users) ? resp.data.users : [];
      renderUsersTable();
      return true;
    } catch (_) {
      N.showToast('Unable to reach studio authentication service. Refresh the page or check server configuration.', 'error');
      return false;
    } finally {
      N.state.loadingUsers = false;
    }
  }

  function showConsoleView() {
    N.dom.adminGateView.classList.add('hidden');
    N.dom.adminConsoleView.classList.remove('hidden');
    if (typeof N.resetMobileTab === 'function') N.resetMobileTab();
  }

  async function lockConsole(errorMsg, options) {
    closeAllModals();
    N.state.users = [];
    N.dom.adminSecretInput.value = '';
    N.clearAlert(N.dom.createUserError, [N.dom.newStudioUserId, N.dom.newPassword]);

    let revokeFailed = false;
    if (options && options.revokeServer) {
      if (N.dom.lockConsoleBtn) N.dom.lockConsoleBtn.disabled = true;
      try {
        const res = await fetch('/api/admin/session', {
          method: 'DELETE',
          credentials: 'same-origin',
          keepalive: true,
          cache: 'no-store'
        });
        if (!res || !res.ok) revokeFailed = true;
      } catch (_) {
        revokeFailed = true;
      } finally {
        if (N.dom.lockConsoleBtn) N.dom.lockConsoleBtn.disabled = false;
      }
    }

    N.dom.adminConsoleView.classList.add('hidden');
    N.dom.adminGateView.classList.remove('hidden');

    if (errorMsg) {
      N.showAlert(N.dom.adminGateError, errorMsg, N.dom.adminSecretInput);
    } else if (revokeFailed) {
      N.showAlert(
        N.dom.adminGateError,
        'Could not confirm server session lock. Close this browser window or try locking again.',
        N.dom.adminSecretInput
      );
    } else {
      N.clearAlert(N.dom.adminGateError, [N.dom.adminSecretInput]);
      N.dom.adminSecretInput.focus();
    }
  }

  function closeAllModals() {
    N.state.activeResetUser = null;
    N.state.activeDeleteUser = null;
    N.dom.resetPasswordModalOverlay.classList.remove('open');
    N.dom.deleteUserModalOverlay.classList.remove('open');
    document.body.classList.remove('modal-open');
    N.dom.resetNewPassword.value = '';
    N.dom.resetNewPassword.type = 'password';
    N.dom.toggleResetPassBtn.setAttribute('aria-label', 'Show password');
    N.dom.toggleResetPassBtn.setAttribute('aria-pressed', 'false');
    N.dom.toggleResetPassBtn.title = 'Show password';
    N.dom.toggleResetPassBtn.innerHTML = N.EYE_OPEN_SVG;
    if (N.dom.resetConfirmPassword) {
      N.dom.resetConfirmPassword.value = '';
      N.dom.resetConfirmPassword.type = 'password';
    }
    if (N.dom.toggleResetConfirmPassBtn) {
      N.dom.toggleResetConfirmPassBtn.setAttribute('aria-label', 'Show confirm password');
      N.dom.toggleResetConfirmPassBtn.setAttribute('aria-pressed', 'false');
      N.dom.toggleResetConfirmPassBtn.title = 'Show confirm password';
      N.dom.toggleResetConfirmPassBtn.innerHTML = N.EYE_OPEN_SVG;
    }
    N.clearAlert(N.dom.resetPasswordError, [N.dom.resetNewPassword, N.dom.resetConfirmPassword]);
  }

  function openResetPasswordModal(userId, studioUserId) {
    closeAllModals();
    N.state.activeResetUser = { id: userId, studioUserId: studioUserId };
    N.dom.resetTargetStudioId.textContent = 'Account: ' + studioUserId;
    N.dom.resetPasswordModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
    N.dom.resetNewPassword.focus();
  }

  function openDeleteUserModal(userId, studioUserId) {
    closeAllModals();
    N.state.activeDeleteUser = { id: userId, studioUserId: studioUserId };
    const mobile = typeof N.isMobile === 'function' && N.isMobile();
    N.dom.deleteUserMessage.textContent = mobile
      ? 'Permanently delete studio account "' + studioUserId + '"? Their session will be revoked immediately.'
      : 'Permanently delete user "' + studioUserId + '" and revoke studio access? All records owned by this user will be removed or inaccessible. This action cannot be undone.';
    N.dom.deleteUserModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
    N.dom.cancelDeleteUserBtn.focus();
  }

  async function handleStatusToggle(btn, userId, studioUserId, currentActive) {
    const nextActive = !currentActive;
    btn.disabled = true;
    try {
      const resp = await N.apiRequest('PATCH', {
        userId: userId,
        isActive: nextActive
      });

      if (resp.status === 401) {
        lockConsole(resp.data.error || 'Admin session expired or invalid. Unlock the admin console and try again.');
        return;
      }

      if (!resp.ok) {
        N.showToast(resp.data.error || 'Failed to update account status.', 'error');
        return;
      }

      const mobile = typeof N.isMobile === 'function' && N.isMobile();
      const actionVerb = nextActive
        ? (mobile ? 'Activated' : 'Enabled')
        : (mobile ? 'Suspended' : 'Disabled');
      N.showToast(
        actionVerb + ' studio account "' + studioUserId + '".',
        'success'
      );
      await fetchUsersList();
    } catch (_) {
      N.showToast('Unable to reach studio authentication service. Refresh the page or check server configuration.', 'error');
    } finally {
      btn.disabled = false;
    }
  }

  /* Namespace exports for admin/app.js. */
  N.renderUsersTable = renderUsersTable;
  N.fetchUsersList = fetchUsersList;
  N.showConsoleView = showConsoleView;
  N.lockConsole = lockConsole;
  N.closeAllModals = closeAllModals;
  N.openResetPasswordModal = openResetPasswordModal;
  N.openDeleteUserModal = openDeleteUserModal;
  N.handleStatusToggle = handleStatusToggle;
})();
