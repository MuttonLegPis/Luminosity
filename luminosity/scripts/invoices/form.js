(function () {
      "use strict";

      /* ---------------------------------------------------------------
         INVOICE FORM
         Line items, preview, draft autosave, client select, field and
         settings binding and notices, extracted from invoices/app.js
         (DEBT-06). Extends window.InvoiceStudio created by state.js.
      --------------------------------------------------------------- */
      const N = window.InvoiceStudio;

      /* ---------------------------------------------------------------
         RENDER: SIDEBAR FORM (line items)
      --------------------------------------------------------------- */
      function renderItemRows() {
        const container = document.getElementById('itemsContainer');
        container.innerHTML = '';
        N.invoice.items.forEach((item, idx) => {
          const row = document.createElement('div');
          row.className = 'item-row';
          row.innerHTML = `
        ${N.invoice.items.length > 1 ? '<button type="button" class="remove-item" data-idx="' + idx + '" title="Remove item" aria-label="Remove line item">&times;</button>' : ''}
        <div class="field-group">
          <label class="field-label">Description</label>
          <input type="text" class="item-desc" data-idx="${idx}" value="${N.escapeHtml(item.description)}" placeholder="e.g. DOP services - shoot day">
        </div>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Quantity</label>
            <input type="number" class="item-qty" data-idx="${idx}" value="${N.escapeHtml(item.qty)}" min="0" step="1">
          </div>
          <div class="field-group">
            <label class="field-label">Price</label>
            <input type="number" class="item-price" data-idx="${idx}" value="${N.escapeHtml(item.price)}" min="0" step="0.01">
          </div>
        </div>
        <div class="item-amount-line"><span>Amount</span><b class="item-line-amount" data-idx="${idx}">${N.escapeHtml(N.formatCurrency((Number(item.qty) || 0) * (Number(item.price) || 0)))}</b></div>
      `;
          container.appendChild(row);
        });

        container.querySelectorAll('.item-desc').forEach(el => el.addEventListener('input', e => {
          N.invoice.items[+e.target.dataset.idx].description = e.target.value;
          renderPreview();
        }));
        container.querySelectorAll('.item-qty').forEach(el => el.addEventListener('input', e => {
          const idx = +e.target.dataset.idx;
          N.invoice.items[idx].qty = e.target.value;
          const amt = (Number(N.invoice.items[idx].qty) || 0) * (Number(N.invoice.items[idx].price) || 0);
          container.querySelector(`.item-line-amount[data-idx="${idx}"]`).textContent = N.formatCurrency(amt);
          renderPreview();
        }));
        container.querySelectorAll('.item-price').forEach(el => el.addEventListener('input', e => {
          const idx = +e.target.dataset.idx;
          N.invoice.items[idx].price = e.target.value;
          const amt = (Number(N.invoice.items[idx].qty) || 0) * (Number(N.invoice.items[idx].price) || 0);
          container.querySelector(`.item-line-amount[data-idx="${idx}"]`).textContent = N.formatCurrency(amt);
          renderPreview();
        }));
        container.querySelectorAll('.remove-item').forEach(el => el.addEventListener('click', e => {
          N.invoice.items.splice(+e.currentTarget.dataset.idx, 1);
          renderItemRows();
          renderPreview();
        }));
      }

      /* ---------------------------------------------------------------
         RENDER: INVOICE PREVIEW (the actual invoice sheet)
      --------------------------------------------------------------- */
      N.draftSaveTimer = null;
      N.suppressDraftAutosave = false;
      function renderPreview(options) {
        document.getElementById('companyBlock').innerHTML = N.settings.companyName || N.settings.companyAddress || N.settings.companyPhone || N.settings.companyEmail
          ? `
        <div class="company-name">${N.escapeHtml(N.settings.companyName)}</div>
        <div>${N.escapeHtml(N.settings.companyAddress).replace(/\n/g, '<br>')}</div>
        <div>${N.escapeHtml(N.settings.companyPhone)}</div>
        <div>${N.settings.companyEmail ? '<a href="mailto:' + N.escapeHtml(N.settings.companyEmail) + '">' + N.escapeHtml(N.settings.companyEmail) + '</a>' : ''}</div>
      `
          : '<span class="empty-hint">Add your company details in Defaults</span>';

        const logoBox = document.getElementById('logoBox');
        N.renderLogoImage(logoBox, N.settings.logoDataUrl);

        document.getElementById('metaDate').textContent = N.formatDisplayDate(N.invoice.date);
        document.getElementById('metaId').textContent = '#' + (N.invoice.id || '—');
        document.getElementById('chipId').textContent = N.invoice.id || '—';

        document.getElementById('billBlock').innerHTML = `
      <div class="party-label">Bill to</div>
      ${N.invoice.billName ? '<div class="line1">' + N.escapeHtml(N.invoice.billName) + '</div>' : '<span class="empty-hint">Add client details</span>'}
      ${N.invoice.billCompany ? '<div>' + N.escapeHtml(N.invoice.billCompany) + '</div>' : ''}
      ${N.invoice.billPhone ? '<div>' + N.escapeHtml(N.invoice.billPhone) + '</div>' : ''}
      ${N.invoice.billEmail ? '<div><a href="mailto:' + N.escapeHtml(N.invoice.billEmail) + '">' + N.escapeHtml(N.invoice.billEmail) + '</a></div>' : ''}
    `;

        document.getElementById('projectBlock').innerHTML = N.invoice.project
          ? N.escapeHtml(N.invoice.project).replace(/\n/g, '<br>')
          : '<span class="empty-hint">Add project details</span>';

        const body = document.getElementById('itemsBody');
        body.innerHTML = '';
        let subtotal = 0;
        const MIN_ROWS = 8;
        const rowsToRender = Math.max(N.invoice.items.length, MIN_ROWS);
        for (let i = 0; i < rowsToRender; i++) {
          const item = N.invoice.items[i];
          const tr = document.createElement('tr');
          if (item) {
            const amount = (Number(item.qty) || 0) * (Number(item.price) || 0);
            subtotal += amount;
            tr.innerHTML = `
          <td class="idx-col">${i + 1}</td>
          <td>${N.escapeHtml(item.description)}</td>
          <td class="num-col">${item.qty !== '' ? N.escapeHtml(item.qty) : ''}</td>
          <td class="num-col">${item.price !== '' ? N.escapeHtml(N.formatCurrency(item.price)) : ''}</td>
          <td class="num-col">${N.escapeHtml(N.formatCurrency(amount))}</td>
        `;
          } else {
            tr.className = 'blank-row';
            tr.innerHTML = `<td class="idx-col">${i + 1}</td><td>&nbsp;</td><td class="num-col"></td><td class="num-col"></td><td class="num-col"></td>`;
          }
          body.appendChild(tr);
        }

        let discount = Number(N.invoice.discount) || 0;
        let advance = Number(N.invoice.advance) || 0;
        let total = subtotal - discount - advance;

        if (discount > 0 || advance > 0) {
          document.getElementById('subtotalsBlock').innerHTML = `
              <div class="totals-row" style="margin-top: 18px; padding-top: 10px; border-top: 2px solid #1c1c1c;">
                <span class="t-label">Subtotal</span>
                <span class="t-amount">${N.escapeHtml(N.formatCurrency(subtotal))}</span>
              </div>
              ${discount > 0 ? `
              <div class="subtotal-row">
                <span class="t-label">Discount</span>
                <span class="t-amount">- ${N.escapeHtml(N.formatCurrency(discount))}</span>
              </div>` : ''}
              ${advance > 0 ? `
              <div class="subtotal-row">
                <span class="t-label">Advance Paid</span>
                <span class="t-amount">- ${N.escapeHtml(N.formatCurrency(advance))}</span>
              </div>` : ''}
              <div class="totals-row" style="margin-top: 6px; padding-top: 6px; border-top: 1px solid #1c1c1c;">
                <span class="t-label">Total Due</span>
                <span class="t-amount">${N.escapeHtml(N.formatCurrency(total))}</span>
              </div>
           `;
        } else {
          document.getElementById('subtotalsBlock').innerHTML = `
              <div class="totals-row">
                <span class="t-label">Total</span>
                <span class="t-amount">${N.escapeHtml(N.formatCurrency(subtotal))}</span>
              </div>
           `;
        }

        const lines = (N.settings.terms || '').split('\n').map(l => l.trim()).filter(Boolean);
        if (!lines.length) {
          document.getElementById('notesBlock').innerHTML = '';
        } else {
          const bodyLines = lines.slice(0, -1);
          const closing = lines[lines.length - 1];
          document.getElementById('notesBlock').innerHTML =
            bodyLines.map(l => '<div>' + N.escapeHtml(l) + '</div>').join('') +
            '<div class="closing-line">' + N.escapeHtml(closing) + '</div>';
        }

        clearTimeout(N.draftSaveTimer);
        N.draftSaveTimer = null;
        N.updateMobileSheetScale();
        if (N.suppressDraftAutosave || (options && options.skipDraftSave)) {
          return;
        }
        N.draftSaveTimer = setTimeout(async () => {
          N.draftSaveTimer = null;
          if (N.invoice.id && !N.suppressDraftAutosave) {
            await N.persistInvoiceDraft();
          }
        }, 1000);
      }

      function syncInvoiceClientHint(clientId) {
        const hintEl = document.getElementById('invoiceClientHint');
        if (!hintEl) return;
        const cleanId = clientId ? String(clientId) : '';
        const client = cleanId ? N.savedClients.find(c => c && c.id === cleanId) : null;
        if (client) {
          hintEl.textContent = `Linked to ${client.name || 'Saved client'}`;
          hintEl.hidden = false;
        } else {
          hintEl.textContent = '';
          hintEl.hidden = true;
        }
      }

      function populateClientSelect(clientsList, selectedId) {
        const selectEl = document.getElementById('invoiceClientSelect');
        if (!selectEl) return;
        const list = Array.isArray(clientsList) ? clientsList.slice() : [];
        list.sort((a, b) => String((a && a.name) || '').localeCompare(String((b && b.name) || ''), undefined, { sensitivity: 'base' }));

        selectEl.textContent = '';
        const defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = '— Select saved client —';
        selectEl.appendChild(defaultOpt);

        let matchedSelected = false;
        list.forEach(c => {
          if (!c || !c.id) return;
          const opt = document.createElement('option');
          opt.value = String(c.id);
          opt.textContent = c.company ? `${c.name || 'Unnamed Client'} — ${c.company}` : (c.name || 'Unnamed Client');
          if (selectedId && String(c.id) === String(selectedId)) {
            matchedSelected = true;
          }
          selectEl.appendChild(opt);
        });

        selectEl.value = matchedSelected ? String(selectedId) : '';
        syncInvoiceClientHint(selectEl.value);
      }

      async function loadSavedClients() {
        let list = [];
        try {
          if (window.StudioDB && typeof window.StudioDB.loadClients === 'function') {
            list = await window.StudioDB.loadClients();
          } else if (N.hasLocalStorage) {
            const clientsKey = N.getScopedStorageKey('clients-data');
            const raw = clientsKey ? localStorage.getItem(clientsKey) : null;
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) list = parsed;
            }
          }
        } catch (e) {
          list = [];
        }
        N.savedClients = Array.isArray(list) ? list : [];
        return N.savedClients;
      }

      /* ---------------------------------------------------------------
         BIND: invoice form fields <-> state
      --------------------------------------------------------------- */
      function bindInvoiceFields() {
        const bindInput = (id, fn) => {
          const el = document.getElementById(id);
          if (el) el.addEventListener('input', fn);
        };
        const bindClick = (id, fn) => {
          const el = document.getElementById(id);
          if (el) el.addEventListener('click', fn);
        };

        const clientSelect = document.getElementById('invoiceClientSelect');
        if (clientSelect) {
          clientSelect.addEventListener('change', e => {
            const selectedId = e.target.value || '';
            N.invoice.clientId = selectedId;
            if (!selectedId) {
              syncInvoiceClientHint('');
              renderPreview();
              return;
            }
            const client = N.savedClients.find(c => c && c.id === selectedId);
            if (client) {
              N.invoice.billName = client.name || '';
              N.invoice.billCompany = client.company || '';
              N.invoice.billPhone = client.phone || '';
              N.invoice.billEmail = client.email || '';
              const setVal = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.value = val;
              };
              setVal('billName', N.invoice.billName);
              setVal('billCompany', N.invoice.billCompany);
              setVal('billPhone', N.invoice.billPhone);
              setVal('billEmail', N.invoice.billEmail);
            }
            syncInvoiceClientHint(selectedId);
            renderPreview();
          });
        }

        bindInput('billName', e => { N.invoice.billName = e.target.value; renderPreview(); });
        bindInput('billCompany', e => { N.invoice.billCompany = e.target.value; renderPreview(); });
        bindInput('billPhone', e => { N.invoice.billPhone = e.target.value; renderPreview(); });
        bindInput('billEmail', e => { N.invoice.billEmail = e.target.value; renderPreview(); });
        bindInput('projectDetails', e => { N.invoice.project = e.target.value; renderPreview(); });
        bindInput('invoiceDate', e => { N.invoice.date = e.target.value; renderPreview(); });
        bindInput('invoiceIdInput', e => {
          N.invoice.id = e.target.value.replace(/^#/, '').trim().toUpperCase();
          renderPreview();
        });
        bindInput('invoiceDiscount', e => { N.invoice.discount = e.target.value; renderPreview(); });
        bindInput('invoiceAdvance', e => { N.invoice.advance = e.target.value; renderPreview(); });

        bindClick('btnAddItem', () => {
          N.invoice.items.push(N.newItem());
          renderItemRows();
          renderPreview();
        });
        bindClick('btnRegenId', async () => {
          N.invoice.id = await N.generateInvoiceId(N.invoice.date);
          const inp = document.getElementById('invoiceIdInput');
          if (inp) inp.value = N.invoice.id;
          renderPreview();
        });
        bindClick('btnSaveInvoice', async () => {
          const btn = document.getElementById('btnSaveInvoice');
          if (!N.isHydrated || !btn || btn.disabled) return;
          const cleanId = String(N.invoice.id || '').trim();
          if (!cleanId) {
            flashButton('btnSaveInvoice', 'ID Required');
            document.getElementById('invoiceIdInput')?.focus();
            return;
          }
          N.invoice.id = cleanId;
          btn.disabled = true;
          if (btn.classList) btn.classList.add('is-loading');
          if (typeof btn.setAttribute === 'function') btn.setAttribute('aria-busy', 'true');
          const progressBar = document.getElementById('invoiceProgressBar');
          if (progressBar) {
            if (progressBar.classList) progressBar.classList.add('is-active');
            if (typeof progressBar.setAttribute === 'function') progressBar.setAttribute('aria-hidden', 'false');
          }
          if (document.body && typeof document.body.setAttribute === 'function') {
            document.body.setAttribute('aria-busy', 'true');
          }
          try {
            const status = await N.saveCurrentInvoiceToHistory();
            const newId = String(N.invoice.id || '').trim();
            const idSuffix = newId && newId !== cleanId ? ' as #' + newId : '';
            if (status === 'saved') {
              if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
                window.LuminosityAudio.play('save');
              }
              // D-03: name the new number when the save reassigned it.
              flashButton('btnSaveInvoice', 'Saved' + idSuffix);
            } else if (status === 'savedLocally') {
              showInvoiceNotice('Cloud sync offline — invoice saved on this device only' + idSuffix + '.', 'warning');
              flashButton('btnSaveInvoice', 'Saved Locally' + idSuffix);
            } else {
              flashButton('btnSaveInvoice', 'Not saved');
              showInvoiceNotice('Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.', 'error');
            }
          } catch (err) {
            flashButton('btnSaveInvoice', 'Not saved');
            showInvoiceNotice('Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.', 'error');
          } finally {
            btn.disabled = false;
            if (btn.classList) btn.classList.remove('is-loading');
            if (typeof btn.removeAttribute === 'function') btn.removeAttribute('aria-busy');
            if (progressBar) {
              if (progressBar.classList) progressBar.classList.remove('is-active');
              if (typeof progressBar.setAttribute === 'function') progressBar.setAttribute('aria-hidden', 'true');
            }
            if (document.body && typeof document.body.removeAttribute === 'function') {
              document.body.removeAttribute('aria-busy');
            }
          }
        });
        bindClick('btnResetForm', N.startNewInvoice);
      }

      /* ---------------------------------------------------------------
         BIND: settings form
      --------------------------------------------------------------- */
      function populateSettingsForm() {
        const setVal = (id, v) => {
          const el = document.getElementById(id);
          if (el) el.value = v;
        };
        setVal('setCurrency', N.settings.currency || '₹');
        setVal('setCompanyName', N.settings.companyName || '');
        setVal('setCompanyAddress', N.settings.companyAddress || '');
        setVal('setCompanyPhone', N.settings.companyPhone || '');
        setVal('setCompanyEmail', N.settings.companyEmail || '');
        setVal('setTerms', N.settings.terms || '');
        const preview = document.getElementById('settingsLogoPreview');
        N.renderLogoImage(preview, N.settings.logoDataUrl);
      }

      function setSettingsStatus(text) {
        const el = document.getElementById('settingsSaveStatus');
        if (el) el.textContent = text;
      }

      function updatePersistNoteStatus(dotState, message) {
        const persistNoteEl = document.getElementById('persistNote');
        if (!persistNoteEl) return;
        let dotEl = persistNoteEl.querySelector ? persistNoteEl.querySelector('.cloud-status-dot') : null;
        if (!dotEl) {
          dotEl = document.createElement('span');
          dotEl.id = 'invoiceCloudDot';
          dotEl.style.width = '7px';
          dotEl.style.height = '7px';
          if (typeof persistNoteEl.prepend === 'function') {
            persistNoteEl.prepend(dotEl);
          } else if (typeof persistNoteEl.appendChild === 'function') {
            persistNoteEl.appendChild(dotEl);
          }
        }
        const nextDotClass = 'cloud-status-dot ' + (dotState || 'unconfigured');
        dotEl.className = nextDotClass;

        const mobileDotEl = document.getElementById('mobileCloudDot');
        if (mobileDotEl) {
          mobileDotEl.className = nextDotClass;
        }
        if (typeof N.updateCloudAccessibility === 'function') {
          N.updateCloudAccessibility({ detail: { status: dotState || 'unconfigured' } });
        }

        let textEl = persistNoteEl.querySelector ? persistNoteEl.querySelector('.cloud-status-text') : null;
        if (!textEl) {
          textEl = document.createElement('span');
          textEl.className = 'cloud-status-text';
          if (typeof persistNoteEl.appendChild === 'function') {
            persistNoteEl.appendChild(textEl);
          }
        }
        textEl.textContent = message;
      }

      let invoiceNoticeTimer = null;
      function showInvoiceNotice(message, variant, sticky) {
        const noticeEl = document.getElementById('invoiceStatusNotice');
        if (!noticeEl) return;
        clearTimeout(invoiceNoticeTimer);
        invoiceNoticeTimer = null;
        // Assigning textContent also drops any close button from a previous notice.
        noticeEl.textContent = String(message || '');
        if (noticeEl.classList) {
          noticeEl.classList.remove('is-error', 'is-warning');
          if (variant === 'error') noticeEl.classList.add('is-error');
          else if (variant === 'warning') noticeEl.classList.add('is-warning');
        }
        noticeEl.hidden = !message;
        if (message && sticky) {
          // INV-05: the corrupt-handoff notice stays until dismissed.
          const closeBtn = document.createElement('button');
          closeBtn.type = 'button';
          closeBtn.className = 'toast-close';
          closeBtn.setAttribute('aria-label', 'Dismiss notice');
          closeBtn.textContent = '×';
          closeBtn.addEventListener('click', () => { noticeEl.hidden = true; });
          noticeEl.prepend(closeBtn);
        } else if (message) {
          invoiceNoticeTimer = setTimeout(() => {
            noticeEl.hidden = true;
          }, 5500);
        }
      }

      function readSettingsFieldsIntoState() {
        const getVal = id => {
          const el = document.getElementById(id);
          return el ? el.value : '';
        };
        N.settings.currency = getVal('setCurrency') || '₹';
        N.settings.companyName = getVal('setCompanyName');
        N.settings.companyAddress = getVal('setCompanyAddress');
        N.settings.companyPhone = getVal('setCompanyPhone');
        N.settings.companyEmail = getVal('setCompanyEmail');
        N.settings.terms = getVal('setTerms');
      }

      async function persistSettingsNow() {
        const ok = await N.storeSet('settings', JSON.stringify(N.settings));
        const cloudConnected = window.StudioDB && window.StudioDB.state && window.StudioDB.state.status === 'connected';
        if (ok) {
          setSettingsStatus(cloudConnected ? 'All changes synced to cloud' : 'All changes saved locally');
        } else {
          setSettingsStatus('Cloud sync failed — saved locally only.');
        }
        return ok;
      }

      let settingsSaveTimer = null;
      function scheduleSettingsAutosave() {
        readSettingsFieldsIntoState();
        renderPreview();
        setSettingsStatus('Saving…');
        clearTimeout(settingsSaveTimer);
        settingsSaveTimer = setTimeout(persistSettingsNow, 450);
      }

      function bindSettingsFields() {
        ['setCurrency', 'setCompanyName', 'setCompanyAddress', 'setCompanyPhone', 'setCompanyEmail', 'setTerms'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.addEventListener('input', scheduleSettingsAutosave);
        });
        const logoInput = document.getElementById('logoFileInput');
        if (logoInput) {
          logoInput.addEventListener('change', e => {
            const file = e.target.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = async () => {
              const img = new Image();
              img.onload = async () => {
                const canvas = document.createElement('canvas');
                const MAX_SIZE = 400;
                let width = img.width;
                let height = img.height;
                if (width > height && width > MAX_SIZE) {
                  height *= MAX_SIZE / width;
                  width = MAX_SIZE;
                } else if (height > MAX_SIZE) {
                  width *= MAX_SIZE / height;
                  height = MAX_SIZE;
                }
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(img, 0, 0, width, height);
                N.settings.logoDataUrl = canvas.toDataURL('image/jpeg', 0.85);
                populateSettingsForm();
                renderPreview();
                await persistSettingsNow();
                e.target.value = '';
              };
              img.src = reader.result;
            };
            reader.readAsDataURL(file);
          });
        }
        document.getElementById('btnRemoveLogo')?.addEventListener('click', async () => {
          N.settings.logoDataUrl = '';
          populateSettingsForm();
          renderPreview();
          await persistSettingsNow();
        });
        document.getElementById('btnSaveSettings')?.addEventListener('click', async () => {
          if (!N.isHydrated) return;
          clearTimeout(settingsSaveTimer);
          readSettingsFieldsIntoState();
          const ok = await persistSettingsNow();
          if (ok && window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
            window.LuminosityAudio.play('save');
          }
          renderPreview();
          populateSettingsForm();
          flashButton('btnSaveSettings', ok ? 'Saved' : 'Saved Locally');
        });
        document.getElementById('btnResetAll')?.addEventListener('click', async () => {
          if (!confirm('This clears saved defaults, invoice history and month counters. Continue?')) return;
          if (window.StudioDB && window.StudioDB.replaceInvoiceKV) {
            await window.StudioDB.replaceInvoiceKV({}, true);
          } else {
            const keys = await N.listAllKeys();
            for (const k of keys) await N.storeDelete(k);
          }
          if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
            window.LuminosityAudio.play('delete');
          }
          location.reload();
        });
        document.getElementById('btnResetSeq')?.addEventListener('click', async () => {
          if (!confirm('This resets the stored counter for this month. Numbering still continues after the highest number in your saved invoices. Continue?')) return;
          const d = N.parseISO(N.todayISO());
          const monKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const seqStorageKey = `seq:${monKey}`;
          await N.storeSet(seqStorageKey, '0');
          flashButton('btnResetSeq', 'Reset');
        });
        document.getElementById('btnExportBackup')?.addEventListener('click', N.exportAllDataBackup);
        document.getElementById('btnExportBackup2')?.addEventListener('click', N.exportAllDataBackup);
        document.getElementById('backupFileInput')?.addEventListener('change', e => {
          const file = e.target.files[0];
          if (file) N.importAllDataBackup(file);
          e.target.value = '';
        });
      }

      function flashButton(id, text) {
        const btn = document.getElementById(id);
        // Remember the original once, so a second flash inside the window
        // cannot freeze the flashed text as its restore target.
        if (btn.dataset.label === undefined) btn.dataset.label = btn.textContent;
        btn.textContent = text;
        setTimeout(() => { btn.textContent = btn.dataset.label; }, 1400);
      }

      /* Namespace exports for the other invoice files. draftSaveTimer and
         suppressDraftAutosave are already properties on N above. */
      N.renderItemRows = renderItemRows;
      N.renderPreview = renderPreview;
      N.syncInvoiceClientHint = syncInvoiceClientHint;
      N.flashButton = flashButton;
      N.loadSavedClients = loadSavedClients;
      N.populateClientSelect = populateClientSelect;
      N.populateSettingsForm = populateSettingsForm;
      N.bindInvoiceFields = bindInvoiceFields;
      N.bindSettingsFields = bindSettingsFields;
      N.setSettingsStatus = setSettingsStatus;
      N.updatePersistNoteStatus = updatePersistNoteStatus;
      N.showInvoiceNotice = showInvoiceNotice;
})();
