(function () {
      "use strict";

      /* ---------------------------------------------------------------
         INVOICE DATA
         Backup export/import, invoice history and database view, CSV
         export, extracted from invoices/app.js (DEBT-06). Extends
         window.InvoiceStudio created by state.js.
      --------------------------------------------------------------- */
      const N = window.InvoiceStudio;

      // dbSort/dbSearch serve the history view.
      let dbSort = { key: 'dateIso', dir: 'desc' };
      let dbSearch = '';

      /* ---------------------------------------------------------------
         BACKUP EXPORT / IMPORT (Invoices & Project Tracker Data)
      --------------------------------------------------------------- */
      async function exportAllDataBackup() {
        const keys = await N.listAllKeys();
        const data = {};
        for (const k of keys) {
          if (k !== 'diagnostic:write-test' && k !== 'diagnostic:last-load' && k !== 'incoming_project') {
            data[k] = await N.storeGet(k);
          }
        }

        // Fetch project records via StudioDB so cloud-only projects are included
        let projectsList = [];
        try {
          if (window.StudioDB && typeof window.StudioDB.loadProjects === 'function') {
            projectsList = await window.StudioDB.loadProjects();
          } else if (N.hasLocalStorage) {
            const projectsKey = N.getScopedStorageKey('projects-data');
            const legacyKey = N.getScopedStorageKey('shoots-data');
            const raw = (projectsKey && localStorage.getItem(projectsKey)) || (legacyKey && localStorage.getItem(legacyKey));
            if (raw) projectsList = JSON.parse(raw) || [];
          }
        } catch (e) {}

        // Fetch client records via StudioDB so cloud-only clients are included
        let clientsList = [];
        try {
          if (window.StudioDB && typeof window.StudioDB.loadClients === 'function') {
            clientsList = await window.StudioDB.loadClients();
          } else if (N.hasLocalStorage) {
            const clientsKey = N.getScopedStorageKey('clients-data');
            const raw = clientsKey ? localStorage.getItem(clientsKey) : null;
            if (raw) clientsList = JSON.parse(raw) || [];
          }
        } catch (e) {}

        const payload = {
          app: 'luminosity-studio-suite',
          version: 7,
          exportedAt: new Date().toISOString(),
          projects: projectsList,
          shoots: projectsList,
          clients: Array.isArray(clientsList) ? clientsList : [],
          invoicesData: data,
          data: data
        };

        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `studio-backup-${N.todayISO()}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('export');
        }
      }

      async function importAllDataBackup(file) {
        let parsed;
        try {
          const text = await file.text();
          parsed = JSON.parse(text);
        } catch (e) {
          alert("That file doesn't look like a valid backup.");
          return;
        }

        const data = parsed && (parsed.invoicesData || parsed.data) ? (parsed.invoicesData || parsed.data) : (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && !parsed.projects && !parsed.shoots && !parsed.clients ? parsed : null);
        const projectsList = parsed && (parsed.projects || parsed.shoots);
        const clientsList = parsed && parsed.clients;

        const seenProjectIds = new Set();
        const normalizedProjects = Array.isArray(projectsList)
          ? projectsList
              .filter(p => p && typeof p === 'object' && !Array.isArray(p))
              .map(p => {
                const rawId = typeof p.id === 'string' ? p.id.trim() : '';
                const id = (rawId && !seenProjectIds.has(rawId))
                  ? rawId
                  : ('prj_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
                seenProjectIds.add(id);
                return Object.assign({}, p, {
                  id,
                  paymentRecords: Array.isArray(p.paymentRecords) ? p.paymentRecords : []
                });
              })
          : null;

        const seenClientIds = new Set();
        const normalizedClients = Array.isArray(clientsList)
          ? clientsList
              .filter(c => c && typeof c === 'object' && !Array.isArray(c))
              .map(c => {
                const rawId = typeof c.id === 'string' ? c.id.trim() : '';
                const id = (rawId && !seenClientIds.has(rawId))
                  ? rawId
                  : ('cli_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
                seenClientIds.add(id);
                return Object.assign({}, c, {
                  id,
                  name: String(c.name || '').trim(),
                  company: String(c.company || '').trim(),
                  email: String(c.email || '').trim(),
                  phone: String(c.phone || '').trim(),
                  notes: String(c.notes || '').trim(),
                  createdAt: Number(c.createdAt) || Date.now(),
                  updatedAt: Number(c.updatedAt) || Date.now()
                });
              })
          : null;

        if (!data && !normalizedProjects && !normalizedClients) {
          alert("That file doesn't look like a valid backup.");
          return;
        }
        if (!confirm('Import this backup? This will restore your saved invoices, clients, and project records on this PC.')) return;

        let kvCloudSynced = true;
        let prjCloudSynced = true;
        let clientsCloudSynced = true;

        if (data && typeof data === 'object') {
          if (window.StudioDB && window.StudioDB.replaceInvoiceKV) {
            const res = await window.StudioDB.replaceInvoiceKV(data, true);
            kvCloudSynced = res.cloudSynced;
          } else {
            const existingKeys = await N.listAllKeys();
            for (const k of existingKeys) {
              await N.storeDelete(k);
            }
            for (const k of Object.keys(data)) {
              await N.storeSet(k, data[k]);
            }
          }
        }

        if (normalizedProjects) {
          if (window.StudioDB && window.StudioDB.replaceAllProjects) {
            prjCloudSynced = await window.StudioDB.replaceAllProjects(normalizedProjects);
          } else if (normalizedProjects.length > 0 && N.hasLocalStorage) {
            try {
              const projectsKey = N.getScopedStorageKey('projects-data');
              if (projectsKey) {
                const projectsJson = JSON.stringify(normalizedProjects);
                localStorage.setItem(projectsKey, projectsJson);
              }
            } catch(e) {}
          }
        }

        if (normalizedClients) {
          if (window.StudioDB && window.StudioDB.replaceAllClients) {
            clientsCloudSynced = await window.StudioDB.replaceAllClients(normalizedClients);
          } else if (N.hasLocalStorage) {
            try {
              const clientsKey = N.getScopedStorageKey('clients-data');
              if (clientsKey) {
                localStorage.setItem(clientsKey, JSON.stringify(normalizedClients));
              }
            } catch(e) {}
          }
        }

        if (!kvCloudSynced || !prjCloudSynced || !clientsCloudSynced) {
          alert('Backup restored locally, but syncing to the cloud database failed. Check your connection in the Project Tracker.');
        }

        location.reload();
      }

      /* ---------------------------------------------------------------
         DATABASE INDEX (history of saved invoices)
      --------------------------------------------------------------- */
      async function getHistoryIndex() {
        const raw = await N.storeGet('invoice-history');
        if (!raw) return [];
        try { return JSON.parse(raw); } catch (e) { return []; }
      }

      /* Saves run one after another on a page-level chain, so two overlapping
         saves cannot both read the same index and clobber each other. */
      let saveChain = Promise.resolve();

      async function saveCurrentInvoiceToHistory(options) {
        // Capture the invoice now: switching invoices while a save is pending
        // must not write the pending save onto the other one.
        const inv = N.invoice;
        const result = saveChain.then(() => writeInvoiceToHistory(inv, options));
        // A rejected save must not block later ones.
        saveChain = result.then(() => undefined, () => undefined);
        return result;
      }

      /* Content fingerprint for the unchanged-copy check (D-11): the fields a
         reprint must match on. The id, idSeq and per-item metadata are left
         out, and the fixed key order makes the string independent of how the
         stored or merged objects happen to order their keys. */
      function invoiceContent(inv) {
        return JSON.stringify({
          date: inv.date || '',
          clientId: inv.clientId || '',
          billName: inv.billName || '',
          billCompany: inv.billCompany || '',
          billPhone: inv.billPhone || '',
          billEmail: inv.billEmail || '',
          project: inv.project || '',
          items: (inv.items || []).map(it => ({
            description: (it && it.description) || '',
            qty: String((it && it.qty) != null ? it.qty : ''),
            price: String((it && it.price) != null ? it.price : '')
          })),
          discount: Number(inv.discount) || 0,
          advance: Number(inv.advance) || 0
        });
      }

      async function writeInvoiceToHistory(inv, options) {
        const cleanId = String(inv.id || '').trim();
        if (!cleanId) return 'failed';
        inv.id = cleanId;
        let index = await getHistoryIndex();
        const content = invoiceContent(inv);
        // D-11: a reprint identical to its saved copy keeps its id and adds
        // no entry.
        if (options && options.reuseUnchanged && index.some(x => x.id === inv.id)) {
          const raw = await N.storeGet('invoice:' + inv.id);
          if (raw) {
            try {
              if (invoiceContent(JSON.parse(raw)) === content) return 'saved';
            } catch (e) { /* unreadable stored copy: save normally */ }
          }
        }
        // D-02: never replace an existing entry — an id already in history
        // gets a fresh one before anything is written.
        if (index.some(x => x.id === inv.id)) {
          inv.id = await N.generateInvoiceId(inv.date, inv);
          if (inv === N.invoice) {
            const inp = document.getElementById('invoiceIdInput');
            if (inp) inp.value = inv.id;
            N.renderPreview();
          }
        }
        let subtotal = inv.items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
        let discount = Number(inv.discount) || 0;
        let advance = Number(inv.advance) || 0;
        const total = subtotal - discount - advance;
        const summary = {
          id: inv.id,
          dateIso: inv.date,
          dateDisplay: N.formatDisplayDate(inv.date),
          billName: inv.billName || '(no client name)',
          project: inv.project || '',
          total: total,
          savedAt: Date.now()
        };
        if (inv.idSeq && inv.idSeq.id === inv.id) {
          summary.seq = inv.idSeq.seq;
          summary.seqMonth = inv.idSeq.month;
        }
        index.unshift(summary);
        const MAX_HISTORY = 500;
        if (index.length > MAX_HISTORY) {
          const removed = index.slice(MAX_HISTORY);
          index = index.slice(0, MAX_HISTORY);
          for (const item of removed) {
            await N.storeDelete('invoice:' + item.id);
          }
        }
        const histStr = JSON.stringify(index);
        const invStr = JSON.stringify(inv);
        const histOk = await N.storeSet('invoice-history', histStr);
        const invOk = await N.storeSet('invoice:' + inv.id, invStr);
        await updateSidebarSummary();
        const savedOk = Boolean(histOk && invOk);
        const savedLocally = savedOk || (
          N.ensureLocalStoreValue('invoice-history', histStr) &&
          N.ensureLocalStoreValue('invoice:' + inv.id, invStr)
        );
        if (savedLocally) {
          await N.persistInvoiceDraft();
        }
        return savedOk ? 'saved' : (savedLocally ? 'savedLocally' : 'failed');
      }

      async function updateSidebarSummary() {
        const index = await getHistoryIndex();
        const total = index.reduce((s, it) => s + (Number(it.total) || 0), 0);
        const countEl = document.getElementById('sidebarDbCount');
        if (countEl) countEl.textContent = `${index.length} invoice${index.length === 1 ? '' : 's'}`;
        const totalEl = document.getElementById('sidebarDbTotal');
        if (totalEl) totalEl.textContent = `${N.formatCurrency(total)} total billed`;
      }

      function filterAndSortIndex(index) {
        let filtered = index;
        if (dbSearch.trim()) {
          const q = dbSearch.trim().toLowerCase();
          filtered = filtered.filter(it =>
            (it.id || '').toLowerCase().includes(q) ||
            (it.billName || '').toLowerCase().includes(q) ||
            (it.project || '').toLowerCase().includes(q)
          );
        }
        const dir = dbSort.dir === 'asc' ? 1 : -1;
        filtered = filtered.slice().sort((a, b) => {
          let av = a[dbSort.key], bv = b[dbSort.key];
          if (dbSort.key === 'total') { av = Number(av) || 0; bv = Number(bv) || 0; }
          else { av = (av || '').toString().toLowerCase(); bv = (bv || '').toString().toLowerCase(); }
          if (av < bv) return -1 * dir;
          if (av > bv) return 1 * dir;
          return 0;
        });
        return filtered;
      }

      async function renderDatabaseView() {
        const tbody = document.getElementById('dbTableBody');
        if (tbody) {
          tbody.innerHTML = Array.from({ length: 4 }, () =>
            '<tr class="skeleton-row" aria-hidden="true">' +
              '<td><span class="skeleton skeleton-line skeleton-line--sm"></span></td>' +
              '<td><span class="skeleton skeleton-line skeleton-line--md"></span></td>' +
              '<td><span class="skeleton skeleton-line skeleton-line--lg"></span></td>' +
              '<td><span class="skeleton skeleton-line skeleton-line--md"></span></td>' +
              '<td class="num-col"><span class="skeleton skeleton-line skeleton-line--sm"></span></td>' +
              '<td><span class="skeleton skeleton-line skeleton-line--md"></span></td>' +
            '</tr>'
          ).join('');
        }

        let index = [];
        try {
          index = await getHistoryIndex();
          if (!Array.isArray(index)) index = [];
        } catch (err) {
          if (tbody) {
            tbody.innerHTML = '<tr><td colspan="6" class="db-empty">Unable to load saved invoices right now.</td></tr>';
          }
          const summaryEl = document.getElementById('dbSummary');
          if (summaryEl) summaryEl.textContent = '0 invoices · ' + N.formatCurrency(0) + ' total';
          return;
        }
        const filtered = filterAndSortIndex(index);

        const mobile = typeof N.isMobile === 'function' && N.isMobile();

        if (!filtered.length) {
          if (index.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="db-empty">No invoices match your search.</td></tr>';
          } else {
            const emptyBody = mobile
              ? 'Open the Edit tab and tap Save Invoice to store your first invoice.'
              : 'Use the Controls panel to create and save your first invoice for PDF export or CSV reporting.';
            tbody.innerHTML = `<tr><td colspan="6" class="db-empty"><div class="db-empty-title">No saved invoices yet</div><div class="db-empty-body">${emptyBody}</div></td></tr>`;
          }
        } else {
          const loadLabel = mobile ? 'Load Invoice' : 'Load';
          const delLabel = mobile ? 'Delete Invoice' : 'Delete';
          tbody.innerHTML = filtered.map(item => {
            const safeId = N.escapeHtml(item.id);
            return `
        <tr>
          <td class="db-id">#${safeId}</td>
          <td class="db-date">${N.escapeHtml(item.dateDisplay)}</td>
          <td class="db-client">${N.escapeHtml(item.billName)}</td>
          <td class="db-project">${N.escapeHtml(item.project)}</td>
          <td class="num-col db-total">${N.escapeHtml(N.formatCurrency(item.total))}</td>
          <td class="db-actions">
            <button class="db-link" data-load="${safeId}">${loadLabel}</button>
            <button class="db-link" data-dup="${safeId}">Duplicate</button>
            <button class="db-link" data-export="${safeId}">Export PDF</button>
            <button class="db-link db-link-danger" data-del="${safeId}">${delLabel}</button>
            <button type="button" class="db-link m-only m-row-more-btn" data-more="${safeId}" aria-label="More actions for invoice #${safeId}">&#8943;</button>
          </td>
        </tr>
      `;
          }).join('');
        }

        const total = index.reduce((s, it) => s + (Number(it.total) || 0), 0);
        document.getElementById('dbSummary').textContent = `${index.length} invoice${index.length === 1 ? '' : 's'} · ${N.formatCurrency(total)} total`;

        document.querySelectorAll('#dbTable th[data-sort]').forEach(th => {
          th.classList.toggle('sort-active-asc', th.dataset.sort === dbSort.key && dbSort.dir === 'asc');
          th.classList.toggle('sort-active-desc', th.dataset.sort === dbSort.key && dbSort.dir === 'desc');
        });

        tbody.querySelectorAll('[data-load]').forEach(btn => btn.addEventListener('click', () => loadInvoiceById(btn.dataset.load)));
        tbody.querySelectorAll('[data-dup]').forEach(btn => btn.addEventListener('click', () => duplicateInvoiceById(btn.dataset.dup)));
        tbody.querySelectorAll('[data-export]').forEach(btn => btn.addEventListener('click', (e) => N.exportInvoiceByIdAsPDF(btn.dataset.export, e.target)));
        tbody.querySelectorAll('[data-del]').forEach(btn => btn.addEventListener('click', () => deleteInvoiceById(btn.dataset.del)));
      }

      async function duplicateInvoiceById(id) {
        const raw = await N.storeGet('invoice:' + id);
        if (!raw) return;
        try {
          const dup = JSON.parse(raw);
          dup.date = N.todayISO();
          dup.id = await N.generateInvoiceId(dup.date, dup);
          N.invoice = dup;
          applyInvoiceToForm();
          N.renderItemRows();
          N.renderPreview();
          N.switchTab('invoice');
        } catch (e) { }
      }

      async function loadInvoiceById(id) {
        const raw = await N.storeGet('invoice:' + id);
        if (!raw) return;
        try {
          N.invoice = JSON.parse(raw);
          if (!N.invoice.items || !N.invoice.items.length) N.invoice.items = [N.newItem()];
          applyInvoiceToForm();
          N.renderItemRows();
          N.renderPreview();
          N.switchTab('invoice');
        } catch (e) { }
      }

      async function deleteInvoiceById(id) {
        let confirmed = false;
        if (typeof N.isMobile === 'function' && N.isMobile() && typeof N.confirmDelete === 'function') {
          confirmed = await N.confirmDelete(id);
        } else {
          confirmed = confirm(`Delete invoice #${id}? It will be removed from your saved invoice register. This action cannot be undone.`);
        }
        if (!confirmed) return;
        let index = await getHistoryIndex();
        index = index.filter(x => x.id !== id);
        await N.storeSet('invoice-history', JSON.stringify(index));
        await N.storeDelete('invoice:' + id);
        if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('delete');
        }
        renderDatabaseView();
        updateSidebarSummary();
      }

      function applyInvoiceToForm() {
        const clientSelect = document.getElementById('invoiceClientSelect');
        if (clientSelect) {
          const hasMatch = N.invoice.clientId && N.savedClients.some(c => c && c.id === N.invoice.clientId);
          clientSelect.value = hasMatch ? N.invoice.clientId : '';
          N.syncInvoiceClientHint(clientSelect.value);
        }
        document.getElementById('billName').value = N.invoice.billName || '';
        document.getElementById('billCompany').value = N.invoice.billCompany || '';
        document.getElementById('billPhone').value = N.invoice.billPhone || '';
        document.getElementById('billEmail').value = N.invoice.billEmail || '';
        document.getElementById('projectDetails').value = N.invoice.project || '';
        document.getElementById('invoiceDate').value = N.invoice.date;
        document.getElementById('invoiceIdInput').value = N.invoice.id;
        document.getElementById('invoiceDiscount').value = N.invoice.discount || '';
        document.getElementById('invoiceAdvance').value = N.invoice.advance || '';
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

      async function exportInvoicesCsv() {
        const index = await getHistoryIndex();
        if (!Array.isArray(index) || index.length === 0) {
          N.flashButton('btnExportCsv', 'No invoices');
          return;
        }

        const headers = [
          'Invoice #',
          'Date',
          'Client Name',
          'Client Company',
          'Phone',
          'Email',
          'Project',
          'Subtotal',
          'Discount',
          'Advance Paid',
          'Total',
          'Line Items'
        ];

        const rows = [headers.map(csvSafeCell).join(',')];

        for (const item of index) {
          if (!item || !item.id) continue;
          let inv = null;
          try {
            const raw = await N.storeGet('invoice:' + item.id);
            if (raw) inv = JSON.parse(raw);
          } catch (e) {}

          const items = Array.isArray(inv && inv.items) ? inv.items : [];
          const subtotal = items.reduce((sum, it) => sum + (Number(it && it.qty) || 0) * (Number(it && it.price) || 0), 0);
          const discount = Number(inv && inv.discount) || 0;
          const advance = Number(inv && inv.advance) || 0;
          const total = inv ? (subtotal - discount - advance) : (Number(item.total) || 0);
          const lineItemsSummary = items
            .map(it => `${(it && it.description) || ''} (${(it && it.qty) || 0} x ${(it && it.price) || 0})`)
            .join('; ');

          const row = [
            item.id,
            (inv && inv.date) || item.dateIso || item.dateDisplay || '',
            (inv && inv.billName) || item.billName || '',
            (inv && inv.billCompany) || '',
            (inv && inv.billPhone) || '',
            (inv && inv.billEmail) || '',
            (inv && inv.project) || item.project || '',
            subtotal,
            discount,
            advance,
            total,
            lineItemsSummary
          ];

          rows.push(row.map(csvSafeCell).join(','));
        }

        const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `invoices-register-${N.todayISO()}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('export');
        }
        N.flashButton('btnExportCsv', 'Exported');
      }

      function bindDatabaseControls() {
        document.getElementById('dbSearch')?.addEventListener('input', e => {
          dbSearch = e.target.value;
          renderDatabaseView();
        });
        document.querySelectorAll('#dbTable th[data-sort]').forEach(th => {
          th.addEventListener('click', () => {
            const key = th.dataset.sort;
            if (dbSort.key === key) dbSort.dir = dbSort.dir === 'asc' ? 'desc' : 'asc';
            else { dbSort.key = key; dbSort.dir = 'asc'; }
            renderDatabaseView();
          });
        });
        document.getElementById('btnExportCsv')?.addEventListener('click', exportInvoicesCsv);
      }

      function printInvoiceCleanly() {
        const origTitle = document.title;
        const safeName = (N.invoice.billName || 'Invoice').replace(/[^\w\- ]+/g, '').trim() || 'Invoice';
        document.title = `${N.invoice.id || 'INVOICE'} - ${safeName}`;
        window.print();
        setTimeout(() => {
          document.title = origTitle;
        }, 1500);
      }

      /* Namespace exports for the other invoice files; state.js calls
         N.getHistoryIndex at call time. */
      N.exportAllDataBackup = exportAllDataBackup;
      N.importAllDataBackup = importAllDataBackup;
      N.getHistoryIndex = getHistoryIndex;
      N.saveCurrentInvoiceToHistory = saveCurrentInvoiceToHistory;
      N.applyInvoiceToForm = applyInvoiceToForm;
      N.bindDatabaseControls = bindDatabaseControls;
      N.printInvoiceCleanly = printInvoiceCleanly;
      N.renderDatabaseView = renderDatabaseView;
      N.updateSidebarSummary = updateSidebarSummary;
})();
