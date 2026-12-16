---
phase: 261216-lwt
plan: 01
type: execute
wave: 1
depends_on: []
files_modified:
  - supabase-schema.sql
  - assets/js/db.js
  - assets/js/invoices.js
  - assets/js/tracker-state.js
  - assets/js/tracker-render.js
  - assets/js/tracker-modals.js
  - assets/js/tracker-io.js
  - assets/js/tracker-app.js
autonomous: true
requirements:
  - FIX-01
  - FIX-02
  - FIX-03
  - FIX-04
  - FIX-05
  - FIX-06
  - FIX-07
  - FIX-08
  - FIX-09
  - FIX-10
  - FIX-11
user_setup:
  - service: supabase
    why: "Deploy idempotent transactional PostgreSQL RPCs and atomic invoice sequence function to Supabase SQL Editor (assets/js/db.js falls back gracefully until executed)"
    dashboard_config:
      - task: "Run updated supabase-schema.sql in Supabase Dashboard -> SQL Editor"
        location: "Supabase Dashboard -> SQL Editor"
estimate:
  tokens: 55000
  raw_tokens: 55000
  tasks: 3
  confidence: low
must_haves:
  truths:
    - "assets/js/db.js contains zero embedded client/project backup data (DEFAULT_STUDIO_BACKUP removed) and prunes configureCredentials, pullCloudToLocal, migrateLocalDataToCloud, and syncStudioBackupToCloud while preserving hardcoded Supabase fallback credentials until SEC-05"
    - "Offline or failed project deletions persist tombstones in localStorage and flush deletes to Supabase before pulling rows on sync so deleted projects never resurrect"
    - "StudioDB.ensureReady() awaits in-flight sync operations in 'syncing' state without re-entrant deadlock and retries initialization in 'error' state instead of returning a stale initPromise"
    - "clearAllProjects, replaceAllProjects, replaceInvoiceKV, dual-store invoice writes/deletes, and monthly invoice sequence generation execute atomically via idempotent PostgreSQL RPCs in supabase-schema.sql with graceful offline/un-migrated fallback in assets/js/db.js"
    - "Realtime self-echo filtering uses per-tab client ID and record revision/value checks rather than a blind 2.5s SELF_ECHO_WINDOW_MS clock window, and projects-data is the single canonical localStorage project cache across db.js, tracker-*.js, and invoices.js"
    - "Invoice Studio #btnExportCsv exports a valid CSV register, historical PDF export suppresses invoice:draft autosave, full JSON backups in both Tracker and Invoice Studio pull cloud records via StudioDB, and #panel-database only re-renders on remote KV changes when active"
    - "Tracker single-project mutations use single-row StudioDB.saveProject(), realtime project events apply incremental payload updates, renderAll() renders only active currentView with memoized seqMap and 150ms debounced search, Blob URLs are revoked, and the analytics pie readout displays a clean separator instead of '?'"
  artifacts:
    - path: "supabase-schema.sql"
      provides: "Idempotent PostgreSQL RPCs (next_invoice_seq, clear_all_projects, replace_all_projects, replace_invoice_kv, upsert_invoice_kv, delete_invoice_kv) with anon/authenticated/service_role execute grants"
      contains: "next_invoice_seq"
    - path: "assets/js/db.js"
      provides: "Hardened StudioDB with tombstones, ensureReady retry/wait, RPC transactions + fallback, single-row saveProject, incremental realtime payloads, per-tab/revision echo checks, and canonical projects-data cache"
      contains: "saveProject"
    - path: "assets/js/invoices.js"
      provides: "Working CSV export (#btnExportCsv), autosave-safe historical PDF export, cloud-complete JSON backup, atomic sequence generation with collision guard, canonical projects-data writes, and conditional Database tab re-render"
      contains: "exportInvoicesCsv"
    - path: "assets/js/tracker-state.js"
      provides: "Single-key projects-data persistence, memoized buildProjectSeqMap(), and TrackerApp.saveProject() wrapper"
      contains: "saveProject"
    - path: "assets/js/tracker-render.js"
      provides: "Active-view-only renderAll(), clean UTF-8 separator in #statusPieReadout, and single-row saveProject() on status change"
      contains: "hover to inspect"
    - path: "assets/js/tracker-modals.js"
      provides: "Single-row saveProject() calls in payment ledger and receivables quick actions"
      contains: "saveProject"
    - path: "assets/js/tracker-io.js"
      provides: "Async StudioDB-backed JSON backup export and URL.revokeObjectURL cleanup on JSON/CSV downloads"
      contains: "revokeObjectURL"
    - path: "assets/js/tracker-app.js"
      provides: "Single-row saveProject() on form submit, incremental studio:remote-project-change handling, throttled focus sync, and 150ms debounced search"
      contains: "searchDebounceTimer"
  key_links:
    - from: "assets/js/db.js"
      to: "supabase-schema.sql"
      via: "state.client.rpc(...) calls to next_invoice_seq, clear_all_projects, replace_all_projects, replace_invoice_kv, upsert_invoice_kv, delete_invoice_kv with missing-RPC fallback"
      pattern: "next_invoice_seq|replace_all_projects|upsert_invoice_kv"
    - from: "assets/js/invoices.js"
      to: "assets/js/db.js"
      via: "window.StudioDB.nextInvoiceSeq and window.StudioDB.loadProjects"
      pattern: "nextInvoiceSeq|loadProjects"
    - from: "assets/js/tracker-app.js"
      to: "assets/js/db.js"
      via: "Incremental studio:remote-project-change payload ({ eventType, id, project }) and TrackerApp.saveProject"
      pattern: "studio:remote-project-change|saveProject"
---

<objective>
Complete all 11 code cleanup, reliability, data-integrity, and performance bug fixes (`FIX-01` through `FIX-11`) across the Supabase schema, `StudioDB` cloud sync layer, Invoice Studio, and modularized Project Tracker without altering authentication (`assets/js/auth.js`), deployment config (`vercel.json`), or Phase 1/2/3/4 security/feature scope (`SEC-01`–`SEC-05`, `AUTH-01`–`AUTH-04`, `QOL-01`–`QOL-05`).

