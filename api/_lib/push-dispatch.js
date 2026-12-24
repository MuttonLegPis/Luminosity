// Shared Daily Scheduled Web Push Evaluators, Payload Builder & Idempotency Helpers
'use strict';

const {
  serviceHeaders,
  getSupabaseConfig,
  parseJsonSafe
} = require('./auth');
const {
  buildNotificationPayload,
  createSupabaseError
} = require('./push');

const DEFAULT_REMINDER_LEAD_DAYS = 3;
const VALID_REMINDER_LEAD_DAYS = [1, 3, 7, 14];
const SAFE_PROJECT_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

function parseISODateUTC(str) {
  if (typeof str !== 'string') return null;
  const m = str.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const year = parseInt(m[1], 10);
  const month = parseInt(m[2], 10);
  const day = parseInt(m[3], 10);
  const ms = Date.UTC(year, month - 1, day);
  const dt = new Date(ms);
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== (month - 1) || dt.getUTCDate() !== day) {
    return null;
  }
  return { iso: `${m[1]}-${m[2]}-${m[3]}`, ms: ms };
}

function getLocalDateInTimeZone(dateObj, timeZone) {
  const d = dateObj instanceof Date ? dateObj : new Date(dateObj || Date.now());
  const requestedTz = (typeof timeZone === 'string' && timeZone.trim()) ? timeZone.trim() : 'UTC';
  let resolvedTz = requestedTz;

  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: resolvedTz });
  } catch (_) {
    resolvedTz = 'UTC';
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: resolvedTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(d);

  let year = '';
  let month = '';
  let day = '';
  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i].type === 'year') year = parts[i].value;
    else if (parts[i].type === 'month') month = parts[i].value;
    else if (parts[i].type === 'day') day = parts[i].value;
  }

  return `${year}-${month}-${day}`;
}

function normalizeReminderPrefs(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch (_) {
      obj = null;
    }
  }
  const leadRaw = obj && Number(obj.leadDays);
  const leadDays = VALID_REMINDER_LEAD_DAYS.includes(leadRaw) ? leadRaw : DEFAULT_REMINDER_LEAD_DAYS;
  const dismissed = {};
  if (obj && obj.dismissed && typeof obj.dismissed === 'object' && !Array.isArray(obj.dismissed)) {
    Object.keys(obj.dismissed).forEach(function (pid) {
      const val = obj.dismissed[pid];
      if (pid && typeof val === 'string' && parseISODateUTC(val)) {
        dismissed[String(pid)] = val.trim();
      }
    });
  }
  return { leadDays: leadDays, dismissed: dismissed };
}

function normalizePushPrefs(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch (_) {
      obj = null;
    }
  }
  const src = (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
  return {
    shoot: typeof src.shoot === 'boolean' ? src.shoot : true,
    payment: typeof src.payment === 'boolean' ? src.payment : true,
    timezone: (typeof src.timezone === 'string' && src.timezone.trim()) ? src.timezone.trim() : null
  };
}

function getProjectRemaining(project) {
  if (!project || typeof project !== 'object') return 0;
  const fee = Number(project.payment) || 0;
  const records = Array.isArray(project.paymentRecords)
    ? project.paymentRecords
    : (Array.isArray(project.payment_records) ? project.payment_records : []);
  let paid = 0;
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    if (rec && typeof rec === 'object') {
      paid += Number(rec.amount) || 0;
    }
  }
  return Math.max(0, fee - paid);
}

function evaluateShootReminders(projects, reminderPrefs, todayIso) {
  const normalizedPrefs = normalizeReminderPrefs(reminderPrefs);
  const leadDays = normalizedPrefs.leadDays;
  const dismissedMap = normalizedPrefs.dismissed;
  const todayParsed = parseISODateUTC(todayIso) || parseISODateUTC(getLocalDateInTimeZone(new Date(), 'UTC'));
  const todayStr = todayParsed.iso;
  const todayMs = todayParsed.ms;

  const alerts = [];
  const list = Array.isArray(projects) ? projects : [];

  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    if (!p || !p.id || p.status === 'completed') continue;

    const rawStart = typeof p.startDate === 'string' ? p.startDate : p.start_date;
    const rawEnd = typeof p.endDate === 'string' ? p.endDate : p.end_date;
    const startParsed = parseISODateUTC(rawStart);
    const endParsed = parseISODateUTC(rawEnd);
    if (!startParsed && !endParsed) continue;

    let targetParsed;
    if (startParsed && endParsed) {
      targetParsed = startParsed.iso >= todayStr ? startParsed : endParsed;
    } else {
      targetParsed = startParsed || endParsed;
    }

    const targetDate = targetParsed.iso;
    const diffDays = Math.round((targetParsed.ms - todayMs) / 86400000);
    let kind = '';
    let statusText = '';

    if (diffDays < 0) {
      kind = 'overdue';
      statusText = `Overdue by ${Math.abs(diffDays)}d`;
    } else if (diffDays <= leadDays) {
      kind = 'upcoming';
      statusText = diffDays === 0 ? 'Due today' : `In ${diffDays}d`;
    } else {
      continue;
    }

    if (dismissedMap[p.id] === targetDate) {
      continue;
    }

    alerts.push({
      projectId: String(p.id),
      title: String(p.title || 'Studio project').trim() || 'Studio project',
      targetDate: targetDate,
      diffDays: diffDays,
      kind: kind,
      statusText: statusText
    });
  }

  return alerts;
}

