/**
 * Luminosity Tracker — Mobile App Chrome Controller (<= 768px)
 * Manages the 4-tab bottom bar, top bar labels, cloud/bell a11y,
 * more actions sheet, FAB context, and breakpoint sync.
 */
(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T || typeof window.matchMedia !== 'function') return;

  const {
    $,
    $$,
    state,
    escapeHTML,
    fmtMoney,
    getProjectExpensesTotal,
    getProjectPaidTotal,
    persistActiveView,
    showToast
  } = T;

  let activeCardTarget = { type: null, id: '' };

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

  function renderMobileKpiStrip() {
    const strip = $('#mobileKpiStrip');
    if (!strip) return;

    const list = Array.isArray(state.projects) ? state.projects : [];
    let totalRemaining = 0;
    let grossRevenue = 0;
    let totalExpenses = 0;

    list.forEach((p) => {
      if (!p) return;
      const pay = Number(p.payment) || 0;
      const exp = typeof getProjectExpensesTotal === 'function' ? getProjectExpensesTotal(p) : 0;
      const paid = typeof getProjectPaidTotal === 'function' ? getProjectPaidTotal(p) : 0;
      grossRevenue += pay;
      totalExpenses += exp;
      if (pay > paid) totalRemaining += (pay - paid);
    });

    const netProfit = grossRevenue - totalExpenses;
    const fmt = typeof fmtMoney === 'function' ? fmtMoney : (n) => String(n);

    strip.innerHTML = `<button type="button" class="m-kpi-card m-kpi-action" data-kpi-action="remaining-payments">
        <span class="m-kpi-label">Remaining Payments</span>
        <span class="m-kpi-value${totalRemaining > 0 ? ' is-accent' : ''}">${fmt(totalRemaining)}</span>
      </button>
      <div class="m-kpi-card">
        <span class="m-kpi-label">Gross Revenue</span>
        <span class="m-kpi-value">${fmt(grossRevenue)}</span>
      </div>
      <div class="m-kpi-card">
        <span class="m-kpi-label">Net Profit</span>
        <span class="m-kpi-value">${fmt(netProfit)}</span>
      </div>
      <div class="m-kpi-card">
        <span class="m-kpi-label">Projects</span>
        <span class="m-kpi-value">${list.length}</span>
      </div>`;
  }

  function syncMobileControls() {
    const isClients = state.currentView === 'clients';
    const isStats = state.currentView === 'stats';
    const controlsBar = $('.controls-bar');
    if (controlsBar && controlsBar.classList) {
      controlsBar.classList.toggle('m-controls-hidden', isClients);
    }

    const dateChip = $('#mobileDateChip');
    const filterStart = $('#filterStart');
    const filterEnd = $('#filterEnd');
    const hasDates = Boolean((filterStart && filterStart.value) || (filterEnd && filterEnd.value));
    if (dateChip) {
      dateChip.hidden = isClients;
      if (dateChip.classList) {
        dateChip.classList.toggle('active', hasDates);
      }
      if (isClients && controlsBar && controlsBar.classList) {
        controlsBar.classList.remove('dates-open');
        if (typeof dateChip.setAttribute === 'function') {
          dateChip.setAttribute('aria-expanded', 'false');
        }
      }
    }

    const sortSelect = $('#mobileSortSelect');
    if (sortSelect) {
      sortSelect.hidden = isClients || isStats;
      const desired = `${state.sortColumn || 'date'}:${state.sortDirection || 'asc'}`;
      if (sortSelect.value !== desired) {
        sortSelect.value = desired;
      }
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

    renderMobileKpiStrip();
    syncMobileControls();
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

    const controlsBar = $('.controls-bar');
    if (controlsBar && controlsBar.classList) {
      controlsBar.classList.remove('dates-open');
      controlsBar.classList.remove('m-controls-hidden');
    }

    const dateChip = $('#mobileDateChip');
    if (dateChip) {
      dateChip.hidden = false;
      if (typeof dateChip.setAttribute === 'function') {
        dateChip.setAttribute('aria-expanded', 'false');
      }
    }

    const sortSelect = $('#mobileSortSelect');
    if (sortSelect) sortSelect.hidden = false;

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

  // ---- KPI STRIP ACTIONS ----
  const kpiStrip = $('#mobileKpiStrip');
  if (kpiStrip && typeof kpiStrip.addEventListener === 'function') {
    kpiStrip.addEventListener('click', (e) => {
      const btn = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-kpi-action="remaining-payments"]')
        : null;
      if (!btn) return;
      if (typeof window.openPaymentsModal === 'function') {
        window.openPaymentsModal();
      }
    });
  }

  // ---- MOBILE DATE CHIP & SORT SELECT ----
  const mobileDateChip = $('#mobileDateChip');
  if (mobileDateChip && typeof mobileDateChip.addEventListener === 'function') {
    mobileDateChip.addEventListener('click', () => {
      const controlsBar = $('.controls-bar');
      if (!controlsBar || !controlsBar.classList) return;
      const isOpen = controlsBar.classList.toggle('dates-open');
      if (typeof mobileDateChip.setAttribute === 'function') {
        mobileDateChip.setAttribute('aria-expanded', String(isOpen));
      }
    });
  }

  const mobileSortSelect = $('#mobileSortSelect');
  if (mobileSortSelect && typeof mobileSortSelect.addEventListener === 'function') {
    mobileSortSelect.addEventListener('change', () => {
      const raw = String(mobileSortSelect.value || '');
      const parts = raw.split(':');
      if (parts.length !== 2 || !parts[0]) return;
      state.sortColumn = parts[0];
      state.sortDirection = parts[1] === 'desc' ? 'desc' : 'asc';
      if (T.render && typeof T.render.renderAll === 'function') {
        T.render.renderAll();
      }
    });
  }

  // ---- PROJECT CARD MENU & BODY TAP ----
  const cardSheet = $('#mobileCardSheet');
  const cardSheetTitle = $('#mobileCardSheetTitle');
  const cardSheetBody = $('#mobileCardSheetBody');

  function openProjectCardMenu(projectId, opener) {
    if (!cardSheet || !cardSheetBody) return;
    const proj = (Array.isArray(state.projects) ? state.projects : []).find((x) => x && x.id === projectId);
    activeCardTarget = { type: 'project', id: projectId };
    if (cardSheetTitle) {
      cardSheetTitle.textContent = (proj && proj.title) ? String(proj.title) : 'Project actions';
    }
    cardSheetBody.innerHTML = `<button type="button" class="m-sheet-item" data-card-action="summary">
        <span class="m-sheet-item-label">Financial Summary</span>
      </button>
      <button type="button" class="m-sheet-item" data-card-action="clone">
        <span class="m-sheet-item-label">Clone Project</span>
      </button>
      <button type="button" class="m-sheet-item is-danger" data-card-action="delete">
        <span class="m-sheet-item-label">Delete Project</span>
      </button>`;
    if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.open === 'function') {
      window.LuminosityMobileSheet.open(cardSheet, { opener });
    }
  }

  function openClientCardMenu(clientId, opener) {
    if (!cardSheet || !cardSheetBody) return;
    const client = typeof T.getClientById === 'function' ? T.getClientById(clientId) : null;
    activeCardTarget = { type: 'client', id: clientId };
    if (cardSheetTitle) {
      cardSheetTitle.textContent = (client && client.name) ? String(client.name) : 'Client actions';
    }
    cardSheetBody.innerHTML = `<button type="button" class="m-sheet-item" data-card-action="create-project-for-client">
        <span class="m-sheet-item-label">Create Project</span>
      </button>`;
    if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.open === 'function') {
      window.LuminosityMobileSheet.open(cardSheet, { opener });
    }
  }

  const clientsGrid = $('#clientsGrid');
  if (clientsGrid && typeof clientsGrid.addEventListener === 'function') {
    clientsGrid.addEventListener('click', (e) => {
      if (!T.isMobile()) return;
      const menuBtn = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-action="open-client-menu"]')
        : null;
      if (menuBtn && menuBtn.dataset && menuBtn.dataset.clientId) {
        openClientCardMenu(menuBtn.dataset.clientId, menuBtn);
      }
    });
  }

  const gridView = $('#gridView');
  if (gridView && typeof gridView.addEventListener === 'function') {
    gridView.addEventListener('click', (e) => {
      if (!T.isMobile()) return;
      const menuBtn = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-action="open-card-menu"]')
        : null;
      if (menuBtn && menuBtn.dataset && menuBtn.dataset.projectId) {
        openProjectCardMenu(menuBtn.dataset.projectId, menuBtn);
      }
    });

    gridView.addEventListener('click', (e) => {
      if (!T.isMobile() || !e || !e.target || typeof e.target.closest !== 'function') return;
      if (e.target.closest('button, a, input, select, textarea, [data-action], .status-picker-wrapper')) return;
      const card = e.target.closest('.m-card[data-project-id]');
      if (!card || !card.dataset || !card.dataset.projectId) return;
      if (typeof window.openEditProject === 'function') {
        window.openEditProject(card.dataset.projectId);
      }
    });
  }

  if (cardSheet && typeof cardSheet.addEventListener === 'function') {
    cardSheet.addEventListener('click', (e) => {
      const item = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-card-action]')
        : null;
      if (!item || !item.dataset) return;

      const action = item.dataset.cardAction;
      const targetId = activeCardTarget.id;
      if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.close === 'function') {
        window.LuminosityMobileSheet.close(cardSheet);
      }
      if (!targetId) return;

      if (action === 'summary' && typeof window.openInvoiceSummary === 'function') {
        window.openInvoiceSummary(targetId);
      } else if (action === 'clone' && typeof window.duplicateProject === 'function') {
        window.duplicateProject(targetId);
      } else if (action === 'delete' && typeof window.confirmDeleteProject === 'function') {
        window.confirmDeleteProject(targetId);
      } else if (action === 'create-project-for-client' && typeof window.openNewProjectForClient === 'function') {
        window.openNewProjectForClient(targetId);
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
