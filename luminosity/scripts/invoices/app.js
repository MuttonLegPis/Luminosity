(function () {
      "use strict";

      const N = window.InvoiceStudio;

      /* ---------------------------------------------------------------
         INIT
      --------------------------------------------------------------- */
      async function runPersistenceDiagnostic() {
        let workingNow = false;
        const writeTestKey = N.getScopedStorageKey(N.STORAGE_PREFIX + 'diagnostic:write-test');
        const lastLoadKey = N.getScopedStorageKey(N.STORAGE_PREFIX + 'diagnostic:last-load');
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

      N.isHydrated = false;
      function setFormHydrating(hydrating) {
        const isHydrating = Boolean(hydrating);
        document.querySelectorAll(
          '#panel-invoice input, #panel-invoice textarea, #panel-invoice select, #panel-invoice button, ' +
          '#panel-settings input, #panel-settings textarea, #panel-settings button, ' +
          '#btnNewInvoiceTop, #btnPrint, #btnExportPdf, #mobileActionBar button'
        ).forEach(el => {
          el.disabled = isHydrating;
        });
        const bar = typeof document.getElementById === 'function'
          ? document.getElementById('invoiceProgressBar')
          : null;
        if (bar) {
          if (bar.classList && typeof bar.classList.toggle === 'function') {
            bar.classList.toggle('is-active', isHydrating);
          }
          if (typeof bar.setAttribute === 'function') {
            bar.setAttribute('aria-hidden', isHydrating ? 'false' : 'true');
          }
        }
        const target = (typeof document.getElementById === 'function' && document.getElementById('stageInvoiceView')) || document.body;
        if (target) {
          if (isHydrating && typeof target.setAttribute === 'function') {
            target.setAttribute('aria-busy', 'true');
          } else if (!isHydrating && typeof target.removeAttribute === 'function') {
            target.removeAttribute('aria-busy');
          }
        }
      }

      function clearIncomingProjectStaging(incomingLsKey) {
        try {
          const lsKey = incomingLsKey || N.getScopedStorageKey('invoiceApp:incoming_project');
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
        const payload = JSON.stringify(N.invoice);
        let committedToCloud = false;
        try {
          committedToCloud = (await N.storeSet('invoice:draft', payload)) === true;
        } catch (e) {
          committedToCloud = false;
        }
        const writtenLocally = committedToCloud || N.ensureLocalStoreValue('invoice:draft', payload);
        if (writtenLocally) {
          clearIncomingProjectStaging(incomingLsKey);
        }
        return { committedToCloud, writtenLocally };
      }

      async function flushPendingDraftSave() {
        const hadPendingTimer = N.draftSaveTimer !== null;
        if (hadPendingTimer) {
          clearTimeout(N.draftSaveTimer);
          N.draftSaveTimer = null;
        }
        if (!hadPendingTimer && (!N.isHydrated || !N.invoice.id || N.suppressDraftAutosave)) {
          return false;
        }
        if (!N.invoice.id || N.suppressDraftAutosave) {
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
        N.setMobileMode('controls');
        N.bindInvoiceFields();
        N.bindSettingsFields();
        N.bindToolbar();
        N.bindTabs();
        N.bindDatabaseControls();
        if (window.LuminosityAudio && typeof window.LuminosityAudio.bindToggleButton === 'function') {
          window.LuminosityAudio.bindToggleButton('[data-sound-toggle], #soundToggleBtn');
        }
        setFormHydrating(true);

        let authFailed = false;
        let incomingProject = null;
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
              N.updatePersistNoteStatus('error', 'Storage blocked by browser.');
            } else if (window.StudioDB) {
              window.StudioDB.updateDOMStatusIndicators();
            } else {
              N.updatePersistNoteStatus('connected', 'Local Database Online');
            }
          }

          window.addEventListener('studio:db-status', () => {
            if (window.StudioDB) window.StudioDB.updateDOMStatusIndicators();
          });
          window.addEventListener('studio:remote-kv-change', async () => {
            const s = await N.storeGet('settings');
            if (s) {
              N.mergeSettingsFromJson(s);
              N.populateSettingsForm();
            }
            await N.updateSidebarSummary();
            const dbPanel = document.getElementById('panel-database');
            const dbStage = document.getElementById('stageDatabaseView');
            const isDbActive = (dbPanel && dbPanel.classList.contains('active')) ||
              (dbStage && dbStage.style.display === 'block');
            if (isDbActive) {
              await N.renderDatabaseView();
            }
          });

          window.addEventListener('studio:remote-client-change', async (e) => {
            const detail = e && e.detail;
            await N.loadSavedClients();
            const deletedMatch = Boolean(detail && detail.eventType === 'DELETE' && detail.id && N.invoice.clientId === detail.id);
            const missingAfterReload = Boolean(N.invoice.clientId && !N.savedClients.some(c => c && c.id === N.invoice.clientId));
            if (deletedMatch || missingAfterReload) {
              N.invoice.clientId = '';
              N.renderPreview();
            }
            N.populateClientSelect(N.savedClients, N.invoice.clientId);
          });

          const savedSettings = await N.storeGet('settings');
          if (savedSettings) {
            N.mergeSettingsFromJson(savedSettings);
          }
          N.populateSettingsForm();

          // Check for incoming project from Project Tracker (keep staged until invoice:draft commits)
          const sanitizeHandoffText = (val) => {
            if (val === null || val === undefined) return '';
            const trimmed = String(val).trim();
            const lower = trimmed.toLowerCase();
            if (!trimmed || lower === 'null' || lower === 'undefined' || lower === 'nan') return '';
            return trimmed;
          };
          const sanitizeHandoffDate = (val) => {
            const clean = sanitizeHandoffText(val);
            const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
            if (!match) return '';
            const year = Number(match[1]);
            const month = Number(match[2]);
            const day = Number(match[3]);
            const dt = new Date(Date.UTC(year, month - 1, day));
            if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) {
              return '';
            }
            return clean;
          };

          let incomingLsKey = null;
          let corruptStaging = false;
          let incomingFee = 0;
          try {
            incomingLsKey = N.getScopedStorageKey('invoiceApp:incoming_project');
            const lsRaw = (incomingLsKey && typeof localStorage !== 'undefined' && localStorage)
              ? localStorage.getItem(incomingLsKey)
              : null;
            const ssRaw = (typeof sessionStorage !== 'undefined' && sessionStorage)
              ? sessionStorage.getItem('invoiceApp:incoming_project')
              : null;
            // INV-05: a staged copy counts only when it parses to an object with
            // a non-empty, non-garbage string title; anything else is corrupt.
            const readStaged = raw => {
              if (raw === null) return { corrupt: false, payload: null };
              try {
                const parsed = JSON.parse(raw);
                const ok = parsed !== null && typeof parsed === 'object' &&
                  !Array.isArray(parsed) && typeof parsed.title === 'string' &&
                  sanitizeHandoffText(parsed.title) !== '';
                return ok ? { corrupt: false, payload: parsed } : { corrupt: true, payload: null };
              } catch (e) {
                return { corrupt: true, payload: null };
              }
            };
            const lsRead = readStaged(lsRaw);
            const ssRead = readStaged(ssRaw);
            corruptStaging = lsRead.corrupt || ssRead.corrupt;
            if (lsRead.payload && ssRead.payload) {
              const lsTs = Number(lsRead.payload.stagedAt) || 0;
              const ssTs = Number(ssRead.payload.stagedAt) || 0;
              incomingProject = ssTs > lsTs ? ssRead.payload : lsRead.payload;
            } else {
              incomingProject = lsRead.payload || ssRead.payload || null;
            }
          } catch(e) {}
          if (!incomingProject && corruptStaging) {
            // INV-05: report every unreadable handoff and clear the corrupt copies;
            // invoice:draft and history are never touched here.
            clearIncomingProjectStaging(incomingLsKey);
            const corruptMsg = (typeof N.isMobile === 'function' && N.isMobile())
              ? 'Could not load project handoff data. Start a new invoice or retry from Tracker.'
              : 'The project sent from the Tracker could not be read, so nothing was imported. Send it again from the Tracker.';
            N.showInvoiceNotice(corruptMsg, 'error', true);
          }

          if (incomingProject && typeof incomingProject === 'object') {
            const cleanClientId = sanitizeHandoffText(incomingProject.clientId);
            const cleanTitle = sanitizeHandoffText(incomingProject.title);
            const cleanClientName = sanitizeHandoffText(incomingProject.clientName);
            const cleanCompany = sanitizeHandoffText(incomingProject.company);
            const cleanPhone = sanitizeHandoffText(incomingProject.phone);
            const cleanEmail = sanitizeHandoffText(incomingProject.email);
            const cleanDeliverables = sanitizeHandoffText(incomingProject.deliverables);
            const cleanProjectScope = sanitizeHandoffText(incomingProject.projectScope);

            N.invoice.date = sanitizeHandoffDate(incomingProject.date) || N.todayISO();
            N.invoice.id = await N.generateInvoiceId(N.invoice.date);
            N.invoice.clientId = cleanClientId;
            N.invoice.billName = cleanClientName || cleanTitle;
            N.invoice.billCompany = cleanCompany;
            N.invoice.billPhone = cleanPhone;
            N.invoice.billEmail = cleanEmail;
            N.invoice.project = cleanProjectScope || cleanDeliverables || cleanTitle;
            const rawFee = Number(incomingProject.payment);
            incomingFee = Number.isFinite(rawFee) && rawFee > 0 ? rawFee : 0;
            const titlePart = cleanTitle;
            const deliverablesPart = cleanDeliverables;
            const itemDesc = (titlePart && deliverablesPart)
              ? `${titlePart} — ${deliverablesPart}`
              : (titlePart || deliverablesPart || 'Studio & Production Services');
            N.invoice.items = [{
              key: Math.random().toString(36).slice(2, 9),
              description: itemDesc,
              qty: 1,
              price: incomingFee
            }];
            const rawPaid = Number(incomingProject.paid);
            N.invoice.advance = Number.isFinite(rawPaid) && rawPaid > 0 ? rawPaid : 0;
            N.invoice.discount = 0;
          } else {
            incomingProject = null;
            const draft = await N.storeGet('invoice:draft');
            let loadedDraft = false;
            if (draft) {
              try {
                const parsedDraft = JSON.parse(draft);
                if (parsedDraft && typeof parsedDraft === 'object') {
                  N.invoice = Object.assign(N.invoice, parsedDraft);
                  if (!Array.isArray(N.invoice.items) || !N.invoice.items.length) N.invoice.items = [N.newItem()];
                  if (!N.invoice.date) N.invoice.date = N.todayISO();
                  if (!String(N.invoice.id || '').trim()) N.invoice.id = await N.generateInvoiceId(N.invoice.date);
                  loadedDraft = true;
                }
              } catch (e) { }
            }
            if (!loadedDraft) {
              N.invoice.items = [N.newItem()];
              N.invoice.date = N.todayISO();
              N.invoice.id = await N.generateInvoiceId(N.invoice.date);
            }
          }

          await N.loadSavedClients();
          if (incomingProject) {
            let matchedClient = N.invoice.clientId
              ? N.savedClients.find(c => c && c.id === N.invoice.clientId)
              : null;
            if (!matchedClient && !N.invoice.clientId) {
              const candidateName = (sanitizeHandoffText(incomingProject.clientName) || sanitizeHandoffText(incomingProject.title)).toLowerCase();
              if (candidateName) {
                matchedClient = N.savedClients.find(c => c && sanitizeHandoffText(c.name).toLowerCase() === candidateName) || null;
              }
            }
            if (matchedClient) {
              if (!N.invoice.clientId && matchedClient.id) N.invoice.clientId = matchedClient.id;
              if (!sanitizeHandoffText(N.invoice.billName) && matchedClient.name) {
                N.invoice.billName = sanitizeHandoffText(matchedClient.name);
              }
              if (!sanitizeHandoffText(N.invoice.billCompany) && matchedClient.company) N.invoice.billCompany = sanitizeHandoffText(matchedClient.company);
              if (!sanitizeHandoffText(N.invoice.billPhone) && matchedClient.phone) N.invoice.billPhone = sanitizeHandoffText(matchedClient.phone);
              if (!sanitizeHandoffText(N.invoice.billEmail) && matchedClient.email) N.invoice.billEmail = sanitizeHandoffText(matchedClient.email);
            }
          }

          let incompleteWarning = '';
          if (incomingProject) {
            const missingDetails = [];
            if (!sanitizeHandoffText(N.invoice.billName)) missingDetails.push('client name');
            if (!(incomingFee > 0)) missingDetails.push('project fee');
            if (!sanitizeHandoffText(incomingProject.deliverables)) missingDetails.push('deliverables');
            if (missingDetails.length) {
              incompleteWarning = 'Project imported with missing details (' + missingDetails.join(', ') + '). Review before exporting.';
            }
          }

          let stagedDraftCommitted = false;
          let stagedDraftWrittenLocally = false;
          if (incomingProject) {
            const draftResult = await persistInvoiceDraft(incomingLsKey);
            stagedDraftCommitted = draftResult.committedToCloud;
            stagedDraftWrittenLocally = draftResult.writtenLocally;
            if (!stagedDraftCommitted) {
              const baseStagedNotice = stagedDraftWrittenLocally
                ? 'Cloud sync offline — staged invoice draft saved on this device.'
                : 'Could not save staged invoice draft to cloud. Your draft remains saved on this device.';
              const stagedNotice = incompleteWarning
                ? `${baseStagedNotice} ${incompleteWarning}`
                : baseStagedNotice;
              N.updatePersistNoteStatus(stagedDraftWrittenLocally ? 'offline' : 'error', baseStagedNotice);
              N.setSettingsStatus(baseStagedNotice);
              N.showInvoiceNotice(stagedNotice, stagedDraftWrittenLocally ? 'warning' : 'error');
            } else if (incompleteWarning) {
              N.showInvoiceNotice(incompleteWarning, 'warning');
            }
          }

          N.populateClientSelect(N.savedClients, N.invoice.clientId);
          N.applyInvoiceToForm();
          document.getElementById('invoiceDate').value = N.invoice.date;
          document.getElementById('invoiceIdInput').value = N.invoice.id;

          N.renderItemRows();
          N.renderPreview({ skipDraftSave: Boolean(incomingProject && (stagedDraftCommitted || stagedDraftWrittenLocally)) });
          N.updateSidebarSummary();
        } finally {
          if (authFailed) {
            const bar = document.getElementById('invoiceProgressBar');
            if (bar && bar.classList) bar.classList.remove('is-active');
            if (bar && typeof bar.setAttribute === 'function') bar.setAttribute('aria-hidden', 'true');
            const stage = document.getElementById('stageInvoiceView');
            if (stage && typeof stage.removeAttribute === 'function') stage.removeAttribute('aria-busy');
            if (document.body && typeof document.body.removeAttribute === 'function') document.body.removeAttribute('aria-busy');
          } else {
            N.isHydrated = true;
            setFormHydrating(false);
            if (incomingProject && typeof N.showMobileTab === 'function') {
              N.showMobileTab('preview');
            }
          }
        }
      }

      /* Namespace exports for the other invoice files, assigned before
         init() runs below. */
      N.clearIncomingProjectStaging = clearIncomingProjectStaging;
      N.persistInvoiceDraft = persistInvoiceDraft;
      init();

    })();