function evaluatePaymentAlerts(projects, todayIso) {
  const todayParsed = parseISODateUTC(todayIso) || parseISODateUTC(getLocalDateInTimeZone(new Date(), 'UTC'));
  const todayStr = todayParsed.iso;
  const todayMs = todayParsed.ms;

  const alerts = [];
  const list = Array.isArray(projects) ? projects : [];

  for (let i = 0; i < list.length; i += 1) {
    const p = list[i];
    if (!p || !p.id) continue;

    const rawEnd = typeof p.endDate === 'string' ? p.endDate : p.end_date;
    const rawStart = typeof p.startDate === 'string' ? p.startDate : p.start_date;
    const dueParsed = parseISODateUTC(rawEnd) || parseISODateUTC(rawStart);
    if (!dueParsed) continue;
    if (dueParsed.iso > todayStr) continue;

    const remaining = getProjectRemaining(p);
    if (remaining <= 0) continue;

    const diffDays = Math.round((dueParsed.ms - todayMs) / 86400000);
    const statusText = diffDays === 0 ? 'Payment due today' : 'Payment overdue';

    alerts.push({
      projectId: String(p.id),
      title: String(p.title || 'Studio project').trim() || 'Studio project',
      dueDate: dueParsed.iso,
      diffDays: diffDays,
      statusText: statusText
    });
  }

  return alerts;
}

function buildAlertPayload(alertType, entry) {
  const type = alertType === 'payment' ? 'payment' : 'shoot';
  const src = entry && typeof entry === 'object' ? entry : {};
  const projectId = String(src.projectId || '').trim();
  const safeIdForTag = projectId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80) || 'item';
  const url = SAFE_PROJECT_ID_RE.test(projectId)
    ? `/luminosity/tracker?project=${encodeURIComponent(projectId)}`
    : '/luminosity/tracker';

  return buildNotificationPayload({
    alertType: type,
    projectId: projectId,
    projectTitle: String(src.title || 'Studio project').trim() || 'Studio project',
    statusText: String(src.statusText || (type === 'payment' ? 'Payment due' : 'Reminder')).trim(),
    tag: `luminosity-${type}-${safeIdForTag}`,
    url: url,
    renotify: false
  });
}

async function claimDispatchSlot(params) {
  const opts = params || {};
  const doFetch = opts.fetchImpl || fetch;
  const cfg = opts.supabaseConfig || getSupabaseConfig(opts.env);

  const res = await doFetch(`${cfg.supabaseUrl}/rest/v1/push_dispatch_log`, {
    method: 'POST',
    headers: serviceHeaders(cfg.serviceRoleKey, {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal'
    }),
    body: JSON.stringify({
      user_id: String(opts.userId),
      project_id: String(opts.projectId),
      alert_type: String(opts.alertType),
      local_date: String(opts.localDate)
    })
  });

  if (res && res.ok) {
    return 'claimed';
  }
  if (res && res.status === 409) {
    return 'duplicate';
  }
  const errBody = res ? await parseJsonSafe(res) : null;
  if (errBody && errBody.code === '23505') {
    return 'duplicate';
  }
  throw createSupabaseError('claimDispatchSlot', res, errBody);
}

async function releaseDispatchSlot(params) {
  const opts = params || {};
  const doFetch = opts.fetchImpl || fetch;
  const cfg = opts.supabaseConfig || getSupabaseConfig(opts.env);

  try {
    const query = [
      `user_id=eq.${encodeURIComponent(String(opts.userId))}`,
      `project_id=eq.${encodeURIComponent(String(opts.projectId))}`,
      `alert_type=eq.${encodeURIComponent(String(opts.alertType))}`,
      `local_date=eq.${encodeURIComponent(String(opts.localDate))}`
    ].join('&');

    const res = await doFetch(`${cfg.supabaseUrl}/rest/v1/push_dispatch_log?${query}`, {
      method: 'DELETE',
      headers: serviceHeaders(cfg.serviceRoleKey)
    });
    return Boolean(res && res.ok);
  } catch (_) {
    return false;
  }
}

module.exports = {
  DEFAULT_REMINDER_LEAD_DAYS: DEFAULT_REMINDER_LEAD_DAYS,
  VALID_REMINDER_LEAD_DAYS: VALID_REMINDER_LEAD_DAYS,
  parseISODateUTC: parseISODateUTC,
  getLocalDateInTimeZone: getLocalDateInTimeZone,
  normalizeReminderPrefs: normalizeReminderPrefs,
  normalizePushPrefs: normalizePushPrefs,
  getProjectRemaining: getProjectRemaining,
  evaluateShootReminders: evaluateShootReminders,
  evaluatePaymentAlerts: evaluatePaymentAlerts,
  buildAlertPayload: buildAlertPayload,
  claimDispatchSlot: claimDispatchSlot,
  releaseDispatchSlot: releaseDispatchSlot
};
