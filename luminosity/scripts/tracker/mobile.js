/**
 * Luminosity Tracker — Mobile App Chrome Controller (<= 768px)
 * Manages the 4-tab bottom bar, top bar labels, cloud/bell a11y,
 * more actions sheet, FAB context, and breakpoint sync.
 */
(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T || typeof window.matchMedia !== 'function') return;

  const { $, $$, state, persistActiveView, showToast } = T;

  const TAB_TO_VIEW = {
    projects: 'grid',
    clients: 'clients',
    analytics: 'stats'
  };

  const VIEW_TITLES = {
    projects: 'Projects',
    clients: 'Clients',
    analytics: 'Analytics'
  };

  const OFFLINE_CLOUD_MSG = 'Offline — changes saved locally. Reconnect to sync with cloud.';

  function getActiveTabKey() {
    if (state.currentView === 'clients') return 'clients';
    if (state.currentView === 'stats') return 'analytics';
    return 'projects';
  }

  function updateCloudAccessibility() {
    const dot = $('#headerCloudDot');
    const pill = $('#headerCloudStatus');
    if (!dot) return;

    const cls = dot.classList;
    let statusLabel = 'Offline';
    if (cls && cls.contains('connected')) {
      statusLabel = 'Connected';
    } else if (cls && (cls.contains('syncing') || cls.contains('connecting'))) {
      statusLabel = 'Syncing';
    }

    const fullLabel = `Cloud sync status: ${statusLabel}`;
    if (typeof dot.setAttribute === 'function') {
      dot.setAttribute('aria-label', fullLabel);
    }
    if (pill && T.isMobile() && typeof pill.setAttribute === 'function') {
      pill.setAttribute('aria-label', fullLabel);
    }
  }

  function updateRemindersAccessibility() {
    const btn = $('#remindersBtn');
    const badge = $('#remindersBadge');
    if (!btn || typeof btn.setAttribute !== 'function') return;

    if (!T.isMobile()) {
      btn.setAttribute('aria-label', 'Shoot and delivery reminders');
      return;
    }
    const countText = (badge && !badge.hidden && badge.textContent)
      ? String(badge.textContent).trim()
      : '0';
    btn.setAttribute('aria-label', `Reminders (${countText || '0'} unread)`);
  }

  function handleCloudTap() {
    if (!T.isMobile()) return;
    const dot = $('#headerCloudDot');
    const pill = $('#headerCloudStatus');
    const cls = dot && dot.classList;
    const isOffline = !cls ||
      cls.contains('offline') ||
      cls.contains('error') ||
      cls.contains('unconfigured');

    if (typeof showToast === 'function') {
      if (isOffline) {
        showToast(OFFLINE_CLOUD_MSG, 'error');
      } else {
        const textEl = pill && typeof pill.querySelector === 'function'
          ? pill.querySelector('.cloud-status-text')
          : null;
        const msg = (pill && pill.title && pill.title !== 'Connection Status')
          ? pill.title
          : ((textEl && textEl.textContent) || 'Cloud sync connected');
        showToast(String(msg).trim(), 'info');
      }
    }
  }

  function populateMoreSheet() {
    const handleEl = $('#mobileMoreUserHandle');
    const userChip = $('#activeUserChip');
    if (handleEl) {
      const handleText = userChip && userChip.textContent ? String(userChip.textContent).trim() : '';
      handleEl.textContent = handleText;
      handleEl.hidden = !handleText;
    }

    const soundMeta = $('#mobileMoreSoundState');
    const soundBtn = $('#soundToggleBtn');
    if (soundMeta && soundBtn) {
      const pressed = soundBtn.getAttribute && soundBtn.getAttribute('aria-pressed');
      soundMeta.textContent = pressed === 'false' ? 'Off' : 'On';
    }
  }

  function sync() {
    if (!T.isMobile()) return;

    const activeTab = getActiveTabKey();
    const tabs = $$('#mobileTabBar [data-mobile-tab]');
    tabs.forEach((btn) => {
      const isSelected = btn.dataset && btn.dataset.mobileTab === activeTab;
      btn.setAttribute('aria-selected', String(isSelected));
      if (btn.classList && typeof btn.classList.toggle === 'function') {
        btn.classList.toggle('active', isSelected);
      }
    });

    const screenTitle = $('#mobileScreenTitle');
    if (screenTitle) {
      screenTitle.textContent = VIEW_TITLES[activeTab] || 'Projects';
    }

    const fabDock = $('#fabDock');
    if (fabDock) {
      fabDock.hidden = state.currentView === 'stats';
    }

    const fabBtn = $('#fabBtn');
    if (fabBtn && typeof fabBtn.setAttribute === 'function') {
      fabBtn.setAttribute('aria-label', state.currentView === 'clients' ? 'Add Client' : 'New Project');
    }

    const cloudPill = $('#headerCloudStatus');
    if (cloudPill && typeof cloudPill.setAttribute === 'function') {
      cloudPill.setAttribute('role', 'button');
      cloudPill.setAttribute('tabindex', '0');
    }

    updateCloudAccessibility();
    updateRemindersAccessibility();
  }

  function restoreDesktopState() {
    const fabDock = $('#fabDock');
    if (fabDock) fabDock.hidden = false;

    const fabBtn = $('#fabBtn');
    if (fabBtn && typeof fabBtn.removeAttribute === 'function') {
      fabBtn.removeAttribute('aria-label');
    }

    const cloudPill = $('#headerCloudStatus');
    if (cloudPill && typeof cloudPill.removeAttribute === 'function') {
      cloudPill.removeAttribute('role');
      cloudPill.removeAttribute('tabindex');
      cloudPill.removeAttribute('aria-label');
    }

    const remindersBtn = $('#remindersBtn');
    if (remindersBtn && typeof remindersBtn.setAttribute === 'function') {
      remindersBtn.setAttribute('aria-label', 'Shoot and delivery reminders');
    }

    if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.closeAll === 'function') {
      window.LuminosityMobileSheet.closeAll();
    }
  }

  // ---- BOTTOM TAB BAR ----
  const tabBar = $('#mobileTabBar');
  if (tabBar && typeof tabBar.addEventListener === 'function') {
    tabBar.addEventListener('click', (e) => {
      const btn = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-mobile-tab]')
        : null;
      if (!btn || !btn.dataset) return;

      const tabKey = btn.dataset.mobileTab;
      if (tabKey === 'invoices') {
        if (typeof window.slideTransitionToInvoice === 'function') {
          window.slideTransitionToInvoice();
        }
        return;
      }

      const nextView = TAB_TO_VIEW[tabKey];
      if (!nextView) return;

      state.hasManualViewSelection = true;
      state.currentView = nextView;
      if (nextView === 'grid') {
        state.lastListView = 'grid';
      }
      if (typeof persistActiveView === 'function') {
        persistActiveView(state.currentView);
      }
      if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
        window.LuminosityAudio.play('nav');
      }
      if (T.render && typeof T.render.renderAll === 'function') {
        T.render.renderAll();
      }
    });
  }

  // ---- CLOUD STATUS TAP / KEYBOARD ----
  const cloudPill = $('#headerCloudStatus');
  if (cloudPill && typeof cloudPill.addEventListener === 'function') {
    cloudPill.addEventListener('click', handleCloudTap);
    cloudPill.addEventListener('keydown', (e) => {
      if (e && (e.key === 'Enter' || e.key === ' ')) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        handleCloudTap();
      }
    });
  }

  // ---- MORE ACTIONS SHEET ----
  const moreBtn = $('#mobileMoreBtn');
  const moreSheet = $('#mobileMoreSheet');
  if (moreBtn && moreSheet && typeof moreBtn.addEventListener === 'function') {
    moreBtn.addEventListener('click', () => {
      populateMoreSheet();
      if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.open === 'function') {
        window.LuminosityMobileSheet.open(moreSheet, { opener: moreBtn });
      }
    });
  }

  if (moreSheet && typeof moreSheet.addEventListener === 'function') {
    moreSheet.addEventListener('click', (e) => {
      const item = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-more-action]')
        : null;
      if (!item || !item.dataset) return;

      const action = item.dataset.moreAction;
      if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.close === 'function') {
        window.LuminosityMobileSheet.close(moreSheet);
      }

      const targetMap = {
        sound: '#soundToggleBtn',
        data: '#dataBtn',
        logout: '#logoutBtn',
        reset: '#resetBtn'
      };
      const targetSel = targetMap[action];
      if (!targetSel) return;
      const targetBtn = $(targetSel);
      if (targetBtn && typeof targetBtn.click === 'function') {
        targetBtn.click();
      }
    });
  }

  // ---- PAYMENT LEDGER MOBILE RECORD BUTTON ----
  const mobilePayLedgerRecordBtn = $('#mobilePayLedgerRecordBtn');
  if (mobilePayLedgerRecordBtn && typeof mobilePayLedgerRecordBtn.addEventListener === 'function') {
    mobilePayLedgerRecordBtn.addEventListener('click', () => {
      const submitBtn = $('#payLedgerSubmitBtn');
      if (submitBtn && typeof submitBtn.click === 'function') {
        submitBtn.click();
      }
    });
  }

  // ---- MUTATION OBSERVERS FOR CLOUD DOT & REMINDERS BADGE ----
  if (typeof window.MutationObserver === 'function') {
    const cloudDot = $('#headerCloudDot');
    if (cloudDot) {
      try {
        const cloudObs = new window.MutationObserver(updateCloudAccessibility);
        cloudObs.observe(cloudDot, { attributes: true, attributeFilter: ['class'] });
      } catch (_) {}
    }

    const remindersBadge = $('#remindersBadge');
    if (remindersBadge) {
      try {
        const bellObs = new window.MutationObserver(updateRemindersAccessibility);
        bellObs.observe(remindersBadge, { attributes: true, childList: true, characterData: true, subtree: true });
      } catch (_) {}
    }
  }

  // ---- MEDIA QUERY CHANGE LISTENER ----
  const mql = window.matchMedia('(max-width: 768px)');
  function handleMediaChange(ev) {
    const matches = ev ? Boolean(ev.matches) : Boolean(mql && mql.matches);
    if (!matches) {
      restoreDesktopState();
    }
    if (T.render && typeof T.render.renderAll === 'function') {
      T.render.renderAll();
    }
  }

  if (mql) {
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleMediaChange);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(handleMediaChange);
    }
  }

  T.mobile = {
    sync
  };

  if (T.isMobile() && T.render && typeof T.render.renderAll === 'function') {
    T.render.renderAll();
  }
})(window);
