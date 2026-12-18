/**
 * LUMINOSITY PROJECT TRACKER — DATA EXPORT & IMPORT HUB
 *
 * Handles unified studio JSON backup export/import (merge or replace across
 * projects and invoiceApp:* storage) and financial CSV spreadsheet export.
 */

(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    $,
    dom,
    state,
    STATUS,
    uid,
    getProjectDates,
    getProjectPaidTotal,
    getProjectExpensesTotal,
    compareProjectsByIdOrder,
    buildProjectSeqMap,
    clientUid,
    saveProjects,
    saveClients,
    showToast
  } = T;

  function renderAll() {
    if (T.renderAll) T.renderAll();
  }

  function closeAllModalsInternal() {
    if (T.modals && T.modals.closeAllModalsInternal) {
      T.modals.closeAllModalsInternal();
    }
  }

  function getScopedStorageKey(baseKey) {
    if (!baseKey) return null;
    if (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStorageKey === 'function') {
      return window.LuminosityAuth.getUserStorageKey(baseKey);
    }
    return baseKey;
  }

  function getScopedStoragePrefix(basePrefix) {
    if (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStoragePrefix === 'function') {
      const userPrefix = window.LuminosityAuth.getUserStoragePrefix();
      return userPrefix ? (userPrefix + basePrefix) : null;
    }
    return basePrefix;
  }

  async function getInvoiceDatabaseBackup() {
    const invoiceData = {};
    const transient = new Set(['diagnostic:write-test', 'diagnostic:last-load', 'incoming_project']);

    if (window.StudioDB && typeof window.StudioDB.listAllKeys === 'function' && typeof window.StudioDB.storeGet === 'function') {
      try {
        const keys = await window.StudioDB.listAllKeys();
        for (const relKey of keys) {
          if (!relKey || transient.has(relKey) || relKey.startsWith('diagnostic:')) continue;
          const val = await window.StudioDB.storeGet(relKey);
          if (val !== null && val !== undefined) {
            invoiceData[relKey] = val;
          }
        }
        return invoiceData;
      } catch (e) {}
    }

    const prefix = getScopedStoragePrefix('invoiceApp:');
    if (!prefix) return invoiceData;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.indexOf(prefix) === 0) {
          const relKey = k.slice(prefix.length);
          if (!transient.has(relKey) && !relKey.startsWith('diagnostic:')) {
            invoiceData[relKey] = localStorage.getItem(k);
          }
        }
      }
    } catch (e) {}
    return invoiceData;
  }

  function getInvoiceCountFromBackup(invoiceData) {
    if (!invoiceData || typeof invoiceData !== 'object') return 0;
    try {
      const historyRaw = invoiceData['invoice-history'] || invoiceData['invoiceApp:invoice-history'];
      if (historyRaw) {
        const list = JSON.parse(historyRaw);
        return Array.isArray(list) ? list.length : 0;
      }
    } catch (e) {}
    return 0;
  }

  async function restoreInvoiceDatabase(invMap, replaceExisting = false) {
    if (!invMap || typeof invMap !== 'object') return { count: 0, cloudSynced: true };
    if (window.StudioDB && window.StudioDB.replaceInvoiceKV) {
      return await window.StudioDB.replaceInvoiceKV(invMap, replaceExisting);
    }
    const prefix = getScopedStoragePrefix('invoiceApp:');
    if (!prefix) return { count: 0, cloudSynced: false };
    try {
      if (replaceExisting) {
        const existingKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.indexOf(prefix) === 0 && !k.includes('diagnostic:')) {
            existingKeys.push(k);
          }
        }
        existingKeys.forEach(k => localStorage.removeItem(k));
      }
      Object.keys(invMap).forEach(k => {
        if (invMap[k] === undefined || invMap[k] === null) return;
        const relKey = k.indexOf('invoiceApp:') === 0 ? k.slice('invoiceApp:'.length) : k;
        const fullKey = getScopedStorageKey('invoiceApp:' + relKey);
        if (!fullKey) return;
        if (typeof invMap[k] === 'string') {
          localStorage.setItem(fullKey, invMap[k]);
        } else {
          localStorage.setItem(fullKey, JSON.stringify(invMap[k]));
        }
      });
      return { count: getInvoiceCountFromBackup(invMap), cloudSynced: true };
    } catch (e) {
      return { count: 0, cloudSynced: false };
    }
  }

  async function exportStudioBackup() {
    let projectsList = Array.isArray(state.projects) ? state.projects : [];
    if (window.StudioDB && typeof window.StudioDB.loadProjects === 'function') {
      try {
        const cloudProjects = await window.StudioDB.loadProjects();
        if (Array.isArray(cloudProjects)) {
          projectsList = cloudProjects;
          state.projects = cloudProjects;
        }
      } catch (e) {}
    }

    let clientsList = Array.isArray(state.clients) ? state.clients : [];
    if (window.StudioDB && typeof window.StudioDB.loadClients === 'function') {
      try {
        const cloudClients = await window.StudioDB.loadClients();
        if (Array.isArray(cloudClients)) {
          clientsList = cloudClients;
          state.clients = cloudClients;
        }
      } catch (e) {}
    }

    const invoiceData = await getInvoiceDatabaseBackup();
    const invoiceCount = getInvoiceCountFromBackup(invoiceData);
    const hasProjects = projectsList.length > 0;
    const hasClients = clientsList.length > 0;
    const hasInvoices = Object.keys(invoiceData).length > 0;

    if (!hasProjects && !hasClients && !hasInvoices) {
      showToast('No project, client, or invoice data to export', 'error');
      return;
    }

    const exportPayload = {
      app: 'luminosity-studio-suite',
      version: 7,
      exportedAt: new Date().toISOString(),
      projects: projectsList,
      shoots: projectsList,
      clients: clientsList,
      invoicesData: invoiceData,
      data: invoiceData
    };
    const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    const summaryParts = [];
    if (hasProjects) summaryParts.push(`${projectsList.length} project${projectsList.length === 1 ? '' : 's'}`);
    if (hasClients) summaryParts.push(`${clientsList.length} client${clientsList.length === 1 ? '' : 's'}`);
    if (invoiceCount > 0) summaryParts.push(`${invoiceCount} invoice${invoiceCount === 1 ? '' : 's'}`);
    else if (hasInvoices) summaryParts.push('invoice database');

    showToast(`Exported backup with ${summaryParts.join(' & ')}`, 'success');
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('export');
    }
    closeAllModalsInternal();
  }

  const CSV_FORMULA_RE = /^[\s\u0000-\u001f]*[=+\-@\t\r]/;

  function csvSafeCell(val) {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return String(val);
    }
    let str = String(val === undefined || val === null ? '' : val);
    if (CSV_FORMULA_RE.test(str)) {
      str = "'" + str;
    }
    return '"' + str.replace(/"/g, '""') + '"';
  }

  function exportProjectsCsv() {
    if (!state.projects.length) {
      showToast('No data to export', 'error');
      return;
    }

    const headers = [
      'Project ID',
      'Client / Title',
      'Start Date',
      'End Date',
      'Status',
      'Quotation (INR)',
      'Paid Inflow (INR)',
      'Remaining Due (INR)',
      'Total Expenses (INR)',
      'Net Profit (INR)',
      'Deliverables',
      'Payment History Summary'
    ];

    const seqMap = buildProjectSeqMap();
    const rows = state.projects.slice().sort(compareProjectsByIdOrder).map(p => {
      const { start, end } = getProjectDates(p);
      const quoted = Number(p.payment) || 0;
      const paid = getProjectPaidTotal(p);
      const remaining = Math.max(0, quoted - paid);
      const expenses = getProjectExpensesTotal(p);
      const profit = quoted - expenses;
      const paySummary = (p.paymentRecords || []).map(r => `${r.date} [${r.method}]: Rs.${r.amount} (${r.note || 'No note'})`).join('; ');

      return [
        `PROJECT-${seqMap.get(p.id) || '001'}`,
        p.title || '',
        start || 'N/A',
        end || 'N/A',
        (STATUS[p.status] || STATUS.upcoming).label,
        quoted,
        paid,
        remaining,
        expenses,
        profit,
        p.deliverables || '',
        paySummary
      ].map(csvSafeCell).join(',');
    });

    const csvContent = '\uFEFF' + headers.map(csvSafeCell).join(',') + '\n' + rows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `projects-financial-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported CSV spreadsheet with ${state.projects.length} projects`, 'success');
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('export');
    }
    closeAllModalsInternal();
  }

  function normalizeImportedProjects(list, existingIds) {
    const ids = existingIds instanceof Set ? existingIds : new Set();
    return list.map(p => {
      const copy = Object.assign({}, p);
      const rawId = typeof copy.id === 'string' ? copy.id.trim() : '';
      if (!rawId || ids.has(rawId)) {
        copy.id = uid();
      } else {
        copy.id = rawId;
      }
      ids.add(copy.id);
      if (!Array.isArray(copy.paymentRecords)) copy.paymentRecords = [];
      return copy;
    });
  }

  function normalizeImportedClients(list, existingIds, mode) {
    const ids = existingIds instanceof Set ? existingIds : new Set();
    const genId = typeof clientUid === 'function'
      ? clientUid
      : () => 'cli_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const out = [];
    list.forEach(c => {
      const copy = Object.assign({}, c);
      const rawId = typeof copy.id === 'string' ? copy.id.trim() : '';
      if (mode === 'merge') {
        if (rawId && ids.has(rawId)) return;
        copy.id = rawId || genId();
      } else {
        copy.id = (!rawId || ids.has(rawId)) ? genId() : rawId;
      }
      ids.add(copy.id);
      copy.name = String(copy.name || '').trim();
      copy.company = String(copy.company || '').trim();
      copy.email = String(copy.email || '').trim();
      copy.phone = String(copy.phone || '').trim();
      copy.notes = String(copy.notes || '').trim();
      copy.createdAt = Number(copy.createdAt) || Date.now();
      copy.updatedAt = Number(copy.updatedAt) || Date.now();
      out.push(copy);
    });
    return out;
  }

  function handleBackupFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      try {
        const data = JSON.parse(ev.target.result);
        const rawList = Array.isArray(data)
          ? data
          : (data && typeof data === 'object' ? (data.projects || data.shoots || []) : []);
        const list = Array.isArray(rawList)
          ? rawList.filter(p => p && typeof p === 'object' && !Array.isArray(p))
          : [];
        const rawClients = (data && typeof data === 'object' && Array.isArray(data.clients))
          ? data.clients
          : [];
        const clientsList = rawClients.filter(c => c && typeof c === 'object' && !Array.isArray(c));
        const invoiceData = (data && typeof data === 'object')
          ? (data.invoicesData || data.data || (!Array.isArray(data) && !data.projects && !data.shoots && !data.clients ? data : null))
          : null;
        const invoiceCount = getInvoiceCountFromBackup(invoiceData);
        const hasProjects = list.length > 0;
        const hasClients = clientsList.length > 0;
        const hasInvoices = invoiceData && Object.keys(invoiceData).length > 0;

        if (!hasProjects && !hasClients && !hasInvoices) {
          throw new Error('File contains no projects, clients, or invoice data');
        }
        closeAllModalsInternal();

        const countParts = [];
        if (hasProjects) countParts.push(`<strong>${list.length} project${list.length === 1 ? '' : 's'}</strong>`);
        if (hasClients) countParts.push(`<strong>${clientsList.length} client${clientsList.length === 1 ? '' : 's'}</strong>`);
        if (invoiceCount > 0) countParts.push(`<strong>${invoiceCount} invoice${invoiceCount === 1 ? '' : 's'}</strong>`);
        else if (hasInvoices) countParts.push('<strong>invoice database</strong>');

        dom.confirmTitle.textContent = 'Import Studio Backup';
        dom.confirmMessage.innerHTML = `<p>Found ${countParts.join(', ')} in the backup file.</p><p style="color:var(--text-secondary);font-size:12.5px;margin-top:6px;">Choose whether to merge records with existing data or replace everything.</p>`;
        dom.confirmButtons.innerHTML = `
          <button type="button" class="btn btn-ghost" data-action="close-all-modals">Cancel</button>
          <button type="button" class="btn btn-primary" id="mergeBtn">Merge with Existing</button>
          <button type="button" class="btn btn-danger" id="replaceBtn">Replace All</button>
        `;
        dom.confirmModalOverlay.classList.add('open');
        document.body.classList.add('modal-open');

        $('#mergeBtn').onclick = async () => {
          let prjOk = true;
          let cliOk = true;
          let invRes = { cloudSynced: true };
          if (hasProjects) {
            const ids = new Set(state.projects.map(p => (p && typeof p.id === 'string' ? p.id.trim() : '')).filter(Boolean));
            const prepared = normalizeImportedProjects(list, ids);
            state.projects = state.projects.concat(prepared);
            prjOk = await saveProjects();
          }
          if (hasClients) {
            const existingClients = Array.isArray(state.clients) ? state.clients : [];
            const clientIds = new Set(existingClients.map(c => (c && typeof c.id === 'string' ? c.id.trim() : '')).filter(Boolean));
            const preparedClients = normalizeImportedClients(clientsList, clientIds, 'merge');
            state.clients = existingClients.concat(preparedClients);
            if (typeof saveClients === 'function') {
              cliOk = await saveClients();
            } else if (window.StudioDB && typeof window.StudioDB.saveClients === 'function') {
              cliOk = await window.StudioDB.saveClients(state.clients);
            }
          }
          if (hasInvoices) {
            invRes = await restoreInvoiceDatabase(invoiceData, false);
          }
          closeAllModalsInternal();
          renderAll();
          if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
            window.LuminosityAudio.play('save');
          }
          const mergedParts = [];
          if (hasProjects) mergedParts.push(`${list.length} projects`);
          if (hasClients) mergedParts.push(`${clientsList.length} clients`);
          if (hasInvoices) mergedParts.push(invoiceCount ? `${invoiceCount} invoices` : 'invoice db');
          if (prjOk && cliOk && invRes.cloudSynced) {
            showToast(`Merged backup (${mergedParts.join(', ')})`, 'success');
          } else {
            showToast('Merged backup locally, but cloud sync failed', 'error');
          }
        };

        $('#replaceBtn').onclick = async () => {
          let prjOk = true;
          let cliOk = true;
          let invRes = { cloudSynced: true };
          if (hasProjects) {
            state.projects = normalizeImportedProjects(list, new Set());
            if (window.StudioDB && window.StudioDB.replaceAllProjects) {
              prjOk = await window.StudioDB.replaceAllProjects(state.projects);
            } else {
              prjOk = await saveProjects();
            }
          }
          if (hasClients) {
            state.clients = normalizeImportedClients(clientsList, new Set(), 'replace');
            if (window.StudioDB && window.StudioDB.replaceAllClients) {
              cliOk = await window.StudioDB.replaceAllClients(state.clients);
            } else if (typeof saveClients === 'function') {
              cliOk = await saveClients();
            }
          }
          if (hasInvoices) {
            invRes = await restoreInvoiceDatabase(invoiceData, true);
          }
          closeAllModalsInternal();
          renderAll();
          if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
            window.LuminosityAudio.play('save');
          }
          const replacedParts = [];
          if (hasProjects) replacedParts.push(`${list.length} projects`);
          if (hasClients) replacedParts.push(`${clientsList.length} clients`);
          if (hasInvoices) replacedParts.push(invoiceCount ? `${invoiceCount} invoices` : 'invoice db');
          if (prjOk && cliOk && invRes.cloudSynced) {
            showToast(`Replaced database (${replacedParts.join(', ')})`, 'success');
          } else {
            showToast('Replaced locally, but cloud sync failed', 'error');
          }
        };
      } catch (err) {
        showToast('Invalid JSON backup file: ' + err.message, 'error');
      }
      dom.fileInput.value = '';
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    $('#exportBtn')?.addEventListener('click', exportStudioBackup);
    $('#exportCsvBtn')?.addEventListener('click', exportProjectsCsv);
    $('#importBtn')?.addEventListener('click', () => dom.fileInput && dom.fileInput.click());
    if (dom.fileInput) {
      dom.fileInput.addEventListener('change', handleBackupFileChange);
    }
  }

  T.io = {
    csvSafeCell,
    getInvoiceDatabaseBackup,
    getInvoiceCountFromBackup,
    restoreInvoiceDatabase,
    exportStudioBackup,
    exportProjectsCsv,
    handleBackupFileChange,
    bindEvents
  };
})(window);
