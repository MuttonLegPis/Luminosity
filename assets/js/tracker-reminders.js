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

  T.reminders = {
    renderReminders,
    toggleRemindersTray,
    closeRemindersTray,
    setLeadDays,
    acknowledgeReminder,
    restoreAcknowledgedReminders,
    openReminderProject
  };
})(window);
