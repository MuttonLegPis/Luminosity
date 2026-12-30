/**
 * LUMINOSITY PROJECT TRACKER — CLIENT DIRECTORY CONTROLLER
 *
 * Manages Client Directory rendering, search filtering, Add/Edit Client modal
 * validation & persistence, Delete Client confirmation, and #projectClientSelect.
 */

(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    dom,
    state,
    ICONS,
    CLIENTS_STORAGE_KEY,
    clientUid,
    escapeHTML,
    fmtMoney,
    getClientById,
    getClientUsageCounts,
    getFilteredClients,
    saveClient,
    saveProjects,
    showToast
  } = T;

  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function renderAll() {
    if (T.renderAll) T.renderAll();
  }

  function clearClientFormError() {
    if (dom.clientFormError) {
      dom.clientFormError.textContent = '';
      dom.clientFormError.classList.remove('visible');
    }
    if (dom.clientNameInput) dom.clientNameInput.classList.remove('has-error');
    if (dom.clientEmailInput) dom.clientEmailInput.classList.remove('has-error');
  }

  function showClientFormError(message, focusEl) {
    if (dom.clientFormError) {
      dom.clientFormError.textContent = message;
      dom.clientFormError.classList.add('visible');
    }
    if (focusEl) {
      focusEl.classList.add('has-error');
      if (typeof focusEl.focus === 'function') focusEl.focus();
    }
  }

  function getClientBilledTotal(clientId) {
    if (!clientId || !Array.isArray(state.projects)) return 0;
    return state.projects.reduce((sum, p) => {
      if (p && p.clientId === clientId) {
        return sum + (Number(p.payment) || 0);
      }
      return sum;
    }, 0);
  }

  function renderClientMobileCard(c) {
    const safeId = escapeHTML(c.id || '');
    const rawName = c.name || 'Unnamed Client';
    const safeName = escapeHTML(rawName);
    const companyText = String(c.company || '').trim();
    const emailText = String(c.email || '').trim();
    const phoneText = String(c.phone || '').trim();

    const { projectCount } = getClientUsageCounts(c.id);
    const projectLabel = projectCount === 1 ? '1 project' : `${projectCount} projects`;
    const billedTotal = getClientBilledTotal(c.id);
    const fmt = typeof fmtMoney === 'function' ? fmtMoney : (n) => String(n);
    const billedFormatted = fmt(billedTotal);

    const telDigits = phoneText.replace(/[^0-9+]/g, '');
    const telChip = telDigits
      ? `<a class="m-contact-chip" href="tel:${escapeHTML(telDigits)}">${ICONS.phone}<span>${escapeHTML(phoneText)}</span></a>`
      : '';
    const mailtoAddr = emailText ? encodeURIComponent(emailText).replace(/%40/g, '@') : '';
    const mailChip = mailtoAddr
      ? `<a class="m-contact-chip" href="mailto:${escapeHTML(mailtoAddr)}">${ICONS.mail}<span>${escapeHTML(emailText)}</span></a>`
      : '';
    const chipsHTML = (telChip || mailChip)
      ? `<div class="m-client-chips">${telChip}${mailChip}</div>`
      : '';

    return `<article class="client-card m-card" data-client-id="${safeId}">
      <div class="m-card-head">
        <h3 class="client-name m-client-name">${safeName}</h3>
        <button type="button" class="m-icon-btn m-card-more-btn" data-action="open-client-menu" data-client-id="${safeId}" aria-label="More actions for ${safeName}" aria-expanded="false">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
        </button>
      </div>
      ${companyText ? `<div class="m-client-company">${escapeHTML(companyText)}</div>` : ''}
      <div class="m-client-stats">${escapeHTML(projectLabel)} • ${escapeHTML(billedFormatted)} billed</div>
      ${chipsHTML}
      <div class="m-card-actions">
        <button type="button" class="btn m-card-btn" data-action="edit-client" data-client-id="${safeId}">${ICONS.edit} Edit Client</button>
        <button type="button" class="btn m-card-btn btn-danger" data-action="delete-client" data-client-id="${safeId}">${ICONS.trash} Delete Client</button>
      </div>
    </article>`;
  }

  function renderClientCard(c) {
    if (typeof T.isMobile === 'function' && T.isMobile()) {
      return renderClientMobileCard(c);
    }
    const safeId = escapeHTML(c.id || '');
    const rawName = c.name || 'Unnamed Client';
    const safeName = escapeHTML(rawName);
    const companyText = String(c.company || '').trim();
    const emailText = String(c.email || '').trim();
    const phoneText = String(c.phone || '').trim();
    const notesText = String(c.notes || '').trim();

    const { projectCount, invoiceCount } = getClientUsageCounts(c.id);
    const projectLabel = projectCount === 1 ? '1 project' : `${projectCount} projects`;
    const invoiceLabel = invoiceCount === 1 ? '1 invoice' : `${invoiceCount} invoices`;
    const usageText = invoiceCount > 0 ? `${projectLabel} • ${invoiceLabel}` : projectLabel;

    return `<article class="client-card" data-client-id="${safeId}">
      <div class="client-card-head">
        <div class="client-card-identity">
          <h3 class="client-name">${safeName}</h3>
          <div class="client-company ${companyText ? '' : 'is-muted'}">${companyText ? escapeHTML(companyText) : 'Independent'}</div>
        </div>
        <span class="badge-chip client-usage-chip">${escapeHTML(usageText)}</span>
      </div>
      <div class="client-contact-list">
        <div class="client-contact-row ${emailText ? '' : 'is-empty'}">
          ${ICONS.mail}
          <span>${emailText ? escapeHTML(emailText) : '—'}</span>
        </div>
        <div class="client-contact-row ${phoneText ? '' : 'is-empty'}">
          ${ICONS.phone}
          <span>${phoneText ? escapeHTML(phoneText) : '—'}</span>
        </div>
      </div>
      <div class="client-notes ${notesText ? '' : 'is-empty'}">${notesText ? escapeHTML(notesText) : '—'}</div>
      <div class="client-card-actions">
        <button type="button" class="btn btn-sm btn-primary" data-action="new-project-for-client" data-client-id="${safeId}">${ICONS.plus} Create Project</button>
        <button type="button" class="btn btn-sm btn-ghost" data-action="edit-client" data-client-id="${safeId}">${ICONS.edit} Edit Client</button>
        <button type="button" class="btn btn-sm btn-ghost btn-danger client-delete-btn" data-action="delete-client" data-client-id="${safeId}" title="Delete client ${safeName}" aria-label="Delete client ${safeName}">${ICONS.trash}</button>
      </div>
    </article>`;
  }

  function renderClients() {
    const filtered = getFilteredClients();
    const totalCount = Array.isArray(state.clients) ? state.clients.length : 0;
    const isFiltering = Boolean(String(state.clientSearchQuery || '').trim());
    const badgeCount = isFiltering ? filtered.length : totalCount;

    if (dom.clientsCountBadge) {
      dom.clientsCountBadge.textContent = badgeCount === 1 ? '1 client' : `${badgeCount} clients`;
    }

    if (dom.clientSearchClearBtn && dom.clientSearchInput) {
      dom.clientSearchClearBtn.style.display = dom.clientSearchInput.value ? 'inline-flex' : 'none';
    }

    if (!dom.clientsGrid) return;

    if (!filtered.length) {
      const mobile = typeof T.isMobile === 'function' && T.isMobile();
      let emptyHeading;
      let emptyBody;
      if (mobile) {
        emptyHeading = totalCount === 0 ? 'No clients yet' : 'No matching clients';
        emptyBody = totalCount === 0
          ? 'Tap + to add a studio client with contact details and billing history.'
          : 'Try clearing your search query to view all clients.';
      } else {
        emptyHeading = totalCount === 0 ? 'No clients saved yet' : 'No matching clients';
        emptyBody = totalCount === 0
          ? 'Click "+ Add Client" above to save your first client profile for one-click linking across projects and invoices.'
          : 'Try clearing your search query or add a new client profile.';
      }
      dom.clientsGrid.innerHTML = `<div class="empty-state client-empty-state" style="grid-column:1/-1;">
        <div class="empty-icon">${ICONS.user}</div>
        <div class="empty-title">${emptyHeading}</div>
        <div class="empty-desc">${emptyBody}</div>
      </div>`;
      return;
    }

    dom.clientsGrid.innerHTML = filtered.map(renderClientCard).join('');
  }

  function openClientModal(clientId) {
    if (!dom.clientModalOverlay || !dom.clientForm) return;
    clearClientFormError();

    const target = clientId ? getClientById(clientId) : null;
    if (clientId && !target) return;

    if (target) {
      state.editingClientId = target.id;
      if (dom.clientModalTitle) dom.clientModalTitle.textContent = 'Edit Client';
      if (dom.saveClientBtn) dom.saveClientBtn.textContent = 'Update Client';
      if (dom.clientNameInput) dom.clientNameInput.value = target.name || '';
      if (dom.clientCompanyInput) dom.clientCompanyInput.value = target.company || '';
      if (dom.clientEmailInput) dom.clientEmailInput.value = target.email || '';
      if (dom.clientPhoneInput) dom.clientPhoneInput.value = target.phone || '';
      if (dom.clientNotesInput) dom.clientNotesInput.value = target.notes || '';
    } else {
      state.editingClientId = null;
      if (dom.clientModalTitle) dom.clientModalTitle.textContent = 'Add Client';
      if (dom.saveClientBtn) dom.saveClientBtn.textContent = 'Save Client';
      dom.clientForm.reset();
    }

    if (dom.saveClientBtn) dom.saveClientBtn.disabled = false;
    dom.clientModalOverlay.classList.add('open');
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.add('modal-open');
    }
    if (dom.clientNameInput && typeof dom.clientNameInput.focus === 'function') {
      setTimeout(() => dom.clientNameInput.focus(), 40);
    }
  }

  function closeClientModal() {
    if (dom.clientModalOverlay) {
      dom.clientModalOverlay.classList.remove('open');
    }
    state.editingClientId = null;
    clearClientFormError();
    if (typeof document !== 'undefined' && document.body) {
      const anyOpen = (dom.dropletOverlay && dom.dropletOverlay.classList.contains('open')) ||
        (dom.paymentLedgerModalOverlay && dom.paymentLedgerModalOverlay.classList.contains('open')) ||
        (dom.paymentsModalOverlay && dom.paymentsModalOverlay.classList.contains('open')) ||
        (dom.confirmModalOverlay && dom.confirmModalOverlay.classList.contains('open')) ||
        (dom.dataModalOverlay && dom.dataModalOverlay.classList.contains('open')) ||
        (dom.invoiceModalOverlay && dom.invoiceModalOverlay.classList.contains('open')) ||
        (dom.shortcutsModalOverlay && dom.shortcutsModalOverlay.classList.contains('open'));
      if (!anyOpen) {
        document.body.classList.remove('modal-open');
      }
    }
  }

  async function handleClientFormSubmit(e) {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    clearClientFormError();

    const name = dom.clientNameInput ? dom.clientNameInput.value.trim() : '';
    const company = dom.clientCompanyInput ? dom.clientCompanyInput.value.trim() : '';
    const email = dom.clientEmailInput ? dom.clientEmailInput.value.trim() : '';
    const phone = dom.clientPhoneInput ? dom.clientPhoneInput.value.trim() : '';
    const notes = dom.clientNotesInput ? dom.clientNotesInput.value.trim() : '';

    if (!name) {
      showClientFormError('Client name is required before saving.', dom.clientNameInput);
      return false;
    }

    if (email && !EMAIL_REGEX.test(email)) {
      showClientFormError('Enter a valid email address or leave the email field blank.', dom.clientEmailInput);
      return false;
    }

    const isEditing = Boolean(state.editingClientId);
    const defaultBtnLabel = isEditing ? 'Update Client' : 'Save Client';
    const now = Date.now();
    let clientRecord = null;

    if (isEditing) {
      const existing = getClientById(state.editingClientId);
      if (existing) {
        Object.assign(existing, {
          name,
          company,
          email,
          phone,
          notes,
          updatedAt: now
        });
        clientRecord = existing;
      }
    }

    if (!clientRecord) {
      clientRecord = {
        id: clientUid(),
        name,
        company,
        email,
        phone,
        notes,
        createdAt: now,
        updatedAt: now
      };
      if (!Array.isArray(state.clients)) state.clients = [];
      state.clients.unshift(clientRecord);
    }

    if (dom.saveClientBtn) {
      dom.saveClientBtn.disabled = true;
      dom.saveClientBtn.textContent = 'Saving...';
    }

    let ok = false;
    try {
      ok = await saveClient(clientRecord);
    } finally {
      if (dom.saveClientBtn) {
        dom.saveClientBtn.disabled = false;
        dom.saveClientBtn.textContent = defaultBtnLabel;
      }
    }

    closeClientModal();
    populateProjectClientSelect(dom.projectClientSelect ? dom.projectClientSelect.value : '');
    renderAll();

    if (ok) {
      if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
        window.LuminosityAudio.play('save');
      }
      showToast(isEditing ? 'Client profile updated' : 'Client added to directory', 'success');
    }
    return ok;
  }

  function confirmDeleteClient(id) {
    const c = getClientById(id);
    if (!c || !dom.confirmModalOverlay || !dom.confirmTitle || !dom.confirmMessage || !dom.confirmButtons) return;

    const safeId = escapeHTML(c.id);
    const safeName = escapeHTML(c.name || '');
    const mobile = typeof T.isMobile === 'function' && T.isMobile();

    dom.confirmTitle.textContent = 'Delete Client';
    dom.confirmMessage.innerHTML = mobile
      ? `<p>Remove &ldquo;${safeName}&rdquo; from your client directory? Linked projects remain intact.</p>`
      : `<p>Delete client &ldquo;${safeName}&rdquo;? Linked projects and invoices will keep their saved text details, but the client link will be removed. This action cannot be undone.</p>`;
    dom.confirmButtons.innerHTML = `
      <button type="button" class="btn btn-ghost" data-action="close-all-modals">Keep Client</button>
      <button type="button" class="btn btn-danger" data-action="execute-delete-client" data-client-id="${safeId}">Delete Client</button>
    `;
    dom.confirmModalOverlay.classList.add('open');
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.add('modal-open');
    }
  }

  async function executeDeleteClient(id) {
    const targetId = id ? String(id).trim() : '';
    if (!targetId) return;

    state.clients = (Array.isArray(state.clients) ? state.clients : []).filter(c => c && c.id !== targetId);

    let clearedLinkedProjects = false;
    if (Array.isArray(state.projects)) {
      state.projects.forEach(p => {
        if (p && p.clientId === targetId) {
          p.clientId = '';
          clearedLinkedProjects = true;
        }
      });
    }

    let ok = true;
    if (window.StudioDB && typeof window.StudioDB.deleteClient === 'function') {
      ok = await window.StudioDB.deleteClient(targetId);
    } else if (typeof localStorage !== 'undefined') {
      try {
        const key = (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStorageKey === 'function')
          ? window.LuminosityAuth.getUserStorageKey(CLIENTS_STORAGE_KEY)
          : CLIENTS_STORAGE_KEY;
        if (key) localStorage.setItem(key, JSON.stringify(state.clients));
      } catch (e) {
        ok = false;
      }
    }

    if (clearedLinkedProjects && typeof saveProjects === 'function') {
      await saveProjects();
    }

    if (T.modals && typeof T.modals.closeAllModalsInternal === 'function') {
      T.modals.closeAllModalsInternal();
    }

    populateProjectClientSelect(dom.projectClientSelect ? dom.projectClientSelect.value : '');
    renderAll();
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('delete');
    }

    if (ok) {
      showToast('Client deleted');
    } else {
      showToast('Deleted client locally, but cloud sync failed.', 'error');
    }
  }

  function updateProjectClientHint(clientId) {
    if (!dom.projectClientHint) return;
    const c = getClientById(clientId);
    if (c) {
      dom.projectClientHint.textContent = `Linked to ${c.name} • Pre-fills Invoice Bill-To`;
      dom.projectClientHint.hidden = false;
    } else {
      dom.projectClientHint.textContent = '';
      dom.projectClientHint.hidden = true;
    }
  }

  function populateProjectClientSelect(selectedClientId) {
    const select = dom.projectClientSelect;
    if (!select || typeof document === 'undefined') return;

    const sorted = (Array.isArray(state.clients) ? state.clients.filter(Boolean).slice() : [])
      .sort((a, b) => String((a && a.name) || '').trim().localeCompare(String((b && b.name) || '').trim(), undefined, { sensitivity: 'base' }));

    select.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '— No saved client (Manual entry) —';
    select.appendChild(emptyOpt);

    sorted.forEach(c => {
      if (!c || !c.id) return;
      const opt = document.createElement('option');
      opt.value = c.id;
      const company = String(c.company || '').trim();
      opt.textContent = company ? `${c.name} — ${company}` : (c.name || 'Unnamed Client');
      select.appendChild(opt);
    });

    const desired = selectedClientId ? String(selectedClientId) : '';
    const exists = desired && sorted.some(c => c && c.id === desired);
    select.value = exists ? desired : '';
    updateProjectClientHint(select.value);
  }

  T.clients = {
    renderClients,
    renderClientCard,
    renderClientMobileCard,
    openClientModal,
    closeClientModal,
    handleClientFormSubmit,
    confirmDeleteClient,
    executeDeleteClient,
    populateProjectClientSelect,
    updateProjectClientHint
  };
})(window);