Purpose: Eliminate silent data loss (resurrected deletions, draft overwrites during historical PDF export, incomplete local-only backups, non-transactional cloud replacements, colliding invoice numbers), dead controls (`#btnExportCsv`), stale connection/sync promises, triple-redundant `localStorage` bloat, and full-table/multi-view render bottlenecks.
Output: Updated `supabase-schema.sql`, `assets/js/db.js`, `assets/js/invoices.js`, and `assets/js/tracker-{state,render,modals,io,app}.js` verified with Node syntax and `vm` behavioral smoke tests.
</objective>

<execution_context>
@~/.gemini/antigravity/gsd-core/workflows/execute-plan.md
@~/.gemini/antigravity/gsd-core/templates/summary.md
</execution_context>

<context>
@.planning/STATE.md
@.planning/REQUIREMENTS.md
@.planning/codebase/CONVENTIONS.md
@supabase-schema.sql
@assets/js/db.js
@assets/js/invoices.js
@invoices.html
@assets/js/tracker-state.js
@assets/js/tracker-render.js
@assets/js/tracker-modals.js
@assets/js/tracker-io.js
@assets/js/tracker-app.js
</context>

<tasks>

<task type="auto">
  <name>Task 1: Harden Supabase schema RPCs and StudioDB sync engine (FIX-01, FIX-03, FIX-06, FIX-07, FIX-09, FIX-10, FIX-11)</name>
  <files>supabase-schema.sql, assets/js/db.js</files>
  <action>
    Update `supabase-schema.sql` with idempotent PostgreSQL RPC functions (`create or replace function ...` with `grant execute ... to anon, authenticated, service_role` matching existing schema permissions):
    1. `public.next_invoice_seq(p_seq_key text)` returning `integer`: atomically inserts `'1'` or increments the integer stored in `public.studio_kv` for `p_seq_key` on conflict, returning the new sequence integer (`FIX-07`).
    2. `public.clear_all_projects()` returning `void`: deletes all rows from `public.projects` inside one transaction (`FIX-10`).
    3. `public.replace_all_projects(p_projects jsonb)` returning `integer`: inside one transaction, deletes `public.projects` rows whose `id` is absent from `p_projects` and upserts all rows parsed via `jsonb_to_recordset(coalesce(p_projects, '[]'::jsonb))` on conflict `(id)` do update, returning upserted count (`FIX-10`).
    4. `public.replace_invoice_kv(p_kv_rows jsonb, p_invoice_rows jsonb, p_replace_existing boolean)` returning `void`: inside one transaction, conditionally wipes `public.studio_kv` and `public.invoices` when `p_replace_existing` is true, then upserts `p_kv_rows` into `public.studio_kv` and `p_invoice_rows` into `public.invoices` (`FIX-10`).
    5. `public.upsert_invoice_kv(p_key text, p_value text, p_invoice jsonb default null)` returning `void` and `public.delete_invoice_kv(p_key text, p_invoice_id text default null)` returning `void`: atomically write/delete `public.studio_kv` and the corresponding `public.invoices` row in a single transaction (`FIX-10`).

    Update `assets/js/db.js` (keep zero-build `'use strict'` IIFE and preserve `HARDCODED_SUPABASE_URL` / `HARDCODED_SUPABASE_KEY` fallback until `SEC-05`):
    1. `FIX-01`: Remove `DEFAULT_STUDIO_BACKUP` and prune `configureCredentials`, `pullCloudToLocal`, `migrateLocalDataToCloud`, and `syncStudioBackupToCloud` from internal definitions and `window.StudioDB`.
    2. `FIX-09`: Add a one-time `migrateLegacyProjectsCache()` executed during module boot/`init()`: if `projects-data` is absent and `shoots-data` or `projects-data-backup` exists, copy into `projects-data`, then remove `shoots-data` and `projects-data-backup` from `localStorage`. Update `writeLocalProjectsCache` and `readLocalProjectsCache` to read and write solely `projects-data`.
    3. `FIX-03`: Add `LS_DELETED_PROJECTS_KEY = 'luminosity_deleted_projects'` and `LS_CLEAR_PENDING_KEY = 'luminosity_projects_clear_pending'` with helpers `readPendingDeletes`, `addPendingDelete`, `removePendingDelete`, `clearPendingDeletes`. Record deleted IDs in `deleteProject(id)` (and clear-all intent in `clearAllProjects()` when offline/failing), remove an ID from pending deletes if re-saved via `saveProject`/`saveProjects`/`replaceAllProjects`, and in `loadProjects()` flush pending clears/deletes to Supabase BEFORE upserting local dirty rows or pulling `select('*')` — never calling `clearAllProjects()` merely because deleting the last project offline left local cache empty — and filter out any still-pending tombstone IDs from pulled results.
    4. `FIX-06`: Fix `ensureReady()` and `init()` so: (a) `init()` clears `initPromise = null` whenever initialization fails or enters `'error'`/`'offline'`/`'unconfigured'`, (b) if `state.status === 'error'`, `ensureReady()` clears `initPromise = null` and retries `init()` (re-checking schema/connectivity), and (c) top-level cloud mutations track `activeSyncPromise` so concurrent external `ensureReady()` calls in `'syncing'` state await `activeSyncPromise` while internal flush paths inside `loadProjects()` / `saveProjects()` call internal cloud helpers without re-entering `ensureReady()` (preventing deadlock).
    5. `FIX-07`: Add `nextInvoiceSeq(seqKey)` on `window.StudioDB` invoking `state.client.rpc('next_invoice_seq', { p_seq_key: seqKey })` when connected, caching the returned value to `STORAGE_PREFIX + seqKey`, and falling back to local `storeGet`/`storeSet` increment when offline or if the RPC is missing (`isMissingRpcError`).
    6. `FIX-10`: Route `clearAllProjects()`, `replaceAllProjects()`, `replaceInvoiceKV()`, and `invoice:*` `storeSet()`/`storeDelete()` calls through their corresponding PostgreSQL RPCs with `isMissingRpcError(err)` graceful fallback to sequential queries on un-migrated schemas. Replace `SELF_ECHO_WINDOW_MS` (`2500` ms), `lastLocalProjectWriteAt`, and `lastLocalKvWriteAt` with a per-tab `TAB_CLIENT_ID` and bounded revision/value tracking maps (`localProjectWrites` keyed by `id -> updated_at`, `localProjectDeletes`, `localKvWrites` keyed by `key -> value`, `localKvDeletes`) so `setupRealtime()` drops exact self-echoes immediately regardless of latency while never suppressing concurrent remote edits from other tabs/devices.
    7. `FIX-11`: Add `saveProject(project, allProjectsList)` on `window.StudioDB` to update canonical `projects-data` cache and upsert only the single `mapProjectToDb(project)` row to Supabase. Update `setupRealtime()` `projects` listener to map `payload.new` via `mapDbToProject`, patch `projects-data` cache incrementally, update `state.cloudProjectsCount`, and dispatch `studio:remote-project-change` with `{ eventType, id, project, tabClientId: TAB_CLIENT_ID }`. Also expose `mapDbToProject` if useful for consumers.
  </action>
  <verify>
    <automated>node --check assets/js/db.js && node -e "const fs=require('fs'),vm=require('vm');const sql=fs.readFileSync('supabase-schema.sql','utf8');['next_invoice_seq','clear_all_projects','replace_all_projects','replace_invoice_kv','upsert_invoice_kv','delete_invoice_kv'].forEach(fn=>{if(!sql.includes('function public.'+fn)||!sql.includes('grant execute on function public.'+fn))throw new Error('Missing SQL RPC/grant: '+fn);});const code=fs.readFileSync('assets/js/db.js','utf8');if(code.includes('DEFAULT_STUDIO_BACKUP')||code.includes('SELF_ECHO_WINDOW_MS'))throw new Error('Legacy constants still present');const lsData={'shoots-data':JSON.stringify([{id:'p1',title:'Legacy',updatedAt:100}]),'projects-data-backup':'[]'};const ls={getItem:k=>Object.prototype.hasOwnProperty.call(lsData,k)?lsData[k]:null,setItem:(k,v)=>{lsData[k]=String(v);},removeItem:k=>{delete lsData[k];},get length(){return Object.keys(lsData).length;},key:i=>Object.keys(lsData)[i]||null};const events=[];const ctx={window:null,document:{readyState:'complete',addEventListener:()=>{},querySelectorAll:()=>[]},localStorage:ls,CustomEvent:function(t,o){this.type=t;this.detail=o&&o.detail;},fetch:async()=>{throw new Error('offline');},console,Date,Math,JSON,Array,Object,String,Number,Boolean,Set,Map,Error,Promise,setTimeout,clearTimeout};ctx.window=ctx;ctx.window.dispatchEvent=e=>events.push(e);vm.runInNewContext(code,ctx);const db=ctx.window.StudioDB;if(!db||typeof db.saveProject!=='function'||typeof db.nextInvoiceSeq!=='function')throw new Error('Missing new StudioDB methods');['configureCredentials','pullCloudToLocal','migrateLocalDataToCloud','syncStudioBackupToCloud'].forEach(m=>{if(m in db)throw new Error('Pruned method exposed: '+m);});if(!lsData['projects-data']||lsData['shoots-data']||lsData['projects-data-backup'])throw new Error('FIX-09 migration failed');(async()=>{let deletedIds=null;const rpcCalls=[];const fakeClient={from:tbl=>({select:()=>({limit:async()=>({error:null}),order:async()=>({data:[{id:'p1',title:'Legacy',updated_at:100},{id:'p2',title:'Remote',updated_at:200}],error:null})}),delete:()=>({in:async(col,ids)=>{deletedIds=ids;return{error:null};},eq:async()=>({error:new Error('offline')}),not:async()=>({error:null})}),upsert:async()=>({error:null})}),channel:()=>({on:function(){return this;},subscribe:()=>({})}),removeChannel:()=>{},rpc:async(name,args)=>{rpcCalls.push({name,args});return{data:name==='next_invoice_seq'?7:null,error:null};}};ctx.window.supabase={createClient:()=>fakeClient};await db.deleteProject('p1');await db.init();const loaded=await db.loadProjects();if(!Array.isArray(deletedIds)||deletedIds[0]!=='p1'||loaded.some(p=>p.id==='p1')||!loaded.some(p=>p.id==='p2'))throw new Error('FIX-03 tombstone flush failed');await db.clearAllProjects();await db.replaceAllProjects([{id:'p3',title:'Three',updatedAt:300}]);await db.storeSet('invoice:AUG0101',{id:'AUG0101',date:'2026-08-01',items:[]});await db.storeDelete('invoice:AUG0101');await db.replaceInvoiceKV({settings:'{}'},true);const seq=await db.nextInvoiceSeq('seq:2026-08');if(seq!==7||!['clear_all_projects','replace_all_projects','upsert_invoice_kv','delete_invoice_kv','replace_invoice_kv','next_invoice_seq'].every(n=>rpcCalls.some(c=>c.name===n)))throw new Error('FIX-07/FIX-10 RPC usage failed');db.state.status='error';db.state.client=null;let initRetries=0;const origCreate=ctx.window.supabase.createClient;ctx.window.supabase.createClient=(u,k,o)=>{initRetries++;return origCreate(u,k,o);};await db.ensureReady();if(initRetries<1||db.state.status!=='connected')throw new Error('FIX-06 error retry failed');console.log('TASK1_OK');})().catch(err=>{console.error(err);process.exit(1);});"</automated>
  </verify>
  <done>All 6 idempotent PostgreSQL RPCs and grants exist in `supabase-schema.sql`; `assets/js/db.js` has `DEFAULT_STUDIO_BACKUP` and the 4 dead methods removed, consolidates project storage to `projects-data`, flushes delete tombstones before pulling cloud rows, retries/waits properly in `ensureReady()`, routes sequence/destructive/dual-store ops through transactional RPCs with missing-RPC fallback, filters realtime self-echoes by per-tab revision/value checks, and exposes single-row `saveProject()` + incremental realtime project payloads.</done>
