(function () {
  'use strict';

  /* ---------------------------------------------------------------
     ADMIN APP
     Event wiring and bootstrapAdminSession, extracted from admin.html
     (DEBT-08). Extends window.LuminosityAdmin created by admin/state.js;
     loaded last, so the bootstrap runs once the console is wired.
  --------------------------------------------------------------- */
  const N = window.LuminosityAdmin;

  function setBtnLoading(btn, loading) {
    if (!btn) return;
    if (loading) {
      if (btn.classList) btn.classList.add('is-loading');
      if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-busy', 'true');
    } else {
      if (btn.classList) btn.classList.remove('is-loading');
      if (typeof btn.removeAttribute === 'function') btn.removeAttribute('aria-busy');
    }
  }

  N.dom.adminGateForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    const entered = N.dom.adminSecretInput.value;
    if (!entered) {
      N.showAlert(N.dom.adminGateError, 'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.', N.dom.adminSecretInput);
      return;
    }

    N.clearAlert(N.dom.adminGateError, [N.dom.adminSecretInput]);
    N.dom.unlockBtn.disabled = true;
    N.dom.unlockBtn.textContent = 'Unlocking...';
    setBtnLoading(N.dom.unlockBtn, true);

    try {
      const sessionResp = await N.apiRequest('POST', { secret: entered }, '/api/admin/session');
      if (!sessionResp.ok) {
        N.showAlert(
          N.dom.adminGateError,
          sessionResp.data.error || 'Invalid admin secret key. Confirm ADMIN_SECRET_KEY and try again.',
          N.dom.adminSecretInput
        );
        return;
      }

      N.dom.adminSecretInput.value = '';
      const listResp = await N.apiRequest('GET');
      if (!listResp.ok) {
        N.showAlert(
          N.dom.adminGateError,
          listResp.data.error || 'Failed to load studio accounts.',
          N.dom.adminSecretInput
        );
        return;
      }

      N.state.users = Array.isArray(listResp.data.users) ? listResp.data.users : [];
      N.showConsoleView();
      N.renderUsersTable();
      N.showToast('Admin console unlocked.', 'success');
    } catch (_) {
      N.showAlert(
        N.dom.adminGateError,
        'Unable to reach studio authentication service. Refresh the page or check server configuration.',
        N.dom.adminSecretInput
      );
    } finally {
      N.dom.unlockBtn.disabled = false;
      N.dom.unlockBtn.textContent = 'UNLOCK ADMIN CONSOLE';
      setBtnLoading(N.dom.unlockBtn, false);
    }
  });

  N.dom.createUserForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    const studioUserId = N.dom.newStudioUserId.value.trim().toLowerCase();
    const displayName = N.dom.newDisplayName.value.trim();
    const password = N.dom.newPassword.value;

    if (!N.STUDIO_ID_RE.test(studioUserId)) {
      N.showAlert(
        N.dom.createUserError,
        'Studio User ID must be 2-32 lowercase letters, numbers, hyphens, or underscores, starting with a letter or number.',
        N.dom.newStudioUserId
      );
      return;
    }

    if (password.length < 8) {
      N.showAlert(N.dom.createUserError, N.PASSWORD_MIN_ERROR, N.dom.newPassword);
      return;
    }

    N.clearAlert(N.dom.createUserError, [N.dom.newStudioUserId, N.dom.newPassword]);
    N.dom.createUserBtn.disabled = true;
    N.dom.createUserBtn.textContent = 'Creating...';
    setBtnLoading(N.dom.createUserBtn, true);

    try {
      const resp = await N.apiRequest('POST', {
        studioUserId: studioUserId,
        displayName: displayName,
        password: password
      });

      if (resp.status === 401) {
        N.lockConsole(resp.data.error || 'Admin session expired or invalid. Unlock the admin console and try again.');
        return;
      }

      if (!resp.ok) {
        const target = resp.status === 409 ? N.dom.newStudioUserId : N.dom.newPassword;
        N.showAlert(
          N.dom.createUserError,
          resp.data.error || 'Failed to create studio user.',
          target
        );
        return;
      }

      N.dom.createUserForm.reset();
      N.showToast('Created studio account "' + studioUserId + '".', 'success');
      await N.fetchUsersList();
    } catch (_) {
      N.showAlert(
        N.dom.createUserError,
        'Unable to reach studio authentication service. Refresh the page or check server configuration.',
        N.dom.newStudioUserId
      );
    } finally {
      N.dom.createUserBtn.disabled = false;
      N.dom.createUserBtn.textContent = 'Create Studio User';
      setBtnLoading(N.dom.createUserBtn, false);
    }
  });

  N.dom.adminSecretInput.addEventListener('input', function () {
    N.clearAlert(N.dom.adminGateError, [N.dom.adminSecretInput]);
  });
  N.dom.newStudioUserId.addEventListener('input', function () {
    N.clearAlert(N.dom.createUserError, [N.dom.newStudioUserId, N.dom.newPassword]);
  });
  N.dom.newPassword.addEventListener('input', function () {
    N.clearAlert(N.dom.createUserError, [N.dom.newStudioUserId, N.dom.newPassword]);
  });

  N.dom.lockConsoleBtn.addEventListener('click', function () {
    N.lockConsole('', { revokeServer: true });
  });

  N.dom.refreshUsersBtn.addEventListener('click', async function () {
    N.dom.refreshUsersBtn.disabled = true;
    setBtnLoading(N.dom.refreshUsersBtn, true);
    try {
      await N.fetchUsersList();
    } finally {
      N.dom.refreshUsersBtn.disabled = false;
      setBtnLoading(N.dom.refreshUsersBtn, false);
    }
  });

  N.wirePasswordToggle(N.dom.toggleAdminKeyBtn, N.dom.adminSecretInput, 'Show admin key', 'Hide admin key');
  N.wirePasswordToggle(N.dom.toggleCreatePassBtn, N.dom.newPassword, 'Show password', 'Hide password');
  N.wirePasswordToggle(N.dom.toggleResetPassBtn, N.dom.resetNewPassword, 'Show password', 'Hide password');
  N.wirePasswordToggle(N.dom.toggleResetConfirmPassBtn, N.dom.resetConfirmPassword, 'Show confirm password', 'Hide confirm password');

  N.dom.usersTableBody.addEventListener('click', function (event) {
    const btn = event.target.closest('button[data-action]');
    if (!btn) return;
    const action = btn.getAttribute('data-action');
    const userId = btn.getAttribute('data-user-id') || '';
    const studioUserId = btn.getAttribute('data-studio-id') || '';
    if (!userId) return;

    if (action === 'reset-password') {
      N.openResetPasswordModal(userId, studioUserId);
    } else if (action === 'toggle-status') {
      const currentActive = btn.getAttribute('data-is-active') !== 'false';
      N.handleStatusToggle(btn, userId, studioUserId, currentActive);
    } else if (action === 'delete-user') {
      N.openDeleteUserModal(userId, studioUserId);
    }
  });

  function clearResetPasswordError() {
    N.clearAlert(N.dom.resetPasswordError, [N.dom.resetNewPassword, N.dom.resetConfirmPassword]);
  }
  N.dom.resetNewPassword.addEventListener('input', clearResetPasswordError);
  N.dom.resetConfirmPassword.addEventListener('input', clearResetPasswordError);

  N.dom.resetPasswordForm.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (!N.state.activeResetUser) return;

    const newPassword = N.dom.resetNewPassword.value;
    if (newPassword.length < 8) {
      N.showAlert(N.dom.resetPasswordError, N.PASSWORD_MIN_ERROR, N.dom.resetNewPassword);
      return;
    }

    const confirmPassword = N.dom.resetConfirmPassword.value;
    if (confirmPassword !== newPassword) {
      N.showAlert(
        N.dom.resetPasswordError,
        'Passwords do not match. Re-enter both fields so they match and try again.',
        N.dom.resetConfirmPassword
      );
      return;
    }

    clearResetPasswordError();
    N.dom.confirmResetPasswordBtn.disabled = true;
    N.dom.confirmResetPasswordBtn.textContent = 'Updating...';
    setBtnLoading(N.dom.confirmResetPasswordBtn, true);

    const target = N.state.activeResetUser;
    try {
      const resp = await N.apiRequest('PATCH', {
        userId: target.id,
        password: newPassword
      });

      if (resp.status === 401) {
        N.lockConsole(resp.data.error || 'Admin session expired or invalid. Unlock the admin console and try again.');
        return;
      }

      if (!resp.ok) {
        N.showAlert(
          N.dom.resetPasswordError,
          resp.data.error || 'Failed to update password.',
          N.dom.resetNewPassword
        );
        return;
      }

      N.closeAllModals();
      N.showToast('Password updated for "' + target.studioUserId + '".', 'success');
    } catch (_) {
      N.showAlert(
        N.dom.resetPasswordError,
        'Unable to reach studio authentication service. Refresh the page or check server configuration.',
        N.dom.resetNewPassword
      );
    } finally {
      N.dom.confirmResetPasswordBtn.disabled = false;
      N.dom.confirmResetPasswordBtn.textContent = 'Update Password';
      setBtnLoading(N.dom.confirmResetPasswordBtn, false);
    }
  });

  N.dom.confirmDeleteUserBtn.addEventListener('click', async function () {
    if (!N.state.activeDeleteUser) return;
    const target = N.state.activeDeleteUser;
    N.dom.confirmDeleteUserBtn.disabled = true;
    N.dom.confirmDeleteUserBtn.textContent = 'Deleting...';
    setBtnLoading(N.dom.confirmDeleteUserBtn, true);

    try {
      const resp = await N.apiRequest('DELETE', { userId: target.id });

      if (resp.status === 401) {
        N.lockConsole(resp.data.error || 'Admin session expired or invalid. Unlock the admin console and try again.');
        return;
      }

      if (!resp.ok) {
        N.showToast(resp.data.error || 'Failed to delete studio user.', 'error');
        return;
      }

      N.closeAllModals();
      N.showToast('Deleted studio user "' + target.studioUserId + '".', 'success');
      await N.fetchUsersList();
    } catch (_) {
      N.showToast('Unable to reach studio authentication service. Refresh the page or check server configuration.', 'error');
    } finally {
      N.dom.confirmDeleteUserBtn.disabled = false;
      N.dom.confirmDeleteUserBtn.textContent = 'Confirm Delete';
      setBtnLoading(N.dom.confirmDeleteUserBtn, false);
    }
  });

  [
    N.dom.closeResetModalBtn,
    N.dom.cancelResetPasswordBtn,
    N.dom.closeDeleteModalBtn,
    N.dom.cancelDeleteUserBtn
  ].forEach(function (btn) {
    btn.addEventListener('click', N.closeAllModals);
  });

  [N.dom.resetPasswordModalOverlay, N.dom.deleteUserModalOverlay].forEach(function (overlay) {
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) {
        N.closeAllModals();
      }
    });
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && (
      N.dom.resetPasswordModalOverlay.classList.contains('open') ||
      N.dom.deleteUserModalOverlay.classList.contains('open')
    )) {
      N.closeAllModals();
    }
  });

  // Restore unlocked console if browser already holds a valid HttpOnly admin session cookie
  (async function bootstrapAdminSession() {
    N.dom.unlockBtn.disabled = true;
    N.dom.unlockBtn.textContent = 'Restoring...';
    setBtnLoading(N.dom.unlockBtn, true);
    try {
      const resp = await N.apiRequest('GET');
      if (resp.status === 401) {
        N.clearAlert(N.dom.adminGateError, [N.dom.adminSecretInput]);
        return;
      }
      if (!resp.ok) {
        N.showAlert(
          N.dom.adminGateError,
          (resp.data && resp.data.error) || 'Failed to load studio accounts. Click Unlock or refresh to retry.',
          N.dom.adminSecretInput
        );
        return;
      }
      N.state.users = Array.isArray(resp.data.users) ? resp.data.users : [];
      N.showConsoleView();
      N.renderUsersTable();
    } catch (_) {
      N.showAlert(
        N.dom.adminGateError,
        'Unable to reach studio authentication service. Refresh the page or click Unlock to retry.',
        N.dom.adminSecretInput
      );
    } finally {
      N.dom.unlockBtn.disabled = false;
      N.dom.unlockBtn.textContent = 'UNLOCK ADMIN CONSOLE';
      setBtnLoading(N.dom.unlockBtn, false);
    }
  })();
})();
