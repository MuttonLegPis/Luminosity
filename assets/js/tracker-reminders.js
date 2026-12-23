/**
 * LUMINOSITY PROJECT TRACKER — SHOOT & DELIVERY REMINDERS CONTROLLER
 *
 * Renders the header bell badge (#remindersBadge) and #remindersTray popover,
 * and handles lead-time preference switching, reminder acknowledgment/restore,
 * and project modal launch via delegated actions.
 */

(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    $$,
    dom,
    state,
    STATUS,
    ICONS,
    VALID_REMINDER_LEAD_DAYS,
    escapeHTML,
    fmtDateSingle,
    getLocalTodayISO,
    classifyProjectReminders,
    saveReminderPrefs,
    showToast
  } = T;

  const CLOUD_PREFS_ERROR_MSG = 'Could not save reminder preferences to cloud. Changes remain active on this device.';
  const PUSH_STATE_EVENT = 'studio:push-state-change';

  let pushBusy = false;
  let lastInlinePushError = '';

  function getPushEls() {
    if (typeof document === 'undefined' || !document.getElementById) return {};
    return {
      section: document.getElementById('deviceNotificationsSection'),
      toggle: document.getElementById('pushMasterToggle'),
      spinner: document.getElementById('pushToggleSpinner'),
      status: document.getElementById('pushStatusText'),
      hint: document.getElementById('pushActionHint'),
      errorRow: document.getElementById('pushErrorRow'),
      errorText: document.getElementById('pushErrorText'),
      retryBtn: document.getElementById('pushRetryBtn'),
      bellDot: document.getElementById('remindersPushDot')
    };
  }

  function getCurrentPushState() {
    if (window.LuminosityPush && typeof window.LuminosityPush.getState === 'function') {
      return window.LuminosityPush.getState();
    }
    return { supported: false, status: 'unsupported', permission: 'default', subscribed: false, serverSynced: false, error: '' };
  }

  function deriveCurrentTrayState(pushState) {
    if (window.LuminosityPushTrayState && typeof window.LuminosityPushTrayState.deriveTrayState === 'function') {
      return window.LuminosityPushTrayState.deriveTrayState(pushState);
    }
    return {
      id: 'unsupported',
      toggleOn: false,
      toggleDisabled: true,
      message: 'Notifications are not supported in this browser.',
      actionHint: ''
    };
  }

  function renderDeviceNotifications(overridePushState) {
    const els = getPushEls();
    if (!els.section || !els.toggle) return;

    const pushState = overridePushState || getCurrentPushState();
    const derived = deriveCurrentTrayState(pushState);

    els.toggle.setAttribute('aria-checked', String(Boolean(derived.toggleOn)));
    els.toggle.disabled = Boolean(derived.toggleDisabled) || pushBusy;

    if (els.spinner) {
      els.spinner.hidden = !pushBusy;
    }

    if (els.status) {
      els.status.textContent = derived.message || '';
      els.status.hidden = !derived.message;
    }

    if (els.hint) {
      els.hint.textContent = derived.actionHint || '';
      els.hint.hidden = !derived.actionHint;
    }

    const stateErr = pushState && typeof pushState.error === 'string' ? pushState.error.trim() : '';
    const errText = lastInlinePushError || (derived.id === 'error' ? stateErr : '');
    const showRetry = derived.id === 'error';

    if (els.errorText) {
      els.errorText.textContent = errText;
      els.errorText.hidden = !errText;
    }
    if (els.retryBtn) {
      els.retryBtn.hidden = !showRetry;
      els.retryBtn.disabled = pushBusy;
    }
    if (els.errorRow) {
      els.errorRow.hidden = !errText && !showRetry;
    }

    if (els.bellDot) {
      els.bellDot.hidden = derived.id === 'enabled' || derived.id === 'unsupported';
    }
  }

  async function handlePushToggleClick() {
    if (pushBusy) return;
    if (!window.LuminosityPush) return;

    const els = getPushEls();
    const currentState = getCurrentPushState();
    const derived = deriveCurrentTrayState(currentState);
    if (derived.toggleDisabled) return;

    lastInlinePushError = '';
    pushBusy = true;

    if (!derived.toggleOn) {
      // Optimistic ON + spinner while permission/subscribe/register runs (D-04, D-05)
      if (els.toggle) {
        els.toggle.setAttribute('aria-checked', 'true');
        els.toggle.disabled = true;
      }
      if (els.spinner) els.spinner.hidden = false;
      if (els.errorText) {
        els.errorText.textContent = '';
        els.errorText.hidden = true;
      }
      if (els.errorRow && (!els.retryBtn || els.retryBtn.hidden)) {
        els.errorRow.hidden = true;
      }

      try {
        const res = typeof window.LuminosityPush.subscribe === 'function'
          ? await window.LuminosityPush.subscribe()
          : { ok: false, error: 'Push notifications unavailable.' };
        if (!res || !res.ok) {
          lastInlinePushError = (res && res.error) ? String(res.error) : 'Could not enable notifications on this device.';
        }
      } catch (err) {
        lastInlinePushError = (err && err.message) ? String(err.message) : 'Could not enable notifications on this device.';
      } finally {
        pushBusy = false;
        renderDeviceNotifications();
      }
      return;
    }

    // Turning OFF removes only this device (D-06)
    if (els.toggle) els.toggle.disabled = true;
    if (els.spinner) els.spinner.hidden = false;
    try {
      if (typeof window.LuminosityPush.unsubscribe === 'function') {
        const res = await window.LuminosityPush.unsubscribe();
        if (res && res.ok === false && res.error) {
          lastInlinePushError = String(res.error);
        }
      }
    } catch (err) {
      lastInlinePushError = (err && err.message) ? String(err.message) : 'Could not turn off notifications on this device.';
    } finally {
      pushBusy = false;
      renderDeviceNotifications();
    }
  }

  async function handlePushRetryClick() {
    if (pushBusy) return;
    if (!window.LuminosityPush || typeof window.LuminosityPush.reconcile !== 'function') return;

    const els = getPushEls();
    lastInlinePushError = '';
    pushBusy = true;
    if (els.spinner) els.spinner.hidden = false;
    if (els.retryBtn) els.retryBtn.disabled = true;
    if (els.toggle) els.toggle.disabled = true;

    try {
      await window.LuminosityPush.reconcile({ reason: 'retry' });
    } catch (err) {
      lastInlinePushError = (err && err.message) ? String(err.message) : 'Retry failed. Check your connection.';
    } finally {
      pushBusy = false;
      renderDeviceNotifications();
    }
  }

  function bindPushControls() {
    const els = getPushEls();
    if (els.toggle && !els.toggle.dataset.pushBound) {
      els.toggle.dataset.pushBound = '1';
      els.toggle.addEventListener('click', () => {
        handlePushToggleClick();
      });
    }
    if (els.retryBtn && !els.retryBtn.dataset.pushBound) {
      els.retryBtn.dataset.pushBound = '1';
      els.retryBtn.addEventListener('click', () => {
        handlePushRetryClick();
      });
    }
    if (typeof window.addEventListener === 'function') {
      window.addEventListener(PUSH_STATE_EVENT, evt => {
        if (!pushBusy) {
          renderDeviceNotifications(evt && evt.detail ? evt.detail : undefined);
        }
      });
    }
  }

  function renderReminderCard(item) {
    const p = item.project || {};
    const safeId = escapeHTML(p.id || item.id || '');
    const safeDate = escapeHTML(item.targetDate || '');
    const st = STATUS[p.status] || STATUS.upcoming;
    const isOverdue = item.kind === 'overdue';

    return `<article class="reminder-card ${isOverdue ? 'is-overdue' : ''}" data-project-id="${safeId}">
      <div class="reminder-card-top">
        <div class="reminder-project-title">${escapeHTML(p.title || 'Untitled Project')}</div>
        <span class="reminder-delta-badge ${isOverdue ? 'is-overdue' : ''}">${escapeHTML(item.deltaLabel)}</span>
      </div>
      <div class="reminder-card-meta">
        <span class="reminder-date">${escapeHTML(fmtDateSingle(item.targetDate))}</span>
        <span class="reminder-status-pill" style="--rem-status-color:${st.color};">${escapeHTML(st.label)}</span>
      </div>
      <div class="reminder-card-actions">
        <button type="button" class="btn btn-sm btn-primary" data-action="open-reminder-project" data-project-id="${safeId}">Open Project</button>
        <button type="button" class="btn btn-sm btn-ghost" data-action="dismiss-reminder" data-project-id="${safeId}" data-target-date="${safeDate}">Acknowledge Reminder</button>
      </div>
    </article>`;
  }

  function renderReminders() {
    const result = classifyProjectReminders(state.projects, state.reminderPrefs, getLocalTodayISO());

    if (dom.remindersBadge) {
      if (result.activeCount === 0) {
        dom.remindersBadge.hidden = true;
        dom.remindersBadge.textContent = '0';
        dom.remindersBadge.classList.remove('is-overdue');
      } else {
        dom.remindersBadge.hidden = false;
        dom.remindersBadge.textContent = result.activeCount > 99 ? '99+' : String(result.activeCount);
        dom.remindersBadge.classList.toggle('is-overdue', result.overdueCount >= 1);
      }
    }

    if (dom.reminderLeadTimeGroup) {
      $$('[data-lead-days]', dom.reminderLeadTimeGroup).forEach(btn => {
        const isActive = Number(btn.dataset.leadDays) === result.leadDays;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', String(isActive));
      });
    }

    if (dom.resetDismissedRemindersBtn) {
      const footerEl = dom.resetDismissedRemindersBtn.parentElement;
      if (result.dismissedCount > 0) {
        dom.resetDismissedRemindersBtn.hidden = false;
        dom.resetDismissedRemindersBtn.textContent = `Restore Acknowledged (${result.dismissedCount})`;
        if (footerEl && footerEl.classList && footerEl.classList.contains('reminders-tray-footer')) {
          footerEl.hidden = false;
        }
      } else {
        dom.resetDismissedRemindersBtn.hidden = true;
        dom.resetDismissedRemindersBtn.textContent = 'Restore Acknowledged (0)';
        if (footerEl && footerEl.classList && footerEl.classList.contains('reminders-tray-footer')) {
          footerEl.hidden = true;
        }
      }
    }

    if (!dom.remindersList) return;

    if (result.activeCount === 0) {
      dom.remindersList.innerHTML = `<div class="reminders-empty">
        <div class="reminders-empty-icon">${ICONS.bell || ''}</div>
        <div class="reminders-empty-title">All caught up</div>
        <div class="reminders-empty-desc">No shoots or deliveries are overdue or due within the next ${result.leadDays} days.</div>
      </div>`;
      return;
    }

    const sections = [];
    if (result.overdue.length > 0) {
      sections.push(`<div class="reminders-section">
        <div class="reminders-section-label is-overdue">Overdue (${result.overdue.length})</div>
        <div class="reminders-section-cards">${result.overdue.map(renderReminderCard).join('')}</div>
      </div>`);
    }
    if (result.upcoming.length > 0) {
      sections.push(`<div class="reminders-section">
        <div class="reminders-section-label">Upcoming (${result.upcoming.length})</div>
        <div class="reminders-section-cards">${result.upcoming.map(renderReminderCard).join('')}</div>
      </div>`);
    }
    dom.remindersList.innerHTML = sections.join('');
  }

  function toggleRemindersTray(forceOpen) {
    const next = typeof forceOpen === 'boolean' ? forceOpen : !state.isRemindersTrayOpen;
    state.isRemindersTrayOpen = next;
    if (dom.remindersTray) {
      dom.remindersTray.hidden = !next;
    }
    if (dom.remindersBtn) {
      dom.remindersBtn.setAttribute('aria-expanded', String(next));
    }
    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.toggle('reminders-open', next);
    }
    if (next) {
      if (T.render && typeof T.render.closeStatusFilterDropdown === 'function') {
        T.render.closeStatusFilterDropdown();
      }
      renderReminders();
      renderDeviceNotifications();
      if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
        window.LuminosityAudio.play('reminder');
      }
      if (window.LuminosityPush && typeof window.LuminosityPush.reconcile === 'function') {
        window.LuminosityPush.reconcile({ reason: 'tray-open' }).catch(() => {});
      }
    }
  }

  function closeRemindersTray() {
    if (!state.isRemindersTrayOpen && (!dom.remindersTray || dom.remindersTray.hidden)) {
      state.isRemindersTrayOpen = false;
      if (dom.remindersBtn) dom.remindersBtn.setAttribute('aria-expanded', 'false');
      if (typeof document !== 'undefined' && document.body && document.body.classList) {
        document.body.classList.remove('reminders-open');
      }
      return;
    }
    toggleRemindersTray(false);
  }

  async function setLeadDays(days) {
    const num = Number(days);
    const allowed = Array.isArray(VALID_REMINDER_LEAD_DAYS) ? VALID_REMINDER_LEAD_DAYS : [1, 3, 7, 14];
    if (!allowed.includes(num)) return false;

    const prevDismissed = (state.reminderPrefs && state.reminderPrefs.dismissed && typeof state.reminderPrefs.dismissed === 'object')
      ? Object.assign({}, state.reminderPrefs.dismissed)
      : {};
    state.reminderPrefs = { leadDays: num, dismissed: prevDismissed };
    renderReminders();

    const ok = await saveReminderPrefs(state.reminderPrefs);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('reminder');
    }
    if (!ok) {
      showToast(CLOUD_PREFS_ERROR_MSG, 'error');
    }
    return ok;
  }

  async function acknowledgeReminder(projectId, targetDate) {
    const pid = projectId ? String(projectId).trim() : '';
    const tDate = targetDate ? String(targetDate).trim() : '';
    if (!pid || !tDate) return false;

    const prevLead = (state.reminderPrefs && Number(state.reminderPrefs.leadDays)) || 3;
    const nextDismissed = (state.reminderPrefs && state.reminderPrefs.dismissed && typeof state.reminderPrefs.dismissed === 'object')
      ? Object.assign({}, state.reminderPrefs.dismissed)
      : {};
    nextDismissed[pid] = tDate;

    state.reminderPrefs = { leadDays: prevLead, dismissed: nextDismissed };
    renderReminders();

    const ok = await saveReminderPrefs(state.reminderPrefs);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('reminder');
    }
    if (!ok) {
      showToast(CLOUD_PREFS_ERROR_MSG, 'error');
    }
    return ok;
  }

  async function restoreAcknowledgedReminders() {
    const prevLead = (state.reminderPrefs && Number(state.reminderPrefs.leadDays)) || 3;
    state.reminderPrefs = { leadDays: prevLead, dismissed: {} };
    renderReminders();

    const ok = await saveReminderPrefs(state.reminderPrefs);
    if (window.LuminosityAudio && typeof window.LuminosityAudio.play === 'function') {
      window.LuminosityAudio.play('reminder');
    }
    if (!ok) {
      showToast(CLOUD_PREFS_ERROR_MSG, 'error');
    }
    return ok;
  }

  function openReminderProject(projectId) {
    closeRemindersTray();
    if (projectId && typeof window.openEditProject === 'function') {
      window.openEditProject(projectId);
    }
  }

  bindPushControls();
  renderDeviceNotifications();

  T.reminders = {
    renderReminders,
    renderDeviceNotifications,
    handlePushToggleClick,
    toggleRemindersTray,
    closeRemindersTray,
    setLeadDays,
    acknowledgeReminder,
    restoreAcknowledgedReminders,
    openReminderProject
  };
})(window);
