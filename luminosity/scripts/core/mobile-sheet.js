/**
 * Luminosity — Shared Mobile Bottom Sheet Controller (<= 768px)
 * Exposes window.LuminosityMobileSheet.{open, close, closeAll}.
 * Dismissal via backdrop tap, [data-sheet-close] button, or Escape key.
 */
(function (window) {
  'use strict';

  const activeSheets = new Set();
  const sheetMeta = new WeakMap();

  function open(sheetEl, options) {
    if (!sheetEl) return;
    if (activeSheets.has(sheetEl)) {
      close(sheetEl);
    }
    const opts = options || {};
    sheetMeta.set(sheetEl, {
      opener: opts.opener || null,
      onClose: typeof opts.onClose === 'function' ? opts.onClose : null
    });
    activeSheets.add(sheetEl);
    sheetEl.hidden = false;

    if (opts.opener && typeof opts.opener.setAttribute === 'function') {
      opts.opener.setAttribute('aria-expanded', 'true');
    }
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.add('mobile-sheet-open');
    }

    const closeBtn = typeof sheetEl.querySelector === 'function'
      ? sheetEl.querySelector('[data-sheet-close]')
      : null;
    if (closeBtn && typeof closeBtn.focus === 'function') {
      closeBtn.focus();
    }
  }

  function close(sheetEl) {
    if (!sheetEl) return;
    const wasTracked = activeSheets.has(sheetEl);
    if (!wasTracked && sheetEl.hidden) return;

    sheetEl.hidden = true;
    activeSheets.delete(sheetEl);

    if (activeSheets.size === 0 && typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.remove('mobile-sheet-open');
    }

    const meta = sheetMeta.get(sheetEl);
    if (meta) {
      sheetMeta.delete(sheetEl);
      if (meta.opener) {
        if (typeof meta.opener.setAttribute === 'function') {
          meta.opener.setAttribute('aria-expanded', 'false');
        }
        if (typeof meta.opener.focus === 'function') {
          meta.opener.focus();
        }
      }
      if (meta.onClose) {
        meta.onClose();
      }
    }
  }

  function closeAll() {
    Array.from(activeSheets).forEach((el) => close(el));
  }

  if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
    document.addEventListener('click', (e) => {
      if (!e || !e.target) return;
      const closeTrigger = typeof e.target.closest === 'function'
        ? e.target.closest('[data-sheet-close]')
        : null;
      if (closeTrigger) {
        const parentSheet = typeof closeTrigger.closest === 'function'
          ? closeTrigger.closest('.m-sheet')
          : null;
        if (parentSheet) close(parentSheet);
        return;
      }
      if (e.target.classList && e.target.classList.contains('m-sheet')) {
        close(e.target);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e && e.key === 'Escape' && activeSheets.size > 0) {
        closeAll();
      }
    });
  }

  window.LuminosityMobileSheet = {
    open,
    close,
    closeAll
  };
})(window);
