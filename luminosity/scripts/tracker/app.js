/**
 * LUMINOSITY PROJECT TRACKER — APPLICATION BOOTSTRAP & EVENT WIRING
 *
 * Binds form submission, sorting, filtering, search, keyboard shortcuts,
 * modal backdrop dismissal, StudioDB Realtime/focus sync, and boots the UI.
 */

(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    $,
    $$,
    dom,
    initDom,
    state,
    uid,
    HASH_TO_VIEW,
    getDefaultViewForOrientation,
    getLocalTodayISO,
    persistActiveView,
    loadProjects,
    saveProject,
    saveProjects,
    loadClients,
    hydrateReminderPrefsFromCache,
    loadReminderPrefs,
    showToast
  } = T;

  const {
    closeDropletModal,
    handleProjectClientSelectChange,
    addExpenseItemRow,
    getModalExpenseItems,
    updateModalCalculations,
    getModalStatus,
    setModalStatus,
    renderPaymentsModal,
    closeAllModalsInternal
  } = T.modals;

  const {
    closeStatusFilterDropdown,
    syncActiveViewUI,
    renderAll
  } = T.render;

  initDom();

  function playAudioCue(cue) {
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play(cue);
    }
  }

  if (window.LuminosityAudio && typeof window.LuminosityAudio.bindToggleButton === 'function') {
    window.LuminosityAudio.bindToggleButton('#soundToggleBtn');
  }

  // ---- DATE RANGE INPUT VALIDATION & CLEAR BUTTON ----
  dom.modalStartDate.addEventListener('change', () => {
    if (dom.modalStartDate.value) {
      dom.modalEndDate.min = dom.modalStartDate.value;
      if (dom.modalEndDate.value && dom.modalEndDate.value < dom.modalStartDate.value) {
        dom.modalEndDate.value = dom.modalStartDate.value;
      }
    } else {
      dom.modalEndDate.min = '';
    }
  });

  if (dom.modalClearDatesBtn) {
    dom.modalClearDatesBtn.addEventListener('click', () => {
      dom.modalStartDate.value = '';
      dom.modalEndDate.value = '';
      dom.modalEndDate.min = '';
      showToast('Dates cleared (Flexible / Edit Project)');
    });
  }

  function setTrackerLoading(active) {
    const bar = typeof document.getElementById === 'function'
      ? document.getElementById('trackerProgressBar')
      : null;
    if (bar) {
      if (bar.classList) bar.classList.toggle('is-active', Boolean(active));
      if (typeof bar.setAttribute === 'function') {
        bar.setAttribute('aria-hidden', active ? 'false' : 'true');
      }
    }
    if (document.body) {
      if (active && typeof document.body.setAttribute === 'function') {
        document.body.setAttribute('aria-busy', 'true');
      } else if (!active && typeof document.body.removeAttribute === 'function') {
        document.body.removeAttribute('aria-busy');
      }
    }
  }

  function renderTrackerTableSkeletons() {
    if (typeof document.getElementById !== 'function') return;
    const tbody = document.getElementById('tableBody');
    if (!tbody || (tbody.children && tbody.children.length > 0)) return;
    tbody.innerHTML = Array.from({ length: 5 }, () =>
      '<tr class="skeleton-row" aria-hidden="true">' +
        '<td><span class="skeleton skeleton-line skeleton-line--lg"></span></td>' +
        '<td><span class="skeleton skeleton-line skeleton-line--md"></span></td>' +
        '<td><span class="skeleton skeleton-line skeleton-line--sm"></span></td>' +
        '<td><span class="skeleton skeleton-line skeleton-line--sm"></span></td>' +
        '<td><span class="skeleton skeleton-line skeleton-line--sm"></span></td>' +
        '<td><span class="skeleton skeleton-line skeleton-line--md"></span></td>' +
      '</tr>'
    ).join('');
  }

  // ---- FORM SUBMIT ----
  dom.projectForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    const saveBtn = document.getElementById('modalSaveBtn');
    if (saveBtn && saveBtn.disabled) return;
    const title = dom.titleInput.value.trim();
    if (!title) { showToast('Project title / client is required', 'error'); return; }
    const clientId = dom.projectClientSelect ? dom.projectClientSelect.value : '';
    const startDate = dom.modalStartDate.value || '';
    const endDate = dom.modalEndDate.value || startDate;
    const deliverables = dom.deliverablesInput.value.trim();
    const payment = parseFloat(dom.paymentInput.value) || 0;
    const expenseItems = getModalExpenseItems();
    const totalExpenses = expenseItems.reduce((a, i) => a + i.amount, 0);
    const status = getModalStatus();

    let savedProject = null;
    if (state.editingId) {
      const p = state.projects.find(x => x.id === state.editingId);
      if (p) {
        const becamePending = status === 'pending' && p.status !== 'pending';
        Object.assign(p, {
          title,
          clientId,
          startDate,
          endDate,
          deliverables,
          payment,
          expenses: totalExpenses,
          expenseItems,
          status,
          updatedAt: Date.now()
        });
        if (becamePending) p.pendingDate = getLocalTodayISO();
        savedProject = p;
      }
      showToast('Project details updated');
    } else {
      const newProject = {
        id: uid(),
        title,
        clientId,
        startDate,
        endDate,
        deliverables,
        payment,
        expenses: totalExpenses,
        expenseItems,
        status,
        paymentRecords: [],
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      if (status === 'pending') newProject.pendingDate = getLocalTodayISO();
      state.projects.push(newProject);
      savedProject = newProject;
      showToast('New project created successfully', 'success');
    }
    let saveOk = false;
    if (saveBtn) {
      saveBtn.disabled = true;
      if (saveBtn.classList) saveBtn.classList.add('is-loading');
      if (typeof saveBtn.setAttribute === 'function') saveBtn.setAttribute('aria-busy', 'true');
    }
    setTrackerLoading(true);
    try {
      if (savedProject) {
        saveOk = await saveProject(savedProject);
      } else {
        saveOk = await saveProjects();
      }
    } finally {
      setTrackerLoading(false);
      if (saveBtn) {
        saveBtn.disabled = false;
        if (saveBtn.classList) saveBtn.classList.remove('is-loading');
        if (typeof saveBtn.removeAttribute === 'function') saveBtn.removeAttribute('aria-busy');
      }
    }
    if (saveOk !== false && window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('save');
    }
    closeDropletModal();
    renderAll();
  });

  // ---- EVENT BINDINGS ----
  dom.fabBtn.addEventListener('click', () => {
    if (
      typeof T.isMobile === 'function' &&
      T.isMobile() &&
      state.currentView === 'clients' &&
      T.clients &&
      typeof T.clients.openClientModal === 'function'
    ) {
      T.clients.openClientModal(null);
      return;
    }
    window.openNewProjectModal();
  });
  $('#modalCloseBtn').addEventListener('click', closeDropletModal);
  $('#modalCancelBtn').addEventListener('click', closeDropletModal);
  $('#addExpenseItemBtn').addEventListener('click', () => addExpenseItemRow('', ''));
  dom.paymentInput.addEventListener('input', updateModalCalculations);
  dom.projectClientSelect?.addEventListener('change', handleProjectClientSelectChange);
  $$('.status-opt').forEach(b => b.addEventListener('click', () => setModalStatus(b.dataset.status)));

  // Table Column Sort Click Handlers
  $$('.data-table th.sortable').forEach(th => {
    th.addEventListener('click', () => {
      const col = th.dataset.sort;
      if (state.sortColumn === col) {
        state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
      } else {
        state.sortColumn = col;
        state.sortDirection = (col === 'payment' || col === 'paid' || col === 'expenses' || col === 'profit') ? 'desc' : 'asc';
      }
      renderAll();
    });
  });

  // View & Filter Toggles
  $('#viewToggleBtn')?.addEventListener('click', () => {
    state.hasManualViewSelection = true;
    if (state.currentView === 'stats' || state.currentView === 'clients') {
      state.currentView = state.lastListView;
    } else {
      state.currentView = state.currentView === 'table' ? 'grid' : 'table';
      state.lastListView = state.currentView;
    }
    if (typeof persistActiveView === 'function') persistActiveView(state.currentView);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('nav');
    }
    renderAll();
  });

  $('#analyticsBtn')?.addEventListener('click', () => {
    state.hasManualViewSelection = true;
    if (state.currentView === 'stats') {
      state.currentView = state.lastListView;
    } else {
      if (state.currentView === 'table' || state.currentView === 'grid') {
        state.lastListView = state.currentView;
      }
      state.currentView = 'stats';
    }
    if (typeof persistActiveView === 'function') persistActiveView(state.currentView);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('nav');
    }
    renderAll();
  });

  $('#viewClientsBtn')?.addEventListener('click', () => {
    state.hasManualViewSelection = true;
    if (state.currentView === 'clients') {
      state.currentView = state.lastListView;
    } else {
      if (state.currentView === 'table' || state.currentView === 'grid') {
        state.lastListView = state.currentView;
      }
      state.currentView = 'clients';
    }
    if (typeof persistActiveView === 'function') persistActiveView(state.currentView);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('nav');
    }
    renderAll();
  });

  window.addEventListener('hashchange', () => {
    const rawHash = (window.location.hash || '').trim().toLowerCase();
    const mapped = (HASH_TO_VIEW && Object.prototype.hasOwnProperty.call(HASH_TO_VIEW, rawHash))
      ? HASH_TO_VIEW[rawHash]
      : null;
    if (mapped && mapped !== state.currentView) {
      state.hasManualViewSelection = true;
      state.currentView = mapped;
      if (mapped === 'table' || mapped === 'grid') {
        state.lastListView = mapped;
      }
      if (typeof persistActiveView === 'function') {
        persistActiveView(mapped);
      }
      playAudioCue('nav');
      renderAll();
    }
  });

  const orientationMql = window.matchMedia ? window.matchMedia('(orientation: portrait)') : null;
  function handleOrientationChange() {
    if (state.hasManualViewSelection) return;
    const nextView = getDefaultViewForOrientation();
    state.lastListView = nextView;
    if (nextView !== state.currentView) {
      state.currentView = nextView;
      renderAll();
    }
  }
  if (orientationMql) {
    if (orientationMql.addEventListener) orientationMql.addEventListener('change', handleOrientationChange);
    else if (orientationMql.addListener) orientationMql.addListener(handleOrientationChange);
  }
  window.addEventListener('resize', handleOrientationChange);
  window.addEventListener('orientationchange', handleOrientationChange);

  const statusFilterDropdown = $('#statusFilterDropdown');
  const statusFilterBtn = $('#statusFilterBtn');
  if (statusFilterBtn && statusFilterDropdown) {
    statusFilterBtn.addEventListener('click', e => {
      e.stopPropagation();
      const willOpen = !statusFilterDropdown.classList.contains('open');
      statusFilterDropdown.classList.toggle('open', willOpen);
      statusFilterBtn.setAttribute('aria-expanded', String(willOpen));
    });
  }
  $$('#statusFilterMenu .status-filter-option').forEach(opt => opt.addEventListener('click', () => {
    state.currentFilter = opt.dataset.filter;
    closeStatusFilterDropdown();
    renderAll();
  }));
  $$('#payWindowFilterGroup button[data-pfilter]').forEach(b => b.addEventListener('click', () => {
    $$('#payWindowFilterGroup button[data-pfilter]').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    state.payWindowFilter = b.dataset.pfilter;
    renderPaymentsModal();
  }));

  if (dom.winSearchInput) {
    dom.winSearchInput.addEventListener('input', e => {
      state.payWindowSearch = e.target.value;
      renderPaymentsModal();
    });
  }

  let searchDebounceTimer = null;
  dom.searchInput.addEventListener('input', e => {
    state.searchQuery = e.target.value;
    if (dom.searchClearBtn) {
      dom.searchClearBtn.style.display = dom.searchInput.value ? 'block' : 'none';
    }
    clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(() => {
      renderAll();
    }, 150);
  });
  if (dom.searchClearBtn) {
    dom.searchClearBtn.addEventListener('click', () => {
      clearTimeout(searchDebounceTimer);
      dom.searchInput.value = '';
      state.searchQuery = '';
      renderAll();
      dom.searchInput.focus();
    });
  }

  let clientSearchDebounceTimer = null;
  dom.clientSearchInput?.addEventListener('input', e => {
    state.clientSearchQuery = e.target.value;
    if (dom.clientSearchClearBtn) {
      dom.clientSearchClearBtn.style.display = dom.clientSearchInput.value ? 'inline-flex' : 'none';
    }
    clearTimeout(clientSearchDebounceTimer);
    clientSearchDebounceTimer = setTimeout(() => {
      if (T.clients && typeof T.clients.renderClients === 'function') {
        T.clients.renderClients();
      }
    }, 150);
  });
  dom.clientSearchClearBtn?.addEventListener('click', () => {
    clearTimeout(clientSearchDebounceTimer);
    if (dom.clientSearchInput) dom.clientSearchInput.value = '';
    state.clientSearchQuery = '';
    if (T.clients && typeof T.clients.renderClients === 'function') {
      T.clients.renderClients();
    }
    dom.clientSearchInput?.focus();
  });

  function handleCustomDateInput() {
    $$('button[data-range-preset]').forEach(b => b.classList.remove('active'));
    renderAll();
  }
  dom.filterStart.addEventListener('input', handleCustomDateInput);
  dom.filterEnd.addEventListener('input', handleCustomDateInput);

  $('#clearDatesBtn').addEventListener('click', () => {
    dom.filterStart.value = '';
    dom.filterEnd.value = '';
    $$('button[data-range-preset]').forEach(b => b.classList.remove('active'));
    const a = $('button[data-range-preset="all"]');
    if (a) a.classList.add('active');
    renderAll();
  });

  $$('button[data-range-preset]').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('button[data-range-preset]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const now = new Date();
      const p = btn.dataset.rangePreset;
      if (p === 'all') {
        dom.filterStart.value = '';
        dom.filterEnd.value = '';
      } else if (p === 'this-month') {
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const last = new Date(y, now.getMonth() + 1, 0).getDate();
        dom.filterStart.value = `${y}-${m}-01`;
        dom.filterEnd.value = `${y}-${m}-${String(last).padStart(2, '0')}`;
      } else if (p === 'this-year') {
        dom.filterStart.value = now.getFullYear() + '-01-01';
        dom.filterEnd.value = now.getFullYear() + '-12-31';
      }
      renderAll();
    });
  });

  // Keep header connection status tooltip in sync
  window.addEventListener('studio:db-status', (e) => {
    const statusPill = $('#headerCloudStatus');
    if (statusPill && e.detail && e.detail.message) {
      statusPill.title = e.detail.message;
    }
  });

  // Listen to remote changes across devices (incremental payload patching when available)
  window.addEventListener('studio:remote-project-change', async (e) => {
    const detail = e && e.detail;
    if (detail && detail.eventType) {
      if (detail.eventType === 'DELETE' && detail.id) {
        state.projects = state.projects.filter(p => p && p.id !== detail.id);
        renderAll();
        showToast('Live sync: records updated from cloud', 'normal');
        return;
      }
      if ((detail.eventType === 'INSERT' || detail.eventType === 'UPDATE') && detail.project && detail.project.id) {
        const incoming = detail.project;
        const idx = state.projects.findIndex(p => p && p.id === incoming.id);
        if (idx >= 0) {
          state.projects[idx] = incoming;
        } else {
          state.projects.unshift(incoming);
        }
        renderAll();
        showToast('Live sync: records updated from cloud', 'normal');
        return;
      }
    }
    await loadProjects();
    renderAll();
    showToast('Live sync: records updated from cloud', 'normal');
  });

  window.addEventListener('studio:remote-client-change', async (e) => {
    const detail = e && e.detail;
    if (detail && detail.eventType) {
      if (detail.eventType === 'DELETE' && detail.id) {
        state.clients = (Array.isArray(state.clients) ? state.clients : []).filter(c => c && c.id !== detail.id);
        if (Array.isArray(state.projects)) {
          state.projects.forEach(p => {
            if (p && p.clientId === detail.id) p.clientId = '';
          });
        }
        if (T.clients && typeof T.clients.populateProjectClientSelect === 'function' && dom.dropletOverlay && dom.dropletOverlay.classList.contains('open')) {
          T.clients.populateProjectClientSelect(dom.projectClientSelect ? dom.projectClientSelect.value : '');
        }
        renderAll();
        showToast('Live sync: client directory updated from cloud', 'normal');
        return;
      }
      if ((detail.eventType === 'INSERT' || detail.eventType === 'UPDATE') && detail.client && detail.client.id) {
        const incoming = detail.client;
        if (!Array.isArray(state.clients)) state.clients = [];
        const idx = state.clients.findIndex(c => c && c.id === incoming.id);
        if (idx >= 0) {
          state.clients[idx] = incoming;
        } else {
          state.clients.unshift(incoming);
        }
        if (T.clients && typeof T.clients.populateProjectClientSelect === 'function' && dom.dropletOverlay && dom.dropletOverlay.classList.contains('open')) {
          T.clients.populateProjectClientSelect(dom.projectClientSelect ? dom.projectClientSelect.value : '');
        }
        renderAll();
        showToast('Live sync: client directory updated from cloud', 'normal');
        return;
      }
    }
    await loadClients();
    if (T.clients && typeof T.clients.populateProjectClientSelect === 'function' && dom.dropletOverlay && dom.dropletOverlay.classList.contains('open')) {
      T.clients.populateProjectClientSelect(dom.projectClientSelect ? dom.projectClientSelect.value : '');
    }
    renderAll();
    showToast('Live sync: client directory updated from cloud', 'normal');
  });

  window.addEventListener('studio:remote-kv-change', async (e) => {
    const detail = e && e.detail;
    const targetKey = T.REMINDERS_PREFS_KEY || 'reminders:prefs';
    if (!detail || detail.key !== targetKey) return;
    if (typeof loadReminderPrefs === 'function') {
      await loadReminderPrefs();
    }
    if (T.reminders && typeof T.reminders.renderReminders === 'function') {
      T.reminders.renderReminders();
    }
  });

  // ---- UNIFIED DATA & CSV HUB ----
  $('#dataBtn').addEventListener('click', () => {
    dom.dataModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
  });

  $('#shortcutsBtn').addEventListener('click', () => {
    dom.shortcutsModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
  });

  dom.remindersBtn?.addEventListener('click', e => {
    e.stopPropagation();
    if (T.reminders && typeof T.reminders.toggleRemindersTray === 'function') {
      T.reminders.toggleRemindersTray();
    }
  });
  dom.remindersCloseBtn?.addEventListener('click', () => {
    if (T.reminders && typeof T.reminders.closeRemindersTray === 'function') {
      T.reminders.closeRemindersTray();
    }
  });
  dom.remindersTray?.addEventListener('click', e => {
    e.stopPropagation();
    const leadBtn = e.target.closest('[data-lead-days]');
    if (leadBtn) {
      if (T.reminders && typeof T.reminders.setLeadDays === 'function') {
        T.reminders.setLeadDays(leadBtn.dataset.leadDays);
      }
      return;
    }
    const resetBtn = e.target.closest('#resetDismissedRemindersBtn');
    if (resetBtn) {
      if (T.reminders && typeof T.reminders.restoreAcknowledgedReminders === 'function') {
        T.reminders.restoreAcknowledgedReminders();
      }
      return;
    }
    const actionBtn = e.target.closest('[data-action]');
    if (!actionBtn) return;
    const action = actionBtn.dataset.action;
    if (action === 'open-reminder-project') {
      if (T.reminders && typeof T.reminders.openReminderProject === 'function') {
        T.reminders.openReminderProject(actionBtn.dataset.projectId);
      }
    } else if (action === 'dismiss-reminder') {
      if (T.reminders && typeof T.reminders.acknowledgeReminder === 'function') {
        T.reminders.acknowledgeReminder(actionBtn.dataset.projectId, actionBtn.dataset.targetDate);
      }
    }
  });

  if (T.io && T.io.bindEvents) {
    T.io.bindEvents();
  }

  // ---- REMAINING PAYMENTS BUTTON ----
  $('#paymentsOverviewBtn').addEventListener('click', window.openPaymentsModal);
  $('#rightInvoiceStrip')?.addEventListener('click', e => {
    if (window.slideTransitionToInvoice) window.slideTransitionToInvoice(e);
  });
  $('#mobileInvoiceNavBtn')?.addEventListener('click', e => {
    if (window.slideTransitionToInvoice) window.slideTransitionToInvoice(e);
  });

  function handleProjectListClick(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const projectId = btn.dataset.projectId;
    switch (action) {
      case 'toggle-completed-projects':
        if (window.toggleCompletedProjects) window.toggleCompletedProjects();
        break;
      case 'toggle-status-navbar':
        if (window.toggleStatusNavbar) window.toggleStatusNavbar(e, btn.dataset.pickerId);
        break;
      case 'update-project-status':
        if (window.updateProjectStatus) window.updateProjectStatus(projectId, btn.dataset.status);
        break;
      case 'open-payment-recorder':
        if (window.openPaymentRecorder) window.openPaymentRecorder(projectId);
        break;
      case 'open-invoice-generator':
        if (window.openInInvoiceGenerator) window.openInInvoiceGenerator(projectId);
        break;
      case 'duplicate-project':
        if (window.duplicateProject) window.duplicateProject(projectId);
        break;
      case 'edit-project':
        if (window.openEditProject) window.openEditProject(projectId);
        break;
      case 'delete-project':
        if (window.confirmDeleteProject) window.confirmDeleteProject(projectId);
        break;
      case 'toggle-expense-accordion':
        if (window.toggleExpenseAccordion) window.toggleExpenseAccordion(btn);
        break;
    }
  }
  $('#tableView')?.addEventListener('click', handleProjectListClick);
  $('#gridView')?.addEventListener('click', handleProjectListClick);

  dom.addClientBtn?.addEventListener('click', () => {
    if (T.clients && typeof T.clients.openClientModal === 'function') {
      T.clients.openClientModal(null);
    }
  });
  dom.clientModalCloseBtn?.addEventListener('click', () => {
    if (T.clients && typeof T.clients.closeClientModal === 'function') {
      T.clients.closeClientModal();
    }
  });
  dom.clientModalCancelBtn?.addEventListener('click', () => {
    if (T.clients && typeof T.clients.closeClientModal === 'function') {
      T.clients.closeClientModal();
    }
  });
  dom.clientModalOverlay?.addEventListener('click', e => {
    if (e.target === dom.clientModalOverlay && T.clients && typeof T.clients.closeClientModal === 'function') {
      T.clients.closeClientModal();
    }
  });
  dom.clientForm?.addEventListener('submit', e => {
    if (T.clients && typeof T.clients.handleClientFormSubmit === 'function') {
      T.clients.handleClientFormSubmit(e);
    }
  });
  [dom.clientNameInput, dom.clientEmailInput].forEach(el => {
    el?.addEventListener('input', () => {
      el.classList.remove('has-error');
      if (dom.clientFormError && dom.clientFormError.classList.contains('visible')) {
        dom.clientFormError.textContent = '';
        dom.clientFormError.classList.remove('visible');
      }
    });
  });

  dom.clientsView?.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const clientId = btn.dataset.clientId;
    switch (action) {
      case 'new-project-for-client':
        if (window.openNewProjectForClient) window.openNewProjectForClient(clientId);
        break;
      case 'edit-client':
        if (T.clients && typeof T.clients.openClientModal === 'function') {
          T.clients.openClientModal(clientId);
        }
        break;
      case 'delete-client':
        if (T.clients && typeof T.clients.confirmDeleteClient === 'function') {
          T.clients.confirmDeleteClient(clientId);
        }
        break;
    }
  });

  dom.paymentsModalOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const action = btn.dataset.action;
      const projectId = btn.dataset.projectId;
      switch (action) {
        case 'close-payments-modal':
          if (window.closePaymentsModal) window.closePaymentsModal();
          break;
        case 'toggle-pay-project-details':
          if (window.togglePayProjectDetails) window.togglePayProjectDetails(projectId);
          break;
        case 'win-delete-pay':
          if (window.winDeletePay) window.winDeletePay(projectId, btn.dataset.paymentId);
          break;
        case 'win-add-payment':
          if (window.winAddPayment) window.winAddPayment(projectId);
          break;
        case 'quick-settle-project':
          if (window.quickSettleProject) window.quickSettleProject(projectId);
          break;
        case 'open-invoice-generator':
          if (window.openInInvoiceGenerator) window.openInInvoiceGenerator(projectId);
          break;
        case 'open-invoice-summary':
          if (window.openInvoiceSummary) window.openInvoiceSummary(projectId);
          break;
        case 'edit-from-payments':
          if (window.closePaymentsModal) window.closePaymentsModal();
          if (window.openEditProject) window.openEditProject(projectId);
          break;
      }
      return;
    }
    if (e.target === dom.paymentsModalOverlay) window.closePaymentsModal();
  });

  // ---- RESET (SKULL) BUTTON ----
  $('#resetBtn').addEventListener('click', () => {
    if (!state.projects.length) { showToast('Database is already empty'); return; }
    if (typeof T.isMobile === 'function' && T.isMobile()) {
      dom.confirmTitle.textContent = 'Reset All Studio Data';
      dom.confirmMessage.innerHTML = `<p>Clear all local and cloud projects? Export a JSON backup first.</p>`;
      dom.confirmButtons.innerHTML = `
      <button type="button" class="btn btn-ghost" data-action="close-all-modals">Keep Data</button>
      <button type="button" class="btn btn-danger" data-action="execute-reset">Reset Data</button>
    `;
    } else {
      dom.confirmTitle.textContent = 'Wipe Studio Database?';
      dom.confirmMessage.innerHTML = `
      <p style="color:#fca5a5;font-weight:600;">Danger Zone: Permanent Reset</p>
      <p style="margin-top:6px;">This will irrevocably erase all projects, expenses, and payment records from your browser.</p>
    `;
      dom.confirmButtons.innerHTML = `
      <button type="button" class="btn btn-ghost" data-action="close-all-modals">Cancel</button>
      <button type="button" class="btn btn-danger" data-action="execute-reset">Yes, Clear Everything</button>
    `;
    }
    dom.confirmModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
  });

  // Click outside to dismiss popups
  document.addEventListener('click', e => {
    if (!e.target.closest('.status-picker-wrapper')) {
      $$('.status-navbar-popup').forEach(p => p.classList.remove('open'));
    }
    if (!e.target.closest('#statusFilterDropdown')) {
      closeStatusFilterDropdown();
    }
    if (!e.target.closest('#remindersWrapper')) {
      if (T.reminders && typeof T.reminders.closeRemindersTray === 'function') {
        T.reminders.closeRemindersTray();
      }
    }
  });

  // Global keybindings
  document.addEventListener('keydown', e => {
    const activeEl = document.activeElement;
    if (e.key === 'Escape') {
      $$('.status-navbar-popup').forEach(p => p.classList.remove('open'));
      closeStatusFilterDropdown();
      if (T.reminders && typeof T.reminders.closeRemindersTray === 'function') {
        T.reminders.closeRemindersTray();
      }
      if (dom.dropletOverlay.classList.contains('open') || dom.fabBtn.classList.contains('hidden-state')) {
        closeDropletModal();
      }
      closeAllModalsInternal();
    }
    if (e.key === '/' && activeEl !== dom.searchInput && activeEl !== dom.clientSearchInput && !activeEl?.closest?.('form, input, textarea')) {
      e.preventDefault();
      if (state.currentView === 'clients' && dom.clientSearchInput) {
        dom.clientSearchInput.focus();
      } else if (dom.searchInput) {
        dom.searchInput.focus();
      }
    }
    if (e.key === '?' && !activeEl?.closest?.('form, input, textarea')) {
      e.preventDefault();
      dom.shortcutsModalOverlay.classList.add('open');
      document.body.classList.add('modal-open');
    }
    if ((e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') && !activeEl?.closest?.('form, input, textarea') && !document.body.classList.contains('modal-open')) {
      state.hasManualViewSelection = true;
      const views = ['table', 'grid', 'stats', 'clients'];
      state.currentView = views[parseInt(e.key, 10) - 1];
      if (state.currentView === 'table' || state.currentView === 'grid') state.lastListView = state.currentView;
      if (typeof persistActiveView === 'function') persistActiveView(state.currentView);
      playAudioCue('nav');
      renderAll();
    }
    if ((e.key === 'n' || e.key === 'N') && !activeEl?.closest?.('input, textarea, select') && !document.body.classList.contains('modal-open')) {
      e.preventDefault();
      window.openNewProjectModal();
    }
  });

  dom.dropletOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (btn && btn.dataset.action === 'add-preset-expense') {
      if (window.addPresetExpense) window.addPresetExpense(btn.dataset.preset);
      return;
    }
    if (e.target === dom.dropletOverlay) closeDropletModal();
  });
  dom.paymentLedgerModalOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const action = btn.dataset.action;
      if (action === 'close-payment-ledger' && window.closePaymentLedger) {
        window.closePaymentLedger();
      } else if (action === 'delete-payment-record' && window.deletePaymentRecord) {
        window.deletePaymentRecord(btn.dataset.projectId, btn.dataset.paymentId);
      }
      return;
    }
    if (e.target === dom.paymentLedgerModalOverlay) window.closePaymentLedger();
  });
  dom.confirmModalOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const action = btn.dataset.action;
      if (action === 'close-all-modals') {
        closeAllModalsInternal();
      } else if (action === 'execute-delete' && window.executeDelete) {
        window.executeDelete(btn.dataset.projectId);
      } else if (action === 'execute-delete-client' && T.clients && typeof T.clients.executeDeleteClient === 'function') {
        T.clients.executeDeleteClient(btn.dataset.clientId);
      } else if (action === 'execute-reset' && window.executeReset) {
        window.executeReset();
      }
      return;
    }
    if (e.target === dom.confirmModalOverlay) closeAllModalsInternal();
  });
  dom.dataModalOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action="close-all-modals"]');
    if (btn || e.target === dom.dataModalOverlay) closeAllModalsInternal();
  });
  dom.invoiceModalOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action]');
    if (btn) {
      const action = btn.dataset.action;
      if (action === 'close-invoice-modal' && window.closeInvoiceModal) {
        window.closeInvoiceModal();
      } else if (action === 'open-current-invoice-generator' && window.openCurrentInInvoiceGenerator) {
        window.openCurrentInInvoiceGenerator();
      } else if (action === 'print-invoice-summary') {
        window.print();
      }
      return;
    }
    if (e.target === dom.invoiceModalOverlay) window.closeInvoiceModal();
  });
  dom.shortcutsModalOverlay.addEventListener('click', e => {
    const btn = e.target.closest('[data-action="close-all-modals"]');
    if (btn || e.target === dom.shortcutsModalOverlay) closeAllModalsInternal();
  });

  function hydrateActiveUserChip(user) {
    const chip = $('#activeUserChip');
    if (!chip) return;
    const active = user || (window.LuminosityAuth && typeof window.LuminosityAuth.getActiveUser === 'function' ? window.LuminosityAuth.getActiveUser() : null);
    const studioUserId = active && active.studioUserId ? String(active.studioUserId).trim() : '';
    chip.textContent = studioUserId ? '@' + studioUserId : '';
    chip.style.display = studioUserId ? '' : 'none';
  }

  const logoutBtn = $('#logoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async () => {
      if (logoutBtn.disabled) return;
      logoutBtn.disabled = true;
      try {
        if (window.LuminosityAuth && typeof window.LuminosityAuth.logout === 'function') {
          await window.LuminosityAuth.logout({ unsubscribePush: true });
        } else {
          window.location.replace('/luminosity/login');
        }
      } finally {
        logoutBtn.disabled = false;
      }
    });
  }

  const SAFE_DEEPLINK_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
  const PENDING_PROJECT_LS_KEY = 'luminosity:pending_project_id';
  let trackerProjectsLoaded = false;
  let queuedDeepLink = null;

  function sanitizeDeepLinkId(raw) {
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    return SAFE_DEEPLINK_ID_RE.test(trimmed) ? trimmed : '';
  }

  function clearPendingDeepLinkStorage() {
    try {
      if (window.LuminosityAuth && typeof window.LuminosityAuth.clearPendingProject === 'function') {
        window.LuminosityAuth.clearPendingProject();
      } else if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(PENDING_PROJECT_LS_KEY);
      }
    } catch (_) {}
  }

  function consumePendingDeepLinkProject() {
    let projectId = '';
    try {
      const search = (window.location && typeof window.location.search === 'string') ? window.location.search : '';
      if (search) {
        const params = new URLSearchParams(search);
        const fromUrl = params.get('project');
        if (fromUrl !== null) {
          projectId = sanitizeDeepLinkId(fromUrl);
          params.delete('project');
          const nextSearch = params.toString();
          const pathname = (window.location && window.location.pathname) || '/luminosity/tracker';
          const hash = (window.location && window.location.hash) || '';
          const nextUrl = pathname + (nextSearch ? ('?' + nextSearch) : '') + hash;
          if (window.history && typeof window.history.replaceState === 'function') {
            window.history.replaceState(null, '', nextUrl);
          }
        }
      }
    } catch (_) {}

    if (!projectId) {
      try {
        if (typeof localStorage !== 'undefined') {
          projectId = sanitizeDeepLinkId(localStorage.getItem(PENDING_PROJECT_LS_KEY) || '');
        }
      } catch (_) {}
    }

    clearPendingDeepLinkStorage();
    return projectId;
  }

  function openDeepLinkedProject(projectId, alertType) {
    if (alertType === 'test') return false;
    const safeId = sanitizeDeepLinkId(projectId);
    if (!safeId) return false;

    if (!trackerProjectsLoaded) {
      queuedDeepLink = { projectId: safeId, alertType: alertType || '' };
      return false;
    }

    const found = Array.isArray(state.projects)
      ? state.projects.find(p => p && p.id === safeId)
      : null;

    if (!found) {
      showToast('That project is no longer available.', 'error');
      return false;
    }

    if (typeof window.openEditProject === 'function') {
      window.openEditProject(safeId);
      return true;
    }
    return false;
  }

  if (typeof navigator !== 'undefined' && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === 'function') {
    navigator.serviceWorker.addEventListener('message', (event) => {
      const data = event && event.data;
      if (!data || data.type !== 'luminosity:notification-click') return;
      clearPendingDeepLinkStorage();
      openDeepLinkedProject(data.projectId, data.alertType);
    });
  }

  // Automatic Cloud Fetch & Instant Boot on Login / Page Load
  async function bootTracker() {
    if (window.LuminosityAuth && typeof window.LuminosityAuth.ensureUserCacheIsolation === 'function') {
      window.LuminosityAuth.ensureUserCacheIsolation();
    }
    hydrateActiveUserChip();

    const auth = window.LuminosityAuth;
    let verifyPromise = null;
    if (auth && typeof auth.verifyServerSession === 'function') {
      verifyPromise = auth.verifyServerSession().then((res) => {
        if (res && res.valid && res.user) {
          hydrateActiveUserChip(res.user);
        }
        return res;
      }).catch(() => null);
    }

    // 1. Instant optimistic render from canonical cache if available so UI appears immediately
    let hasOptimisticData = false;
    try {
      if (typeof T.migrateLegacyLocalProjects === 'function') {
        T.migrateLegacyLocalProjects();
      }
      const projectsLsKey = (auth && typeof auth.getUserStorageKey === 'function')
        ? auth.getUserStorageKey('projects-data')
        : 'projects-data';
      const clientsLsKey = (auth && typeof auth.getUserStorageKey === 'function')
        ? auth.getUserStorageKey('clients-data')
        : 'clients-data';
      const cached = projectsLsKey ? localStorage.getItem(projectsLsKey) : null;
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.projects = parsed;
          hasOptimisticData = true;
        }
      }
      const cachedClients = clientsLsKey ? localStorage.getItem(clientsLsKey) : null;
      if (cachedClients) {
        const parsedClients = JSON.parse(cachedClients);
        if (Array.isArray(parsedClients) && parsedClients.length > 0) {
          state.clients = parsedClients;
          hasOptimisticData = true;
        }
      }
      if (typeof hydrateReminderPrefsFromCache === 'function') {
        hydrateReminderPrefsFromCache();
      }
      if (hasOptimisticData) {
        renderAll();
      }
    } catch (e) {}

    // 2. Ensure near-expiry or expired tokens are refreshed before initializing cloud sync
    if (verifyPromise && auth) {
      const nearExpiry = typeof auth.isSessionNearExpiry === 'function' && auth.isSessionNearExpiry(60);
      const needsAuth = typeof auth.isAuthenticated === 'function' && !auth.isAuthenticated();
      if (nearExpiry || needsAuth) {
        const verifyRes = await verifyPromise;
        if (verifyRes && verifyRes.valid === false) return;
      }
    }

    // 3. Automatically fetch fresh database from Supabase and re-render
    if (!hasOptimisticData) {
      renderTrackerTableSkeletons();
    }
    setTrackerLoading(true);
    try {
      await Promise.all([
        loadProjects(),
        loadClients(),
        typeof loadReminderPrefs === 'function' ? loadReminderPrefs() : Promise.resolve(),
        (window.LuminosityAudio && typeof window.LuminosityAudio.syncFromCloud === 'function')
          ? window.LuminosityAudio.syncFromCloud()
          : Promise.resolve()
      ]);
    } finally {
      setTrackerLoading(false);
    }
    renderAll();

    trackerProjectsLoaded = true;
    const pendingFromQueue = queuedDeepLink;
    queuedDeepLink = null;
    if (pendingFromQueue && pendingFromQueue.projectId) {
      consumePendingDeepLinkProject();
      openDeepLinkedProject(pendingFromQueue.projectId, pendingFromQueue.alertType);
    } else {
      const pendingId = consumePendingDeepLinkProject();
      if (pendingId) {
        openDeepLinkedProject(pendingId, '');
      }
    }

    if (window.LuminosityPush && typeof window.LuminosityPush.initOnBoot === 'function') {
      window.LuminosityPush.initOnBoot().catch(() => {});
    }
  }

  T.consumePendingDeepLinkProject = consumePendingDeepLinkProject;
  T.openDeepLinkedProject = openDeepLinkedProject;
  T.bootTracker = bootTracker;

  if (state.hasManualViewSelection && typeof persistActiveView === 'function') {
    persistActiveView(state.currentView);
  }
  syncActiveViewUI();
  bootTracker();

  // Re-sync automatically whenever the browser tab or window is focused (throttled)
  const FOCUS_SYNC_COOLDOWN_MS = 15000;
  let lastFocusSyncAt = Date.now();
  window.addEventListener('focus', async () => {
    if (window.StudioDB && window.StudioDB.state && window.StudioDB.state.isSyncing) return;
    const now = Date.now();
    if (now - lastFocusSyncAt < FOCUS_SYNC_COOLDOWN_MS) return;
    lastFocusSyncAt = now;
    setTrackerLoading(true);
    try {
      await Promise.all([
        loadProjects(),
        loadClients(),
        typeof loadReminderPrefs === 'function' ? loadReminderPrefs() : Promise.resolve()
      ]);
    } finally {
      setTrackerLoading(false);
    }
    renderAll();
  });
})(window);
