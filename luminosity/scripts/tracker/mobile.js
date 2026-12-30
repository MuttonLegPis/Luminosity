/**
 * Luminosity Tracker — Mobile App Chrome Controller (<= 768px)
 * Manages the 4-tab bottom bar, FAB visibility, and breakpoint sync.
 */
(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T || typeof window.matchMedia !== 'function') return;

  const { $, $$, state, persistActiveView } = T;

  const TAB_TO_VIEW = {
    projects: 'grid',
    clients: 'clients',
    analytics: 'stats'
  };

  function getActiveTabKey() {
    if (state.currentView === 'clients') return 'clients';
    if (state.currentView === 'stats') return 'analytics';
    return 'projects';
  }

  function sync() {
    if (!T.isMobile()) return;

    const activeTab = getActiveTabKey();
    const tabs = $$('#mobileTabBar [data-mobile-tab]');
    tabs.forEach((btn) => {
      const isSelected = btn.dataset && btn.dataset.mobileTab === activeTab;
      btn.setAttribute('aria-selected', String(isSelected));
      if (btn.classList && typeof btn.classList.toggle === 'function') {
        btn.classList.toggle('active', isSelected);
      }
    });

    const fabDock = $('#fabDock');
    if (fabDock) {
      fabDock.hidden = state.currentView === 'stats';
    }
  }

  const tabBar = $('#mobileTabBar');
  if (tabBar && typeof tabBar.addEventListener === 'function') {
    tabBar.addEventListener('click', (e) => {
      const btn = e && e.target && typeof e.target.closest === 'function'
        ? e.target.closest('[data-mobile-tab]')
        : null;
      if (!btn || !btn.dataset) return;

      const tabKey = btn.dataset.mobileTab;
      if (tabKey === 'invoices') {
        if (typeof window.slideTransitionToInvoice === 'function') {
          window.slideTransitionToInvoice();
        }
        return;
      }

      const nextView = TAB_TO_VIEW[tabKey];
      if (!nextView) return;

      state.hasManualViewSelection = true;
      state.currentView = nextView;
      if (nextView === 'grid') {
        state.lastListView = 'grid';
      }
      if (typeof persistActiveView === 'function') {
        persistActiveView(state.currentView);
      }
      if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
        window.LuminosityAudio.play('nav');
      }
      if (T.render && typeof T.render.renderAll === 'function') {
        T.render.renderAll();
      }
    });
  }

  const mql = window.matchMedia('(max-width: 768px)');
  function handleMediaChange(ev) {
    const matches = ev ? Boolean(ev.matches) : Boolean(mql && mql.matches);
    if (!matches) {
      const fabDock = $('#fabDock');
      if (fabDock) fabDock.hidden = false;
    }
    if (T.render && typeof T.render.renderAll === 'function') {
      T.render.renderAll();
    }
  }

  if (mql) {
    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', handleMediaChange);
    } else if (typeof mql.addListener === 'function') {
      mql.addListener(handleMediaChange);
    }
  }

  T.mobile = {
    sync
  };

  if (T.isMobile() && T.render && typeof T.render.renderAll === 'function') {
    T.render.renderAll();
  }
})(window);
