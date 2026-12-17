/**
 * LUMINOSITY PROJECT TRACKER — SHARED STATE, HELPERS & STORAGE
 *
 * Centralizes constants, mutable application state, DOM references,
 * pure financial/date calculation helpers, StudioDB wrappers, and toasts
 * on `window.TrackerApp`.
 */

(function (window) {
  'use strict';

  const STORAGE_KEY = 'projects-data';
  const LEGACY_KEY = 'shoots-data';

  const STATUS = {
    upcoming:  { label: 'Upcoming',        color: '#e07a5f' },
    ongoing:   { label: 'Ongoing',         color: '#4da8da' },
    pending:   { label: 'Payment Pending', color: '#d9a463' },
    completed: { label: 'Completed',       color: '#68bb76' }
  };

  const PAYMENT_METHODS = ['UPI', 'Cash', 'Bank Transfer', 'NEFT / RTGS', 'Cheque', 'Card', 'Other'];

  function svgIcon(body, size = 12) {
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;">${body}</svg>`;
  }

  const ICONS = {
    invoice: svgIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>', 12),
    arrowUpRight: svgIcon('<line x1="7" y1="17" x2="17" y2="7"/><polyline points="7 7 17 7 17 17"/>', 11),
    card: svgIcon('<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>', 12),
    copy: svgIcon('<rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', 12),
    close: svgIcon('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>', 12),
    check: svgIcon('<polyline points="20 6 9 17 4 12"/>', 11),
    checkLg: svgIcon('<polyline points="20 6 9 17 4 12"/>', 22),
    folder: svgIcon('<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>', 22),
    chevronDown: svgIcon('<polyline points="6 9 12 15 18 9"/>', 12),
    zap: svgIcon('<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>', 12),
    edit: svgIcon('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>', 12)
  };

  const FILTER_META = {
    all:       { label: 'All',       color: 'var(--accent)' },
    upcoming:  { label: 'Upcoming',  color: 'var(--status-upcoming)' },
    ongoing:   { label: 'Ongoing',   color: 'var(--status-ongoing)' },
    pending:   { label: 'Pending',   color: 'var(--status-pending)' },
    completed: { label: 'Completed', color: 'var(--status-completed)' }
  };

  const VIEW_TOGGLE_ICONS = {
    table: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
    grid: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>'
  };

  function $(sel, el) {
    const root = el || (typeof document !== 'undefined' ? document : null);
    return root ? root.querySelector(sel) : null;
  }

  function $$(sel, el) {
    const root = el || (typeof document !== 'undefined' ? document : null);
    return root ? Array.from(root.querySelectorAll(sel)) : [];
  }

  const DOM_SELECTORS = {
    projectsGrid: '#projectsGrid',
    tableBody: '#tableBody',
    completedTableBody: '#completedTableBody',
    completedProjectsGrid: '#completedProjectsGrid',
    searchInput: '#searchInput',
    searchClearBtn: '#searchClearBtn',
    filterStart: '#filterStart',
    filterEnd: '#filterEnd',
    headerPendingBadge: '#headerPendingBadge',
    fabBtn: '#fabBtn',
    dropletOverlay: '#dropletOverlay',
    projectForm: '#projectForm',
    modalTitle: '#modalTitle',
    titleInput: '#titleInput',
    deliverablesInput: '#deliverablesInput',
    paymentInput: '#paymentInput',
    modalStartDate: '#modalStartDate',
    modalEndDate: '#modalEndDate',
    modalClearDatesBtn: '#modalClearDatesBtn',
    modalProfitPreview: '#modalProfitPreview',
    modalTotalExpensesLabel: '#modalTotalExpensesLabel',
    expenseItemsContainer: '#expenseItemsContainer',
    paymentLedgerModalOverlay: '#paymentLedgerModalOverlay',
    dataModalOverlay: '#dataModalOverlay',
    paymentsModalOverlay: '#paymentsModalOverlay',
    paymentsListContainer: '#paymentsListContainer',
    invoiceModalOverlay: '#invoiceModalOverlay',
    shortcutsModalOverlay: '#shortcutsModalOverlay',
    winSearchInput: '#winSearchInput',
    confirmModalOverlay: '#confirmModalOverlay',
    confirmTitle: '#confirmTitle',
    confirmMessage: '#confirmMessage',
    confirmButtons: '#confirmButtons',
    fileInput: '#fileInput',
    toastContainer: '#toastContainer'
  };

  const domCache = {};
  const dom = {};
  Object.keys(DOM_SELECTORS).forEach(key => {
    Object.defineProperty(dom, key, {
      enumerable: true,
      get: function () {
        if (!domCache[key] && typeof document !== 'undefined') {
          domCache[key] = document.querySelector(DOM_SELECTORS[key]);
        }
        return domCache[key] || null;
      }
    });
  });

  function initDom() {
    Object.keys(DOM_SELECTORS).forEach(key => {
      domCache[key] = typeof document !== 'undefined' ? document.querySelector(DOM_SELECTORS[key]) : null;
    });
    return dom;
  }

  function getDefaultViewForOrientation() {
    if (typeof document === 'undefined' && typeof window.innerHeight === 'undefined') {
      return 'table';
    }
    const h = (typeof document !== 'undefined' && document.documentElement)
      ? (document.documentElement.clientHeight || window.innerHeight || 0)
      : (window.innerHeight || 0);
    const w = (typeof document !== 'undefined' && document.documentElement)
      ? (document.documentElement.clientWidth || window.innerWidth || 0)
      : (window.innerWidth || 0);
    const isPortrait = (window.matchMedia && window.matchMedia('(orientation: portrait)').matches) || (h > w);
    return isPortrait ? 'grid' : 'table';
  }

  const initialView = getDefaultViewForOrientation();

  const state = {
    projects: [],
    currentView: initialView,
    lastListView: initialView,
    hasManualViewSelection: false,
    showCompletedProjects: false,
    currentFilter: 'all',
    searchQuery: '',
    editingId: null,
    activePaymentProjectId: null,
    activeInvoiceProjectId: null,
    payWindowFilter: 'pending',
    payWindowSearch: '',
    expandedPayProjectIds: new Set(),
    sortColumn: 'date',
    sortDirection: 'asc'
  };

  function uid() {
    return 'prj_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function payUid() {
    return 'py_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function escapeHTML(str) {
    if (str === undefined || str === null) return '';
    return String(str).replace(/[&<>"']/g, c => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[c]);
  }

  function fmtMoney(n) {
    const v = Number(n) || 0;
    const isWhole = (v % 1 === 0);
    const formatted = isWhole
      ? Math.abs(Math.round(v)).toLocaleString('en-IN')
      : Math.abs(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (v < 0 ? '-' : '') + '₹' + formatted;
  }

  function fmtDateSingle(d) {
    if (!d) return '';
    const mMatch = String(d).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (mMatch) {
      const mo = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const m = parseInt(mMatch[2], 10) - 1;
      if (m >= 0 && m < 12) return `${mMatch[3].padStart(2, '0')} ${mo[m]} ${mMatch[1]}`;
    }
    return String(d);
  }

  function fmtDateRange(s, e) {
    if (!s && !e) return 'No Date Set';
    if (s && (!e || e === s)) return fmtDateSingle(s);
    if (!s && e) return 'Until ' + fmtDateSingle(e);
    return fmtDateSingle(s) + ' → ' + fmtDateSingle(e);
  }

  function getProjectExpensesTotal(p) {
    if (Array.isArray(p.expenseItems) && p.expenseItems.length > 0) {
      return p.expenseItems.reduce((a, i) => a + (parseFloat(i.amount) || 0), 0);
    }
    return parseFloat(p.expenses) || 0;
  }

  function getProjectDates(p) {
    let start = p.startDate || '';
    let end = p.endDate || '';
    if (!start && Array.isArray(p.dates) && p.dates.length > 0) {
      const sorted = p.dates.filter(Boolean).sort();
      start = sorted[0] || '';
      end = sorted.length > 1 ? sorted[sorted.length - 1] : start;
    }
    return { start, end: end || start };
  }

  function getProjectPaidTotal(p) {
    if (!Array.isArray(p.paymentRecords)) return 0;
    return p.paymentRecords.reduce((a, r) => a + (parseFloat(r.amount) || 0), 0);
  }

  function getProjectRemaining(p) {
    return Math.max(0, (Number(p.payment) || 0) - getProjectPaidTotal(p));
  }

  function isCompletedAndPaid(p) {
    return Boolean(p && p.status === 'completed' && getProjectRemaining(p) <= 0);
  }

  function splitVisibleAndCompleted(list) {
    if (state.currentFilter === 'completed') {
      return { mainList: list, settledList: [] };
    }
    const mainList = [];
    const settledList = [];
    list.forEach(p => {
      if (isCompletedAndPaid(p)) settledList.push(p);
      else mainList.push(p);
    });
    return { mainList, settledList };
  }

  function compareProjectsByIdOrder(a, b) {
    const ca = Number(a && a.createdAt) || 0;
    const cb = Number(b && b.createdAt) || 0;
    if (ca !== cb) return ca - cb;
    return String((a && a.id) || '').localeCompare(String((b && b.id) || ''));
  }

  let cachedSeqSignature = null;
  let cachedSeqMap = null;

  function buildProjectSeqMap() {
    const sig = state.projects.length + '|' + state.projects.map(p => (p && p.id ? p.id : '') + ':' + (p && p.createdAt ? p.createdAt : 0)).join(',');
    if (cachedSeqMap && cachedSeqSignature === sig) {
      return cachedSeqMap;
    }
    const ordered = state.projects.slice().sort(compareProjectsByIdOrder);
    const map = new Map();
    ordered.forEach((p, idx) => {
      map.set(p.id, String(idx + 1).padStart(3, '0'));
    });
    cachedSeqSignature = sig;
    cachedSeqMap = map;
    return map;
  }

  function getProjectSeq(id) {
    return buildProjectSeqMap().get(id) || '001';
  }

  function getFilteredProjects() {
    let list = state.projects.slice();
    if (state.currentFilter !== 'all') list = list.filter(p => p.status === state.currentFilter);
    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(p => {
        const titleMatch = (p.title || '').toLowerCase().includes(q);
        const deliverMatch = (p.deliverables || '').toLowerCase().includes(q);
        const statusMatch = (STATUS[p.status]?.label || '').toLowerCase().includes(q) || (p.status || '').toLowerCase().includes(q);
        const payMatch = Array.isArray(p.paymentRecords) && p.paymentRecords.some(r =>
          (r.note || '').toLowerCase().includes(q) ||
          (r.method || '').toLowerCase().includes(q) ||
          String(r.amount).includes(q)
        );
        const expMatch = Array.isArray(p.expenseItems) && p.expenseItems.some(i =>
          (i.title || '').toLowerCase().includes(q) ||
          String(i.amount).includes(q)
        );
        return titleMatch || deliverMatch || statusMatch || payMatch || expMatch;
      });
    }
    const fS = dom.filterStart ? dom.filterStart.value : '';
    const fE = dom.filterEnd ? dom.filterEnd.value : '';
    if (fS || fE) {
      list = list.filter(p => {
        const { start, end } = getProjectDates(p);
        if (!start && !end) return false;
        const sD = start || end;
        const eD = end || start;
        if (fS && eD < fS) return false;
        if (fE && sD > fE) return false;
        return true;
      });
    }

    // Dynamic Column Sorting
    list.sort((a, b) => {
      let valA;
      let valB;
      const da = getProjectDates(a).start;
      const db = getProjectDates(b).start;
      const pa = Number(a.payment) || 0;
      const pb = Number(b.payment) || 0;
      const ea = getProjectExpensesTotal(a);
      const eb = getProjectExpensesTotal(b);
      const paidA = getProjectPaidTotal(a);
      const paidB = getProjectPaidTotal(b);
      const profitA = pa - ea;
      const profitB = pb - eb;

      switch (state.sortColumn) {
        case 'id':
          return state.sortDirection === 'asc'
            ? compareProjectsByIdOrder(a, b)
            : compareProjectsByIdOrder(b, a);
        case 'title':
          return state.sortDirection === 'asc'
            ? (a.title || '').localeCompare(b.title || '')
            : (b.title || '').localeCompare(a.title || '');
        case 'date':
          if (da && db) return state.sortDirection === 'asc' ? da.localeCompare(db) : db.localeCompare(da);
          if (da && !db) return state.sortDirection === 'asc' ? -1 : 1;
          if (!da && db) return state.sortDirection === 'asc' ? 1 : -1;
          return state.sortDirection === 'asc' ? (a.createdAt || 0) - (b.createdAt || 0) : (b.createdAt || 0) - (a.createdAt || 0);
        case 'payment':
          valA = pa;
          valB = pb;
          break;
        case 'paid':
          valA = paidA;
          valB = paidB;
          break;
        case 'expenses':
          valA = ea;
          valB = eb;
          break;
        case 'profit':
          valA = profitA;
          valB = profitB;
          break;
        case 'status': {
          const order = { upcoming: 1, ongoing: 2, pending: 3, completed: 4 };
          valA = order[a.status] || 0;
          valB = order[b.status] || 0;
          break;
        }
        default:
          if (da && db) return da.localeCompare(db);
          return (b.createdAt || 0) - (a.createdAt || 0);
      }

      if (valA < valB) return state.sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return state.sortDirection === 'asc' ? 1 : -1;
      return 0;
    });

    return list;
  }

  function showToast(msg, type = 'normal') {
    if (typeof document === 'undefined' || !dom.toastContainer) return;
    const t = document.createElement('div');
    t.className = 'toast' + (type === 'error' ? ' error' : (type === 'success' ? ' success' : ''));
    t.textContent = msg;
    dom.toastContainer.appendChild(t);
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => t.classList.add('show'));
    } else {
      t.classList.add('show');
    }
    setTimeout(() => {
      t.classList.remove('show');
      setTimeout(() => t.remove(), 260);
    }, 3200);
  }

  function getScopedStorageKey(baseKey) {
    if (!baseKey) return null;
    if (window.LuminosityAuth && typeof window.LuminosityAuth.getUserStorageKey === 'function') {
      return window.LuminosityAuth.getUserStorageKey(baseKey);
    }
    return baseKey;
  }

  function migrateLegacyLocalProjects() {
    if (typeof localStorage === 'undefined') return;
    try {
      const scopedStorageKey = getScopedStorageKey(STORAGE_KEY);
      const scopedLegacyKey = getScopedStorageKey(LEGACY_KEY);
      if (!scopedStorageKey) return;
      if (localStorage.getItem(scopedStorageKey) === null && scopedLegacyKey) {
        const legacy = localStorage.getItem(scopedLegacyKey);
        if (legacy !== null && legacy.trim()) {
          localStorage.setItem(scopedStorageKey, legacy);
        }
      }
      if (scopedLegacyKey) localStorage.removeItem(scopedLegacyKey);
    } catch (e) {}
  }

  async function loadProjects(options) {
    const throwOnError = Boolean(options && options.throwOnError);
    try {
      if (window.StudioDB) {
        state.projects = await window.StudioDB.loadProjects(options);
      } else if (typeof localStorage !== 'undefined') {
        migrateLegacyLocalProjects();
        const scopedStorageKey = getScopedStorageKey(STORAGE_KEY);
        const saved = scopedStorageKey ? localStorage.getItem(scopedStorageKey) : null;
        state.projects = JSON.parse(saved) || [];
      } else {
        state.projects = [];
      }
      state.projects.forEach(p => {
        if (!p.id) p.id = uid();
        if (!Array.isArray(p.paymentRecords)) p.paymentRecords = [];
        if (!Array.isArray(p.expenseItems) && Number(p.expenses) > 0) {
          p.expenseItems = [{ title: 'General Expenses', amount: Number(p.expenses) }];
        }
      });
    } catch (e) {
      if (throwOnError) throw e;
      state.projects = [];
    }
  }

  async function saveProject(project) {
    if (!project) return false;
    try {
      if (window.StudioDB && typeof window.StudioDB.saveProject === 'function') {
        const ok = await window.StudioDB.saveProject(project, state.projects);
        if (!ok) {
          showToast('Saved locally, but cloud sync failed', 'error');
          return false;
        }
      } else if (window.StudioDB) {
        const ok = await window.StudioDB.saveProjects(state.projects);
        if (!ok) {
          showToast('Saved locally, but cloud sync failed', 'error');
          return false;
        }
      } else if (typeof localStorage !== 'undefined') {
        const scopedStorageKey = getScopedStorageKey(STORAGE_KEY);
        if (scopedStorageKey) localStorage.setItem(scopedStorageKey, JSON.stringify(state.projects));
      }
      return true;
    } catch (e) {
      showToast('Save failed', 'error');
      return false;
    }
  }

  async function saveProjects() {
    try {
      if (window.StudioDB) {
        const ok = await window.StudioDB.saveProjects(state.projects);
        if (!ok) {
          showToast('Saved locally, but cloud sync failed', 'error');
          return false;
        }
      } else if (typeof localStorage !== 'undefined') {
        const scopedStorageKey = getScopedStorageKey(STORAGE_KEY);
        if (scopedStorageKey) {
          const json = JSON.stringify(state.projects);
          localStorage.setItem(scopedStorageKey, json);
        }
      }
      return true;
    } catch (e) {
      showToast('Save failed', 'error');
      return false;
    }
  }

  window.TrackerApp = {
    STORAGE_KEY,
    LEGACY_KEY,
    STATUS,
    PAYMENT_METHODS,
    ICONS,
    FILTER_META,
    VIEW_TOGGLE_ICONS,
    $,
    $$,
    dom,
    initDom,
    state,
    getDefaultViewForOrientation,
    uid,
    payUid,
    escapeHTML,
    fmtMoney,
    fmtDateSingle,
    fmtDateRange,
    getProjectExpensesTotal,
    getProjectDates,
    getProjectPaidTotal,
    getProjectRemaining,
    isCompletedAndPaid,
    splitVisibleAndCompleted,
    compareProjectsByIdOrder,
    buildProjectSeqMap,
    getProjectSeq,
    getFilteredProjects,
    migrateLegacyLocalProjects,
    loadProjects,
    saveProject,
    saveProjects,
    showToast
  };
})(window);
