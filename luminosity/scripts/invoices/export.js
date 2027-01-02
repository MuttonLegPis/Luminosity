(function () {
      "use strict";

      /* ---------------------------------------------------------------
         INVOICE EXPORT
         PDF export, new invoice, mobile scale and mode, toolbar and
         tabs, extracted from invoices/app.js (DEBT-06). Extends
         window.InvoiceStudio created by state.js.
      --------------------------------------------------------------- */
      const N = window.InvoiceStudio;

      /* ---------------------------------------------------------------
         PDF EXPORT (auto-downloads, no print dialog)
      --------------------------------------------------------------- */
      let isExportingPdf = false;
      async function exportInvoiceAsPDF(targetInvoice, btnEl) {
        if (isExportingPdf) return;
        isExportingPdf = true;
        const previousText = btnEl ? btnEl.textContent : '';
        const progressBar = document.getElementById('invoiceProgressBar');
        if (btnEl) {
          btnEl.textContent = 'Generating...';
          btnEl.style.pointerEvents = 'none';
          if (btnEl.classList) btnEl.classList.add('is-loading');
          if (typeof btnEl.setAttribute === 'function') btnEl.setAttribute('aria-busy', 'true');
        }
        if (progressBar) {
          if (progressBar.classList) progressBar.classList.add('is-active');
          if (typeof progressBar.setAttribute === 'function') progressBar.setAttribute('aria-hidden', 'false');
        }
        if (document.body && typeof document.body.setAttribute === 'function') {
          document.body.setAttribute('aria-busy', 'true');
        }
        const previous = N.invoice;
        const isSame = targetInvoice === N.invoice;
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
            N.suppressDraftAutosave = true;
            clearTimeout(N.draftSaveTimer);
            N.invoice = targetInvoice;
            N.renderPreview({ skipDraftSave: true });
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

          const safeName = (N.invoice.billName || 'invoice').replace(/[^\w\- ]+/g, '').trim() || 'invoice';
          const filename = `${N.invoice.id || 'INVOICE'} - ${safeName}.pdf`;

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
                           element.classList?.contains('loading-progress-bar') ||
                           element.classList?.contains('sidebar');
                  }
                },
                jsPDF: { unit: 'pt', format: 'a4', orientation: 'portrait' }
              }).from(el).save();
              if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
                window.LuminosityAudio.play('export');
              }
            } else {
              N.printInvoiceCleanly();
              if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
                window.LuminosityAudio.play('export');
              }
            }
          } catch (err) {
            console.warn('html2pdf generation error, falling back to clean print:', err);
            const fallbackMsg = 'PDF export failed in this browser. Opening the print dialog instead.';
            N.setSettingsStatus(fallbackMsg);
            N.updatePersistNoteStatus('error', fallbackMsg);
            N.showInvoiceNotice(fallbackMsg, 'error');
            N.printInvoiceCleanly();
            if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
              window.LuminosityAudio.play('export');
            }
          }
        } finally {
          if (trackerStrip) trackerStrip.style.display = prevTrackerDisplay;
          if (slideCurtain) slideCurtain.style.display = prevCurtainDisplay;

          if (!isSame) {
            N.invoice = previous;
            N.renderPreview({ skipDraftSave: true });
            N.suppressDraftAutosave = false;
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
            if (btnEl.classList) btnEl.classList.remove('is-loading');
            if (typeof btnEl.removeAttribute === 'function') btnEl.removeAttribute('aria-busy');
          }
          if (progressBar) {
            if (progressBar.classList) progressBar.classList.remove('is-active');
            if (typeof progressBar.setAttribute === 'function') progressBar.setAttribute('aria-hidden', 'true');
          }
          if (document.body && typeof document.body.removeAttribute === 'function') {
            document.body.removeAttribute('aria-busy');
          }
          isExportingPdf = false;
        }
      }

      async function exportInvoiceByIdAsPDF(id, btnEl) {
        const raw = await N.storeGet('invoice:' + id);
        if (!raw) return;
        let target;
        try { target = JSON.parse(raw); } catch (e) { return; }
        await exportInvoiceAsPDF(target, btnEl);
      }

      /* ---------------------------------------------------------------
         NEW INVOICE / EXPORT / PRINT
      --------------------------------------------------------------- */
      async function startNewInvoice() {
        if (!N.isHydrated) return;
        N.invoice = {
          id: '',
          date: N.todayISO(),
          clientId: '',
          billName: '',
          billCompany: '',
          billPhone: '',
          billEmail: '',
          project: '',
          items: [N.newItem()],
          discount: 0,
          advance: 0
        };
        N.invoice.id = await N.generateInvoiceId(N.invoice.date);
        await N.storeDelete('invoice:draft');
        N.clearIncomingProjectStaging();
        N.applyInvoiceToForm();
        N.renderItemRows();
        N.renderPreview();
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
        if (typeof N.syncMobileTabs === 'function') N.syncMobileTabs();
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
        async function saveBeforeOutput() {
          const idBefore = N.invoice.id;
          let status = 'failed';
          try {
            status = await N.saveCurrentInvoiceToHistory({ reuseUnchanged: true });
          } catch (err) {
            status = 'failed';
          }
          const idSuffix = N.invoice.id !== idBefore ? ' as #' + N.invoice.id : '';
          if (status === 'saved') {
            if (N.invoice.id !== idBefore) N.showInvoiceNotice('Saved as #' + N.invoice.id);
          } else if (status === 'savedLocally') {
            N.showInvoiceNotice('Cloud sync offline — invoice saved on this device only' + idSuffix + '.', 'warning');
          } else {
            N.showInvoiceNotice('Invoice could not be saved. Your draft is still on this device only if local storage is available — retry before closing.', 'error');
          }
        }
        document.getElementById('btnPrint')?.addEventListener('click', async () => {
          if (!N.isHydrated || isExportingPdf) return;
          // D-11: an unchanged reprint keeps its id; a changed one is saved
          // under a new id and the notice says so (excluded from print).
          await saveBeforeOutput();
          N.printInvoiceCleanly();
        });
        document.getElementById('btnExportPdf')?.addEventListener('click', async (e) => {
          if (!N.isHydrated || isExportingPdf) return;
          await saveBeforeOutput();
          await exportInvoiceAsPDF(N.invoice, e.target);
        });
      }

      /* ---------------------------------------------------------------
         TABS
      --------------------------------------------------------------- */
      function switchTab(name, shouldPlayNav) {
        N.activeTab = name;
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
        document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + name));
        const showDb = name === 'database';
        const invView = document.getElementById('stageInvoiceView');
        if (invView) invView.style.display = showDb ? 'none' : '';
        const dbView = document.getElementById('stageDatabaseView');
        if (dbView) dbView.style.display = showDb ? 'block' : 'none';
        if (showDb) {
          N.renderDatabaseView();
        } else {
          updateMobileSheetScale();
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(updateMobileSheetScale);
          }
        }
        if (shouldPlayNav && window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
          window.LuminosityAudio.play('nav');
        }
        if (typeof N.syncMobileTabs === 'function') N.syncMobileTabs();
      }
      function bindTabs() {
        document.querySelectorAll('.tab-btn').forEach(btn => {
          btn.addEventListener('click', () => switchTab(btn.dataset.tab, true));
        });
      }

      /* Namespace exports for the other invoice files; the window.*
         assignments above stay for external callers. */
      N.exportInvoiceByIdAsPDF = exportInvoiceByIdAsPDF;
      N.updateMobileSheetScale = updateMobileSheetScale;
      N.setMobileMode = setMobileMode;
      N.switchTab = switchTab;
      N.startNewInvoice = startNewInvoice;
      N.bindToolbar = bindToolbar;
      N.bindTabs = bindTabs;
})();