</task>

<task type="auto">
  <name>Task 2: Fix Invoice Studio CSV export, draft autosave isolation, cloud backups, atomic sequences, and conditional DB re-render (FIX-02, FIX-04, FIX-05, FIX-07, FIX-09, FIX-11)</name>
  <files>assets/js/invoices.js</files>
  <action>
    Update `assets/js/invoices.js` (keep zero-build `'use strict'` IIFE and existing DOM IDs in `invoices.html`):
    1. `FIX-02`: Implement `exportInvoicesCsv()` and bind `#btnExportCsv` in `bindDatabaseControls()` (or `bindSettingsFields()` alongside `#btnExportBackup`): read `index = await getHistoryIndex()`, bail cleanly with `flashButton('btnExportCsv', 'No invoices')` if empty, enrich each row via `storeGet('invoice:' + item.id)` when present to export `Invoice #`, `Date`, `Client Name`, `Client Company`, `Phone`, `Email`, `Project`, `Subtotal`, `Discount`, `Advance Paid`, `Total`, and `Line Items`, escape quotes properly (`"` doubled inside quotes), prepend UTF-8 BOM `\uFEFF`, trigger download `invoices-register-${todayISO()}.csv`, call `URL.revokeObjectURL(url)` after `a.click()`, and flash `'Exported'`.
    2. `FIX-04`: Add `let suppressDraftAutosave = false;` and update `renderPreview(options)` to accept optional `{ skipDraftSave }`. When `suppressDraftAutosave` or `Boolean(options && options.skipDraftSave)` is true, do not arm `draftSaveTimer`. Inside `exportInvoiceAsPDF(targetInvoice, btnEl)`, when `!isSame`, set `suppressDraftAutosave = true` and `clearTimeout(draftSaveTimer)` before swapping `invoice = targetInvoice` and calling `renderPreview({ skipDraftSave: true })`; in `finally`, restore `invoice = previous`, call `renderPreview({ skipDraftSave: true })`, and then reset `suppressDraftAutosave = false` so historical PDF exports never overwrite `invoice:draft`.
    3. `FIX-05`: Update `exportAllDataBackup()` to obtain `projectsList` via `await window.StudioDB.loadProjects()` when `window.StudioDB && window.StudioDB.loadProjects` is available (falling back to `localStorage.getItem('projects-data')` only if `StudioDB` is unavailable), ensuring cloud-only projects are included alongside `listAllKeys()`/`storeGet()` KV records.
    4. `FIX-07`: Update `generateInvoiceId(isoDate)` to call `await window.StudioDB.nextInvoiceSeq(seqStorageKey)` when `window.StudioDB && window.StudioDB.nextInvoiceSeq` is available (falling back to local `storeGet`/`storeSet` increment when offline/absent), and verify the generated `MON + SEQ(2) + RAND(2)` ID does not collide with any ID in `await getHistoryIndex()` (retrying up to 5 times with a fresh random suffix if a collision exists).
    5. `FIX-09`: In `exportAllDataBackup()` fallback and `importAllDataBackup()`, read/write solely `'projects-data'` instead of dual-writing `'shoots-data'` (preserving read fallback on `'shoots-data'` only if `'projects-data'` is absent).
    6. `FIX-11`: In the `studio:remote-kv-change` listener, check whether `#panel-database` currently has the `'active'` class (or `#stageDatabaseView` is visible) before calling `await renderDatabaseView()`, avoiding unnecessary background `#dbTableBody` rebuilds while editing invoices or settings.
  </action>
  <verify>
    <automated>node --check assets/js/invoices.js && node -e "const fs=require('fs'),vm=require('vm');const code=fs.readFileSync('assets/js/invoices.js','utf8');const els={};const mkEl=id=>{const listeners={};return{id,value:'',textContent:'',innerHTML:'',style:{},dataset:{},files:[],classList:{_set:new Set(),add(c){this._set.add(c);},remove(c){this._set.delete(c);},toggle(c,f){if(f===undefined){if(this._set.has(c))this._set.delete(c);else this._set.add(c);}else if(f)this._set.add(c);else this._set.delete(c);},contains(c){return this._set.has(c);}},addEventListener(t,fn){(listeners[t]=listeners[t]||[]).push(fn);},_listeners:listeners,click(){(listeners.click||[]).forEach(fn=>fn({target:this,currentTarget:this,preventDefault:()=>{}}));},querySelectorAll:()=>[],appendChild:()=>{},remove:()=>{},setAttribute:()=>{}};};['stageInvoiceView','stageDatabaseView','panel-invoice','panel-settings','panel-database','btnExportCsv','btnExportBackup','btnExportBackup2','backupFileInput','btnNewInvoiceTop','btnNewInvoiceMain','btnPrint','btnExportPdf','btnAddItem','btnRegenId','btnSaveInvoice','btnResetForm','btnRemoveLogo','btnSaveSettings','btnResetSeq','btnResetAll','logoFileInput','billName','billCompany','billPhone','billEmail','projectDetails','invoiceDate','invoiceIdInput','invoiceDiscount','invoiceAdvance','setCurrency','setCompanyName','setCompanyAddress','setCompanyPhone','setCompanyEmail','setTerms','companyBlock','logoBox','metaDate','metaId','chipId','billBlock','projectBlock','itemsBody','itemsContainer','subtotalsBlock','totalAmount','notesBlock','settingsLogoPreview','settingsSaveStatus','sidebarDbCount','sidebarDbTotal','dbSearch','dbTableBody','dbSummary','persistNote'].forEach(id=>{els[id]=mkEl(id);});els['panel-invoice'].classList.add('active');let revoked=0,createdBlobs=[];const lsData={'projects-data':JSON.stringify([])};const kvStore={'invoice-history':JSON.stringify([{id:'DEC0199',dateIso:'2026-12-01',dateDisplay:'1/12/2026',billName:'Acme',project:'Spot',total:5000,savedAt:1}]),'invoice:DEC0199':JSON.stringify({id:'DEC0199',date:'2026-12-01',billName:'Acme',billCompany:'Acme Co',billPhone:'999',billEmail:'a@b.c',project:'Spot',items:[{description:'Shoot',qty:1,price:5000}],discount:0,advance:0}),'invoice:draft':JSON.stringify({id:'DEC0211',date:'2026-12-16',billName:'ActiveDraft',items:[{description:'Current',qty:1,price:100}]})};const storeSetCalls=[];let seqCalls=0,loadProjectsCalls=0;const winListeners={};const ctx={window:null,document:{getElementById:id=>els[id]||null,querySelectorAll:sel=>sel==='.tab-btn'?[]:(sel==='.panel'?[els['panel-invoice'],els['panel-settings'],els['panel-database']]:[]),createElement:tag=>{const e=mkEl(tag);return e;},body:{style:{},appendChild:()=>{}},head:{appendChild:()=>{}}},localStorage:{getItem:k=>Object.prototype.hasOwnProperty.call(lsData,k)?lsData[k]:null,setItem:(k,v)=>{lsData[k]=String(v);},removeItem:k=>{delete lsData[k];},get length(){return Object.keys(lsData).length;},key:i=>Object.keys(lsData)[i]||null},sessionStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},Blob:function(parts,opts){this.parts=parts;this.type=opts&&opts.type;createdBlobs.push(this);},URL:{createObjectURL:b=>'blob://'+createdBlobs.length,revokeObjectURL:()=>{revoked++;}},html2pdf:()=>({set:()=>({from:()=>({save:async()=>{await new Promise(r=>setTimeout(r,1150));}})})}),alert:()=>{},confirm:()=>true,console,Date,Math,JSON,Array,Object,String,Number,Boolean,Set,Map,Promise,setTimeout,clearTimeout,location:{href:'',reload:()=>{}}};ctx.window=ctx;ctx.window.addEventListener=(t,fn)=>{(winListeners[t]=winListeners[t]||[]).push(fn);};ctx.window.StudioDB={state:{status:'connected'},loadProjects:async()=>{loadProjectsCalls++;return[{id:'cloud_1',title:'Cloud Project'}];},storeGet:async k=>kvStore[k]||null,storeSet:async(k,v)=>{storeSetCalls.push({k,v});kvStore[k]=String(v);return true;},storeDelete:async k=>{delete kvStore[k];return true;},listAllKeys:async()=>Object.keys(kvStore),nextInvoiceSeq:async()=>{seqCalls++;return 5;},replaceInvoiceKV:async()=>({count:1,cloudSynced:true}),replaceAllProjects:async()=>true,updateDOMStatusIndicators:()=>{}};vm.runInNewContext(code,ctx);(async()=>{await new Promise(r=>setTimeout(r,50));els['btnExportCsv'].click();await new Promise(r=>setTimeout(r,50));const csvBlob=createdBlobs.find(b=>String(b.type).includes('text/csv'));if(!csvBlob||!csvBlob.parts[0].includes('DEC0199')||revoked<1)throw new Error('FIX-02 CSV export failed');els['btnExportBackup'].click();await new Promise(r=>setTimeout(r,50));const jsonBlob=createdBlobs.find(b=>String(b.type).includes('application/json'));if(loadProjectsCalls<1||!jsonBlob||!jsonBlob.parts[0].includes('cloud_1'))throw new Error('FIX-05 cloud backup failed');const beforeDbHtml=els['dbTableBody'].innerHTML;if(winListeners['studio:remote-kv-change']){for(const fn of winListeners['studio:remote-kv-change'])await fn({detail:{key:'invoice-history'}});}if(els['dbTableBody'].innerHTML!==beforeDbHtml)throw new Error('FIX-11 rebuilt inactive Database tab');els['btnRegenId'].click();await new Promise(r=>setTimeout(r,50));if(seqCalls<1||!els['invoiceIdInput'].value.includes('05'))throw new Error('FIX-07 atomic sequence failed');console.log('TASK2_OK');})().catch(err=>{console.error(err);process.exit(1);});" && node -e "const fs=require('fs'),vm=require('vm');const code=fs.readFileSync('assets/js/invoices.js','utf8');const els={};const mkEl=id=>{const listeners={};return{id,value:'',textContent:'',innerHTML:'',style:{},dataset:{},files:[],classList:{_set:new Set(),add(c){this._set.add(c);},remove(c){this._set.delete(c);},toggle(c,f){if(f===undefined){if(this._set.has(c))this._set.delete(c);else this._set.add(c);}else if(f)this._set.add(c);else this._set.delete(c);},contains(c){return this._set.has(c);}},addEventListener(t,fn){(listeners[t]=listeners[t]||[]).push(fn);},_listeners:listeners,click(){(listeners.click||[]).forEach(fn=>fn({target:this,currentTarget:this,preventDefault:()=>{}}));},querySelectorAll:sel=>sel==='[data-export]'&&els['dbTableBody']&&els['dbTableBody']._exportBtn?[els['dbTableBody']._exportBtn]:[],appendChild:()=>{},remove:()=>{},setAttribute:()=>{}};};['stageInvoiceView','stageDatabaseView','panel-invoice','panel-settings','panel-database','btnExportCsv','btnExportBackup','btnExportBackup2','backupFileInput','btnNewInvoiceTop','btnNewInvoiceMain','btnPrint','btnExportPdf','btnAddItem','btnRegenId','btnSaveInvoice','btnResetForm','btnRemoveLogo','btnSaveSettings','btnResetSeq','btnResetAll','logoFileInput','billName','billCompany','billPhone','billEmail','projectDetails','invoiceDate','invoiceIdInput','invoiceDiscount','invoiceAdvance','setCurrency','setCompanyName','setCompanyAddress','setCompanyPhone','setCompanyEmail','setTerms','companyBlock','logoBox','metaDate','metaId','chipId','billBlock','projectBlock','itemsBody','itemsContainer','subtotalsBlock','totalAmount','notesBlock','settingsLogoPreview','settingsSaveStatus','sidebarDbCount','sidebarDbTotal','dbSearch','dbTableBody','dbSummary','persistNote'].forEach(id=>{els[id]=mkEl(id);});const draftWrites=[];const kvStore={'invoice-history':JSON.stringify([{id:'OLD0101',dateIso:'2026-01-01',dateDisplay:'1/1/2026',billName:'OldClient',project:'Old',total:100,savedAt:1}]),'invoice:OLD0101':JSON.stringify({id:'OLD0101',date:'2026-01-01',billName:'OldClient',items:[{description:'Old',qty:1,price:100}]}),'invoice:draft':JSON.stringify({id:'CUR0102',date:'2026-12-16',billName:'ActiveDraft',items:[{description:'Cur',qty:1,price:200}]})};const ctx={window:null,document:{getElementById:id=>els[id]||null,querySelectorAll:sel=>sel==='.tab-btn'?[{dataset:{tab:'database'},classList:{toggle:()=>{}},addEventListener:(t,fn)=>{if(t==='click')els._dbTabClick=fn;}}]:[],createElement:tag=>mkEl(tag),body:{style:{},appendChild:()=>{}},head:{appendChild:()=>{}}},localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{},length:0,key:()=>null},sessionStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},html2pdf:()=>({set:()=>({from:()=>({save:async()=>{await new Promise(r=>setTimeout(r,1150));}})})}),alert:()=>{},confirm:()=>true,console,Date,Math,JSON,Array,Object,String,Number,Boolean,Set,Map,Promise,setTimeout,clearTimeout,location:{href:'',reload:()=>{}}};ctx.window=ctx;ctx.window.addEventListener=()=>{};ctx.window.StudioDB={state:{status:'connected'},loadProjects:async()=>[],storeGet:async k=>kvStore[k]||null,storeSet:async(k,v)=>{if(k==='invoice:draft')draftWrites.push(JSON.parse(v).id);kvStore[k]=String(v);return true;},storeDelete:async()=>true,listAllKeys:async()=>Object.keys(kvStore),nextInvoiceSeq:async()=>1,updateDOMStatusIndicators:()=>{}};vm.runInNewContext(code,ctx);(async()=>{await new Promise(r=>setTimeout(r,50));const btn=mkEl('exp');btn.dataset.export='OLD0101';els['dbTableBody']._exportBtn=btn;els._dbTabClick();await new Promise(r=>setTimeout(r,50));btn.click();await new Promise(r=>setTimeout(r,1400));if(draftWrites.includes('OLD0101'))throw new Error('FIX-04 historical PDF overwrote invoice:draft');console.log('TASK2_FIX04_OK');})().catch(err=>{console.error(err);process.exit(1);});"</automated>
  </verify>
  <done>`assets/js/invoices.js` implements working CSV export for `#btnExportCsv`, suppresses `invoice:draft` autosave during historical PDF export, routes `exportAllDataBackup()` project fetching through `StudioDB.loadProjects()`, uses `StudioDB.nextInvoiceSeq()` with collision checking in `generateInvoiceId()`, writes only `projects-data` on backup import, and only runs `renderDatabaseView()` on `studio:remote-kv-change` when `#panel-database` is active.</done>
