(function () {
      "use strict";

      /* ---------------------------------------------------------------
         STORAGE LAYER
         Uses localStorage so everything saved here stays on this PC,
         in this browser, across sessions — meant for running the file
         locally rather than inside Claude.ai.
      --------------------------------------------------------------- */
      const STORAGE_PREFIX = 'invoiceApp:';
      const memoryStore = {};

      function lsAvailable() {
        try {
          const t = '__ledgerline_test__';
          localStorage.setItem(t, '1');
          localStorage.removeItem(t);
          return true;
        } catch (e) { return false; }
      }
      const hasLocalStorage = lsAvailable();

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

      async function storeGet(key) {
        if (window.StudioDB) {
          const val = await window.StudioDB.storeGet(key);
          if (val !== null && val !== undefined) return val;
        }
        if (hasLocalStorage) {
          const scopedKey = getScopedStorageKey(STORAGE_PREFIX + key);
          return scopedKey ? localStorage.getItem(scopedKey) : null;
        }
        return Object.prototype.hasOwnProperty.call(memoryStore, key) ? memoryStore[key] : null;
      }
      async function storeSet(key, value) {
        if (value === undefined || value === null) return false;
        const valStr = typeof value === 'string' ? value : JSON.stringify(value);
        if (typeof valStr !== 'string') return false;

        if (window.StudioDB) {
          return await window.StudioDB.storeSet(key, valStr);
        }
        if (hasLocalStorage) {
          const scopedKey = getScopedStorageKey(STORAGE_PREFIX + key);
          if (!scopedKey) return false;
          try { localStorage.setItem(scopedKey, valStr); return true; } catch (e) { return false; }
        }
        memoryStore[key] = valStr; return true;
      }
      function ensureLocalStoreValue(key, valStr) {
        if (!key || typeof valStr !== 'string') return false;
        if (hasLocalStorage) {
          const scopedKey = getScopedStorageKey(STORAGE_PREFIX + key);
          if (!scopedKey) return false;
          try {
            if (localStorage.getItem(scopedKey) === valStr) return true;
            localStorage.setItem(scopedKey, valStr);
            return localStorage.getItem(scopedKey) === valStr;
          } catch (e) {
            return false;
          }
        }
        memoryStore[key] = valStr;
        return true;
      }
      async function storeDelete(key) {
        if (window.StudioDB) {
          return await window.StudioDB.storeDelete(key);
        }
        if (hasLocalStorage) {
          const scopedKey = getScopedStorageKey(STORAGE_PREFIX + key);
          if (scopedKey) localStorage.removeItem(scopedKey);
          return true;
        }
        delete memoryStore[key]; return true;
      }
      async function listAllKeys() {
        if (window.StudioDB) {
          return await window.StudioDB.listAllKeys();
        }
        if (hasLocalStorage) {
          const scopedPrefix = getScopedStoragePrefix(STORAGE_PREFIX);
          if (!scopedPrefix) return [];
          const keys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k && k.indexOf(scopedPrefix) === 0) keys.push(k.slice(scopedPrefix.length));
          }
          return keys;
        }
        return Object.keys(memoryStore);
      }

      /* ---------------------------------------------------------------
         STATE
      --------------------------------------------------------------- */
      const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

      let settings = {
        currency: '₹',
        companyName: '',
        companyAddress: '',
        companyPhone: '',
        companyEmail: '',
        logoDataUrl: '',
        terms: 'All deliverables are provided as per the agreed project scope.\nAny additional revisions or services beyond the agreed scope may be charged separately.\nThis invoice confirms that full payment has been received and the project has been successfully completed.'
      };

      let invoice = {
        id: '',
        date: todayISO(),
        clientId: '',
        billName: '',
        billCompany: '',
        billPhone: '',
        billEmail: '',
        project: '',
        items: [],
        discount: 0,
        advance: 0
      };

      let savedClients = [];

      let dbSort = { key: 'dateIso', dir: 'desc' };
      let dbSearch = '';

      function todayISO() {
        const d = new Date();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${d.getFullYear()}-${m}-${day}`;
      }

      function newItem() {
        return { key: Math.random().toString(36).slice(2, 9), description: '', qty: 1, price: 0 };
      }

      /* ---------------------------------------------------------------
         INVOICE ID GENERATION — #MON + SEQ(2) + RAND(2)
      --------------------------------------------------------------- */
      async function generateInvoiceId(isoDate) {
        const d = parseISO(isoDate);
        const monKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const seqStorageKey = `seq:${monKey}`;
        let seq;
        if (window.StudioDB && typeof window.StudioDB.nextInvoiceSeq === 'function') {
          seq = await window.StudioDB.nextInvoiceSeq(seqStorageKey);
        } else {
          seq = parseInt(await storeGet(seqStorageKey), 10);
          if (isNaN(seq)) seq = 0;
          seq += 1;
          await storeSet(seqStorageKey, String(seq));
        }
        const mon = MONTHS[d.getMonth()];
        const seqStr = String(seq).padStart(2, '0');
        let existingIds = new Set();
        try {
          const hist = await getHistoryIndex();
          if (Array.isArray(hist)) {
            existingIds = new Set(hist.map(it => it && it.id).filter(Boolean));
          }
        } catch (e) {}

        let candidate = '';
        for (let attempt = 0; attempt < 5; attempt++) {
          const rand = String(Math.floor(Math.random() * 100)).padStart(2, '0');
          candidate = `${mon}${seqStr}${rand}`;
          if (!existingIds.has(candidate)) break;
        }
        return candidate;
      }

      function parseISO(iso) {
        if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
          return new Date();
        }
        const [y, m, day] = iso.split('-').map(Number);
        return new Date(y, m - 1, day);
      }

      function formatDisplayDate(iso) {
        const d = parseISO(iso);
        return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
      }

      function formatCurrency(n) {
        n = Number(n) || 0;
        const opts = (n % 1 !== 0) ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 };
        return (settings.currency || '₹') + ' ' + n.toLocaleString(undefined, opts);
      }

      function escapeHtml(str) {
        if (str === undefined || str === null) return '';
        return String(str).replace(/[&<>"']/g, function (c) {
          return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
      }

      function isSafeLogoDataUrl(dataUrl) {
        return typeof dataUrl === 'string' &&
          /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl);
      }

      function renderLogoImage(container, dataUrl) {
        if (!container) return;
        container.textContent = '';
        const img = document.createElement('img');
        if (isSafeLogoDataUrl(dataUrl)) {
          img.src = dataUrl;
          img.alt = 'logo';
        } else {
          img.src = '/luminosity/images/logo-dark.png';
          img.alt = 'Luminav Logo';
          img.className = 'brand-logo-img';
        }
        container.appendChild(img);
      }

      function mergeSettingsFromJson(raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            settings = Object.assign(settings, parsed);
            if (!isSafeLogoDataUrl(settings.logoDataUrl)) {
              settings.logoDataUrl = '';
            }
          }
        } catch (e) {}
      }

      function initials(name) {
        if (!name) return 'L';
        const parts = name.trim().split(/\s+/).filter(Boolean);
        if (!parts.length) return 'L';
        if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }

      /* ---------------------------------------------------------------
         RENDER: SIDEBAR FORM (line items)
      --------------------------------------------------------------- */
      function renderItemRows() {
        const container = document.getElementById('itemsContainer');
        container.innerHTML = '';
        invoice.items.forEach((item, idx) => {
          const row = document.createElement('div');
          row.className = 'item-row';
          row.innerHTML = `
        ${invoice.items.length > 1 ? '<button type="button" class="remove-item" data-idx="' + idx + '" title="Remove item" aria-label="Remove line item">&times;</button>' : ''}
        <div class="field-group">
          <label class="field-label">Description</label>
          <input type="text" class="item-desc" data-idx="${idx}" value="${escapeHtml(item.description)}" placeholder="e.g. DOP services - shoot day">
        </div>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Quantity</label>
            <input type="number" class="item-qty" data-idx="${idx}" value="${escapeHtml(item.qty)}" min="0" step="1">
          </div>
          <div class="field-group">
            <label class="field-label">Price</label>
            <input type="number" class="item-price" data-idx="${idx}" value="${escapeHtml(item.price)}" min="0" step="0.01">
          </div>
        </div>
        <div class="item-amount-line"><span>Amount</span><b class="item-line-amount" data-idx="${idx}">${escapeHtml(formatCurrency((Number(item.qty) || 0) * (Number(item.price) || 0)))}</b></div>
      `;
          container.appendChild(row);
        });

        container.querySelectorAll('.item-desc').forEach(el => el.addEventListener('input', e => {
          invoice.items[+e.target.dataset.idx].description = e.target.value;
          renderPreview();
        }));
        container.querySelectorAll('.item-qty').forEach(el => el.addEventListener('input', e => {
          const idx = +e.target.dataset.idx;
          invoice.items[idx].qty = e.target.value;
          const amt = (Number(invoice.items[idx].qty) || 0) * (Number(invoice.items[idx].price) || 0);
          container.querySelector(`.item-line-amount[data-idx="${idx}"]`).textContent = formatCurrency(amt);
          renderPreview();
        }));
        container.querySelectorAll('.item-price').forEach(el => el.addEventListener('input', e => {
          const idx = +e.target.dataset.idx;
          invoice.items[idx].price = e.target.value;
          const amt = (Number(invoice.items[idx].qty) || 0) * (Number(invoice.items[idx].price) || 0);
          container.querySelector(`.item-line-amount[data-idx="${idx}"]`).textContent = formatCurrency(amt);
          renderPreview();
        }));
        container.querySelectorAll('.remove-item').forEach(el => el.addEventListener('click', e => {
          invoice.items.splice(+e.currentTarget.dataset.idx, 1);
          renderItemRows();
          renderPreview();
        }));
      }

      /* ---------------------------------------------------------------
         RENDER: INVOICE PREVIEW (the actual invoice sheet)
      --------------------------------------------------------------- */
      let draftSaveTimer = null;
      let suppressDraftAutosave = false;
      function renderPreview(options) {
        document.getElementById('companyBlock').innerHTML = settings.companyName || settings.companyAddress || settings.companyPhone || settings.companyEmail
          ? `
        <div class="company-name">${escapeHtml(settings.companyName)}</div>
        <div>${escapeHtml(settings.companyAddress).replace(/\n/g, '<br>')}</div>
        <div>${escapeHtml(settings.companyPhone)}</div>
        <div>${settings.companyEmail ? '<a href="mailto:' + escapeHtml(settings.companyEmail) + '">' + escapeHtml(settings.companyEmail) + '</a>' : ''}</div>
      `
          : '<span class="empty-hint">Add your company details in Defaults</span>';

        const logoBox = document.getElementById('logoBox');
        renderLogoImage(logoBox, settings.logoDataUrl);

        document.getElementById('metaDate').textContent = formatDisplayDate(invoice.date);
        document.getElementById('metaId').textContent = '#' + (invoice.id || '—');
        document.getElementById('chipId').textContent = invoice.id || '—';

        document.getElementById('billBlock').innerHTML = `
      <div class="party-label">Bill to</div>
      ${invoice.billName ? '<div class="line1">' + escapeHtml(invoice.billName) + '</div>' : '<span class="empty-hint">Add client details</span>'}
      ${invoice.billCompany ? '<div>' + escapeHtml(invoice.billCompany) + '</div>' : ''}
      ${invoice.billPhone ? '<div>' + escapeHtml(invoice.billPhone) + '</div>' : ''}
      ${invoice.billEmail ? '<div><a href="mailto:' + escapeHtml(invoice.billEmail) + '">' + escapeHtml(invoice.billEmail) + '</a></div>' : ''}
    `;

        document.getElementById('projectBlock').innerHTML = invoice.project
          ? escapeHtml(invoice.project).replace(/\n/g, '<br>')
          : '<span class="empty-hint">Add project details</span>';

        const body = document.getElementById('itemsBody');
        body.innerHTML = '';
        let subtotal = 0;
        const MIN_ROWS = 8;
        const rowsToRender = Math.max(invoice.items.length, MIN_ROWS);
        for (let i = 0; i < rowsToRender; i++) {
          const item = invoice.items[i];
          const tr = document.createElement('tr');
          if (item) {
            const amount = (Number(item.qty) || 0) * (Number(item.price) || 0);
            subtotal += amount;
            tr.innerHTML = `
          <td class="idx-col">${i + 1}</td>
          <td>${escapeHtml(item.description)}</td>
          <td class="num-col">${item.qty !== '' ? escapeHtml(item.qty) : ''}</td>
          <td class="num-col">${item.price !== '' ? escapeHtml(formatCurrency(item.price)) : ''}</td>
          <td class="num-col">${escapeHtml(formatCurrency(amount))}</td>
        `;
          } else {
            tr.className = 'blank-row';
            tr.innerHTML = `<td class="idx-col">${i + 1}</td><td>&nbsp;</td><td class="num-col"></td><td class="num-col"></td><td class="num-col"></td>`;
          }
          body.appendChild(tr);
        }

        let discount = Number(invoice.discount) || 0;
        let advance = Number(invoice.advance) || 0;
        let total = subtotal - discount - advance;

        if (discount > 0 || advance > 0) {
          document.getElementById('subtotalsBlock').innerHTML = `
              <div class="totals-row" style="margin-top: 18px; padding-top: 10px; border-top: 2px solid #1c1c1c;">
                <span class="t-label">Subtotal</span>
                <span class="t-amount">${escapeHtml(formatCurrency(subtotal))}</span>
              </div>
              ${discount > 0 ? `
              <div class="subtotal-row">
                <span class="t-label">Discount</span>
                <span class="t-amount">- ${escapeHtml(formatCurrency(discount))}</span>
              </div>` : ''}
              ${advance > 0 ? `
              <div class="subtotal-row">
                <span class="t-label">Advance Paid</span>
                <span class="t-amount">- ${escapeHtml(formatCurrency(advance))}</span>
              </div>` : ''}
              <div class="totals-row" style="margin-top: 6px; padding-top: 6px; border-top: 1px solid #1c1c1c;">
                <span class="t-label">Total Due</span>
                <span class="t-amount">${escapeHtml(formatCurrency(total))}</span>
              </div>
           `;
        } else {
          document.getElementById('subtotalsBlock').innerHTML = `
              <div class="totals-row">
                <span class="t-label">Total</span>
                <span class="t-amount">${escapeHtml(formatCurrency(subtotal))}</span>
              </div>
           `;
        }

        const lines = (settings.terms || '').split('\n').map(l => l.trim()).filter(Boolean);
        if (!lines.length) {
          document.getElementById('notesBlock').innerHTML = '';
        } else {
          const bodyLines = lines.slice(0, -1);
          const closing = lines[lines.length - 1];
          document.getElementById('notesBlock').innerHTML =
            bodyLines.map(l => '<div>' + escapeHtml(l) + '</div>').join('') +
            '<div class="closing-line">' + escapeHtml(closing) + '</div>';
        }

        clearTimeout(draftSaveTimer);
        draftSaveTimer = null;
        updateMobileSheetScale();
        if (suppressDraftAutosave || (options && options.skipDraftSave)) {
          return;
        }
        draftSaveTimer = setTimeout(async () => {
          draftSaveTimer = null;
          if (invoice.id && !suppressDraftAutosave) {
            await persistInvoiceDraft();
          }
        }, 1000);
      }

      function syncInvoiceClientHint(clientId) {
        const hintEl = document.getElementById('invoiceClientHint');
        if (!hintEl) return;
        const cleanId = clientId ? String(clientId) : '';
        const client = cleanId ? savedClients.find(c => c && c.id === cleanId) : null;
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
          } else if (hasLocalStorage) {
            const clientsKey = getScopedStorageKey('clients-data');
            const raw = clientsKey ? localStorage.getItem(clientsKey) : null;
            if (raw) {
              const parsed = JSON.parse(raw);
              if (Array.isArray(parsed)) list = parsed;
            }
          }
        } catch (e) {
          list = [];
        }
        savedClients = Array.isArray(list) ? list : [];
        return savedClients;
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
            invoice.clientId = selectedId;
            if (!selectedId) {
              syncInvoiceClientHint('');
              renderPreview();
              return;
            }
            const client = savedClients.find(c => c && c.id === selectedId);
            if (client) {
              invoice.billName = client.name || '';
              invoice.billCompany = client.company || '';
              invoice.billPhone = client.phone || '';
              invoice.billEmail = client.email || '';
              const setVal = (id, val) => {
                const el = document.getElementById(id);
                if (el) el.value = val;
              };
              setVal('billName', invoice.billName);
              setVal('billCompany', invoice.billCompany);
              setVal('billPhone', invoice.billPhone);
              setVal('billEmail', invoice.billEmail);
            }
            syncInvoiceClientHint(selectedId);
            renderPreview();
          });
        }

        bindInput('billName', e => { invoice.billName = e.target.value; renderPreview(); });
        bindInput('billCompany', e => { invoice.billCompany = e.target.value; renderPreview(); });
        bindInput('billPhone', e => { invoice.billPhone = e.target.value; renderPreview(); });
        bindInput('billEmail', e => { invoice.billEmail = e.target.value; renderPreview(); });
        bindInput('projectDetails', e => { invoice.project = e.target.value; renderPreview(); });
        bindInput('invoiceDate', e => { invoice.date = e.target.value; renderPreview(); });
        bindInput('invoiceIdInput', e => {
          invoice.id = e.target.value.replace(/^#/, '').trim().toUpperCase();
          renderPreview();
        });
        bindInput('invoiceDiscount', e => { invoice.discount = e.target.value; renderPreview(); });
        bindInput('invoiceAdvance', e => { invoice.advance = e.target.value; renderPreview(); });

        bindClick('btnAddItem', () => {
          invoice.items.push(newItem());
          renderItemRows();
          renderPreview();
        });
        bindClick('btnRegenId', async () => {
          invoice.id = await generateInvoiceId(invoice.date);
          const inp = document.getElementById('invoiceIdInput');
          if (inp) inp.value = invoice.id;
          renderPreview();
        });
        bindClick('btnSaveInvoice', async () => {
          if (!isHydrated) return;
          const cleanId = String(invoice.id || '').trim();
          if (!cleanId) {
            flashButton('btnSaveInvoice', 'ID Required');
            document.getElementById('invoiceIdInput')?.focus();
            return;
          }
          invoice.id = cleanId;
          const ok = await saveCurrentInvoiceToHistory();
          if (ok && window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
            window.LuminosityAudio.play('save');
          }
          flashButton('btnSaveInvoice', ok ? 'Saved' : 'Saved Locally');
        });
        bindClick('btnResetForm', startNewInvoice);
      }

      /* ---------------------------------------------------------------
         BIND: settings form
      --------------------------------------------------------------- */
      function populateSettingsForm() {
        const setVal = (id, v) => {
          const el = document.getElementById(id);
          if (el) el.value = v;
        };
        setVal('setCurrency', settings.currency || '₹');
        setVal('setCompanyName', settings.companyName || '');
        setVal('setCompanyAddress', settings.companyAddress || '');
        setVal('setCompanyPhone', settings.companyPhone || '');
        setVal('setCompanyEmail', settings.companyEmail || '');
        setVal('setTerms', settings.terms || '');
        const preview = document.getElementById('settingsLogoPreview');
        renderLogoImage(preview, settings.logoDataUrl);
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
        dotEl.className = 'cloud-status-dot ' + (dotState || 'unconfigured');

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
      function showInvoiceNotice(message, variant) {
        const noticeEl = document.getElementById('invoiceStatusNotice');
        if (!noticeEl) return;
        clearTimeout(invoiceNoticeTimer);
        noticeEl.textContent = String(message || '');
        if (noticeEl.classList) {
          noticeEl.classList.remove('is-error', 'is-warning');
          if (variant === 'error') noticeEl.classList.add('is-error');
          else if (variant === 'warning') noticeEl.classList.add('is-warning');
        }
        noticeEl.hidden = !message;
        if (message) {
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
        settings.currency = getVal('setCurrency') || '₹';
        settings.companyName = getVal('setCompanyName');
        settings.companyAddress = getVal('setCompanyAddress');
        settings.companyPhone = getVal('setCompanyPhone');
        settings.companyEmail = getVal('setCompanyEmail');
        settings.terms = getVal('setTerms');
      }

      async function persistSettingsNow() {
        const ok = await storeSet('settings', JSON.stringify(settings));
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
                settings.logoDataUrl = canvas.toDataURL('image/jpeg', 0.85);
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
          settings.logoDataUrl = '';
          populateSettingsForm();
          renderPreview();
          await persistSettingsNow();
        });
        document.getElementById('btnSaveSettings')?.addEventListener('click', async () => {
          if (!isHydrated) return;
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
            const keys = await listAllKeys();
            for (const k of keys) await storeDelete(k);
          }
          if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
            window.LuminosityAudio.play('delete');
          }
          location.reload();
        });
        document.getElementById('btnResetSeq')?.addEventListener('click', async () => {
          if (!confirm('This will reset the generated invoice counter for the current month back to 1. Continue?')) return;
          const d = parseISO(todayISO());
          const monKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
          const seqStorageKey = `seq:${monKey}`;
          await storeSet(seqStorageKey, '0');
          flashButton('btnResetSeq', 'Reset');
        });
        document.getElementById('btnExportBackup')?.addEventListener('click', exportAllDataBackup);
        document.getElementById('btnExportBackup2')?.addEventListener('click', exportAllDataBackup);
        document.getElementById('backupFileInput')?.addEventListener('change', e => {
          const file = e.target.files[0];
          if (file) importAllDataBackup(file);
          e.target.value = '';
        });
      }

      function flashButton(id, text) {
        const btn = document.getElementById(id);
        const original = btn.textContent;
        btn.textContent = text;
        setTimeout(() => { btn.textContent = original; }, 1400);
      }

      /* ---------------------------------------------------------------
         BACKUP EXPORT / IMPORT (Invoices & Project Tracker Data)
      --------------------------------------------------------------- */
      async function exportAllDataBackup() {
        const keys = await listAllKeys();
        const data = {};
        for (const k of keys) {
          if (k !== 'diagnostic:write-test' && k !== 'diagnostic:last-load' && k !== 'incoming_project') {
            data[k] = await storeGet(k);
          }
        }

        // Fetch project records via StudioDB so cloud-only projects are included
        let projectsList = [];
        try {
          if (window.StudioDB && typeof window.StudioDB.loadProjects === 'function') {
            projectsList = await window.StudioDB.loadProjects();
          } else if (hasLocalStorage) {
            const projectsKey = getScopedStorageKey('projects-data');
            const legacyKey = getScopedStorageKey('shoots-data');
            const raw = (projectsKey && localStorage.getItem(projectsKey)) || (legacyKey && localStorage.getItem(legacyKey));
            if (raw) projectsList = JSON.parse(raw) || [];
          }
        } catch (e) {}

        // Fetch client records via StudioDB so cloud-only clients are included
        let clientsList = [];
        try {
          if (window.StudioDB && typeof window.StudioDB.loadClients === 'function') {
            clientsList = await window.StudioDB.loadClients();
          } else if (hasLocalStorage) {
            const clientsKey = getScopedStorageKey('clients-data');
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
        a.download = `studio-backup-${todayISO()}.json`;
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
            const existingKeys = await listAllKeys();
            for (const k of existingKeys) {
              await storeDelete(k);
            }
            for (const k of Object.keys(data)) {
              await storeSet(k, data[k]);
            }
          }
        }

        if (normalizedProjects) {
          if (window.StudioDB && window.StudioDB.replaceAllProjects) {
            prjCloudSynced = await window.StudioDB.replaceAllProjects(normalizedProjects);
          } else if (normalizedProjects.length > 0 && hasLocalStorage) {
            try {
              const projectsKey = getScopedStorageKey('projects-data');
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
          } else if (hasLocalStorage) {
            try {
              const clientsKey = getScopedStorageKey('clients-data');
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
        const raw = await storeGet('invoice-history');
        if (!raw) return [];
        try { return JSON.parse(raw); } catch (e) { return []; }
      }

      async function saveCurrentInvoiceToHistory() {
        const cleanId = String(invoice.id || '').trim();
        if (!cleanId) return false;
        invoice.id = cleanId;
        let subtotal = invoice.items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
        let discount = Number(invoice.discount) || 0;
        let advance = Number(invoice.advance) || 0;
        const total = subtotal - discount - advance;
        const summary = {
          id: invoice.id,
          dateIso: invoice.date,
          dateDisplay: formatDisplayDate(invoice.date),
          billName: invoice.billName || '(no client name)',
          project: invoice.project || '',
          total: total,
          savedAt: Date.now()
        };
        let index = await getHistoryIndex();
        index = index.filter(x => x.id !== invoice.id);
        index.unshift(summary);
        const MAX_HISTORY = 500;
        if (index.length > MAX_HISTORY) {
          const removed = index.slice(MAX_HISTORY);
          index = index.slice(0, MAX_HISTORY);
          for (const item of removed) {
            await storeDelete('invoice:' + item.id);
          }
        }
        const histStr = JSON.stringify(index);
        const invStr = JSON.stringify(invoice);
        const histOk = await storeSet('invoice-history', histStr);
        const invOk = await storeSet('invoice:' + invoice.id, invStr);
        await updateSidebarSummary();
        const savedOk = Boolean(histOk && invOk);
        const savedLocally = savedOk || (
          ensureLocalStoreValue('invoice-history', histStr) &&
          ensureLocalStoreValue('invoice:' + invoice.id, invStr)
        );
        if (savedLocally) {
          await persistInvoiceDraft();
        }
        return savedOk;
      }

      async function updateSidebarSummary() {
        const index = await getHistoryIndex();
        const total = index.reduce((s, it) => s + (Number(it.total) || 0), 0);
        const countEl = document.getElementById('sidebarDbCount');
        if (countEl) countEl.textContent = `${index.length} invoice${index.length === 1 ? '' : 's'}`;
        const totalEl = document.getElementById('sidebarDbTotal');
        if (totalEl) totalEl.textContent = `${formatCurrency(total)} total billed`;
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
        const index = await getHistoryIndex();
        const filtered = filterAndSortIndex(index);
        const tbody = document.getElementById('dbTableBody');

        if (!filtered.length) {
          if (index.length) {
            tbody.innerHTML = '<tr><td colspan="6" class="db-empty">No invoices match your search.</td></tr>';
          } else {
            tbody.innerHTML = '<tr><td colspan="6" class="db-empty"><div class="db-empty-title">No saved invoices yet</div><div class="db-empty-body">Use the Controls panel to create and save your first invoice for PDF export or CSV reporting.</div></td></tr>';
          }
        } else {
          tbody.innerHTML = filtered.map(item => `
        <tr>
          <td class="db-id">#${escapeHtml(item.id)}</td>
          <td>${escapeHtml(item.dateDisplay)}</td>
          <td>${escapeHtml(item.billName)}</td>
          <td class="db-project">${escapeHtml(item.project)}</td>
          <td class="num-col">${escapeHtml(formatCurrency(item.total))}</td>
          <td class="db-actions">
            <button class="db-link" data-load="${escapeHtml(item.id)}">Load</button>
            <button class="db-link" data-dup="${escapeHtml(item.id)}">Duplicate</button>
            <button class="db-link" data-export="${escapeHtml(item.id)}">Export PDF</button>
            <button class="db-link db-link-danger" data-del="${escapeHtml(item.id)}">Delete</button>
          </td>
        </tr>
      `).join('');
        }

        const total = index.reduce((s, it) => s + (Number(it.total) || 0), 0);
        document.getElementById('dbSummary').textContent = `${index.length} invoice${index.length === 1 ? '' : 's'} · ${formatCurrency(total)} total`;

        document.querySelectorAll('#dbTable th[data-sort]').forEach(th => {
          th.classList.toggle('sort-active-asc', th.dataset.sort === dbSort.key && dbSort.dir === 'asc');
          th.classList.toggle('sort-active-desc', th.dataset.sort === dbSort.key && dbSort.dir === 'desc');
        });

        tbody.querySelectorAll('[data-load]').forEach(btn => btn.addEventListener('click', () => loadInvoiceById(btn.dataset.load)));
        tbody.querySelectorAll('[data-dup]').forEach(btn => btn.addEventListener('click', () => duplicateInvoiceById(btn.dataset.dup)));
        tbody.querySelectorAll('[data-export]').forEach(btn => btn.addEventListener('click', (e) => exportInvoiceByIdAsPDF(btn.dataset.export, e.target)));
        tbody.querySelectorAll('[data-del]').forEach(btn => btn.addEventListener('click', () => deleteInvoiceById(btn.dataset.del)));
      }

      async function duplicateInvoiceById(id) {
        const raw = await storeGet('invoice:' + id);
        if (!raw) return;
        try {
          const dup = JSON.parse(raw);
          dup.date = todayISO();
          dup.id = await generateInvoiceId(dup.date);
          invoice = dup;
          applyInvoiceToForm();
          renderItemRows();
          renderPreview();
          switchTab('invoice');
        } catch (e) { }
      }

      async function loadInvoiceById(id) {
        const raw = await storeGet('invoice:' + id);
        if (!raw) return;
        try {
          invoice = JSON.parse(raw);
          if (!invoice.items || !invoice.items.length) invoice.items = [newItem()];
          applyInvoiceToForm();
          renderItemRows();
          renderPreview();
          switchTab('invoice');
        } catch (e) { }
      }

      async function deleteInvoiceById(id) {
        if (!confirm(`Delete invoice #${id}? It will be removed from your saved invoice register. This action cannot be undone.`)) return;
        let index = await getHistoryIndex();
        index = index.filter(x => x.id !== id);
        await storeSet('invoice-history', JSON.stringify(index));
        await storeDelete('invoice:' + id);
        if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('delete');
        }
        renderDatabaseView();
        updateSidebarSummary();
      }

      function applyInvoiceToForm() {
        const clientSelect = document.getElementById('invoiceClientSelect');
        if (clientSelect) {
          const hasMatch = invoice.clientId && savedClients.some(c => c && c.id === invoice.clientId);
          clientSelect.value = hasMatch ? invoice.clientId : '';
          syncInvoiceClientHint(clientSelect.value);
        }
        document.getElementById('billName').value = invoice.billName || '';
        document.getElementById('billCompany').value = invoice.billCompany || '';
        document.getElementById('billPhone').value = invoice.billPhone || '';
        document.getElementById('billEmail').value = invoice.billEmail || '';
        document.getElementById('projectDetails').value = invoice.project || '';
        document.getElementById('invoiceDate').value = invoice.date;
        document.getElementById('invoiceIdInput').value = invoice.id;
        document.getElementById('invoiceDiscount').value = invoice.discount || '';
        document.getElementById('invoiceAdvance').value = invoice.advance || '';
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
          flashButton('btnExportCsv', 'No invoices');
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
            const raw = await storeGet('invoice:' + item.id);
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
        a.download = `invoices-register-${todayISO()}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('export');
        }
        flashButton('btnExportCsv', 'Exported');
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
        const safeName = (invoice.billName || 'Invoice').replace(/[^\w\- ]+/g, '').trim() || 'Invoice';
        document.title = `${invoice.id || 'INVOICE'} - ${safeName}`;
        window.print();
        setTimeout(() => {
          document.title = origTitle;
        }, 1500);
      }

      /* ---------------------------------------------------------------
         PDF EXPORT (auto-downloads, no print dialog)
      --------------------------------------------------------------- */
      let isExportingPdf = false;
      async function exportInvoiceAsPDF(targetInvoice, btnEl) {
        if (isExportingPdf) return;
        isExportingPdf = true;
        const previousText = btnEl ? btnEl.textContent : '';
        if (btnEl) {
          btnEl.textContent = 'Generating...';
          btnEl.style.pointerEvents = 'none';
        }
        const previous = invoice;
        const isSame = targetInvoice === invoice;
        const trackerStrip = document.getElementById('leftTrackerStrip');
        const slideCurtain = document.getElementById('slideCurtainLeft');
        const prevTrackerDisplay = trackerStrip ? trackerStrip.style.display : '';
        const prevCurtainDisplay = slideCurtain ? slideCurtain.style.display : '';
        const el = document.getElementById('sheet');
        const sheetWrap = document.querySelector('.sheet-wrap');
        const prevScale = el && el.style && typeof el.style.getPropertyValue === 'function'
          ? el.style.getPropertyValue('--sheet-scale')
          : '';
        const prevTransform = el && el.style ? el.style.transform : '';
        const prevWrapHeight = sheetWrap && sheetWrap.style ? sheetWrap.style.height : '';
        const prevWrapOverflow = sheetWrap && sheetWrap.style ? sheetWrap.style.overflow : '';

        try {
          if (!isSame) {
            suppressDraftAutosave = true;
            clearTimeout(draftSaveTimer);
            invoice = targetInvoice;
            renderPreview({ skipDraftSave: true });
          }
          await new Promise(r => setTimeout(r, 80));

          // Temporarily neutralize mobile --sheet-scale / transform so html2canvas captures unscaled A4 dimensions
          if (el && el.style) {
            if (typeof el.style.setProperty === 'function') {
              el.style.setProperty('--sheet-scale', '1');
            }
            el.style.transform = 'none';
          }
          if (sheetWrap && sheetWrap.style) {
            sheetWrap.style.height = 'auto';
            sheetWrap.style.overflow = 'visible';
          }

          // Temporarily hide tracker strip & curtain during PDF export to ensure 100% clean PDF
          if (trackerStrip) trackerStrip.style.display = 'none';
          if (slideCurtain) slideCurtain.style.display = 'none';

          const safeName = (invoice.billName || 'invoice').replace(/[^\w\- ]+/g, '').trim() || 'invoice';
          const filename = `${invoice.id || 'INVOICE'} - ${safeName}.pdf`;

          try {
            if (typeof html2pdf !== 'undefined') {
              await html2pdf().set({
                margin: [0, 0, 0, 0],
                filename: filename,
                image: { type: 'jpeg', quality: 0.98 },
                html2canvas: {
                  scale: 2,
                  useCORS: true,
                  allowTaint: true,
                  logging: false,
                  ignoreElements: (element) => {
                    return element.id === 'leftTrackerStrip' ||
                           element.id === 'slideCurtainLeft' ||
                           element.id === 'invoiceStatusNotice' ||
                           element.classList?.contains('left-edge-strip') ||
                           element.classList?.contains('stage-toolbar') ||
                           element.classList?.contains('invoice-toast') ||
                           element.classList?.contains('sidebar');
                  }
                },
                jsPDF: { unit: 'pt', format: 'a4', orientation: 'portrait' }
              }).from(el).save();
              if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
                window.LuminosityAudio.play('export');
              }
            } else {
              printInvoiceCleanly();
              if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
                window.LuminosityAudio.play('export');
              }
            }
          } catch (err) {
            console.warn('html2pdf generation error, falling back to clean print:', err);
            const fallbackMsg = 'PDF export failed in mobile browser. Opening print dialog instead.';
            setSettingsStatus(fallbackMsg);
            updatePersistNoteStatus('error', fallbackMsg);
            showInvoiceNotice(fallbackMsg, 'error');
            printInvoiceCleanly();
            if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
              window.LuminosityAudio.play('export');
            }
          }
        } finally {
          if (trackerStrip) trackerStrip.style.display = prevTrackerDisplay;
          if (slideCurtain) slideCurtain.style.display = prevCurtainDisplay;

          if (!isSame) {
            invoice = previous;
            renderPreview({ skipDraftSave: true });
            suppressDraftAutosave = false;
          }
          if (el && el.style) {
            if (prevScale) {
              if (typeof el.style.setProperty === 'function') {
                el.style.setProperty('--sheet-scale', prevScale);
              }
            } else if (typeof el.style.removeProperty === 'function') {
              el.style.removeProperty('--sheet-scale');
            }
            el.style.transform = prevTransform;
          }
          if (sheetWrap && sheetWrap.style) {
            sheetWrap.style.height = prevWrapHeight;
            sheetWrap.style.overflow = prevWrapOverflow;
          }
          updateMobileSheetScale();
          if (btnEl) {
            btnEl.textContent = previousText;
            btnEl.style.pointerEvents = '';
          }
          isExportingPdf = false;
        }
      }

      async function exportInvoiceByIdAsPDF(id, btnEl) {
        const raw = await storeGet('invoice:' + id);
        if (!raw) return;
        let target;
        try { target = JSON.parse(raw); } catch (e) { return; }
        await exportInvoiceAsPDF(target, btnEl);
      }

      /* ---------------------------------------------------------------
         NEW INVOICE / EXPORT / PRINT
      --------------------------------------------------------------- */
      async function startNewInvoice() {
        if (!isHydrated) return;
        invoice = {
          id: '',
          date: todayISO(),
          clientId: '',
          billName: '',
          billCompany: '',
          billPhone: '',
          billEmail: '',
          project: '',
          items: [newItem()],
          discount: 0,
          advance: 0
        };
        invoice.id = await generateInvoiceId(invoice.date);
        await storeDelete('invoice:draft');
        clearIncomingProjectStaging();
        applyInvoiceToForm();
        renderItemRows();
        renderPreview();
      }

      function updateMobileSheetScale() {
        const sheet = document.getElementById('sheet');
        const sheetWrap = document.querySelector('.sheet-wrap');
        if (!sheet || !sheetWrap) return;
        const vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 1024;
        if (vw <= 900) {
          const wrapWidth = sheetWrap.clientWidth || Math.max(240, vw - 32);
          const scale = Math.max(0.25, Math.min(1, wrapWidth / 900));
          if (sheet.style && typeof sheet.style.setProperty === 'function') {
            sheet.style.setProperty('--sheet-scale', String(scale));
          }
          const sheetHeight = sheet.offsetHeight || 1273;
          if (sheetWrap.style) {
            sheetWrap.style.height = Math.ceil(sheetHeight * scale) + 'px';
          }
        } else {
          const wrapStyle = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function'
            ? window.getComputedStyle(sheetWrap)
            : null;
          const padX = wrapStyle ? (parseFloat(wrapStyle.paddingLeft) || 0) + (parseFloat(wrapStyle.paddingRight) || 0) : 0;
          const padY = wrapStyle ? (parseFloat(wrapStyle.paddingTop) || 0) + (parseFloat(wrapStyle.paddingBottom) || 0) : 0;
          const availWidth = Math.max(240, (sheetWrap.clientWidth || Math.max(240, vw - 466)) - padX);
          const vh = typeof window !== 'undefined' && typeof window.innerHeight === 'number' ? window.innerHeight : 800;
          const availHeight = Math.max(240, (sheetWrap.clientHeight || Math.max(400, vh - 110)) - padY);
          const sheetWidth = sheet.offsetWidth || 900;
          const sheetHeight = sheet.offsetHeight || 1273;
          const scale = Math.max(0.25, Math.min(1, availWidth / sheetWidth, availHeight / sheetHeight));
          if (sheet.style && typeof sheet.style.setProperty === 'function') {
            sheet.style.setProperty('--sheet-scale', String(scale));
          }
          if (sheetWrap.style) {
            sheetWrap.style.height = '';
          }
        }
      }
      window.updateMobileSheetScale = updateMobileSheetScale;

      function setMobileMode(mode, shouldPlayNav, options) {
        const nextMode = mode === 'preview' ? 'preview' : 'controls';
        if (nextMode === 'preview' && (!options || !options.allowDatabaseStage)) {
          const dbStage = document.getElementById('stageDatabaseView');
          const invStage = document.getElementById('stageInvoiceView');
          if ((dbStage && dbStage.style.display === 'block') || (invStage && invStage.style.display === 'none')) {
            switchTab('invoice', false);
          }
        }
        if (document.body && typeof document.body.setAttribute === 'function') {
          document.body.setAttribute('data-mobile-mode', nextMode);
        }
        const controlsBtn = document.getElementById('mobileModeControlsBtn');
        const previewBtn = document.getElementById('mobileModePreviewBtn');
        if (controlsBtn) {
          if (controlsBtn.classList) controlsBtn.classList.toggle('active', nextMode === 'controls');
          if (typeof controlsBtn.setAttribute === 'function') {
            controlsBtn.setAttribute('aria-selected', nextMode === 'controls' ? 'true' : 'false');
          }
        }
        if (previewBtn) {
          if (previewBtn.classList) previewBtn.classList.toggle('active', nextMode === 'preview');
          if (typeof previewBtn.setAttribute === 'function') {
            previewBtn.setAttribute('aria-selected', nextMode === 'preview' ? 'true' : 'false');
          }
        }
        if (nextMode === 'preview') {
          updateMobileSheetScale();
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(updateMobileSheetScale);
          }
        }
        if (shouldPlayNav && window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('nav');
        }
      }
      window.setMobileMode = setMobileMode;

      function bindToolbar() {
        document.getElementById('leftTrackerStrip')?.addEventListener('click', window.slideTransitionToTracker);
        document.getElementById('sidebarTrackerNavBtn')?.addEventListener('click', window.slideTransitionToTracker);
        document.getElementById('mobileTrackerNavBtn')?.addEventListener('click', window.slideTransitionToTracker);
        document.getElementById('mobileModeControlsBtn')?.addEventListener('click', () => setMobileMode('controls', true));
        document.getElementById('mobileModePreviewBtn')?.addEventListener('click', () => setMobileMode('preview', true));
        document.getElementById('btnViewSavedInvoices')?.addEventListener('click', () => {
          switchTab('database');
          setMobileMode('preview', true, { allowDatabaseStage: true });
        });
        window.addEventListener('resize', updateMobileSheetScale);
        if (document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
          document.fonts.ready.then(updateMobileSheetScale);
        }
        document.getElementById('btnNewInvoiceTop')?.addEventListener('click', startNewInvoice);
        document.getElementById('btnNewInvoiceMain')?.addEventListener('click', startNewInvoice);
        document.getElementById('btnPrint')?.addEventListener('click', async () => {
          if (!isHydrated || isExportingPdf) return;
          await saveCurrentInvoiceToHistory();
          printInvoiceCleanly();
        });
        document.getElementById('btnExportPdf')?.addEventListener('click', async (e) => {
          if (!isHydrated || isExportingPdf) return;
          await saveCurrentInvoiceToHistory();
          await exportInvoiceAsPDF(invoice, e.target);
        });
      }

      /* ---------------------------------------------------------------
         TABS
      --------------------------------------------------------------- */
      function switchTab(name, shouldPlayNav) {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
        document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + name));
        const showDb = name === 'database';
        const invView = document.getElementById('stageInvoiceView');
        if (invView) invView.style.display = showDb ? 'none' : '';
        const dbView = document.getElementById('stageDatabaseView');
        if (dbView) dbView.style.display = showDb ? 'block' : 'none';
        if (showDb) {
          renderDatabaseView();
        } else {
          updateMobileSheetScale();
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(updateMobileSheetScale);
          }
        }
        if (shouldPlayNav && window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('nav');
        }
      }
      function bindTabs() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
          btn.addEventListener('click', () => switchTab(btn.dataset.tab, true));
        });
      }

      /* ---------------------------------------------------------------
         INIT
      --------------------------------------------------------------- */
      async function runPersistenceDiagnostic() {
        let workingNow = false;
        const writeTestKey = getScopedStorageKey(STORAGE_PREFIX + 'diagnostic:write-test');
        const lastLoadKey = getScopedStorageKey(STORAGE_PREFIX + 'diagnostic:last-load');
        try {
          if (writeTestKey) {
            const marker = 'ok-' + Date.now();
            localStorage.setItem(writeTestKey, marker);
            workingNow = localStorage.getItem(writeTestKey) === marker;
          }
        } catch (e) { workingNow = false; }

        const previousLoadMarker = (workingNow && lastLoadKey) ? localStorage.getItem(lastLoadKey) : null;
        if (workingNow && lastLoadKey) {
          try { localStorage.setItem(lastLoadKey, String(Date.now())); } catch (e) { }
        }
        return { workingNow, survivedRefresh: !!previousLoadMarker };
      }

      let isHydrated = false;
      function setFormHydrating(hydrating) {
        document.querySelectorAll(
          '#panel-invoice input, #panel-invoice textarea, #panel-invoice select, #panel-invoice button, ' +
          '#panel-settings input, #panel-settings textarea, #panel-settings button, ' +
          '#btnNewInvoiceTop, #btnPrint, #btnExportPdf'
        ).forEach(el => {
          el.disabled = Boolean(hydrating);
        });
      }

      function clearIncomingProjectStaging(incomingLsKey) {
        try {
          const lsKey = incomingLsKey || getScopedStorageKey('invoiceApp:incoming_project');
          if (lsKey && typeof localStorage !== 'undefined' && localStorage) {
            localStorage.removeItem(lsKey);
          }
        } catch (e) {}
        try {
          if (typeof sessionStorage !== 'undefined' && sessionStorage) {
            sessionStorage.removeItem('invoiceApp:incoming_project');
          }
        } catch (e) {}
      }

      async function persistInvoiceDraft(incomingLsKey) {
        const payload = JSON.stringify(invoice);
        let committedToCloud = false;
        try {
          committedToCloud = (await storeSet('invoice:draft', payload)) === true;
        } catch (e) {
          committedToCloud = false;
        }
        const writtenLocally = committedToCloud || ensureLocalStoreValue('invoice:draft', payload);
        if (writtenLocally) {
          clearIncomingProjectStaging(incomingLsKey);
        }
        return { committedToCloud, writtenLocally };
      }

      async function flushPendingDraftSave() {
        const hadPendingTimer = draftSaveTimer !== null;
        if (hadPendingTimer) {
          clearTimeout(draftSaveTimer);
          draftSaveTimer = null;
        }
        if (!hadPendingTimer && (!isHydrated || !invoice.id || suppressDraftAutosave)) {
          return false;
        }
        if (!invoice.id || suppressDraftAutosave) {
          return false;
        }
        try {
          const { committedToCloud, writtenLocally } = await persistInvoiceDraft();
          return Boolean(committedToCloud || writtenLocally);
        } catch (e) {
          return false;
        }
      }
      window.flushPendingDraftSave = flushPendingDraftSave;

      window.slideTransitionToTracker = async function(e) {
        if (e) e.preventDefault();
        const flushPromise = flushPendingDraftSave();
        if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('nav');
        }
        if (document.body && document.body.style) {
          document.body.style.transform = 'translateX(100vw)';
          document.body.style.opacity = '0.1';
          document.body.style.filter = 'blur(6px)';
          document.body.style.transition = 'transform 0.42s cubic-bezier(0.76, 0, 0.24, 1), opacity 0.42s';
        }
        await Promise.all([
          flushPromise,
          new Promise(r => setTimeout(r, 380))
        ]);
        window.location.href = '/luminosity/tracker';
      };

      async function init() {
        const auth = window.LuminosityAuth;
        if (auth && typeof auth.ensureUserCacheIsolation === 'function') {
          auth.ensureUserCacheIsolation();
        }

        const logoutBtn = document.getElementById('logoutBtn');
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

        // Bind navigation, tabs, toolbar, and field listeners synchronously so
        // #leftTrackerStrip, tab switching, and logout work immediately before cloud hydration.
        setMobileMode('controls');
        bindInvoiceFields();
        bindSettingsFields();
        bindToolbar();
        bindTabs();
        bindDatabaseControls();
        if (window.LuminosityAudio && typeof window.LuminosityAudio.bindToggleButton === 'function') {
          window.LuminosityAudio.bindToggleButton('[data-sound-toggle], #soundToggleBtn');
        }
        setFormHydrating(true);

        let authFailed = false;
        try {
          if (auth && typeof auth.verifyServerSession === 'function') {
            const nearExpiry = typeof auth.isSessionNearExpiry === 'function' && auth.isSessionNearExpiry(60);
            const needsAuth = typeof auth.isAuthenticated === 'function' && !auth.isAuthenticated();
            if (nearExpiry || needsAuth) {
              const verifyRes = await auth.verifyServerSession();
              if (verifyRes && verifyRes.valid === false) {
                authFailed = true;
                return;
              }
            } else {
              auth.verifyServerSession().catch(() => {});
            }
          }
          if (window.LuminosityAudio && typeof window.LuminosityAudio.syncFromCloud === 'function') {
            window.LuminosityAudio.syncFromCloud();
          }
          if (window.LuminosityPush && typeof window.LuminosityPush.initOnBoot === 'function') {
            window.LuminosityPush.initOnBoot().catch(() => {});
          }

          const persistNote = document.getElementById('persistNote');
          const diag = await runPersistenceDiagnostic();
          if (persistNote) {
            if (window.StudioDB && window.StudioDB.state.status === 'connected') {
              window.StudioDB.updateDOMStatusIndicators();
            } else if (!diag.workingNow) {
              updatePersistNoteStatus('error', 'Storage blocked by browser.');
            } else if (window.StudioDB) {
              window.StudioDB.updateDOMStatusIndicators();
            } else {
              updatePersistNoteStatus('connected', 'Local Database Online');
            }
          }

          window.addEventListener('studio:db-status', () => {
            if (window.StudioDB) window.StudioDB.updateDOMStatusIndicators();
          });
          window.addEventListener('studio:remote-kv-change', async () => {
            const s = await storeGet('settings');
            if (s) {
              mergeSettingsFromJson(s);
              populateSettingsForm();
            }
            await updateSidebarSummary();
            const dbPanel = document.getElementById('panel-database');
            const dbStage = document.getElementById('stageDatabaseView');
            const isDbActive = (dbPanel && dbPanel.classList.contains('active')) ||
              (dbStage && dbStage.style.display === 'block');
            if (isDbActive) {
              await renderDatabaseView();
            }
          });

          window.addEventListener('studio:remote-client-change', async (e) => {
            const detail = e && e.detail;
            await loadSavedClients();
            const deletedMatch = Boolean(detail && detail.eventType === 'DELETE' && detail.id && invoice.clientId === detail.id);
            const missingAfterReload = Boolean(invoice.clientId && !savedClients.some(c => c && c.id === invoice.clientId));
            if (deletedMatch || missingAfterReload) {
              invoice.clientId = '';
              renderPreview();
            }
            populateClientSelect(savedClients, invoice.clientId);
          });

          const savedSettings = await storeGet('settings');
          if (savedSettings) {
            mergeSettingsFromJson(savedSettings);
          }
          populateSettingsForm();

          // Check for incoming project from Project Tracker (keep staged until invoice:draft commits)
          let incomingProject = null;
          let incomingLsKey = null;
          try {
            incomingLsKey = getScopedStorageKey('invoiceApp:incoming_project');
            const lsRaw = (incomingLsKey && typeof localStorage !== 'undefined' && localStorage)
              ? localStorage.getItem(incomingLsKey)
              : null;
            const ssRaw = (typeof sessionStorage !== 'undefined' && sessionStorage)
              ? sessionStorage.getItem('invoiceApp:incoming_project')
              : null;
            let lsParsed = null;
            let ssParsed = null;
            if (lsRaw) {
              try { lsParsed = JSON.parse(lsRaw); } catch (e) {}
            }
            if (ssRaw) {
              try { ssParsed = JSON.parse(ssRaw); } catch (e) {}
            }
            if (lsParsed && ssParsed) {
              const lsTs = Number(lsParsed.stagedAt) || 0;
              const ssTs = Number(ssParsed.stagedAt) || 0;
              incomingProject = ssTs > lsTs ? ssParsed : lsParsed;
            } else {
              incomingProject = lsParsed || ssParsed || null;
            }
          } catch(e) {}

          if (incomingProject && typeof incomingProject === 'object') {
            invoice.date = incomingProject.date || todayISO();
            invoice.id = await generateInvoiceId(invoice.date);
            invoice.clientId = incomingProject.clientId || '';
            invoice.billName = incomingProject.clientName || incomingProject.title || '';
            invoice.billCompany = incomingProject.company || '';
            invoice.billPhone = incomingProject.phone || '';
            invoice.billEmail = incomingProject.email || '';
            invoice.project = incomingProject.projectScope || incomingProject.deliverables || incomingProject.title || '';
            const fee = Number(incomingProject.payment) || 0;
            const titlePart = incomingProject.title ? String(incomingProject.title) : '';
            const deliverablesPart = incomingProject.deliverables ? String(incomingProject.deliverables) : '';
            const itemDesc = (titlePart && deliverablesPart)
              ? `${titlePart} — ${deliverablesPart}`
              : (titlePart || deliverablesPart || 'Studio & Production Services');
            invoice.items = [{
              key: Math.random().toString(36).slice(2, 9),
              description: itemDesc,
              qty: 1,
              price: fee
            }];
            invoice.advance = Number(incomingProject.paid) || 0;
            invoice.discount = 0;
          } else {
            incomingProject = null;
            const draft = await storeGet('invoice:draft');
            let loadedDraft = false;
            if (draft) {
              try {
                const parsedDraft = JSON.parse(draft);
                if (parsedDraft && typeof parsedDraft === 'object') {
                  invoice = Object.assign(invoice, parsedDraft);
                  if (!Array.isArray(invoice.items) || !invoice.items.length) invoice.items = [newItem()];
                  if (!invoice.date) invoice.date = todayISO();
                  if (!String(invoice.id || '').trim()) invoice.id = await generateInvoiceId(invoice.date);
                  loadedDraft = true;
                }
              } catch (e) { }
            }
            if (!loadedDraft) {
              invoice.items = [newItem()];
              invoice.date = todayISO();
              invoice.id = await generateInvoiceId(invoice.date);
            }
          }

          await loadSavedClients();
          if (incomingProject && invoice.clientId) {
            const matchedClient = savedClients.find(c => c && c.id === invoice.clientId);
            if (matchedClient) {
              if (!incomingProject.clientName && matchedClient.name) invoice.billName = matchedClient.name;
              if (!incomingProject.company && matchedClient.company) invoice.billCompany = matchedClient.company;
              if (!incomingProject.phone && matchedClient.phone) invoice.billPhone = matchedClient.phone;
              if (!incomingProject.email && matchedClient.email) invoice.billEmail = matchedClient.email;
            }
          }

          let stagedDraftCommitted = false;
          let stagedDraftWrittenLocally = false;
          if (incomingProject) {
            const draftResult = await persistInvoiceDraft(incomingLsKey);
            stagedDraftCommitted = draftResult.committedToCloud;
            stagedDraftWrittenLocally = draftResult.writtenLocally;
            if (!stagedDraftCommitted) {
              const stagedNotice = stagedDraftWrittenLocally
                ? 'Cloud sync offline — staged invoice draft saved on this device.'
                : 'Could not save staged invoice draft to cloud. Your draft remains saved on this device.';
              updatePersistNoteStatus(stagedDraftWrittenLocally ? 'offline' : 'error', stagedNotice);
              setSettingsStatus(stagedNotice);
              showInvoiceNotice(stagedNotice, stagedDraftWrittenLocally ? 'warning' : 'error');
            }
          }

          populateClientSelect(savedClients, invoice.clientId);
          applyInvoiceToForm();
          document.getElementById('invoiceDate').value = invoice.date;
          document.getElementById('invoiceIdInput').value = invoice.id;

          renderItemRows();
          renderPreview({ skipDraftSave: Boolean(incomingProject && (stagedDraftCommitted || stagedDraftWrittenLocally)) });
          updateSidebarSummary();
        } finally {
          if (!authFailed) {
            isHydrated = true;
            setFormHydrating(false);
          }
        }
      }

      init();

    })();