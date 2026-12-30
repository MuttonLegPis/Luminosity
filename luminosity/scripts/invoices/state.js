(function () {
      "use strict";

      /* ---------------------------------------------------------------
         INVOICE STATE
         Storage layer, shared state, ID generation and formatting
         helpers, extracted from invoices/app.js (DEBT-06) with no
         behavior change. Creates window.InvoiceStudio; the reassigned
         bindings settings, invoice and savedClients are properties on
         it so the later invoice files share one instance.
      --------------------------------------------------------------- */
      const N = window.InvoiceStudio = window.InvoiceStudio || {};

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

      N.settings = {
        currency: '₹',
        companyName: '',
        companyAddress: '',
        companyPhone: '',
        companyEmail: '',
        logoDataUrl: '',
        terms: 'All deliverables are provided as per the agreed project scope.\nAny additional revisions or services beyond the agreed scope may be charged separately.\nThis invoice confirms that full payment has been received and the project has been successfully completed.'
      };

      N.invoice = {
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

      N.savedClients = [];
      N.activeTab = 'invoice';

      function isMobile() {
        return typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(max-width: 768px)').matches;
      }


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
         INVOICE ID GENERATION — MON + LEAD RAND + SEQ(2+) + TAIL RAND
         Sequence below 100 takes one leading digit (DEC4072 = Dec, 4,
         07, 2); from 100 the leading group is two digits (DEC481002).
      --------------------------------------------------------------- */
      async function generateInvoiceId(isoDate, target) {
        const inv = target || N.invoice;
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
        let existingIds = new Set();
        let highestSeq = 0;
        try {
          const hist = await N.getHistoryIndex();
          if (Array.isArray(hist)) {
            existingIds = new Set(hist.map(it => it && it.id).filter(Boolean));
            for (const it of hist) {
              if (!it) continue;
              let n = NaN;
              if (it.seq !== undefined && it.seq !== null) {
                if (it.seqMonth === monKey) n = Number(it.seq);
              } else {
                // shortcut: a hand-typed ID of this old shape is read as old, which can only skip numbers.
                const id = String(it.id || '');
                const dateIso = String(it.dateIso || '');
                const m = dateIso.indexOf(monKey) === 0 && id.match(new RegExp('^' + mon + '(\\d{2,3})\\d{2}$'));
                if (m) n = Number(m[1]);
              }
              if (Number.isSafeInteger(n) && n > highestSeq) highestSeq = n;
            }
          }
        } catch (e) {}

        let seqNum = seq;
        if (seqNum <= highestSeq) seqNum = highestSeq + 1;
        let candidate = '';
        for (;;) {
          let free = false;
          for (let attempt = 0; attempt < 10; attempt++) {
            const lead = seqNum < 100
              ? String(Math.floor(Math.random() * 10))
              : String(Math.floor(Math.random() * 100)).padStart(2, '0');
            const tail = String(Math.floor(Math.random() * 10));
            candidate = `${mon}${lead}${String(seqNum).padStart(2, '0')}${tail}`;
            if (!existingIds.has(candidate)) { free = true; break; }
          }
          if (free) break;
          seqNum += 1;
        }
        if (seqNum !== seq) await storeSet(seqStorageKey, String(seqNum));
        inv.idSeq = { id: candidate, month: monKey, seq: seqNum };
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
        return (N.settings.currency || '₹') + ' ' + n.toLocaleString(undefined, opts);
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
        if (isSafeLogoDataUrl(dataUrl)) {
          const img = document.createElement('img');
          img.src = dataUrl;
          img.alt = 'logo';
          container.appendChild(img);
        } else {
          // INV-02: an empty or unsafe logo shows the "L" box, never a brand image.
          const span = document.createElement('span');
          span.className = 'mono';
          span.textContent = 'L';
          container.appendChild(span);
        }
      }

      function mergeSettingsFromJson(raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            N.settings = Object.assign(N.settings, parsed);
            if (!isSafeLogoDataUrl(N.settings.logoDataUrl)) {
              N.settings.logoDataUrl = '';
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

      /* Namespace exports for the later invoice files. settings, invoice
         and savedClients are already properties on N above. */
      N.STORAGE_PREFIX = STORAGE_PREFIX;
      N.memoryStore = memoryStore;
      N.lsAvailable = lsAvailable;
      N.hasLocalStorage = hasLocalStorage;
      N.getScopedStorageKey = getScopedStorageKey;
      N.getScopedStoragePrefix = getScopedStoragePrefix;
      N.storeGet = storeGet;
      N.storeSet = storeSet;
      N.ensureLocalStoreValue = ensureLocalStoreValue;
      N.storeDelete = storeDelete;
      N.listAllKeys = listAllKeys;
      N.MONTHS = MONTHS;
      N.todayISO = todayISO;
      N.newItem = newItem;
      N.generateInvoiceId = generateInvoiceId;
      N.parseISO = parseISO;
      N.formatDisplayDate = formatDisplayDate;
      N.formatCurrency = formatCurrency;
      N.escapeHtml = escapeHtml;
      N.isSafeLogoDataUrl = isSafeLogoDataUrl;
      N.renderLogoImage = renderLogoImage;
      N.mergeSettingsFromJson = mergeSettingsFromJson;
      N.initials = initials;
      N.isMobile = isMobile;
})();