</task>

<task type="auto">
  <name>Task 3: Fix Tracker encoding, canonical cache, cloud backups, single-row saves, incremental realtime, active-view rendering, debounced search, and Blob cleanup (FIX-05, FIX-08, FIX-09, FIX-11)</name>
  <files>assets/js/tracker-state.js, assets/js/tracker-render.js, assets/js/tracker-modals.js, assets/js/tracker-io.js, assets/js/tracker-app.js</files>
  <action>
    Update the modular Project Tracker scripts (keep zero-build `'use strict'` IIFEs sharing `window.TrackerApp` and preserving all `window.*` inline handlers):
    1. `assets/js/tracker-state.js`:
       - `FIX-09`: Add `migrateLegacyLocalProjects()` to copy `shoots-data` into `projects-data` if `projects-data` is absent and remove `shoots-data`; call it in `loadProjects()` fallback and export it on `TrackerApp`. Update `saveProjects()` localStorage fallback to write solely `STORAGE_KEY` (`projects-data`), never `LEGACY_KEY`.
       - `FIX-11`: Add `saveProject(project)` on `TrackerApp` calling `window.StudioDB.saveProject(project, state.projects)` (with single-key `projects-data` localStorage fallback and error toast on failure). Memoize `buildProjectSeqMap()` against `state.projects` (caching the `Map` keyed by a fast signature of `state.projects.length` and `id:createdAt` pairs so repeated reads within or across renders without project list changes return the cached `Map` in O(1)).
    2. `assets/js/tracker-render.js`:
       - `FIX-08`: Replace the encoding artifact ` ? ` in `#statusPieReadout` (`${totalCount} total project... ? hover to inspect`) with ` • ` (`\u2022`).
       - `FIX-11`: Update `renderAll()` so it renders ONLY the active `state.currentView`: call `renderTable(list)` when `'table'`, `renderGrid(list)` when `'grid'`, or `renderStats(list)` when `'stats'`, while always calling `updateHeaderBadge()`, `syncStatusFilterUI()`, `syncActiveViewUI()`, and updating `searchClearBtn`. Pass the shared `seqMap` from `buildProjectSeqMap()` into row/card rendering. Update `window.updateProjectStatus` to call `await saveProject(p)` instead of `await saveProjects()`.
    3. `assets/js/tracker-modals.js`:
       - `FIX-11`: Destructure `saveProject` from `T` alongside `saveProjects`, and switch single-project mutations (`window.submitModalPayment`, `window.deletePaymentRecord`, `window.winAddPayment`, `window.quickSettleProject`, `window.winDeletePay`) from `await saveProjects()` to `await saveProject(p)`. Keep `executeDelete` using `StudioDB.deleteProject(id)` and `executeReset` using `StudioDB.clearAllProjects()`.
    4. `assets/js/tracker-io.js`:
       - `FIX-05`: Make `getInvoiceDatabaseBackup()` and `exportStudioBackup()` async. In `getInvoiceDatabaseBackup()`, when `window.StudioDB && window.StudioDB.listAllKeys && window.StudioDB.storeGet` exist, iterate `await window.StudioDB.listAllKeys()` (skipping transient `diagnostic:*` and `incoming_project`) and await `window.StudioDB.storeGet(k)` so cloud-only KV records are included, falling back to `localStorage` when `StudioDB` is unavailable. In `exportStudioBackup()`, fetch `projectsList` via `window.StudioDB && window.StudioDB.loadProjects ? await window.StudioDB.loadProjects() : state.projects` (updating `state.projects = projectsList` when returned) so cloud-only projects are included.
       - `FIX-11`: In both `exportStudioBackup()` and `exportProjectsCsv()`, append anchor cleanly or click and immediately call `URL.revokeObjectURL(url)` (`a.remove(); URL.revokeObjectURL(url);`) to prevent Blob memory leaks.
    5. `assets/js/tracker-app.js`:
       - `FIX-09`: In `bootTracker()`, call `T.migrateLegacyLocalProjects()` (if present) and read solely `'projects-data'` for optimistic initial render.
       - `FIX-11`:
         - In `dom.projectForm` submit handler, store reference to the edited/created project (`savedProject`) and call `await T.saveProject(savedProject)` instead of `await saveProjects()`.
         - Debounce `dom.searchInput` `'input'` listener by `150` ms (`searchDebounceTimer`), immediately updating `state.searchQuery` and `dom.searchClearBtn` visibility while debouncing `renderAll()`. Clear `searchDebounceTimer` on `dom.searchClearBtn` click before immediate `renderAll()`.
         - Update `studio:remote-project-change` listener to apply incremental `e.detail` updates (`DELETE` removes `id`, `INSERT`/`UPDATE` replaces or prepends `project`) directly in `state.projects` and calls `renderAll()`, falling back to `await loadProjects()` only if payload lacks `eventType`/`id`/`project`.
         - Throttle `window` `'focus'` sync with a 15-second cooldown (`FOCUS_SYNC_COOLDOWN_MS = 15000`) alongside `state.isSyncing` guard.
  </action>
  <verify>
    <automated>node --check assets/js/tracker-state.js assets/js/tracker-render.js assets/js/tracker-modals.js assets/js/tracker-io.js assets/js/tracker-app.js && node -e "const fs=require('fs'),vm=require('vm');const lsData={'projects-data':JSON.stringify([{id:'p1',title:'Alpha',status:'ongoing',payment:1000,expenses:0,expenseItems:[],paymentRecords:[],createdAt:1,updatedAt:1}])};const ls={getItem:k=>Object.prototype.hasOwnProperty.call(lsData,k)?lsData[k]:null,setItem:(k,v)=>{lsData[k]=String(v);},removeItem:k=>{delete lsData[k];},get length(){return Object.keys(lsData).length;},key:i=>Object.keys(lsData)[i]||null};const els={};const mkEl=sel=>{if(els[sel])return els[sel];const listeners={};const e={sel,value:'',textContent:'',innerHTML:'',style:{},dataset:{},files:[],classList:{_s:new Set(),add(c){this._s.add(c);},remove(c){this._s.delete(c);},toggle(c,f){if(f===undefined){if(this._s.has(c))this._s.delete(c);else this._s.add(c);}else if(f)this._s.add(c);else this._s.delete(c);},contains(c){return this._s.has(c);}},addEventListener(t,fn){(listeners[t]=listeners[t]||[]).push(fn);},_listeners:listeners,click(){(listeners.click||[]).forEach(fn=>fn({target:e,currentTarget:e,preventDefault:()=>{}}));},dispatchInput(v){e.value=v;(listeners.input||[]).forEach(fn=>fn({target:e}));},querySelector:s=>mkEl(sel+' '+s),querySelectorAll:()=>[],appendChild:()=>{},remove:()=>{},setAttribute:()=>{},getBoundingClientRect:()=>({left:0,top:0,width:10,height:10}),reset:()=>{},focus:()=>{}};els[sel]=e;return e;};['#tableBody','#projectsGrid','#statusPieSvg','#statusPieReadout','#searchInput','#searchClearBtn','#projectForm','#titleInput','#deliverablesInput','#paymentInput','#modalStartDate','#modalEndDate','#modalClearDatesBtn','#modalProfitPreview','#modalTotalExpensesLabel','#expenseItemsContainer','#dropletOverlay','#paymentLedgerModalOverlay','#dataModalOverlay','#paymentsModalOverlay','#paymentsListContainer','#invoiceModalOverlay','#shortcutsModalOverlay','#confirmModalOverlay','#confirmTitle','#confirmMessage','#confirmButtons','#fileInput','#toastContainer','#fabBtn','#headerPendingBadge','#filterStart','#filterEnd','#exportBtn','#exportCsvBtn'].forEach(mkEl);let revoked=0,saveProjectCalls=0,saveProjectsCalls=0,loadProjectsCalls=0;const winListeners={};const ctx={window:null,document:{querySelector:s=>mkEl(s),querySelectorAll:s=>s==='.status-opt'||s==='.data-table th.sortable'||s==='button[data-range-preset]'||s==='.view-panel'?[]:[],getElementById:id=>mkEl('#'+id),createElement:t=>mkEl('<'+t+'>'),addEventListener:()=>{},body:{classList:{add:()=>{},remove:()=>{},contains:()=>false},appendChild:()=>{}}},localStorage:ls,sessionStorage:{getItem:()=>null,setItem:()=>{}},Blob:function(p,o){this.parts=p;this.type=o&&o.type;},URL:{createObjectURL:()=>'blob://1',revokeObjectURL:()=>{revoked++;}},CustomEvent:function(t,o){this.type=t;this.detail=o&&o.detail;},matchMedia:()=>({matches:false,addEventListener:()=>{}}),requestAnimationFrame:fn=>fn(),console,Date,Math,JSON,Array,Object,String,Number,Boolean,Set,Map,Promise,setTimeout,clearTimeout,parseInt,parseFloat,isNaN,location:{href:''}};ctx.window=ctx;ctx.window.innerWidth=1280;ctx.window.innerHeight=800;ctx.window.addEventListener=(t,fn)=>{(winListeners[t]=winListeners[t]||[]).push(fn);};ctx.window.StudioDB={state:{status:'connected',isSyncing:false},loadProjects:async()=>{loadProjectsCalls++;return JSON.parse(lsData['projects-data']);},saveProject:async p=>{saveProjectCalls++;return true;},saveProjects:async()=>{saveProjectsCalls++;return true;},listAllKeys:async()=>['settings','invoice:DEC0101'],storeGet:async k=>k==='settings'?'{\"currency\":\"₹\"}':'{\"id\":\"DEC0101\"}'};['tracker-state.js','tracker-render.js','tracker-modals.js','tracker-io.js','tracker-app.js'].forEach(f=>vm.runInNewContext(fs.readFileSync('assets/js/'+f,'utf8'),ctx));(async()=>{await new Promise(r=>setTimeout(r,30));const T=ctx.window.TrackerApp;T.state.currentView='table';els['#projectsGrid'].innerHTML='SENTINEL_GRID';els['#statusPieSvg'].innerHTML='SENTINEL_PIE';T.renderAll();if(els['#projectsGrid'].innerHTML!=='SENTINEL_GRID'||els['#statusPieSvg'].innerHTML!=='SENTINEL_PIE')throw new Error('FIX-11 rendered inactive views');T.state.currentView='stats';T.renderAll();if(els['#statusPieReadout'].textContent.includes(' ? '))throw new Error('FIX-08 encoding artifact remains');const m1=T.buildProjectSeqMap(),m2=T.buildProjectSeqMap();if(m1!==m2)throw new Error('FIX-11 buildProjectSeqMap not memoized');await ctx.window.updateProjectStatus('p1','completed');if(saveProjectCalls!==1||saveProjectsCalls!==0)throw new Error('FIX-11 updateProjectStatus did not use single-row saveProject');const beforeLoadCalls=loadProjectsCalls;if(winListeners['studio:remote-project-change']){await winListeners['studio:remote-project-change'][0]({detail:{eventType:'INSERT',id:'p2',project:{id:'p2',title:'RemoteNew',status:'upcoming',payment:500,expenses:0,expenseItems:[],paymentRecords:[],createdAt:2,updatedAt:2}}});}if(loadProjectsCalls!==beforeLoadCalls||!T.state.projects.some(p=>p.id==='p2'))throw new Error('FIX-11 incremental realtime update failed');await T.io.exportStudioBackup();T.io.exportProjectsCsv();if(revoked<2)throw new Error('FIX-11 URL.revokeObjectURL missing');const backup=await T.io.getInvoiceDatabaseBackup();if(!backup['invoice:DEC0101'])throw new Error('FIX-05 cloud KV missing in tracker backup');if(lsData['shoots-data'])throw new Error('FIX-09 shoots-data written');console.log('TASK3_OK');})().catch(err=>{console.error(err);process.exit(1);});"</automated>
  </verify>
  <done>`assets/js/tracker-{state,render,modals,io,app}.js` use canonical `projects-data` storage, route JSON backup through `StudioDB`, replace `?` in `#statusPieReadout` with `•`, use single-row `saveProject()` on individual project mutations, apply incremental `studio:remote-project-change` payloads, render only active `currentView` with memoized `buildProjectSeqMap()`, debounce search input by 150ms, throttle focus syncs, and revoke Blob object URLs on JSON/CSV exports.</done>
