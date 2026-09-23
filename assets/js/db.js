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
    url: localStorage.getItem(LS_URL_KEY) || HARDCODED_SUPABASE_URL,
    key: localStorage.getItem(LS_KEY_KEY) || HARDCODED_SUPABASE_KEY,
    client: null,
    status: 'unconfigured', // 'unconfigured' | 'connecting' | 'connected' | 'syncing' | 'offline' | 'error'
    statusMessage: 'Connecting to Cloud Database...',
    isSyncing: false,
    cloudProjectsCount: 0,
    cloudInvoicesCount: 0,
    realtimeSubscription: null
  };

  function setStatus(status, message) {
    state.status = status;
    state.statusMessage = message;
    
    // Dispatch custom event for UI components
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

  function initClientNow() {
    if (!state.client && typeof window.supabase !== 'undefined') {
      const url = state.url || HARDCODED_SUPABASE_URL;
      const key = state.key || HARDCODED_SUPABASE_KEY;
      try {
        state.client = window.supabase.createClient(url, key, {
          auth: { persistSession: false }
        });
        state.url = url;
        state.key = key;
        state.status = 'connected';
        state.statusMessage = 'Cloud Database Active';
        setupRealtime();
      } catch (e) {
        console.warn('Sync client creation failed:', e);
      }
    }
  }

  // Attempt immediate synchronous client creation right away
  initClientNow();

  let readyPromise = null;
  function ensureReady() {
    if (!readyPromise) {
      readyPromise = (async () => {
        initClientNow();
        if (!state.client) {
          await init();
        } else {
          updateDOMStatusIndicators();
          await refreshCloudStats();
        }
      })();
    }
    return readyPromise;
  }

  // ---- INITIALIZATION ----
  async function init() {
    // 1. Try to fetch environment config from Vercel /api/config if not already saved locally
    if (!state.url || !state.key) {
      try {
        const res = await fetch('/api/config');
        if (res.ok) {
          const cfg = await res.json();
          if (cfg.supabaseUrl && cfg.supabaseAnonKey) {
            state.url = cfg.supabaseUrl;
            state.key = cfg.supabaseAnonKey;
          }
        }
      } catch (e) {
        // Direct file launch or API endpoint not yet deployed
      }
    }

    if (!state.url || !state.key) {
      state.url = HARDCODED_SUPABASE_URL;
      state.key = HARDCODED_SUPABASE_KEY;
    }

    if (typeof window.supabase === 'undefined') {
      setStatus('offline', 'Supabase JS library not loaded');
      return;
    }

    try {
      setStatus('connecting', 'Connecting to Supabase...');
      state.client = window.supabase.createClient(state.url, state.key, {
        auth: { persistSession: false }
      });

      // Quick test ping on projects table
      const { error: prjErr } = await state.client.from('projects').select('id').limit(1);
      if (prjErr) {
        console.warn('Supabase projects table ping:', prjErr.message);
        if (prjErr.code === '42P01' || prjErr.message?.includes('does not exist')) {
          setStatus('error', 'Schema missing: run supabase-schema.sql');
          return;
        }
      }

      setStatus('connected', 'Cloud Database Active');
      setupRealtime();
      await refreshCloudStats();
    } catch (err) {
      console.error('Failed to initialize Supabase client:', err);
      setStatus('error', 'Cloud Connection Error');
    }
  }

  // Setup Realtime Live Sync across tabs/devices
  function setupRealtime() {
    if (!state.client) return;
    try {
      if (state.realtimeSubscription) {
        state.client.removeChannel(state.realtimeSubscription);
      }

      state.realtimeSubscription = state.client
        .channel('luminosity-live-sync')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, (payload) => {
          window.dispatchEvent(new CustomEvent('studio:remote-project-change', { detail: payload }));
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'studio_kv' }, (payload) => {
          window.dispatchEvent(new CustomEvent('studio:remote-kv-change', { detail: payload }));
        })
        .subscribe();
    } catch (e) {
      console.warn('Realtime subscription warning:', e);
    }
  }

  // Refresh Cloud Row Counts
  async function refreshCloudStats() {
    if (!state.client) return { projectsCount: 0, invoicesCount: 0 };
    try {
      const { count: prjCount, error: pErr } = await state.client.from('projects').select('*', { count: 'exact', head: true });
      const { count: invCount, error: iErr } = await state.client.from('invoices').select('*', { count: 'exact', head: true });
      
      state.cloudProjectsCount = (!pErr && typeof prjCount === 'number') ? prjCount : 0;
      state.cloudInvoicesCount = (!iErr && typeof invCount === 'number') ? invCount : 0;

      return {
        projectsCount: state.cloudProjectsCount,
        invoicesCount: state.cloudInvoicesCount
      };
    } catch(e) {
      return { projectsCount: 0, invoicesCount: 0 };
    }
  }

  // Configure Credentials Dynamically (from UI modal)
  async function configureCredentials(url, key) {
    url = (url || '').trim();
    key = (key || '').trim();

    if (!url || !key) {
      localStorage.removeItem(LS_URL_KEY);
      localStorage.removeItem(LS_KEY_KEY);
      state.url = '';
      state.key = '';
      state.client = null;
      setStatus('unconfigured', 'Cloud Not Configured (Using Local Storage)');
      return { success: true, message: 'Reverted to browser Local Storage mode' };
    }

    try {
      if (typeof window.supabase === 'undefined') {
        throw new Error('Supabase client script is not loaded in this window.');
      }

      const testClient = window.supabase.createClient(url, key);
      
      // 1. Verify 'projects' table
      const { error: prjErr } = await testClient.from('projects').select('id').limit(1);
      if (prjErr) {
        if (prjErr.code === '42P01' || prjErr.message?.includes('does not exist')) {
          throw new Error('Table "projects" not found! Please run the supabase-schema.sql script in your Supabase SQL Editor.');
        }
        throw new Error('Supabase "projects" error: ' + prjErr.message);
      }

      // 2. Verify 'studio_kv' table
      const { error: kvErr } = await testClient.from('studio_kv').select('key').limit(1);
      if (kvErr && (kvErr.code === '42P01' || kvErr.message?.includes('does not exist'))) {
        throw new Error('Table "studio_kv" not found! Please run the supabase-schema.sql script in your Supabase SQL Editor.');
      }

      // Save to localStorage
      localStorage.setItem(LS_URL_KEY, url);
      localStorage.setItem(LS_KEY_KEY, key);
      state.url = url;
      state.key = key;
      state.client = testClient;

      setStatus('connected', 'Cloud Database Active');
      setupRealtime();

      // Check row counts in Supabase
      const { count: cloudPrjCount } = await testClient.from('projects').select('*', { count: 'exact', head: true });
      
      let extraNote = '';
      // If cloud is empty, check if we have local records to automatically upload!
      if (!cloudPrjCount || cloudPrjCount === 0) {
        const localSaved = localStorage.getItem(STORAGE_PROJECTS_KEY) || localStorage.getItem(STORAGE_LEGACY_KEY) || localStorage.getItem(STORAGE_BACKUP_KEY);
        let localProjects = [];
        try { localProjects = JSON.parse(localSaved) || []; } catch(e){}

        if (localProjects.length > 0) {
          const upRes = await migrateLocalDataToCloud();
          extraNote = ` Automatically uploaded ${upRes.projectsCount} existing local projects to cloud!`;
        }
      }

      await refreshCloudStats();

      return {
        success: true,
        message: 'Connected to Supabase cloud database!' + (extraNote ? ' ' + extraNote : '')
      };
    } catch (err) {
      return { success: false, message: err.message || 'Could not connect to Supabase.' };
    }
  }

  // =========================================================================
  // PROJECTS REPOSITORY
  // =========================================================================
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
    return {
      id: p.id,
      title: p.title || '',
      start_date: p.startDate || '',
      end_date: p.endDate || '',
      deliverables: p.deliverables || '',
      payment: Number(p.payment) || 0,
      expenses: Number(p.expenses) || 0,
      expense_items: Array.isArray(p.expenseItems) ? p.expenseItems : [],
      status: p.status || 'pending',
      payment_records: Array.isArray(p.paymentRecords) ? p.paymentRecords : [],
      created_at: Number(p.createdAt) || Date.now(),
      updated_at: Number(p.updatedAt) || Date.now()
    };
  }

  async function loadProjects() {
    await ensureReady();
    // 1. If Supabase is connected, fetch from cloud
    if (state.client) {
      try {
        const { data, error } = await state.client
          .from('projects')
          .select('*')
          .order('created_at', { ascending: false });

        if (!error && Array.isArray(data)) {
          // If Supabase returned records, update local cache and return them!
          if (data.length > 0) {
            const mapped = data.map(mapDbToProject);
            const json = JSON.stringify(mapped);
            localStorage.setItem(STORAGE_PROJECTS_KEY, json);
            localStorage.setItem(STORAGE_LEGACY_KEY, json);
            localStorage.setItem(STORAGE_BACKUP_KEY, json);
            state.cloudProjectsCount = mapped.length;
            setStatus('connected', 'Cloud Database Active');
            return mapped;
          }

          // Cloud returned 0 records!
          // DO NOT wipe local storage with empty array!
          const localSaved = localStorage.getItem(STORAGE_PROJECTS_KEY) || localStorage.getItem(STORAGE_LEGACY_KEY) || localStorage.getItem(STORAGE_BACKUP_KEY);
          let localList = [];
          try { localList = JSON.parse(localSaved) || []; } catch(e){}

          if (Array.isArray(localList) && localList.length > 0) {
            console.log(`Cloud is empty. Auto-uploading ${localList.length} local projects to Supabase...`);
            await saveProjects(localList);
            return localList;
          }

          // Both cloud and local are empty: return empty array
          return [];
        } else if (error) {
          console.warn('Failed to load from Supabase:', error.message);
        }
      } catch (e) {
        console.warn('Failed to load from Supabase, falling back to local storage:', e);
      }
    }

    // 2. Fallback to localStorage
    try {
      const saved = localStorage.getItem(STORAGE_PROJECTS_KEY) || localStorage.getItem(STORAGE_LEGACY_KEY) || localStorage.getItem(STORAGE_BACKUP_KEY);
      const list = JSON.parse(saved) || [];
      return list;
    } catch (e) {
      return [];
    }
  }

  async function saveProjects(projectsList) {
    if (!Array.isArray(projectsList)) return false;

    // 1. Immediate local cache write (optimistic save)
    try {
      const json = JSON.stringify(projectsList);
      if (projectsList.length > 0) {
        localStorage.setItem(STORAGE_BACKUP_KEY, json);
      }
      localStorage.setItem(STORAGE_PROJECTS_KEY, json);
      localStorage.setItem(STORAGE_LEGACY_KEY, json);
    } catch (e) {
      console.warn('Local storage write error:', e);
    }

    // 2. Background cloud push
    if (state.client && projectsList.length > 0) {
      try {
        setStatus('syncing', 'Syncing to cloud...');
        const dbRows = projectsList.map(mapProjectToDb);
        const { error } = await state.client.from('projects').upsert(dbRows);
        if (error) throw error;
        setStatus('connected', 'Cloud Database Active');
        state.cloudProjectsCount = projectsList.length;
        return true;
      } catch (err) {
        console.error('Supabase project upsert error:', err);
        setStatus('error', 'Cloud sync failed: ' + (err.message || 'Error'));
        return false;
      }
    }

    return true;
  }

  async function deleteProject(id) {
    // Local remove
    try {
      const saved = localStorage.getItem(STORAGE_PROJECTS_KEY) || '[]';
      const list = JSON.parse(saved).filter(p => p.id !== id);
      localStorage.setItem(STORAGE_PROJECTS_KEY, JSON.stringify(list));
      localStorage.setItem(STORAGE_LEGACY_KEY, JSON.stringify(list));
    } catch(e) {}

    // Cloud remove
    if (state.client) {
      try {
        await state.client.from('projects').delete().eq('id', id);
        await refreshCloudStats();
      } catch(e) {
        console.error('Supabase project delete error:', e);
      }
    }
  }

  // =========================================================================
  // KEY-VALUE & INVOICE REPOSITORY
  // =========================================================================
  async function storeGet(key) {
    await ensureReady();
    // 1. Cloud fetch if available
    if (state.client) {
      try {
        const { data, error } = await state.client
          .from('studio_kv')
          .select('value')
          .eq('key', key)
          .maybeSingle();

        if (!error && data && data.value !== undefined) {
          try { localStorage.setItem(STORAGE_PREFIX + key, data.value); } catch(e) {}
          return data.value;
        }
      } catch(e) {}
    }

    // 2. LocalStorage fallback
    try {
      return localStorage.getItem(STORAGE_PREFIX + key);
    } catch(e) {
      return null;
    }
  }

  async function storeSet(key, value) {
    await ensureReady();
    const valStr = typeof value === 'string' ? value : JSON.stringify(value);

    // 1. LocalStorage immediate write
    try {
      localStorage.setItem(STORAGE_PREFIX + key, valStr);
    } catch(e) {}

    // 2. Cloud write
    if (state.client) {
      try {
        await state.client.from('studio_kv').upsert({
          key: key,
          value: valStr,
          updated_at: new Date().toISOString()
        });

        // If it's a saved invoice, also synchronize to public.invoices table
        if (key.startsWith('invoice:') && key !== 'invoice:draft') {
          syncInvoiceToTable(valStr);
        }
        return true;
      } catch(e) {
        console.error('Supabase storeSet error:', e);
      }
    }
    return true;
  }

  async function storeDelete(key) {
    await ensureReady();
    try {
      localStorage.removeItem(STORAGE_PREFIX + key);
    } catch(e) {}

    if (state.client) {
      try {
        await state.client.from('studio_kv').delete().eq('key', key);
        if (key.startsWith('invoice:') && key !== 'invoice:draft') {
          const invId = key.replace('invoice:', '');
          await state.client.from('invoices').delete().eq('id', invId);
        }
      } catch(e) {}
    }
    return true;
  }

  async function listAllKeys() {
    await ensureReady();
    const keysSet = new Set();

    // From local
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          keysSet.add(k.slice(STORAGE_PREFIX.length));
        }
      }
    } catch(e) {}

    // From cloud
    if (state.client) {
      try {
        const { data } = await state.client.from('studio_kv').select('key');
        if (Array.isArray(data)) {
          data.forEach(r => keysSet.add(r.key));
        }
      } catch(e) {}
    }

    return Array.from(keysSet);
  }

  async function syncInvoiceToTable(invoiceJson) {
    if (!state.client) return;
    try {
      const inv = typeof invoiceJson === 'string' ? JSON.parse(invoiceJson) : invoiceJson;
      if (!inv || !inv.id) return;

      const subtotal = (inv.items || []).reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
      const discount = Number(inv.discount) || 0;
      const advance = Number(inv.advance) || 0;

      await state.client.from('invoices').upsert({
        id: inv.id,
        date: inv.date || '',
        bill_name: inv.billName || '',
        bill_company: inv.billCompany || '',
        bill_phone: inv.billPhone || '',
        bill_email: inv.billEmail || '',
        project: inv.project || '',
        items: Array.isArray(inv.items) ? inv.items : [],
        discount: discount,
        advance: advance,
        total: subtotal - discount - advance,
        saved_at: Date.now()
      });
    } catch(e) {
      console.warn('syncInvoiceToTable error:', e);
    }
  }

  // =========================================================================
  // ONE-CLICK CLOUD MIGRATION & BACKUP RESTORE
  // =========================================================================
  async function migrateLocalDataToCloud() {
    if (!state.client) {
      throw new Error('Supabase is not connected. Please enter your credentials first.');
    }

    let projectsCount = 0;
    let kvCount = 0;

    // 1. Check local storage / backup cache for projects
    const projectsRaw = localStorage.getItem(STORAGE_PROJECTS_KEY) || localStorage.getItem(STORAGE_LEGACY_KEY) || localStorage.getItem(STORAGE_BACKUP_KEY);
    let projects = [];
    if (projectsRaw) {
      try { projects = JSON.parse(projectsRaw); } catch(e){}
    }

    // Fallback to window.projects if in memory
    if ((!projects || projects.length === 0) && Array.isArray(window.projects) && window.projects.length > 0) {
      projects = window.projects;
    }

    // Fallback to bundled studio backup if completely empty
    if (!projects || projects.length === 0) {
      projects = DEFAULT_STUDIO_BACKUP.projects;
    }

    if (Array.isArray(projects) && projects.length > 0) {
      const dbRows = projects.map(mapProjectToDb);
      const { error } = await state.client.from('projects').upsert(dbRows);
      if (error) {
        throw new Error('Failed to upload projects: ' + error.message);
      }
      projectsCount = projects.length;
      state.cloudProjectsCount = projectsCount;
      // Save locally
      const json = JSON.stringify(projects);
      localStorage.setItem(STORAGE_PROJECTS_KEY, json);
      localStorage.setItem(STORAGE_LEGACY_KEY, json);
    }

    // 2. Migrate Invoice App KV & Invoices
    const kvRows = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          const relKey = k.slice(STORAGE_PREFIX.length);
          const val = localStorage.getItem(k);
          kvRows.push({
            key: relKey,
            value: val,
            updated_at: new Date().toISOString()
          });

          if (relKey.startsWith('invoice:') && relKey !== 'invoice:draft') {
            await syncInvoiceToTable(val);
          }
        }
      }

      // If local had no invoice settings, seed from DEFAULT_STUDIO_BACKUP
      if (kvRows.length === 0 && DEFAULT_STUDIO_BACKUP.invoicesData) {
        for (const [k, v] of Object.entries(DEFAULT_STUDIO_BACKUP.invoicesData)) {
          kvRows.push({
            key: k,
            value: v,
            updated_at: new Date().toISOString()
          });
          try { localStorage.setItem(STORAGE_PREFIX + k, v); } catch(e){}
          if (k.startsWith('invoice:') && k !== 'invoice:draft') {
            await syncInvoiceToTable(v);
          }
        }
      }

      if (kvRows.length > 0) {
        const { error: kvErr } = await state.client.from('studio_kv').upsert(kvRows);
        if (kvErr) throw kvErr;
        kvCount = kvRows.length;
      }
    } catch(e) {
      throw new Error('Failed to upload invoices & studio settings: ' + e.message);
    }

    await refreshCloudStats();
    return { projectsCount, kvCount };
  }

  // Restore Default Studio Backup directly to Supabase
  async function syncStudioBackupToCloud() {
    if (!state.client) {
      throw new Error('Supabase is not connected. Please enter your credentials first.');
    }

    // 1. Projects
    const projects = DEFAULT_STUDIO_BACKUP.projects;
    const dbRows = projects.map(mapProjectToDb);
    const { error: prjErr } = await state.client.from('projects').upsert(dbRows);
    if (prjErr) throw new Error('Projects upload failed: ' + prjErr.message);

    // Save locally
    const json = JSON.stringify(projects);
    localStorage.setItem(STORAGE_PROJECTS_KEY, json);
    localStorage.setItem(STORAGE_LEGACY_KEY, json);
    localStorage.setItem(STORAGE_BACKUP_KEY, json);

    // 2. Invoices & Settings
    const kvRows = [];
    for (const [k, v] of Object.entries(DEFAULT_STUDIO_BACKUP.invoicesData)) {
      kvRows.push({
        key: k,
        value: v,
        updated_at: new Date().toISOString()
      });
      try { localStorage.setItem(STORAGE_PREFIX + k, v); } catch(e){}
      if (k.startsWith('invoice:') && k !== 'invoice:draft') {
        await syncInvoiceToTable(v);
      }
    }

    const { error: kvErr } = await state.client.from('studio_kv').upsert(kvRows);
    if (kvErr) throw new Error('Settings upload failed: ' + kvErr.message);

    await refreshCloudStats();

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
    deleteProject,
    storeGet,
    storeSet,
    storeDelete,
    listAllKeys,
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
