/**
 * Luminosity Invoice Studio — Mobile App Chrome Controller (<= 768px)
 * Manages the 4-tab bottom bar, top bar cloud status, and breakpoint sync.
 */
(function (window) {
  'use strict';

  const N = window.InvoiceStudio;
  if (!N || typeof window.matchMedia !== 'function') return;

  const OFFLINE_CLOUD_MSG = 'Offline — changes saved locally. Reconnect to sync with cloud.';
  let activeRowId = '';
  const fallbackSheetCallbacks = new WeakMap();

  function openSheet(sheetEl, options) {
    if (!sheetEl) return;
    const opts = options || {};
    if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.open === 'function') {
      window.LuminosityMobileSheet.open(sheetEl, opts);
      return;
    }
    if (typeof opts.onClose === 'function') {
      fallbackSheetCallbacks.set(sheetEl, opts.onClose);
    }
    sheetEl.hidden = false;
  }

  function closeSheet(sheetEl) {
    if (!sheetEl) return;
    if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.close === 'function') {
      window.LuminosityMobileSheet.close(sheetEl);
      return;
    }
    if (sheetEl.hidden) return;
    sheetEl.hidden = true;
    const cb = fallbackSheetCallbacks.get(sheetEl);
    if (cb) {
      fallbackSheetCallbacks.delete(sheetEl);
      cb();
    }
  }

  function confirmDelete(id) {
    const sheet = document.getElementById('mobileConfirmSheet');
    const msgEl = document.getElementById('mobileConfirmMsg');
    const keepBtn = document.getElementById('mobileConfirmKeepBtn');
    const deleteBtn = document.getElementById('mobileConfirmDeleteBtn');
    if (!sheet || !keepBtn || !deleteBtn) return Promise.resolve(false);

    if (msgEl) {
      msgEl.textContent = `Delete invoice #${id} from saved history?`;
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (result) => {
        if (settled) return;
        settled = true;
        keepBtn.removeEventListener('click', onKeep);
        deleteBtn.removeEventListener('click', onDelete);
        closeSheet(sheet);
        resolve(result);
      };
      const onKeep = () => finish(false);
      const onDelete = () => finish(true);

      keepBtn.addEventListener('click', onKeep);
      deleteBtn.addEventListener('click', onDelete);
      openSheet(sheet, { onClose: () => finish(false) });
    });
  }

  function findRowActionButton(attrName, id) {
    const tbody = document.getElementById('dbTableBody');
    if (!tbody || typeof tbody.querySelectorAll !== 'function') return null;
    const buttons = tbody.querySelectorAll(`[data-${attrName}]`);
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      if (btn && btn.dataset && btn.dataset[attrName] === id) return btn;
    }
    return null;
  }

  function deriveMobileTab() {
    const active = N.activeTab || 'invoice';
    if (active === 'database') return 'saved';
    if (active === 'settings') return 'defaults';
    const mode = (document.body && typeof document.body.getAttribute === 'function')
      ? document.body.getAttribute('data-mobile-mode')
      : 'controls';
    return mode === 'preview' ? 'preview' : 'edit';
  }

  function syncMobileTabs() {
    const current = deriveMobileTab();
    if (document.body && typeof document.body.setAttribute === 'function') {
      document.body.setAttribute('data-mobile-tab', current);
    }

    const tabBar = document.getElementById('mobileTabBar');
    if (tabBar && typeof tabBar.querySelectorAll === 'function') {
      tabBar.querySelectorAll('[data-mobile-tab]').forEach((btn) => {
        const isActive = Boolean(btn.dataset && btn.dataset.mobileTab === current);
        if (btn.classList) btn.classList.toggle('active', isActive);
        if (typeof btn.setAttribute === 'function') {
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        }
      });
    }

    const actionBar = document.getElementById('mobileActionBar');
    const showEdit = current === 'edit';
    const showPreview = current === 'preview';
    if (actionBar) {
      actionBar.hidden = !(showEdit || showPreview);
    }

    const saveBtn = document.getElementById('mobileSaveBtn');
    const previewBtn = document.getElementById('mobilePreviewBtn');
    const newBtn = document.getElementById('mobileNewBtn');
    const printBtn = document.getElementById('mobilePrintBtn');
    const exportBtn = document.getElementById('mobileExportBtn');
    if (saveBtn) saveBtn.hidden = !showEdit;
    if (previewBtn) previewBtn.hidden = !showEdit;
    if (newBtn) newBtn.hidden = !showPreview;
    if (printBtn) printBtn.hidden = !showPreview;
    if (exportBtn) exportBtn.hidden = !showPreview;
  }

  function showMobileTab(tab, shouldPlayNav) {
    if (typeof N.isMobile !== 'function' || !N.isMobile()) return;
    const play = Boolean(shouldPlayNav);

    if (tab === 'edit') {
      if (typeof N.switchTab === 'function') N.switchTab('invoice', false);
      if (typeof N.setMobileMode === 'function') N.setMobileMode('controls', play);
    } else if (tab === 'preview') {
      if (typeof N.switchTab === 'function') N.switchTab('invoice', false);
      if (typeof N.setMobileMode === 'function') N.setMobileMode('preview', play);
    } else if (tab === 'saved') {
      if (typeof N.switchTab === 'function') N.switchTab('database', false);
      if (typeof N.setMobileMode === 'function') {
        N.setMobileMode('preview', play, { allowDatabaseStage: true });
      }
    } else if (tab === 'defaults') {
      if (typeof N.switchTab === 'function') N.switchTab('settings', false);
      if (typeof N.setMobileMode === 'function') N.setMobileMode('controls', play);
    }
  }

  function updateCloudAccessibility(e) {
    const btn = document.getElementById('mobileCloudBtn');
    const dot = document.getElementById('mobileCloudDot') || document.getElementById('invoiceCloudDot');
    if (!dot) return;

    const eventStatus = e && e.detail && typeof e.detail.status === 'string' ? e.detail.status : '';
    const cls = dot.classList;
    let statusLabel = 'Offline';
    if (eventStatus === 'connected' || (!eventStatus && cls && cls.contains('connected'))) {
      statusLabel = 'Connected';
    } else if (
      eventStatus === 'syncing' || eventStatus === 'connecting' ||
      (!eventStatus && cls && (cls.contains('syncing') || cls.contains('connecting')))
    ) {
      statusLabel = 'Syncing';
    }

    const fullLabel = `Cloud sync status: ${statusLabel}`;
    if (typeof dot.setAttribute === 'function') {
      dot.setAttribute('aria-label', fullLabel);
    }
    if (btn && typeof btn.setAttribute === 'function') {
      btn.setAttribute('aria-label', fullLabel);
    }
  }

  function handleCloudTap() {
    if (typeof N.isMobile !== 'function' || !N.isMobile()) return;
    const dot = document.getElementById('mobileCloudDot') || document.getElementById('invoiceCloudDot');
    const cls = dot && dot.classList;
    const isOffline = !cls ||
      cls.contains('offline') ||
      cls.contains('error') ||
      cls.contains('unconfigured');

    if (typeof N.showInvoiceNotice === 'function') {
      if (isOffline) {
        N.showInvoiceNotice(OFFLINE_CLOUD_MSG, 'error');
      } else {
        const persistNote = document.getElementById('persistNote');
        const textEl = persistNote && typeof persistNote.querySelector === 'function'
          ? persistNote.querySelector('.cloud-status-text')
          : null;
        const msg = (textEl && textEl.textContent)
          ? String(textEl.textContent).trim()
          : 'Cloud sync connected';
        N.showInvoiceNotice(msg, 'info');
      }
    }
  }

  function bindProxyButton(mobileId, desktopId) {
    const mobileBtn = document.getElementById(mobileId);
    if (!mobileBtn || typeof mobileBtn.addEventListener !== 'function') return;
    mobileBtn.addEventListener('click', () => {
      const target = document.getElementById(desktopId);
      if (target && typeof target.click === 'function') target.click();
    });
  }

  function observeButtonMirror(desktopId, mobileId, defaultMobileLabel, options) {
    if (typeof window.MutationObserver !== 'function') return;
    const desktopBtn = document.getElementById(desktopId);
    const mobileBtn = document.getElementById(mobileId);
    if (!desktopBtn || !mobileBtn) return;

    const opts = options || {};
    const originalDesktopLabel = String(desktopBtn.textContent || '').trim();
    const syncLabel = () => {
      const next = String(desktopBtn.textContent || '').trim();
      if (!next || next === originalDesktopLabel) {
        mobileBtn.textContent = defaultMobileLabel;
        if (opts.disableWhile) mobileBtn.disabled = false;
      } else {
        mobileBtn.textContent = next;
        if (opts.disableWhile) {
          mobileBtn.disabled = next === opts.disableWhile;
        }
      }
    };

    const observer = new window.MutationObserver(syncLabel);
    observer.observe(desktopBtn, { childList: true, characterData: true, subtree: true });
  }

  function bindMobileChrome() {
    const tabBar = document.getElementById('mobileTabBar');
    if (tabBar && typeof tabBar.addEventListener === 'function') {
      tabBar.addEventListener('click', (e) => {
        const target = e && e.target;
        const btn = target && typeof target.closest === 'function'
          ? target.closest('[data-mobile-tab]')
          : (target && target.dataset && target.dataset.mobileTab ? target : null);
        if (!btn || !btn.dataset || !btn.dataset.mobileTab) return;
        showMobileTab(btn.dataset.mobileTab, true);
      });
    }

    bindProxyButton('mobileSaveBtn', 'btnSaveInvoice');
    bindProxyButton('mobileNewBtn', 'btnNewInvoiceTop');
    bindProxyButton('mobilePrintBtn', 'btnPrint');
    bindProxyButton('mobileExportBtn', 'btnExportPdf');
    bindProxyButton('mobileLogoutBtn', 'logoutBtn');

    const previewBtn = document.getElementById('mobilePreviewBtn');
    if (previewBtn && typeof previewBtn.addEventListener === 'function') {
      previewBtn.addEventListener('click', () => showMobileTab('preview', true));
    }

    observeButtonMirror('btnSaveInvoice', 'mobileSaveBtn', 'Save Invoice');
    observeButtonMirror('btnExportPdf', 'mobileExportBtn', 'Export PDF', { disableWhile: 'Generating...' });

    if (typeof window.MutationObserver === 'function') {
      const csvBtn = document.getElementById('btnExportCsv');
      if (csvBtn) {
        const origCsvLabel = String(csvBtn.textContent || '').trim();
        const csvObserver = new window.MutationObserver(() => {
          if (typeof N.isMobile !== 'function' || !N.isMobile()) return;
          const next = String(csvBtn.textContent || '').trim();
          if (next && next !== origCsvLabel && typeof N.showInvoiceNotice === 'function') {
            N.showInvoiceNotice(next, next === 'No invoices' ? 'warning' : 'info');
          }
        });
        csvObserver.observe(csvBtn, { childList: true, characterData: true, subtree: true });
      }
    }

    const savedMoreBtn = document.getElementById('mobileSavedMoreBtn');
    const savedSheet = document.getElementById('mobileSavedSheet');
    if (savedMoreBtn && savedSheet && typeof savedMoreBtn.addEventListener === 'function') {
      savedMoreBtn.addEventListener('click', () => openSheet(savedSheet, { opener: savedMoreBtn }));
    }

    const bindSheetAction = (btnId, sheetEl, targetId) => {
      const btn = document.getElementById(btnId);
      if (!btn || typeof btn.addEventListener !== 'function') return;
      btn.addEventListener('click', () => {
        closeSheet(sheetEl);
        const target = document.getElementById(targetId);
        if (target && typeof target.click === 'function') target.click();
      });
    };
    bindSheetAction('mobileSavedCsvBtn', savedSheet, 'btnExportCsv');
    bindSheetAction('mobileSavedBackupBtn', savedSheet, 'btnExportBackup');
    bindSheetAction('mobileSavedRestoreBtn', savedSheet, 'backupFileInput');

    const tbody = document.getElementById('dbTableBody');
    const rowSheet = document.getElementById('mobileRowSheet');
    if (tbody && rowSheet && typeof tbody.addEventListener === 'function') {
      tbody.addEventListener('click', (e) => {
        const target = e && e.target;
        const moreBtn = target && typeof target.closest === 'function'
          ? target.closest('[data-more]')
          : (target && target.dataset && target.dataset.more !== undefined ? target : null);
        if (!moreBtn || !moreBtn.dataset) return;
        activeRowId = String(moreBtn.dataset.more || '');
        const titleEl = document.getElementById('mobileRowSheetTitle');
        if (titleEl) {
          titleEl.textContent = activeRowId ? `Invoice #${activeRowId}` : 'Invoice Actions';
        }
        openSheet(rowSheet, { opener: moreBtn });
      });
    }

    const rowDupBtn = document.getElementById('mobileRowDupBtn');
    if (rowDupBtn && typeof rowDupBtn.addEventListener === 'function') {
      rowDupBtn.addEventListener('click', () => {
        const id = activeRowId;
        closeSheet(rowSheet);
        const btn = findRowActionButton('dup', id);
        if (btn && typeof btn.click === 'function') btn.click();
      });
    }

    const rowExportBtn = document.getElementById('mobileRowExportBtn');
    if (rowExportBtn && typeof rowExportBtn.addEventListener === 'function') {
      rowExportBtn.addEventListener('click', () => {
        const id = activeRowId;
        closeSheet(rowSheet);
        if (typeof N.showInvoiceNotice === 'function') {
          N.showInvoiceNotice('Generating PDF...', 'info');
        }
        const btn = findRowActionButton('export', id);
        if (btn && typeof btn.click === 'function') btn.click();
      });
    }

    const cloudBtn = document.getElementById('mobileCloudBtn');
    if (cloudBtn && typeof cloudBtn.addEventListener === 'function') {
      cloudBtn.addEventListener('click', handleCloudTap);
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('studio:db-status', updateCloudAccessibility);
    }

    if (typeof window.MutationObserver === 'function') {
      const mobileCloudDot = document.getElementById('mobileCloudDot');
      if (mobileCloudDot) {
        try {
          const cloudObs = new window.MutationObserver(() => updateCloudAccessibility());
          cloudObs.observe(mobileCloudDot, { attributes: true, attributeFilter: ['class'] });
        } catch (_) {}
      }
    }

    const mql = window.matchMedia('(max-width: 768px)');
    if (mql) {
      const onChange = (ev) => {
        const matches = ev ? Boolean(ev.matches) : Boolean(mql.matches);
        if (!matches) {
          if (window.LuminosityMobileSheet && typeof window.LuminosityMobileSheet.closeAll === 'function') {
            window.LuminosityMobileSheet.closeAll();
          } else {
            ['mobileSavedSheet', 'mobileRowSheet', 'mobileConfirmSheet'].forEach((id) => {
              closeSheet(document.getElementById(id));
            });
          }
        }
        syncMobileTabs();
        updateCloudAccessibility();
        const dbStage = document.getElementById('stageDatabaseView');
        const isDbShown = N.activeTab === 'database' ||
          (dbStage && dbStage.style && dbStage.style.display === 'block');
        if (isDbShown && typeof N.renderDatabaseView === 'function') {
          N.renderDatabaseView();
        }
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
      } else if (typeof mql.addListener === 'function') {
        mql.addListener(onChange);
      }
    }

    syncMobileTabs();
    updateCloudAccessibility();
  }

  N.showMobileTab = showMobileTab;
  N.syncMobileTabs = syncMobileTabs;
  N.confirmDelete = confirmDelete;
  N.updateCloudAccessibility = updateCloudAccessibility;

  bindMobileChrome();
})(window);