</task>

</tasks>

<threat_model>
## Trust Boundaries

| Boundary | Description |
|----------|-------------|
| Browser client -> Supabase PostgREST / RPC (`anon` key) | Existing unauthenticated `anon` table/RPC access remains unchanged per scope until Phase 1 `AUTH-01`..`AUTH-04` and `SEC-05` restrict RLS and credentials |
| `localStorage` cache -> Cloud sync (`StudioDB`) | Offline mutations, delete tombstones, and JSON backup payloads cross from browser storage into PostgreSQL tables/RPCs |
| DOM template rendering / CSV export | Untrusted strings remain escaped with existing `escapeHTML`/`escapeHtml`; CSV injection hardening (`SEC-03`) and DOM XSS (`SEC-01`, `SEC-02`) are explicitly scoped to Phase 2 |

## STRIDE Threat Register

| Threat ID | Category | Component | Severity | Disposition | Mitigation Plan |
|-----------|----------|-----------|----------|-------------|-----------------|
| T-fix-01 | Tampering | `supabase-schema.sql` (`replace_all_projects`, `replace_invoice_kv`, `upsert_invoice_kv`, `delete_invoice_kv`) | high | mitigate | Wrap multi-step delete+upsert and dual-table `studio_kv`+`invoices` writes inside atomic PostgreSQL PL/pgSQL RPC transactions so partial failures roll back cleanly without leaving wiped or out-of-sync tables |
| T-fix-02 | Information Disclosure | `assets/js/db.js` (`DEFAULT_STUDIO_BACKUP`) | medium | mitigate | Remove hardcoded real client/project/invoice records (`DEFAULT_STUDIO_BACKUP`) from deployed client JS (`FIX-01`) |
| T-fix-03 | Tampering | `assets/js/db.js` (`loadProjects`, `deleteProject`) | medium | mitigate | Persist delete tombstones (`luminosity_deleted_projects`) and flush deletes prior to remote pull so deleted records cannot silently resurrect or trigger unintended `clearAllProjects()` |
| T-fix-04 | Tampering | `assets/js/invoices.js` (`generateInvoiceId`, `exportInvoiceAsPDF`) | medium | mitigate | Generate monthly sequence numbers atomically via `next_invoice_seq` RPC with collision verification against `invoice-history`, and suppress `invoice:draft` autosave during historical PDF exports |
| T-fix-05 | Denial of Service | `assets/js/db.js`, `assets/js/tracker-*.js` | low | accept | Consolidate triple-redundant `localStorage` keys to `projects-data` and revoke Blob URLs to prevent 5MB quota exhaustion and memory leaks; note `SEC-01`..`SEC-05` and `AUTH-01`..`AUTH-04` remain tracked in Phase 1/2 |
</threat_model>

