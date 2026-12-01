/**
 * LUMINOSITY STUDIO SUITE — SUPABASE & CLOUD SYNC LAYER
 * 
 * Provides automated background persistence to Supabase (PostgreSQL)
 * with robust offline fallback, optimistic UI caching, realtime multi-device sync,
 * and one-click cloud migration for existing records.
 */

(function (window) {
  'use strict';

  const STORAGE_PROJECTS_KEY = 'projects-data';
  const STORAGE_LEGACY_KEY = 'shoots-data';
  const STORAGE_BACKUP_KEY = 'projects-data-backup';
  const STORAGE_PREFIX = 'invoiceApp:';

  const LS_URL_KEY = 'luminosity_supabase_url';
  const LS_KEY_KEY = 'luminosity_supabase_key';
  const LS_DISABLED_KEY = 'luminosity_cloud_disabled';
  const LS_PROJECTS_DIRTY_KEY = 'luminosity_projects_dirty';
  const TRANSIENT_KV_KEYS = new Set(['diagnostic:write-test', 'diagnostic:last-load', 'incoming_project']);

  // Bundled reference studio backup (2026-09-23) containing active Luminav Films projects
  const DEFAULT_STUDIO_BACKUP = {
    projects: [
      {
        id: "sh_mt78m0z5q9o31",
        title: "Orante Shoot - Brown Ion",
        startDate: "2026-08-23",
        endDate: "2026-08-23",
        deliverables: "Raw Data",
        payment: 5000,
        expenses: 0,
        expenseItems: [],
        status: "completed",
        paymentRecords: [
          {
            id: "py_muefkns3smz3e",
            amount: 5000,
            date: "2026-09-14",
            method: "UPI",
            note: "Gpay",
            createdAt: 1790187764835
          }
        ],
        createdAt: 1787576025713,
        updatedAt: 1790187764835
      },
      {
        id: "prj_mt78vsmd53jtf",
        title: "Tirth Wedding Film Edit",
        startDate: "",
        endDate: "",
        deliverables: "Film",
        payment: 3500,
        expenses: 0,
        expenseItems: [],
        status: "ongoing",
        paymentRecords: [],
        createdAt: 1787576481445,
        updatedAt: 1787576481445
      },
      {
        id: "prj_mueffmia5hh4y",
        title: "Chirag Suthar 2025 Cinematic Exposing",
        startDate: "",
        endDate: "",
        deliverables: "",
        payment: 72000,
        expenses: 0,
        expenseItems: [],
        status: "pending",
        paymentRecords: [
          {
            id: "py_muefhh3j8jip0",
            amount: 5000,
            date: "2025-12-07",
            method: "UPI",
            note: "Gpay",
            createdAt: 1790187616207
          },
          {
            id: "py_muefhwp6mjiix",
            amount: 9000,
            date: "2025-12-28",
            method: "UPI",
            note: "Gpay",
            createdAt: 1790187636426
          },
          {
            id: "py_muefivj7uza5o",
            amount: 5000,
            date: "2026-03-02",
            method: "UPI",
            note: "Gpay",
            createdAt: 1790187681571
          }
        ],
        createdAt: 1790187529906,
        updatedAt: 1790187681571
      },
      {
        id: "prj_muefn48ntvpef",
        title: "2026 Mark Tailor Catalogue",
        startDate: "2026-07-30",
        endDate: "2026-09-20",
        deliverables: "527 Raw Videos",
        payment: 91010,
        expenses: 0,
        expenseItems: [],
        status: "pending",
        paymentRecords: [
          {
            id: "py_muefnqzywf1e8",
            amount: 5000,
            date: "2026-09-20",
            method: "UPI",
            note: "Kirtan Gpay",
            createdAt: 1790187908974
          },
          {
            id: "py_muefocleugwsy",
            amount: 10000,
            date: "2026-08-13",
            method: "UPI",
            note: "Gpay Harsh",
            createdAt: 1790187936962
          },
          {
            id: "py_muefp2pe85x32",
            amount: 10000,
            date: "2026-08-07",
            method: "Cash",
            note: "Harsh",
            createdAt: 1790187970802
          }
        ],
        createdAt: 1790187879479,
        updatedAt: 1790187970802
      }
    ],
    invoicesData: {
      "settings": JSON.stringify({
        currency: "₹",
        companyName: "Luminav Films",
        companyAddress: "Godrej Garden City\nAhmedabad, 382470",
        companyPhone: "+91 8347114020",
        companyEmail: "info@luminavfilms.com",
        terms: "Any additional revisions or services beyond the agreed scope may be charged separately.\nThis invoice confirms that all deliverables were provided as per the agreed project scope and the project has been successfully completed."
      }),
      "seq:2026-08": "6",
      "seq:2026-07": "1",
      "invoice:JUL0171": JSON.stringify({
        id: "JUL0171",
        date: "2026-07-30",
        billName: "Harsh Pathak",
        billCompany: "Brown Ion",
        billPhone: "9265903832",
        billEmail: "info@brownion.com",
        project: "2026 Mark Tailor Catalogue\nScope: 527 Raw Videos",
        items: [
          { key: "fv6a2j5", description: "Garment Raw Videos", qty: "527", price: "130" },
          { key: "qcz7fbs", description: "Equipment Rental", qty: 1, price: "22500" }
        ],
        discount: 0,
        advance: 25000
      }),
      "invoice-history": JSON.stringify([
        {
          id: "JUL0171",
          dateIso: "2026-07-30",
          dateDisplay: "30/7/2026",
          billName: "Harsh Pathak",
          project: "2026 Mark Tailor Catalogue\nScope: 527 Raw Videos",
          total: 66010,
          savedAt: 1790188429382
        }
      ])
    }
  };

  const HARDCODED_SUPABASE_URL = 'https://gtffdgujtkoqaprkohca.supabase.co';
  const HARDCODED_SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd0ZmZkZ3VqdGtvcWFwcmtvaGNhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTAxODIwNzcsImV4cCI6MjEwNTc1ODA3N30.atwFY20fXNW3bOwEYp7DqmLghkVWfvGQNHcoDfPIIWc';

  const state = {
    url: '',
    key: '',
    client: null,
    status: 'unconfigured', // 'unconfigured' | 'connecting' | 'connected' | 'syncing' | 'offline' | 'error'
    statusMessage: 'Connecting to Cloud Database...',
    isSyncing: false,
    cloudProjectsCount: 0,
    cloudInvoicesCount: 0,
    realtimeSubscription: null
  };

  let initPromise = null;
  let lastLocalProjectWriteAt = 0;
  let lastLocalKvWriteAt = 0;
  const SELF_ECHO_WINDOW_MS = 2500;

  function safeLSGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function safeLSSet(key, val) {
    try { localStorage.setItem(key, val); } catch (e) {}
  }
  function safeLSRemove(key) {
    try { localStorage.removeItem(key); } catch (e) {}
  }

  function isCloudDisabled() {
    return safeLSGet(LS_DISABLED_KEY) === '1';
  }

  function setStatus(status, message) {
    state.status = status;
    state.statusMessage = message;
    state.isSyncing = status === 'syncing' || status === 'connecting';

    window.dispatchEvent(new CustomEvent('studio:db-status', {
      detail: { status, message, isOnline: status === 'connected' || status === 'syncing' }
    }));

    updateDOMStatusIndicators();
  }

  function updateDOMStatusIndicators() {
    const dots = document.querySelectorAll('.cloud-status-dot');
    const texts = document.querySelectorAll('.cloud-status-text');

    dots.forEach(dot => {
      dot.className = 'cloud-status-dot ' + state.status;
    });

    texts.forEach(text => {
      text.textContent = state.statusMessage;
    });
  }

  function removeRealtimeChannel() {
    if (state.client && state.realtimeSubscription) {
      try {
        state.client.removeChannel(state.realtimeSubscription);
      } catch (e) {}
    }
    state.realtimeSubscription = null;
  }

  async function verifyCloudSchema(client) {
    const checks = await Promise.all([
      client.from('projects').select('id').limit(1),
      client.from('studio_kv').select('key').limit(1),
      client.from('invoices').select('id').limit(1)
    ]);

    const labels = ['projects', 'studio_kv', 'invoices'];
    for (let i = 0; i < checks.length; i++) {
      const err = checks[i].error;
      if (err) {
        if (err.code === '42P01' || (err.message && err.message.includes('does not exist'))) {
          const schemaErr = new Error(`Table "${labels[i]}" not found! Please run supabase-schema.sql in your Supabase SQL Editor.`);
          schemaErr.isSchemaMissing = true;
          throw schemaErr;
        }
        throw new Error(`Supabase "${labels[i]}" error: ` + (err.message || 'Connection failed'));
      }
    }
  }

  function ensureReady() {
    if (state.client && state.status === 'connected') {
      return Promise.resolve(true);
    }
    return init();
  }

  // ---- INITIALIZATION ----
  async function init() {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      if (isCloudDisabled()) {
        removeRealtimeChannel();
        state.client = null;
        state.url = '';
        state.key = '';
        setStatus('unconfigured', 'Cloud Not Configured (Using Local Storage)');
        return false;
      }

      const savedUrl = (safeLSGet(LS_URL_KEY) || '').trim();
      const savedKey = (safeLSGet(LS_KEY_KEY) || '').trim();

      if (savedUrl && savedKey) {
        state.url = savedUrl;
        state.key = savedKey;
      } else {
        // 1. Try runtime environment config from Vercel /api/config
        try {
          const res = await fetch('/api/config');
          if (res.ok) {
            const cfg = await res.json();
            if (cfg && cfg.supabaseUrl && cfg.supabaseAnonKey) {
              state.url = String(cfg.supabaseUrl).trim();
              state.key = String(cfg.supabaseAnonKey).trim();
            }
          }
        } catch (e) {
          // Direct file launch or API endpoint unavailable
        }

        // 2. Fallback to bundled Supabase project config
        if (!state.url || !state.key) {
          state.url = HARDCODED_SUPABASE_URL;
          state.key = HARDCODED_SUPABASE_KEY;
        }
      }

      if (typeof window.supabase === 'undefined') {
        state.client = null;
        setStatus('offline', 'Supabase JS library not loaded');
        initPromise = null;
        return false;
      }

      try {
        setStatus('connecting', 'Connecting to Supabase...');
        removeRealtimeChannel();
        const client = window.supabase.createClient(state.url, state.key, {
          auth: { persistSession: false }
        });

        await verifyCloudSchema(client);

        state.client = client;
        setStatus('connected', 'Cloud Database Active');
        setupRealtime();
        await refreshCloudStats();
        return true;
      } catch (err) {
        console.error('Failed to initialize Supabase client:', err);
        state.client = null;
        if (err && err.isSchemaMissing) {
          setStatus('error', 'Schema missing: run supabase-schema.sql');
        } else {
          setStatus('error', 'Cloud Connection Error: ' + (err?.message || 'Check network/credentials'));
        }
        initPromise = null;
        return false;
      }
    })();

    return initPromise;
  }

  // Setup Realtime Live Sync across tabs/devices
  function setupRealtime() {
    if (!state.client) return;
    try {
      removeRealtimeChannel();

      state.realtimeSubscription = state.client
        .channel('luminosity-live-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
          if (Date.now() - lastLocalProjectWriteAt < SELF_ECHO_WINDOW_MS) return;
          window.dispatchEvent(new CustomEvent('studio:remote-project-change', { detail: payload }));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_kv' }, (payload) => {
          if (Date.now() - lastLocalKvWriteAt < SELF_ECHO_WINDOW_MS) return;
          window.dispatchEvent(new CustomEvent('studio:remote-kv-change', { detail: payload }));
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime subscription warning:', e);
    }
  }

  // Refresh Cloud Row Counts
  async function refreshCloudStats() {
    if (!state.client) return { projectsCount: 0, invoicesCount: 0, error: null };
    try {
      const [{ count: prjCount, error: pErr }, { count: invCount, error: iErr }] = await Promise.all([
        state.client.from('projects').select('*', { count: 'exact', head: true }),
        state.client.from('invoices').select('*', { count: 'exact', head: true })
      ]);

      if (pErr || iErr) {
        const msg = (pErr && pErr.message) || (iErr && iErr.message) || 'Failed to read cloud stats';
        return {
          projectsCount: (!pErr && typeof prjCount === 'number') ? prjCount : state.cloudProjectsCount,
          invoicesCount: (!iErr && typeof invCount === 'number') ? invCount : state.cloudInvoicesCount,
          error: msg
        };
      }

      state.cloudProjectsCount = typeof prjCount === 'number' ? prjCount : 0;
      state.cloudInvoicesCount = typeof invCount === 'number' ? invCount : 0;

      return {
        projectsCount: state.cloudProjectsCount,
        invoicesCount: state.cloudInvoicesCount,
        error: null
      };
    } catch (e) {
      return {
        projectsCount: state.cloudProjectsCount,
        invoicesCount: state.cloudInvoicesCount,
        error: e?.message || 'Failed to read cloud stats'
      };
    }
  }

  // Configure Credentials Dynamically (from UI modal)
  async function configureCredentials(url, key) {
    url = (url || '').trim();
    key = (key || '').trim();

    if (!url || !key) {
      removeRealtimeChannel();
      safeLSRemove(LS_URL_KEY);
      safeLSRemove(LS_KEY_KEY);
      safeLSSet(LS_DISABLED_KEY, '1');
      state.url = '';
      state.key = '';
      state.client = null;
      state.cloudProjectsCount = 0;
      state.cloudInvoicesCount = 0;
      initPromise = null;
      setStatus('unconfigured', 'Cloud Not Configured (Using Local Storage)');
      return { success: true, message: 'Reverted to browser Local Storage mode' };
    }

    try {
      if (typeof window.supabase === 'undefined') {
        throw new Error('Supabase client script is not loaded in this window.');
      }

      const testClient = window.supabase.createClient(url, key, {
        auth: { persistSession: false }
      });

      await verifyCloudSchema(testClient);

      safeLSRemove(LS_DISABLED_KEY);
      safeLSSet(LS_URL_KEY, url);
      safeLSSet(LS_KEY_KEY, key);

      removeRealtimeChannel();
      state.url = url;
      state.key = key;
      state.client = testClient;
      initPromise = Promise.resolve(true);

      setStatus('connected', 'Cloud Database Active');
      setupRealtime();

      // Check row counts in Supabase
      const { count: cloudPrjCount, error: countErr } = await testClient
        .from('projects')
        .select('*', { count: 'exact', head: true });
      if (countErr) {
        throw new Error('Failed to check cloud projects: ' + countErr.message);
      }

      let extraNote = '';
      if (!cloudPrjCount || cloudPrjCount === 0) {
        const localSaved = safeLSGet(STORAGE_PROJECTS_KEY) || safeLSGet(STORAGE_LEGACY_KEY);
        let localProjects = [];
        try { localProjects = JSON.parse(localSaved) || []; } catch (e) {}

        if (Array.isArray(localProjects) && localProjects.length > 0) {
          const upRes = await migrateLocalDataToCloud();
          extraNote = `Automatically uploaded ${upRes.projectsCount} existing local projects to cloud!`;
        }
      }

      await refreshCloudStats();

      return {
        success: true,
        message: 'Connected to Supabase cloud database!' + (extraNote ? ' ' + extraNote : '')
      };
    } catch (err) {
      setStatus('error', 'Cloud Connection Error: ' + (err?.message || 'Connection failed'));
      return { success: false, message: err.message || 'Could not connect to Supabase.' };
    }
  }

  // =========================================================================
  // PROJECTS REPOSITORY
  // =========================================================================
  function toDbTimestamp(val) {
    const n = Math.round(Number(val));
    return Number.isFinite(n) && n > 0 ? n : Date.now();
  }

  function ensureProjectId(p) {
    if (p && typeof p.id === 'string' && p.id.trim()) return p.id.trim();
    return 'prj_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function mapDbToProject(row) {
    return {
      id: row.id,
      title: row.title || '',
      startDate: row.start_date || '',
      endDate: row.end_date || '',
      deliverables: row.deliverables || '',
      payment: Number(row.payment) || 0,
      expenses: Number(row.expenses) || 0,
      expenseItems: Array.isArray(row.expense_items) ? row.expense_items : [],
      status: row.status || 'pending',
      paymentRecords: Array.isArray(row.payment_records) ? row.payment_records : [],
      createdAt: Number(row.created_at) || Date.now(),
      updatedAt: Number(row.updated_at) || Date.now()
    };
  }

  function mapProjectToDb(p) {
    const id = ensureProjectId(p);
    if (p && !p.id) p.id = id;
    return {
      id: id,
      title: String((p && p.title) || ''),
      start_date: String((p && p.startDate) || ''),
      end_date: String((p && p.endDate) || ''),
      deliverables: String((p && p.deliverables) || ''),
      payment: Number(p && p.payment) || 0,
      expenses: Number(p && p.expenses) || 0,
      expense_items: Array.isArray(p && p.expenseItems) ? p.expenseItems : [],
      status: String((p && p.status) || 'pending'),
      payment_records: Array.isArray(p && p.paymentRecords) ? p.paymentRecords : [],
      created_at: toDbTimestamp(p && p.createdAt),
      updated_at: toDbTimestamp(p && p.updatedAt)
    };
  }

  function writeLocalProjectsCache(projectsList) {
    try {
      const json = JSON.stringify(projectsList);
      safeLSSet(STORAGE_PROJECTS_KEY, json);
      safeLSSet(STORAGE_LEGACY_KEY, json);
      safeLSSet(STORAGE_BACKUP_KEY, json);
    } catch (e) {
      console.warn('Local storage write error:', e);
    }
  }

  function readLocalProjectsCache() {
    try {
      const saved = safeLSGet(STORAGE_PROJECTS_KEY) || safeLSGet(STORAGE_LEGACY_KEY) || safeLSGet(STORAGE_BACKUP_KEY);
      if (!saved) return [];
      const list = JSON.parse(saved);
      return Array.isArray(list) ? list : [];
    } catch (e) {
      return [];
    }
  }

  async function loadProjects(options) {
    const throwOnError = Boolean(options && options.throwOnError);
    await ensureReady();

    if (throwOnError && !state.client) {
      throw new Error(state.statusMessage || 'Supabase is not connected.');
    }

    // If there are unsynced local mutations, push them before pulling cloud state
    if (state.client && safeLSGet(LS_PROJECTS_DIRTY_KEY) === '1') {
      const pendingLocal = readLocalProjectsCache();
      await saveProjects(pendingLocal);
    }

    if (state.client) {
      try {
        const { data, error } = await state.client
          .from('projects')
          .select('*')
          .order('created_at', { ascending: false });

        if (error) {
          console.warn('Failed to load from Supabase:', error.message);
          setStatus('error', 'Cloud fetch failed: ' + error.message);
          if (throwOnError) throw new Error(error.message || 'Failed to load from Supabase');
        } else if (Array.isArray(data)) {
          const mapped = data.map(mapDbToProject);
          writeLocalProjectsCache(mapped);
          safeLSRemove(LS_PROJECTS_DIRTY_KEY);
          state.cloudProjectsCount = mapped.length;
          setStatus('connected', 'Cloud Database Active');
          return mapped;
        }
      } catch (e) {
        if (throwOnError) throw e;
        console.warn('Failed to load from Supabase, falling back to local storage:', e);
      }
    }

    return readLocalProjectsCache();
  }

  async function clearAllProjects() {
    await ensureReady();
    writeLocalProjectsCache([]);

    if (isCloudDisabled()) {
      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
      return true;
    }

    if (!state.client) {
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      return false;
    }

    try {
      setStatus('syncing', 'Clearing cloud projects...');
      lastLocalProjectWriteAt = Date.now();
      const { error } = await state.client.from('projects').delete().not('id', 'is', null);
      if (error) throw error;
      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
      state.cloudProjectsCount = 0;
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase clearAllProjects error:', err);
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function saveProjects(projectsList) {
    if (!Array.isArray(projectsList)) return false;

    if (projectsList.length === 0) {
      return await clearAllProjects();
    }

    await ensureReady();
    writeLocalProjectsCache(projectsList);

    if (isCloudDisabled()) {
      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
      return true;
    }

    if (!state.client) {
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      return false;
    }

    try {
      setStatus('syncing', 'Syncing to cloud...');
      lastLocalProjectWriteAt = Date.now();
      const dbRows = projectsList.map(mapProjectToDb);
      const { error } = await state.client.from('projects').upsert(dbRows, { onConflict: 'id' });
      if (error) throw error;
      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
      setStatus('connected', 'Cloud Database Active');
      state.cloudProjectsCount = projectsList.length;
      return true;
    } catch (err) {
      console.error('Supabase project upsert error:', err);
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function replaceAllProjects(projectsList) {
    if (!Array.isArray(projectsList)) return false;
    if (projectsList.length === 0) {
      return await clearAllProjects();
    }

    await ensureReady();
    const dbRows = projectsList.map(mapProjectToDb);
    writeLocalProjectsCache(projectsList);

    if (isCloudDisabled()) {
      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
      return true;
    }

    if (!state.client) {
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      return false;
    }

    try {
      setStatus('syncing', 'Replacing cloud projects...');
      lastLocalProjectWriteAt = Date.now();

      const { data: existing, error: listErr } = await state.client.from('projects').select('id');
      if (listErr) throw listErr;

      const keepIds = new Set(dbRows.map(r => r.id));
      const staleIds = (existing || []).map(r => r.id).filter(id => !keepIds.has(id));

      if (staleIds.length > 0) {
        const { error: delErr } = await state.client.from('projects').delete().in('id', staleIds);
        if (delErr) throw delErr;
      }

      const { error: upErr } = await state.client.from('projects').upsert(dbRows, { onConflict: 'id' });
      if (upErr) throw upErr;

      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
      state.cloudProjectsCount = projectsList.length;
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase replaceAllProjects error:', err);
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function deleteProject(id) {
    await ensureReady();

    try {
      const list = readLocalProjectsCache().filter(p => p.id !== id);
      writeLocalProjectsCache(list);
    } catch (e) {}

    if (isCloudDisabled()) return true;
    if (!state.client) {
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      return false;
    }

    try {
      lastLocalProjectWriteAt = Date.now();
      const { error } = await state.client.from('projects').delete().eq('id', id);
      if (error) throw error;
      await refreshCloudStats();
      setStatus('connected', 'Cloud Database Active');
      return true;
    } catch (err) {
      console.error('Supabase project delete error:', err);
      safeLSSet(LS_PROJECTS_DIRTY_KEY, '1');
      setStatus('error', 'Cloud delete failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  // =========================================================================
  // KEY-VALUE & INVOICE REPOSITORY
  // =========================================================================
  function buildInvoiceRow(invoiceJson) {
    try {
      const inv = typeof invoiceJson === 'string' ? JSON.parse(invoiceJson) : invoiceJson;
      if (!inv || !inv.id) return null;

      const items = Array.isArray(inv.items) ? inv.items : [];
      const subtotal = items.reduce((sum, it) => sum + (Number(it && it.qty) || 0) * (Number(it && it.price) || 0), 0);
      const discount = Number(inv.discount) || 0;
      const advance = Number(inv.advance) || 0;

      return {
        id: String(inv.id),
        date: String(inv.date || ''),
        bill_name: String(inv.billName || ''),
        bill_company: String(inv.billCompany || ''),
        bill_phone: String(inv.billPhone || ''),
        bill_email: String(inv.billEmail || ''),
        project: String(inv.project || ''),
        items: items,
        discount: discount,
        advance: advance,
        total: subtotal - discount - advance,
        saved_at: Date.now()
      };
    } catch (e) {
      return null;
    }
  }

  async function syncInvoiceToTable(invoiceJson) {
    if (!state.client) return false;
    const row = buildInvoiceRow(invoiceJson);
    if (!row) return true;

    try {
      const { error } = await state.client.from('invoices').upsert(row, { onConflict: 'id' });
      if (error) throw error;
      return true;
    } catch (err) {
      console.warn('syncInvoiceToTable error:', err);
      setStatus('error', 'Invoice sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function storeGet(key) {
    await ensureReady();

    if (state.client) {
      try {
        const { data, error } = await state.client
          .from('studio_kv')
          .select('value')
          .eq('key', key)
          .maybeSingle();

        if (error) {
          console.warn(`Supabase storeGet("${key}") error:`, error.message);
        } else if (data && data.value !== undefined && data.value !== null) {
          safeLSSet(STORAGE_PREFIX + key, data.value);
          return data.value;
        }
      } catch (e) {
        console.warn(`Supabase storeGet("${key}") exception:`, e);
      }
    }

    return safeLSGet(STORAGE_PREFIX + key);
  }

  async function storeSet(key, value) {
    if (!key || value === undefined || value === null) return false;
    await ensureReady();

    const valStr = typeof value === 'string' ? value : JSON.stringify(value);
    if (typeof valStr !== 'string') return false;

    safeLSSet(STORAGE_PREFIX + key, valStr);

    if (isCloudDisabled()) return true;
    if (!state.client) return false;

    try {
      lastLocalKvWriteAt = Date.now();
      const { error } = await state.client.from('studio_kv').upsert(
        {
          key: key,
          value: valStr,
          updated_at: new Date().toISOString()
        },
        { onConflict: 'key' }
      );
      if (error) throw error;

      if (key.startsWith('invoice:') && key !== 'invoice:draft') {
        const invOk = await syncInvoiceToTable(valStr);
        if (!invOk) return false;
      }
      if (state.status !== 'connected') {
        setStatus('connected', 'Cloud Database Active');
      }
      return true;
    } catch (err) {
      console.error('Supabase storeSet error:', err);
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function storeDelete(key) {
    await ensureReady();
    safeLSRemove(STORAGE_PREFIX + key);

    if (isCloudDisabled()) return true;
    if (!state.client) return false;

    try {
      lastLocalKvWriteAt = Date.now();
      const { error: kvErr } = await state.client.from('studio_kv').delete().eq('key', key);
      if (kvErr) throw kvErr;

      if (key.startsWith('invoice:') && key !== 'invoice:draft') {
        const invId = key.slice('invoice:'.length);
        const { error: invErr } = await state.client.from('invoices').delete().eq('id', invId);
        if (invErr) throw invErr;
      }
      return true;
    } catch (err) {
      console.error('Supabase storeDelete error:', err);
      setStatus('error', 'Cloud delete failed: ' + (err.message || 'Error'));
      return false;
    }
  }

  async function listAllKeys() {
    await ensureReady();
    const keysSet = new Set();

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          keysSet.add(k.slice(STORAGE_PREFIX.length));
        }
      }
    } catch (e) {}

    if (state.client) {
      try {
        const { data, error } = await state.client.from('studio_kv').select('key');
        if (error) {
          console.warn('Supabase listAllKeys error:', error.message);
        } else if (Array.isArray(data)) {
          data.forEach(r => { if (r && r.key) keysSet.add(r.key); });
        }
      } catch (e) {}
    }

    return Array.from(keysSet);
  }

  async function replaceInvoiceKV(invMap, replaceExisting) {
    if (!invMap || typeof invMap !== 'object') return { count: 0, cloudSynced: true };
    await ensureReady();

    // Update localStorage
    if (replaceExisting) {
      try {
        const existingKeys = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(STORAGE_PREFIX) && !k.includes('diagnostic:')) {
            existingKeys.push(k);
          }
        }
        existingKeys.forEach(k => localStorage.removeItem(k));
      } catch (e) {}
    }

    const kvRows = [];
    const invoiceRows = [];
    const nowIso = new Date().toISOString();

    for (const rawKey of Object.keys(invMap)) {
      const relKey = rawKey.startsWith(STORAGE_PREFIX) ? rawKey.slice(STORAGE_PREFIX.length) : rawKey;
      if (!relKey || TRANSIENT_KV_KEYS.has(relKey) || relKey.startsWith('diagnostic:')) continue;

      const rawVal = invMap[rawKey];
      if (rawVal === undefined || rawVal === null) continue;
      const valStr = typeof rawVal === 'string' ? rawVal : JSON.stringify(rawVal);
      if (typeof valStr !== 'string') continue;

      safeLSSet(STORAGE_PREFIX + relKey, valStr);
      kvRows.push({ key: relKey, value: valStr, updated_at: nowIso });

      if (relKey.startsWith('invoice:') && relKey !== 'invoice:draft') {
        const invRow = buildInvoiceRow(valStr);
        if (invRow) invoiceRows.push(invRow);
      }
    }

    let invoiceCount = 0;
    try {
      const histRaw = safeLSGet(STORAGE_PREFIX + 'invoice-history');
      if (histRaw) {
        const list = JSON.parse(histRaw);
        if (Array.isArray(list)) invoiceCount = list.length;
      }
    } catch (e) {}

    if (isCloudDisabled()) return { count: invoiceCount, cloudSynced: true };
    if (!state.client) return { count: invoiceCount, cloudSynced: false };

    try {
      lastLocalKvWriteAt = Date.now();
      if (replaceExisting) {
        const { error: delKvErr } = await state.client.from('studio_kv').delete().not('key', 'is', null);
        if (delKvErr) throw delKvErr;
        const { error: delInvErr } = await state.client.from('invoices').delete().not('id', 'is', null);
        if (delInvErr) throw delInvErr;
      }

      if (kvRows.length > 0) {
        const { error: kvErr } = await state.client.from('studio_kv').upsert(kvRows, { onConflict: 'key' });
        if (kvErr) throw kvErr;
      }

      if (invoiceRows.length > 0) {
        const { error: invErr } = await state.client.from('invoices').upsert(invoiceRows, { onConflict: 'id' });
        if (invErr) throw invErr;
      }

      await refreshCloudStats();
      setStatus('connected', 'Cloud Database Active');
      return { count: invoiceCount, cloudSynced: true };
    } catch (err) {
      console.error('Supabase replaceInvoiceKV error:', err);
      setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
      return { count: invoiceCount, cloudSynced: false, error: err.message };
    }
  }

  async function pullCloudToLocal() {
    await ensureReady();
    if (!state.client) {
      throw new Error(state.statusMessage || 'Supabase is not connected.');
    }

    const [prjRes, kvRes] = await Promise.all([
      state.client.from('projects').select('*').order('created_at', { ascending: false }),
      state.client.from('studio_kv').select('key, value')
    ]);

    if (prjRes.error) throw new Error('Failed to fetch projects: ' + prjRes.error.message);
    if (kvRes.error) throw new Error('Failed to fetch studio settings/invoices: ' + kvRes.error.message);

    const mappedProjects = (prjRes.data || []).map(mapDbToProject);
    writeLocalProjectsCache(mappedProjects);
    safeLSRemove(LS_PROJECTS_DIRTY_KEY);

    if (Array.isArray(kvRes.data)) {
      kvRes.data.forEach(row => {
        if (row && row.key && row.value !== undefined && row.value !== null) {
          safeLSSet(STORAGE_PREFIX + row.key, row.value);
        }
      });
    }

    await refreshCloudStats();
    setStatus('connected', 'Cloud Database Active');
    return {
      projects: mappedProjects,
      projectsCount: mappedProjects.length,
      kvCount: Array.isArray(kvRes.data) ? kvRes.data.length : 0
    };
  }

  // =========================================================================
  // ONE-CLICK CLOUD MIGRATION & BACKUP RESTORE
  // =========================================================================
  async function migrateLocalDataToCloud() {
    await ensureReady();
    if (!state.client) {
      throw new Error('Supabase is not connected. Please check your connection or credentials first.');
    }

    let projectsCount = 0;
    let kvCount = 0;

    // 1. Gather local projects
    let projects = readLocalProjectsCache();
    if (projects.length > 0) {
      const dbRows = projects.map(mapProjectToDb);
      lastLocalProjectWriteAt = Date.now();
      const { error } = await state.client.from('projects').upsert(dbRows, { onConflict: 'id' });
      if (error) {
        setStatus('error', 'Failed to upload projects: ' + error.message);
        throw new Error('Failed to upload projects: ' + error.message);
      }
      projectsCount = projects.length;
      state.cloudProjectsCount = projectsCount;
      writeLocalProjectsCache(projects);
      safeLSRemove(LS_PROJECTS_DIRTY_KEY);
    }

    // 2. Gather local Invoice App KV & Invoices (excluding transient diagnostic keys)
    const kvRows = [];
    const invoiceRows = [];
    const nowIso = new Date().toISOString();

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          const relKey = k.slice(STORAGE_PREFIX.length);
          if (!relKey || TRANSIENT_KV_KEYS.has(relKey) || relKey.startsWith('diagnostic:')) continue;

          const val = localStorage.getItem(k);
          if (val === null || val === undefined) continue;

          kvRows.push({
            key: relKey,
            value: val,
            updated_at: nowIso
          });

          if (relKey.startsWith('invoice:') && relKey !== 'invoice:draft') {
            const invRow = buildInvoiceRow(val);
            if (invRow) invoiceRows.push(invRow);
          }
        }
      }

      if (projectsCount === 0 && kvRows.length === 0) {
        throw new Error('No local projects or invoices found to push. Use "Sync Studio Backup" to load the bundled backup.');
      }

      if (kvRows.length > 0) {
        lastLocalKvWriteAt = Date.now();
        const { error: kvErr } = await state.client.from('studio_kv').upsert(kvRows, { onConflict: 'key' });
        if (kvErr) throw kvErr;
        kvCount = kvRows.length;
      }

      if (invoiceRows.length > 0) {
        const { error: invErr } = await state.client.from('invoices').upsert(invoiceRows, { onConflict: 'id' });
        if (invErr) throw invErr;
      }
    } catch (e) {
      setStatus('error', 'Upload failed: ' + (e.message || 'Error'));
      throw new Error(e.message || 'Failed to upload invoices & studio settings');
    }

    await refreshCloudStats();
    setStatus('connected', 'Cloud Database Active');
    return { projectsCount, kvCount };
  }

  // Restore Default Studio Backup directly to Supabase
  async function syncStudioBackupToCloud() {
    await ensureReady();
    if (!state.client) {
      throw new Error('Supabase is not connected. Please check your connection or credentials first.');
    }

    // 1. Projects
    const projects = DEFAULT_STUDIO_BACKUP.projects;
    const dbRows = projects.map(mapProjectToDb);
    lastLocalProjectWriteAt = Date.now();
    const { error: prjErr } = await state.client.from('projects').upsert(dbRows, { onConflict: 'id' });
    if (prjErr) {
      setStatus('error', 'Projects upload failed: ' + prjErr.message);
      throw new Error('Projects upload failed: ' + prjErr.message);
    }

    writeLocalProjectsCache(projects);
    safeLSRemove(LS_PROJECTS_DIRTY_KEY);

    // 2. Invoices & Settings
    const kvRows = [];
    const invoiceRows = [];
    const nowIso = new Date().toISOString();

    for (const [k, v] of Object.entries(DEFAULT_STUDIO_BACKUP.invoicesData)) {
      if (v === undefined || v === null) continue;
      const valStr = typeof v === 'string' ? v : JSON.stringify(v);
      kvRows.push({
        key: k,
        value: valStr,
        updated_at: nowIso
      });
      safeLSSet(STORAGE_PREFIX + k, valStr);
      if (k.startsWith('invoice:') && k !== 'invoice:draft') {
        const invRow = buildInvoiceRow(valStr);
        if (invRow) invoiceRows.push(invRow);
      }
    }

    if (kvRows.length > 0) {
      lastLocalKvWriteAt = Date.now();
      const { error: kvErr } = await state.client.from('studio_kv').upsert(kvRows, { onConflict: 'key' });
      if (kvErr) {
        setStatus('error', 'Settings upload failed: ' + kvErr.message);
        throw new Error('Settings upload failed: ' + kvErr.message);
      }
    }

    if (invoiceRows.length > 0) {
      const { error: invErr } = await state.client.from('invoices').upsert(invoiceRows, { onConflict: 'id' });
      if (invErr) {
        setStatus('error', 'Invoices upload failed: ' + invErr.message);
        throw new Error('Invoices upload failed: ' + invErr.message);
      }
    }

    await refreshCloudStats();
    setStatus('connected', 'Cloud Database Active');

    return {
      projectsCount: projects.length,
      kvCount: kvRows.length
    };
  }

  // Public API exported to window
  window.StudioDB = {
    state,
    init,
    configureCredentials,
    refreshCloudStats,
    loadProjects,
    saveProjects,
    replaceAllProjects,
    clearAllProjects,
    deleteProject,
    storeGet,
    storeSet,
    storeDelete,
    listAllKeys,
    replaceInvoiceKV,
    pullCloudToLocal,
    migrateLocalDataToCloud,
    syncStudioBackupToCloud,
    updateDOMStatusIndicators
  };

  // Auto-run initialization when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})(window);
