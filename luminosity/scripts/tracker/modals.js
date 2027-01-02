/**
 * LUMINOSITY PROJECT TRACKER — MODALS, LEDGERS & HANDOFFS
 *
 * Manages the droplet project form modal, payment ledger modal,
 * receivables hub window, printable summary modal, delete/reset
 * confirmations, and invoice generator page transitions.
 */

(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    $,
    $$,
    dom,
    state,
    STATUS,
    PAYMENT_METHODS,
    ICONS,
    payUid,
    escapeHTML,
    fmtMoney,
    fmtDateSingle,
    fmtDateRange,
    getProjectExpensesTotal,
    getProjectDates,
    getProjectPaidTotal,
    getProjectRemaining,
    buildProjectSeqMap,
    getProjectSeq,
    saveProject,
    saveProjects,
    showToast
  } = T;

  function renderAll() {
    if (T.renderAll) T.renderAll();
  }

  // =========================================================================
  // SEAMLESS INTEGRATION & SLIDE TRANSITION TO INVOICE GENERATOR
  // =========================================================================
  window.slideTransitionToInvoice = function (e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('nav');
    }
    const curtain = document.getElementById('slideCurtain');
    if (curtain) curtain.classList.add('active');
    setTimeout(() => {
      window.location.href = '/luminosity/invoices';
    }, 360);
  };

  window.openInInvoiceGenerator = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) {
      showToast('That project no longer exists. Nothing was sent to Invoice Studio.', 'error');
      return;
    }
    const { start } = getProjectDates(p);
    const paid = getProjectPaidTotal(p);
    const linkedClient = (p.clientId && typeof T.getClientById === 'function')
      ? T.getClientById(p.clientId)
      : null;
    const sanitizeField = (val) => {
      if (val === null || val === undefined) return '';
      const trimmed = String(val).trim();
      const lower = trimmed.toLowerCase();
      if (!trimmed || lower === 'null' || lower === 'undefined' || lower === 'nan') return '';
      return trimmed;
    };
    const sanitizeISODate = (val) => {
      const clean = sanitizeField(val);
      const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!match) return '';
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
        return '';
      }
      return clean;
    };
    const cleanTitle = sanitizeField(p.title);
    const cleanDeliverables = sanitizeField(p.deliverables);
    const rawPayment = Number(p.payment);
    const cleanPayment = Number.isFinite(rawPayment) && rawPayment > 0 ? rawPayment : 0;
    const rawPaid = Number(paid);
    const cleanPaid = Number.isFinite(rawPaid) && rawPaid > 0 ? rawPaid : 0;
    const payload = {
      projectId: p.id,
      clientId: sanitizeField(p.clientId),
      title: cleanTitle,
      clientName: sanitizeField(linkedClient && linkedClient.name) || cleanTitle,
      company: sanitizeField(linkedClient && linkedClient.company),
      phone: sanitizeField(linkedClient && linkedClient.phone),
      email: sanitizeField(linkedClient && linkedClient.email),
      deliverables: cleanDeliverables,
      projectScope: cleanDeliverables ? `${cleanTitle}\nScope: ${cleanDeliverables}` : cleanTitle,
      date: sanitizeISODate(p.pendingDate) || sanitizeISODate(start) || new Date().toISOString().slice(0, 10),
      payment: cleanPayment,
      paid: cleanPaid,
      stagedAt: Date.now()
    };
    // The invoice page reads both stores and picks the newer stagedAt, so one
    // successful write is enough to stage; only two failures block the handoff.
    let staged = false;
    try {
      const incomingLsKey = (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStorageKey === 'function')
        ? window.LuminosityAuth.getUserStorageKey('invoiceApp:incoming_project')
        : 'invoiceApp:incoming_project';
      if (incomingLsKey) {
        localStorage.setItem(incomingLsKey, JSON.stringify(payload));
        staged = true;
      }
    } catch (e) {}
    try {
      sessionStorage.setItem('invoiceApp:incoming_project', JSON.stringify(payload));
      staged = true;
    } catch (e) {}
    if (!staged) {
      showToast('Could not send the project to Invoice Studio: browser storage is unavailable or full.', 'error');
      return;
    }
    window.slideTransitionToInvoice();
  };

  window.openCurrentInInvoiceGenerator = function () {
    if (state.activeInvoiceProjectId) {
      window.openInInvoiceGenerator(state.activeInvoiceProjectId);
    }
  };

  // =========================================================================
  // WATER DROPLET MORPHING ANIMATION ENGINE (FAB -> INPUT DIALOG)
  // =========================================================================
  function triggerDropletSplash(x, y) {
    const ring = document.createElement('div');
    ring.className = 'droplet-splash-ring';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), 800);
  }

  let dropletOpenTimer = null;
  let dropletCloseTimer = null;
  let lastAutoClientTitle = '';

  function handleProjectClientSelectChange() {
    const selectedId = dom.projectClientSelect ? dom.projectClientSelect.value : '';
    if (T.clients && typeof T.clients.updateProjectClientHint === 'function') {
      T.clients.updateProjectClientHint(selectedId);
    }
    const client = (selectedId && typeof T.getClientById === 'function') ? T.getClientById(selectedId) : null;
    if (client && dom.titleInput) {
      const current = dom.titleInput.value.trim();
      if (!current || current === lastAutoClientTitle) {
        dom.titleInput.value = client.name || '';
        lastAutoClientTitle = client.name || '';
      }
    } else if (!client) {
      lastAutoClientTitle = '';
    }
  }

  function openDropletModal() {
    clearTimeout(dropletCloseTimer);
    dropletCloseTimer = null;
    clearTimeout(dropletOpenTimer);
    const rect = dom.fabBtn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;

    triggerDropletSplash(cx, cy);
    dom.fabBtn.classList.add('hidden-state');

    dropletOpenTimer = setTimeout(() => {
      dropletOpenTimer = null;
      dom.dropletOverlay.classList.remove('closing');
      dom.dropletOverlay.classList.add('open');
      document.body.classList.add('modal-open');
    }, 120);
  }

  function closeDropletModal() {
    if (dropletOpenTimer) {
      clearTimeout(dropletOpenTimer);
      dropletOpenTimer = null;
      dom.dropletOverlay.classList.remove('open', 'closing');
      document.body.classList.remove('modal-open');
      state.editingId = null;
      dom.fabBtn.classList.remove('hidden-state');
      return;
    }
    if (!dom.dropletOverlay.classList.contains('open')) return;
    clearTimeout(dropletCloseTimer);
    dom.dropletOverlay.classList.add('closing');
    dropletCloseTimer = setTimeout(() => {
      dropletCloseTimer = null;
      dom.dropletOverlay.classList.remove('open', 'closing');
      document.body.classList.remove('modal-open');
      state.editingId = null;
      dom.fabBtn.classList.remove('hidden-state');
    }, 320);
  }

  window.openNewProjectModal = function () {
    state.editingId = null;
    dom.modalTitle.textContent = 'New Project';
    dom.projectForm.reset();
    dom.expenseItemsContainer.innerHTML = '';
    setModalStatus('upcoming');
    dom.modalStartDate.value = '';
    dom.modalEndDate.value = '';
    dom.modalEndDate.min = '';
    lastAutoClientTitle = '';
    if (T.clients && typeof T.clients.populateProjectClientSelect === 'function') {
      T.clients.populateProjectClientSelect('');
    }
    updateModalCalculations();
    openDropletModal();
    setTimeout(() => dom.titleInput.focus(), 400);
  };

  window.openNewProjectForClient = function (clientId) {
    state.editingId = null;
    dom.modalTitle.textContent = 'New Project';
    dom.projectForm.reset();
    dom.expenseItemsContainer.innerHTML = '';
    setModalStatus('upcoming');
    dom.modalStartDate.value = '';
    dom.modalEndDate.value = '';
    dom.modalEndDate.min = '';
    lastAutoClientTitle = '';
    if (T.clients && typeof T.clients.populateProjectClientSelect === 'function') {
      T.clients.populateProjectClientSelect(clientId || '');
    }
    const client = (clientId && typeof T.getClientById === 'function') ? T.getClientById(clientId) : null;
    if (client && dom.titleInput) {
      dom.titleInput.value = client.name || '';
      lastAutoClientTitle = client.name || '';
    }
    updateModalCalculations();
    openDropletModal();
    setTimeout(() => dom.titleInput.focus(), 400);
  };

  window.openEditProject = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    state.editingId = id;
    dom.modalTitle.textContent = 'Edit Project';
    dom.titleInput.value = p.title || '';
    const linkedClient = (p.clientId && typeof T.getClientById === 'function') ? T.getClientById(p.clientId) : null;
    lastAutoClientTitle = (linkedClient && p.title === linkedClient.name) ? linkedClient.name : '';
    if (T.clients && typeof T.clients.populateProjectClientSelect === 'function') {
      T.clients.populateProjectClientSelect(p.clientId || '');
    }
    dom.deliverablesInput.value = p.deliverables || '';
    dom.paymentInput.value = p.payment || '';
    const { start, end } = getProjectDates(p);
    dom.modalStartDate.value = start || '';
    dom.modalEndDate.value = (end !== start) ? end : '';
    dom.modalEndDate.min = start || '';
    dom.expenseItemsContainer.innerHTML = '';
    if (Array.isArray(p.expenseItems) && p.expenseItems.length > 0) {
      p.expenseItems.forEach(i => addExpenseItemRow(i.title, i.amount));
    } else if (Number(p.expenses) > 0) {
      addExpenseItemRow('General Expenses', p.expenses);
    }
    setModalStatus(p.status || 'upcoming');
    updateModalCalculations();
    openDropletModal();
    setTimeout(() => dom.titleInput.focus(), 400);
  };

  // Duplicate / Clone Project Feature
  window.duplicateProject = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    state.editingId = null;
    dom.modalTitle.textContent = 'Duplicate Project';
    dom.titleInput.value = (p.title || '') + ' (Copy)';
    lastAutoClientTitle = '';
    if (T.clients && typeof T.clients.populateProjectClientSelect === 'function') {
      T.clients.populateProjectClientSelect(p.clientId || '');
    }
    dom.deliverablesInput.value = p.deliverables || '';
    dom.paymentInput.value = p.payment || '';
    const { start, end } = getProjectDates(p);
    dom.modalStartDate.value = start || '';
    dom.modalEndDate.value = (end !== start) ? end : '';
    dom.modalEndDate.min = start || '';
    dom.expenseItemsContainer.innerHTML = '';
    if (Array.isArray(p.expenseItems) && p.expenseItems.length > 0) {
      p.expenseItems.forEach(i => addExpenseItemRow(i.title, i.amount));
    }
    setModalStatus('upcoming');
    updateModalCalculations();
    openDropletModal();
    showToast('Duplicated project configuration', 'success');
    setTimeout(() => dom.titleInput.focus(), 400);
  };

  // Expense items builder
  function addExpenseItemRow(title = '', amount = '') {
    const row = document.createElement('div');
    row.className = 'expense-builder-row';
    row.innerHTML = `
      <input type="text" class="form-control expense-title-input" placeholder="Expense description" value="${escapeHTML(title)}">
      <input type="number" class="form-control expense-amount-input" min="0" step="0.01" placeholder="₹ Amount" value="${escapeHTML(amount)}">
      <button type="button" class="btn-icon-del" title="Remove" aria-label="Remove expense item">&times;</button>
    `;
    row.querySelector('.btn-icon-del').addEventListener('click', () => {
      row.remove();
      updateModalCalculations();
    });
    row.querySelector('.expense-amount-input').addEventListener('input', updateModalCalculations);
    row.querySelector('.expense-title-input').addEventListener('input', updateModalCalculations);
    dom.expenseItemsContainer.appendChild(row);
    updateModalCalculations();
    return row;
  }

  window.addPresetExpense = function (category) {
    const row = addExpenseItemRow(category, '');
    const amtInput = row.querySelector('.expense-amount-input');
    if (amtInput) amtInput.focus();
  };

  function getModalExpenseItems() {
    return $$('.expense-builder-row', dom.expenseItemsContainer).map(r => ({
      title: r.querySelector('.expense-title-input').value.trim(),
      amount: parseFloat(r.querySelector('.expense-amount-input').value) || 0
    })).filter(i => i.amount > 0 || (i.title && i.amount > 0));
  }

  function updateModalCalculations() {
    const payment = parseFloat(dom.paymentInput.value) || 0;
    const items = getModalExpenseItems();
    const totalExp = items.reduce((a, i) => a + i.amount, 0);
    const profit = payment - totalExp;
    dom.modalTotalExpensesLabel.textContent = 'Total: ' + fmtMoney(totalExp);
    dom.modalProfitPreview.textContent = fmtMoney(profit);
    dom.modalProfitPreview.style.color = profit >= 0 ? 'var(--accent)' : '#f87171';
  }

  function getModalStatus() {
    const a = $('.status-opt.active');
    return a ? a.dataset.status : 'upcoming';
  }

  function setModalStatus(st) {
    $$('.status-opt').forEach(b => b.classList.toggle('active', b.dataset.status === st));
  }

  // =========================================================================
  // DEDICATED PAYMENT LEDGER & AUTO-COMPLETION SYSTEM
  // =========================================================================
  window.openPaymentRecorder = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    state.activePaymentProjectId = id;
    state.activeInvoiceProjectId = id;
    if (!Array.isArray(p.paymentRecords)) p.paymentRecords = [];

    const total = Number(p.payment) || 0;
    const paid = getProjectPaidTotal(p);
    const remaining = Math.max(0, total - paid);
    const paidPct = total > 0 ? Math.min(100, Math.round(paid / total * 100)) : (paid > 0 ? 100 : 0);
    const today = new Date().toISOString().slice(0, 10);

    $('#payLedgerTitle').textContent = p.title;
    $('#payLedgerSubtitle').textContent = `Payment records & receivables ledger (Status: ${(STATUS[p.status] || STATUS.upcoming).label})`;
    $('#payLedgerQuotation').textContent = fmtMoney(total);
    $('#payLedgerCollected').textContent = fmtMoney(paid);
    $('#payLedgerRemaining').textContent = remaining > 0 ? fmtMoney(remaining) : 'Settled';
    $('#payLedgerRemaining').style.color = remaining > 0 ? 'var(--accent)' : 'var(--status-completed)';
    $('#payLedgerProgressPct').textContent = `${paidPct}%`;
    $('#payLedgerProgressBar').style.width = `${paidPct}%`;
    $('#payLedgerProgressBar').style.background = paidPct >= 100 ? 'var(--status-completed)' : 'var(--accent)';

    $('#payLedgerRecordCount').textContent = `${p.paymentRecords.length} records`;

    // Render Transaction Log
    const safeId = escapeHTML(p.id);
    const historyList = $('#payLedgerHistoryList');
    if (p.paymentRecords.length > 0) {
      historyList.innerHTML = p.paymentRecords.map(r => {
        const safePayId = escapeHTML(r.id);
        return `
        <div class="pay-record-row">
          <span class="pr-date">${escapeHTML(fmtDateSingle(r.date))}</span>
          <span class="pr-method">${escapeHTML(r.method || 'UPI')}</span>
          <span class="pr-note" title="${escapeHTML(r.note || '')}">${escapeHTML(r.note || '—')}</span>
          <span class="pr-amt">${fmtMoney(r.amount)}</span>
          <button type="button" class="btn-icon-del pay-record-del-btn" title="Delete Record" aria-label="Delete payment record" data-action="delete-payment-record" data-project-id="${safeId}" data-payment-id="${safePayId}">&times;</button>
        </div>
      `;
      }).join('');
    } else {
      historyList.innerHTML = `<div style="font-size:12px;color:var(--text-muted);font-family:var(--font-mono);padding:8px 0;text-align:center;">No payment installments recorded yet.</div>`;
    }

    // Populate Payment Methods
    const methodSelect = $('#payLedgerMethodSelect');
    methodSelect.innerHTML = PAYMENT_METHODS.map(m => `<option value="${m}">${m}</option>`).join('');

    // Setup input fields
    $('#payLedgerAmtInput').value = remaining > 0 ? remaining : '';
    $('#payLedgerDateInput').value = today;
    $('#payLedgerNoteInput').value = '';

    // Fast buttons
    $('#payLedgerAdvance50Btn').onclick = () => {
      const half = Math.round((total * 0.5) * 100) / 100;
      $('#payLedgerAmtInput').value = half;
      $('#payLedgerNoteInput').value = '50% Advance Payment';
    };
    $('#payLedgerFillFullBtn').onclick = () => {
      $('#payLedgerAmtInput').value = remaining > 0 ? remaining : total;
      $('#payLedgerNoteInput').value = 'Full Balance Settlement';
    };

    $('#payLedgerSubmitBtn').onclick = () => window.submitModalPayment(p.id);
    $('#payLedgerPrintBtn').onclick = () => {
      window.closePaymentLedger();
      window.openInvoiceSummary(p.id);
    };
    $('#payLedgerGenOfficialInvoiceBtn').onclick = () => {
      window.closePaymentLedger();
      window.openInInvoiceGenerator(p.id);
    };

    dom.paymentLedgerModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
  };

  window.closePaymentLedger = function () {
    dom.paymentLedgerModalOverlay.classList.remove('open');
    if (!dom.dropletOverlay.classList.contains('open') && !dom.paymentsModalOverlay.classList.contains('open')) {
      document.body.classList.remove('modal-open');
    }
  };

  window.submitModalPayment = async function (projectId) {
    const p = state.projects.find(x => x.id === projectId);
    if (!p) return;
    const amt = parseFloat($('#payLedgerAmtInput').value) || 0;
    const date = $('#payLedgerDateInput').value;
    const method = $('#payLedgerMethodSelect').value;
    const note = ($('#payLedgerNoteInput').value || '').trim();

    if (amt <= 0) { showToast('Please enter a valid payment amount', 'error'); return; }
    if (!date) { showToast('Please select a payment date', 'error'); return; }

    if (!Array.isArray(p.paymentRecords)) p.paymentRecords = [];
    p.paymentRecords.push({
      id: payUid(),
      amount: amt,
      date: date,
      method: method,
      note: note,
      createdAt: Date.now()
    });
    p.updatedAt = Date.now();

    // AUTO-COMPLETE CHECK
    const totalFee = Number(p.payment) || 0;
    const paidTotal = getProjectPaidTotal(p);

    if (totalFee > 0 && paidTotal >= totalFee && p.status !== 'completed') {
      p.status = 'completed';
      showToast(`Payments complete! Marked "${p.title}" as Completed!`, 'success');
    } else {
      showToast(`Recorded ${fmtMoney(amt)} payment via ${method}`, 'success');
    }

    await saveProject(p);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('save');
    }
    renderAll();
    if (dom.paymentsModalOverlay.classList.contains('open')) renderPaymentsModal();
    window.openPaymentRecorder(projectId);
  };

  window.deletePaymentRecord = async function (projectId, payId) {
    const p = state.projects.find(x => x.id === projectId);
    if (!p || !Array.isArray(p.paymentRecords)) return;
    p.paymentRecords = p.paymentRecords.filter(r => r.id !== payId);
    p.updatedAt = Date.now();
    await saveProject(p);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('delete');
    }
    renderAll();
    if (dom.paymentsModalOverlay.classList.contains('open')) renderPaymentsModal();
    if (dom.paymentLedgerModalOverlay.classList.contains('open')) window.openPaymentRecorder(projectId);
    showToast('Payment record removed');
  };

  // =========================================================================
  // OUTSTANDING PAYMENTS & RECEIVABLES WINDOW LOGIC
  // =========================================================================
  window.togglePayProjectDetails = function (id) {
    if (state.expandedPayProjectIds.has(id)) state.expandedPayProjectIds.delete(id);
    else state.expandedPayProjectIds.add(id);
    const card = Array.from(document.querySelectorAll('.pay-project-card')).find(el => el.dataset.payId === id) || null;
    if (card) {
      const isExpanded = state.expandedPayProjectIds.has(id);
      card.classList.toggle('expanded', isExpanded);
      const btn = card.querySelector('.pay-project-summary');
      if (btn) btn.setAttribute('aria-expanded', String(isExpanded));
    } else {
      renderPaymentsModal();
    }
  };

  function renderPaymentsModal() {
    const seqMap = buildProjectSeqMap();
    const pendingProjects = state.projects.filter(p => {
      const total = Number(p.payment) || 0;
      const paid = getProjectPaidTotal(p);
      return total > paid;
    });
    const settledProjects = state.projects.filter(p => {
      const total = Number(p.payment) || 0;
      const paid = getProjectPaidTotal(p);
      return total > 0 && paid >= total;
    });

    const totalPendingSum = pendingProjects.reduce((a, p) => a + getProjectRemaining(p), 0);
    const totalCollectedSum = state.projects.reduce((a, p) => a + getProjectPaidTotal(p), 0);

    $('#winKpiPending').textContent = fmtMoney(totalPendingSum);
    $('#winKpiCollected').textContent = fmtMoney(totalCollectedSum);
    $('#winKpiCount').textContent = pendingProjects.length + (pendingProjects.length === 1 ? ' project' : ' projects');

    let displayList = [];
    if (state.payWindowFilter === 'pending') displayList = pendingProjects;
    else if (state.payWindowFilter === 'settled') displayList = settledProjects;
    else displayList = state.projects.filter(p => (Number(p.payment) || 0) > 0);

    if (state.payWindowSearch.trim()) {
      const q = state.payWindowSearch.trim().toLowerCase();
      displayList = displayList.filter(s => (s.title || '').toLowerCase().includes(q) || (s.deliverables || '').toLowerCase().includes(q));
    }

    if (!displayList.length) {
      dom.paymentsListContainer.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${ICONS.checkLg}</div>
          <div class="empty-title">${state.payWindowFilter === 'pending' ? 'All Payments Settled!' : 'No Projects Found'}</div>
          <div class="empty-desc">${state.payWindowFilter === 'pending' ? 'You have zero pending receivables across all projects.' : 'No projects matching the search or filter.'}</div>
        </div>
      `;
      return;
    }

    const today = new Date().toISOString().slice(0, 10);

    dom.paymentsListContainer.innerHTML = displayList.map(p => {
      const total = Number(p.payment) || 0;
      const paid = getProjectPaidTotal(p);
      const remaining = Math.max(0, total - paid);
      const paidPct = total > 0 ? Math.min(100, Math.round(paid / total * 100)) : 0;
      const isSettled = paid >= total && total > 0;
      const { start, end } = getProjectDates(p);
      const seq = seqMap.get(p.id) || '001';
      const st = STATUS[p.status] || STATUS.upcoming;
      const isExpanded = state.expandedPayProjectIds.has(p.id);
      const records = Array.isArray(p.paymentRecords) ? p.paymentRecords : [];

      const safeId = escapeHTML(p.id);
      return `
        <div class="pay-project-card ${isSettled ? 'settled' : 'pending'}${isExpanded ? ' expanded' : ''}" data-pay-id="${safeId}">
          <button type="button" class="pay-project-summary" aria-expanded="${isExpanded}" data-action="toggle-pay-project-details" data-project-id="${safeId}">
            <div class="pay-project-main">
              <div class="pay-project-title-row">
                <span class="pay-project-seq">#${seq}</span>
                <span class="pay-project-title">${escapeHTML(p.title)}</span>
              </div>
              <div class="pay-project-meta">
                <span>${escapeHTML(fmtDateRange(start, end))}</span>
                <span>&bull;</span>
                <span style="color:${st.color};">${st.label}</span>
                ${records.length ? `<span>&bull;</span><span>${records.length} payment${records.length === 1 ? '' : 's'}</span>` : ''}
              </div>
            </div>
            <div class="pay-summary-right">
              <span class="pay-summary-due" style="color:${remaining > 0 ? 'var(--status-pending)' : 'var(--status-completed)'};">
                ${remaining > 0 ? `${fmtMoney(remaining)} due` : `Settled ${ICONS.check}`}
              </span>
              <span class="pay-summary-sub">${fmtMoney(paid)} / ${fmtMoney(total)} (${paidPct}%)</span>
              <div class="pay-summary-bar">
                <div class="pay-summary-bar-fill" style="width:${paidPct}%;background:${isSettled ? 'var(--status-completed)' : 'var(--accent)'};"></div>
              </div>
            </div>
            <span class="pay-expand-chevron" title="View payment details">${ICONS.chevronDown}</span>
          </button>

          <div class="pay-project-details">
            <div class="pay-project-details-inner">
              <div class="pay-project-details-body">
                <div class="pay-figures-grid">
                  <div class="pay-figure-item">
                    <span class="pay-figure-label">Total Fee</span>
                    <span class="pay-figure-val">${fmtMoney(total)}</span>
                  </div>
                  <div class="pay-figure-item">
                    <span class="pay-figure-label">Collected</span>
                    <span class="pay-figure-val" style="color:var(--status-completed);">${fmtMoney(paid)}</span>
                  </div>
                  <div class="pay-figure-item">
                    <span class="pay-figure-label">Remaining</span>
                    <span class="pay-figure-val" style="color:${remaining > 0 ? 'var(--status-pending)' : 'var(--status-completed)'};display:inline-flex;align-items:center;gap:4px;">${remaining > 0 ? fmtMoney(remaining) : `Settled ${ICONS.check}`}</span>
                  </div>
                </div>

                ${records.length ? `
                  <div class="pay-history-container">
                    <div class="pay-history-title"><span>Payment History</span><span>${records.length} record${records.length === 1 ? '' : 's'}</span></div>
                    ${records.map(r => {
                      const safePayId = escapeHTML(r.id);
                      return `
                      <div class="pay-record-row">
                        <span class="pr-date">${escapeHTML(fmtDateSingle(r.date))}</span>
                        <span class="pr-method">${escapeHTML(r.method || 'UPI')}</span>
                        <span class="pr-note" title="${escapeHTML(r.note || '')}">${escapeHTML(r.note || '—')}</span>
                        <span class="pr-amt">${fmtMoney(r.amount)}</span>
                        <button type="button" class="btn-icon-del pay-record-del-btn" title="Delete" aria-label="Delete payment record" data-action="win-delete-pay" data-project-id="${safeId}" data-payment-id="${safePayId}">&times;</button>
                      </div>
                    `;
                    }).join('')}
                  </div>` : `<div style="font-size:12px;color:var(--text-muted);font-style:italic;">No installments logged yet.</div>`}

                <div class="quick-pay-form">
                  <input type="number" class="form-control" id="winAmt_${safeId}" min="0.01" step="0.01" placeholder="₹ Amount" value="${remaining > 0 ? remaining : ''}">
                  <input type="date" class="form-control" id="winDate_${safeId}" value="${today}">
                  <select class="form-control" id="winMethod_${safeId}">
                    ${PAYMENT_METHODS.map(m => `<option value="${m}">${m}</option>`).join('')}
                  </select>
                  <input type="text" class="form-control" id="winNote_${safeId}" placeholder="Ref / note">
                  <button type="button" class="btn btn-primary btn-sm" data-action="win-add-payment" data-project-id="${safeId}">
                    + Record Pay
                  </button>
                  ${remaining > 0 ? `<button type="button" class="btn btn-sm btn-ghost" style="color:var(--accent);border-color:var(--border-accent);" title="Quickly settle the full ${fmtMoney(remaining)} balance" data-action="quick-settle-project" data-project-id="${safeId}">${ICONS.zap} Settle All</button>` : ''}
                </div>

                <div class="pay-details-actions">
                  <button type="button" class="btn btn-sm btn-primary" data-action="open-invoice-generator" data-project-id="${safeId}">
                    ${ICONS.invoice} Official Invoice ${ICONS.arrowUpRight}
                  </button>
                  <button type="button" class="btn btn-sm btn-ghost" data-action="open-invoice-summary" data-project-id="${safeId}">
                    Summary
                  </button>
                  <button type="button" class="btn btn-sm btn-ghost" data-action="edit-from-payments" data-project-id="${safeId}">
                    ${ICONS.edit} Edit Details
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  window.winAddPayment = async function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    const amtEl = document.getElementById(`winAmt_${id}`);
    const dateEl = document.getElementById(`winDate_${id}`);
    const methodEl = document.getElementById(`winMethod_${id}`);
    const noteEl = document.getElementById(`winNote_${id}`);

    const amt = parseFloat(amtEl ? amtEl.value : 0) || 0;
    const date = dateEl ? dateEl.value : '';
    const method = methodEl ? methodEl.value : 'UPI';
    const note = (noteEl ? noteEl.value : '').trim();

    if (amt <= 0) { showToast('Enter valid amount', 'error'); return; }
    if (!date) { showToast('Pick a date', 'error'); return; }

    if (!Array.isArray(p.paymentRecords)) p.paymentRecords = [];
    p.paymentRecords.push({ id: payUid(), amount: amt, date: date, method: method, note: note, createdAt: Date.now() });
    p.updatedAt = Date.now();

    const total = Number(p.payment) || 0;
    const paid = getProjectPaidTotal(p);
    if (paid >= total && total > 0 && p.status !== 'completed') {
      p.status = 'completed';
      showToast(`Marked "${p.title}" as Completed!`, 'success');
    } else {
      showToast(`Logged ${fmtMoney(amt)} for ${p.title}`, 'success');
    }

    await saveProject(p);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('save');
    }
    renderAll();
    renderPaymentsModal();
  };

  window.quickSettleProject = async function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    const remaining = getProjectRemaining(p);
    if (remaining <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    if (!Array.isArray(p.paymentRecords)) p.paymentRecords = [];
    p.paymentRecords.push({ id: payUid(), amount: remaining, date: today, method: 'UPI', note: 'Full Balance Settlement', createdAt: Date.now() });
    p.status = 'completed';
    p.updatedAt = Date.now();
    await saveProject(p);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('save');
    }
    renderAll();
    renderPaymentsModal();
    showToast(`Settled ${fmtMoney(remaining)} & Marked as Completed!`, 'success');
  };

  window.winDeletePay = async function (pid, payId) {
    const p = state.projects.find(x => x.id === pid);
    if (!p || !Array.isArray(p.paymentRecords)) return;
    p.paymentRecords = p.paymentRecords.filter(r => r.id !== payId);
    p.updatedAt = Date.now();
    await saveProject(p);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('delete');
    }
    renderAll();
    renderPaymentsModal();
    showToast('Payment removed');
  };

  window.openPaymentsModal = function () {
    renderPaymentsModal();
    dom.paymentsModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
    setTimeout(() => { if (dom.winSearchInput) dom.winSearchInput.focus(); }, 300);
  };

  window.closePaymentsModal = function () {
    dom.paymentsModalOverlay.classList.remove('open');
    document.body.classList.remove('modal-open');
  };

  // =========================================================================
  // PRINTABLE INVOICE / SUMMARY GENERATOR
  // =========================================================================
  window.openInvoiceSummary = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    state.activeInvoiceProjectId = id;
    const total = Number(p.payment) || 0;
    const expTotal = getProjectExpensesTotal(p);
    const netProfit = total - expTotal;
    const paid = getProjectPaidTotal(p);
    const balance = Math.max(0, total - paid);
    const { start, end } = getProjectDates(p);
    $('#invProjectSeq').textContent = `PROJECT #${getProjectSeq(id)}`;
    $('#invDateGenerated').textContent = fmtDateSingle(new Date().toISOString().slice(0, 10));
    $('#invClientTitle').textContent = p.title;
    $('#invProjectDates').textContent = fmtDateRange(start, end);
    $('#invDeliverables').textContent = p.deliverables || 'As per project agreement';

    // Build items table
    let rows = `<tr><td><strong>Production, Editing &amp; Studio Services</strong><br><span style="color:#7a7568;font-size:12px;">Agreed Contract Quotation</span></td><td style="text-align:right;font-weight:700;">${fmtMoney(total)}</td></tr>`;

    if (Array.isArray(p.expenseItems) && p.expenseItems.length > 0) {
      p.expenseItems.forEach(i => {
        rows += `<tr><td style="color:#7a7568;">Expense: ${escapeHTML(i.title || 'Item')}</td><td style="text-align:right;color:#7a7568;">-${fmtMoney(i.amount)}</td></tr>`;
      });
    }

    if (Array.isArray(p.paymentRecords) && p.paymentRecords.length > 0) {
      p.paymentRecords.forEach(r => {
        rows += `<tr><td style="color:#2f855a;">Payment Received (${escapeHTML(fmtDateSingle(r.date))} via ${escapeHTML(r.method || 'UPI')})</td><td style="text-align:right;color:#2f855a;">-${fmtMoney(r.amount)}</td></tr>`;
      });
    }

    $('#invTableBody').innerHTML = rows;
    $('#invTotalQuoted').textContent = fmtMoney(total);
    $('#invTotalExpenses').textContent = fmtMoney(expTotal);
    $('#invNetProfit').textContent = fmtMoney(netProfit);
    $('#invTotalCollected').textContent = fmtMoney(paid);
    $('#invBalanceDue').textContent = balance > 0 ? fmtMoney(balance) : 'PAID IN FULL';
    $('#invBalanceDue').style.color = balance > 0 ? '#b9803c' : '#2f855a';

    dom.invoiceModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
  };

  window.closeInvoiceModal = function () {
    dom.invoiceModalOverlay.classList.remove('open');
    document.body.classList.remove('modal-open');
  };

  // ---- DELETE PROJECT & RESET ----
  window.confirmDeleteProject = function (id) {
    const p = state.projects.find(x => x.id === id);
    if (!p) return;
    const safeId = escapeHTML(id);
    const safeTitle = escapeHTML(p.title);
    dom.confirmTitle.textContent = 'Delete Project';
    if (typeof T.isMobile === 'function' && T.isMobile()) {
      dom.confirmMessage.innerHTML = `<p>Permanently delete "${safeTitle}" and its payment records? This cannot be undone.</p>`;
      dom.confirmButtons.innerHTML = `
      <button type="button" class="btn btn-ghost" data-action="close-all-modals">Keep Project</button>
      <button type="button" class="btn btn-danger" data-action="execute-delete" data-project-id="${safeId}">Delete Project</button>
    `;
    } else {
      dom.confirmMessage.innerHTML = `<p>Are you sure you want to permanently delete <strong>"${safeTitle}"</strong>?</p><p style="color:var(--text-muted);font-size:12px;margin-top:6px;">This will remove all associated itemized expenses and payment records.</p>`;
      dom.confirmButtons.innerHTML = `
      <button type="button" class="btn btn-ghost" data-action="close-all-modals">Cancel</button>
      <button type="button" class="btn btn-danger" data-action="execute-delete" data-project-id="${safeId}">Delete Forever</button>
    `;
    }
    dom.confirmModalOverlay.classList.add('open');
    document.body.classList.add('modal-open');
  };

  window.executeDelete = async function (id) {
    state.projects = state.projects.filter(x => x.id !== id);
    let ok = true;
    if (window.StudioDB) {
      ok = await window.StudioDB.deleteProject(id);
    } else {
      ok = await saveProjects();
    }
    closeAllModalsInternal();
    renderAll();
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('delete');
    }
    if (ok) {
      showToast('Project deleted');
    } else {
      showToast('Deleted locally, but cloud sync failed', 'error');
    }
  };

  window.executeReset = async function () {
    state.projects = [];
    const ok = window.StudioDB && window.StudioDB.clearAllProjects
      ? await window.StudioDB.clearAllProjects()
      : await saveProjects();
    closeAllModalsInternal();
    renderAll();
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('delete');
    }
    if (ok) {
      showToast('All projects cleared');
    } else {
      showToast('Cleared locally, but cloud wipe failed', 'error');
    }
  };

  // Close all modal instances cleanly
  function closeAllModalsInternal() {
    clearTimeout(dropletOpenTimer);
    dropletOpenTimer = null;
    clearTimeout(dropletCloseTimer);
    dropletCloseTimer = null;
    dom.dropletOverlay.classList.remove('open', 'closing');
    dom.paymentLedgerModalOverlay.classList.remove('open');
    dom.confirmModalOverlay.classList.remove('open');
    dom.dataModalOverlay.classList.remove('open');
    dom.paymentsModalOverlay.classList.remove('open');
    dom.invoiceModalOverlay.classList.remove('open');
    dom.shortcutsModalOverlay.classList.remove('open');
    if (dom.clientModalOverlay) dom.clientModalOverlay.classList.remove('open');
    document.body.classList.remove('modal-open');
    state.editingId = null;
    state.editingClientId = null;
    dom.fabBtn.classList.remove('hidden-state');
  }
  window.closeAllModals = closeAllModalsInternal;

  T.modals = {
    triggerDropletSplash,
    openDropletModal,
    closeDropletModal,
    handleProjectClientSelectChange,
    addExpenseItemRow,
    getModalExpenseItems,
    updateModalCalculations,
    getModalStatus,
    setModalStatus,
    renderPaymentsModal,
    closeAllModalsInternal
  };
})(window);