<verification>
1. Run `node --check` on every modified JS file (`assets/js/db.js`, `assets/js/invoices.js`, `assets/js/tracker-state.js`, `assets/js/tracker-render.js`, `assets/js/tracker-modals.js`, `assets/js/tracker-io.js`, `assets/js/tracker-app.js`).
2. Run all three Task `<automated>` verification scripts from checkout root confirming zero syntax errors, zero ES module `import`/`export` statements, and passing behavioral assertions for `FIX-01` through `FIX-11`.
3. Verify `git diff --name-only` touches ONLY `supabase-schema.sql`, `assets/js/db.js`, `assets/js/invoices.js`, and `assets/js/tracker-{state,render,modals,io,app}.js` (leaving `assets/js/auth.js`, `vercel.json`, and hardcoded fallback credentials in `assets/js/db.js` intact).
</verification>

<success_criteria>
- All 11 requirements (`FIX-01` through `FIX-11`) are implemented completely across `supabase-schema.sql`, `assets/js/db.js`, `assets/js/invoices.js`, and `assets/js/tracker-{state,render,modals,io,app}.js`.
- All Task 1, Task 2, and Task 3 `<automated>` verification commands pass cleanly.
- No `SEC-01`..`SEC-05`, `AUTH-01`..`AUTH-04`, or `QOL-01`..`QOL-05` scope items are altered prematurely.
- Note for operator: Re-run `supabase-schema.sql` in the Supabase SQL Editor to activate the server-side RPCs (`assets/js/db.js` falls back gracefully until executed).
</success_criteria>

<output>
After execution, create `.planning/quick/261216-lwt-complete-fix-01-to-fix-11/261216-lwt-SUMMARY.md` documenting all changes, verification results, and the optional Supabase SQL Editor re-run note.
</output>
