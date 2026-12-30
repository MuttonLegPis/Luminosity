/**
 * Luminosity Invoice Studio — Mobile App Chrome Controller (<= 768px)
 * Manages the 4-tab bottom bar, top bar cloud status, and breakpoint sync.
 */
(function (window) {
  'use strict';

  const N = window.InvoiceStudio;
  if (!N || typeof window.matchMedia !== 'function') return;

  const OFFLINE_CLOUD_MSG = 'Offline — changes saved locally. Reconnect to sync with cloud.';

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

  function updateCloudAccessibility() {
    const btn = document.getElementById('mobileCloudBtn');
    const dot = document.getElementById('mobileCloudDot') || document.getElementById('invoiceCloudDot');
    if (!dot) return;

    const cls = dot.classList;
    let statusLabel = 'Offline';
    if (cls && cls.contains('connected')) {
      statusLabel = 'Connected';
    } else if (cls && (cls.contains('syncing') || cls.contains('connecting'))) {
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

    const cloudBtn = document.getElementById('mobileCloudBtn');
    if (cloudBtn && typeof cloudBtn.addEventListener === 'function') {
      cloudBtn.addEventListener('click', handleCloudTap);
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('studio:db-status', updateCloudAccessibility);
    }

    const mql = window.matchMedia('(max-width: 768px)');
    if (mql) {
      const onChange = () => {
        syncMobileTabs();
        updateCloudAccessibility();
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

  bindMobileChrome();
})(window);
