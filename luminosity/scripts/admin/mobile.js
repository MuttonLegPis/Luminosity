(function () {
  'use strict';

  /* ---------------------------------------------------------------
     ADMIN MOBILE
     Two-tab mobile navigation (Users / Add User) and top-bar refresh
     proxy for <= 768px (D-13). Uses only document.getElementById and
     stores nothing in browser storage.
  --------------------------------------------------------------- */
  if (typeof window.matchMedia !== 'function') return;

  const N = window.LuminosityAdmin;
  if (!N) return;

  const consoleView = document.getElementById('adminConsoleView');
  const tabUsers = document.getElementById('adminTabUsers');
  const tabAdd = document.getElementById('adminTabAdd');
  const mobileRefreshBtn = document.getElementById('mobileRefreshBtn');
  const refreshUsersBtn = document.getElementById('refreshUsersBtn');

  function setMobileTab(tab) {
    const isAdd = tab === 'add';
    if (consoleView) {
      consoleView.classList.toggle('tab-add', isAdd);
    }
    if (tabUsers) {
      tabUsers.classList.toggle('active', !isAdd);
      tabUsers.setAttribute('aria-selected', isAdd ? 'false' : 'true');
    }
    if (tabAdd) {
      tabAdd.classList.toggle('active', isAdd);
      tabAdd.setAttribute('aria-selected', isAdd ? 'true' : 'false');
    }
  }

  function resetMobileTab() {
    setMobileTab('users');
  }

  if (tabUsers) {
    tabUsers.addEventListener('click', function () {
      setMobileTab('users');
    });
  }

  if (tabAdd) {
    tabAdd.addEventListener('click', function () {
      setMobileTab('add');
    });
  }

  if (mobileRefreshBtn && refreshUsersBtn) {
    mobileRefreshBtn.addEventListener('click', function () {
      if (typeof refreshUsersBtn.click === 'function') {
        refreshUsersBtn.click();
      } else if (typeof N.fetchUsersList === 'function') {
        N.fetchUsersList();
      }
    });
  }

  const mq = window.matchMedia('(max-width: 768px)');
  const onBreakpointChange = function () {
    if (
      consoleView &&
      !consoleView.classList.contains('hidden') &&
      typeof N.renderUsersTable === 'function'
    ) {
      N.renderUsersTable();
    }
  };
  if (mq && typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onBreakpointChange);
  } else if (mq && typeof mq.addListener === 'function') {
    mq.addListener(onBreakpointChange);
  }

  N.resetMobileTab = resetMobileTab;
})();
