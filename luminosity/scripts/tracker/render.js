/**
 * LUMINOSITY PROJECT TRACKER — RENDERERS & VIEW SYNC
 *
 * Renders table view, grid cards, completed-projects drawer, analytics SVG
 * pie chart, KPI cards, header receivables badge, and status picker popups.
 */

(function (window) {
  'use strict';

  const T = window.TrackerApp;
  if (!T) return;

  const {
    $,
    $$,
    dom,
    state,
    STATUS,
    ICONS,
    FILTER_META,
    VIEW_TOGGLE_ICONS,
    escapeHTML,
    fmtMoney,
    fmtDateSingle,
    fmtDateRange,
    getLocalTodayISO,
    getProjectExpensesTotal,
    getProjectDates,
    getProjectPaidTotal,
    splitVisibleAndCompleted,
    buildProjectSeqMap,
    getFilteredProjects,
    saveProject,
    showToast
  } = T;

  function renderStatusPickerHTML(p, st, cid, showLabel) {
    const safeId = escapeHTML(p.id);
    const safeCid = escapeHTML(cid);
    const safeLabel = escapeHTML(st.label);
    const optLabel = (txt) => showLabel ? `<span class="m-status-opt-label">${txt}</span>` : '';
    return `<div class="status-picker-wrapper">
      <button type="button" class="status-square-trigger" data-action="toggle-status-navbar" data-picker-id="${safeCid}" title="Status: ${safeLabel}" aria-label="Change project status" style="--sq-color:${st.color};">${showLabel ? `<span class="m-status-label">${safeLabel}</span>` : ''}</button>
      <div class="status-navbar-popup" id="statusNav_${safeCid}">
        <button type="button" class="status-nav-square ${p.status === 'upcoming' ? 'active' : ''}" style="--nav-color:var(--status-upcoming);" title="Upcoming" aria-label="Set status to Upcoming" data-action="update-project-status" data-project-id="${safeId}" data-status="upcoming">${optLabel('Upcoming')}</button>
        <button type="button" class="status-nav-square ${p.status === 'ongoing' ? 'active' : ''}" style="--nav-color:var(--status-ongoing);" title="Ongoing" aria-label="Set status to Ongoing" data-action="update-project-status" data-project-id="${safeId}" data-status="ongoing">${optLabel('Ongoing')}</button>
        <button type="button" class="status-nav-square ${p.status === 'pending' ? 'active' : ''}" style="--nav-color:var(--status-pending);" title="Payment Pending" aria-label="Set status to Payment Pending" data-action="update-project-status" data-project-id="${safeId}" data-status="pending">${optLabel('Payment Pending')}</button>
        <button type="button" class="status-nav-square ${p.status === 'completed' ? 'active' : ''}" style="--nav-color:var(--status-completed);" title="Completed" aria-label="Set status to Completed" data-action="update-project-status" data-project-id="${safeId}" data-status="completed">${optLabel('Completed')}</button>
      </div>
    </div>`;
  }

  function renderProjectTableRow(p, seqMap) {
    const safeId = escapeHTML(p.id);
    const payment = Number(p.payment) || 0;
    const expenses = getProjectExpensesTotal(p);
    const profit = payment - expenses;
    const profitClass = profit > 0 ? 'profit-pos' : (profit < 0 ? 'profit-neg' : '');
    const st = STATUS[p.status] || STATUS.upcoming;
    const seq = seqMap.get(p.id) || '001';
    const { start, end } = getProjectDates(p);
    const hasDate = Boolean(start || end);
    const paid = getProjectPaidTotal(p);
    const paidPct = payment > 0 ? Math.min(100, Math.round(paid / payment * 100)) : (paid > 0 ? 100 : 0);
    const paidColor = paidPct >= 100 ? 'var(--status-completed)' : (paidPct > 0 ? 'var(--accent)' : 'var(--text-muted)');
    const remaining = Math.max(0, payment - paid);

    return `<tr>
      <td style="text-align:center;">${renderStatusPickerHTML(p, st, 'tbl_' + p.id)}</td>
      <td class="table-mono" style="color:var(--text-muted);">#${seq}</td>
      <td><div class="table-title">${escapeHTML(p.title)}</div></td>
      <td class="table-dates ${hasDate ? '' : 'no-date'}">${escapeHTML(fmtDateRange(start, end))}</td>
      <td style="max-width:180px;color:var(--text-secondary);font-size:12px;">${escapeHTML(p.deliverables || '—')}</td>
      <td class="table-mono" style="font-weight:600;">${fmtMoney(payment)}</td>
      <td>
        <button type="button" class="pay-progress-mini" data-action="open-payment-recorder" data-project-id="${safeId}" title="Click to view &amp; record payments">
          <div class="pay-progress-label">
            <span style="color:${paidColor};font-weight:600;">${fmtMoney(paid)}</span>
            <span style="color:var(--text-muted);font-size:10px;">${paidPct}%</span>
          </div>
          <div class="pay-progress-track">
            <div class="pay-progress-fill" style="width:${paidPct}%;background:${paidColor};"></div>
          </div>
          ${remaining > 0 ? `<div style="font-size:10px;color:var(--status-pending);font-family:var(--font-mono);">${fmtMoney(remaining)} due</div>` : `<div style="font-size:10px;color:var(--status-completed);font-family:var(--font-mono);display:inline-flex;align-items:center;gap:3px;">Settled ${ICONS.check}</div>`}
        </button>
      </td>
      <td class="table-mono">${fmtMoney(expenses)}</td>
      <td class="table-mono ${profitClass}">${fmtMoney(profit)}</td>
      <td style="text-align:right;white-space:nowrap;">
        <div class="row-actions">
          <button type="button" class="btn btn-sm btn-ghost action-btn" style="padding:4px 7px;font-size:11px;" data-action="open-invoice-generator" data-project-id="${safeId}" title="Generate Official Invoice" aria-label="Generate Official Invoice">${ICONS.invoice} Inv ${ICONS.arrowUpRight}</button>
          <button type="button" class="btn btn-sm btn-ghost action-btn" style="padding:4px 7px;font-size:11px;" data-action="open-payment-recorder" data-project-id="${safeId}" title="Record Payment" aria-label="Record Payment">${ICONS.card} Pay</button>
          <button type="button" class="btn btn-sm btn-ghost action-btn" style="padding:4px 7px;font-size:11px;" data-action="duplicate-project" data-project-id="${safeId}" title="Duplicate Project" aria-label="Duplicate project">${ICONS.copy}</button>
          <button type="button" class="btn btn-sm btn-ghost action-btn" style="padding:4px 7px;font-size:11px;" data-action="edit-project" data-project-id="${safeId}" aria-label="Edit project">Edit</button>
          <button type="button" class="btn btn-sm btn-ghost btn-danger action-btn" style="padding:4px 6px;" data-action="delete-project" data-project-id="${safeId}" title="Delete Project" aria-label="Delete project">${ICONS.close}</button>
        </div>
      </td>
    </tr>`;
  }

  function renderProjectMobileCard(p) {
    const safeId = escapeHTML(p.id);
    const safeTitle = escapeHTML(p.title || '');
    const payment = Number(p.payment) || 0;
    const st = STATUS[p.status] || STATUS.upcoming;
    const { start, end } = getProjectDates(p);
    const hasDate = Boolean(start || end);
    const dateText = hasDate ? fmtDateRange(start, end) : '—';
    const paid = getProjectPaidTotal(p);
    const paidPct = payment > 0 ? Math.min(100, Math.round(paid / payment * 100)) : (paid > 0 ? 100 : 0);
    const remaining = Math.max(0, payment - paid);
    const paidColor = paidPct >= 100 ? 'var(--status-completed)' : 'var(--accent)';
    const client = (p.clientId && typeof T.getClientById === 'function') ? T.getClientById(p.clientId) : null;
    const clientName = client && client.name ? String(client.name).trim() : '';

    return `<article class="project-card m-card" data-project-id="${safeId}" style="--card-status-color:${st.color};">
      <div class="m-card-head">
        <button type="button" class="m-card-title-btn" data-action="edit-project" data-project-id="${safeId}">${safeTitle}</button>
        <div class="m-card-head-right">
          ${renderStatusPickerHTML(p, st, 'grd_' + p.id, true)}
          <button type="button" class="m-icon-btn m-card-more-btn" data-action="open-card-menu" data-project-id="${safeId}" aria-label="More actions for ${safeTitle}" aria-expanded="false">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>
          </button>
        </div>
      </div>
      <div class="m-card-meta">
        ${clientName ? `<span class="m-card-client">${escapeHTML(clientName)}</span>` : ''}
        <span class="m-card-dates${hasDate ? '' : ' no-date'}">${escapeHTML(dateText)}</span>
      </div>
      <button type="button" class="pay-progress-mini m-card-pay" data-action="open-payment-recorder" data-project-id="${safeId}">
        <div class="pay-progress-label">
          <span><strong style="color:${paidColor};">${fmtMoney(paid)}</strong> / ${fmtMoney(payment)}</span>
          <span style="color:${remaining > 0 ? 'var(--status-pending)' : 'var(--status-completed)'};">${remaining > 0 ? `${fmtMoney(remaining)} due` : 'Settled'}</span>
        </div>
        <div class="pay-progress-track">
          <div class="pay-progress-fill" style="width:${paidPct}%;background:${paidColor};"></div>
        </div>
      </button>
      <div class="m-card-actions">
        <button type="button" class="btn m-card-btn" data-action="open-payment-recorder" data-project-id="${safeId}">${ICONS.card} Payments</button>
        <button type="button" class="btn m-card-btn" data-action="open-invoice-generator" data-project-id="${safeId}">${ICONS.invoice} Invoice</button>
      </div>
    </article>`;
  }

  function renderProjectGridCard(p, seqMap) {
    if (typeof T.isMobile === 'function' && T.isMobile()) {
      return renderProjectMobileCard(p);
    }
    const safeId = escapeHTML(p.id);
    const payment = Number(p.payment) || 0;
    const expenses = getProjectExpensesTotal(p);
    const profit = payment - expenses;
    const profitClass = profit > 0 ? 'profit-pos' : (profit < 0 ? 'profit-neg' : '');
    const st = STATUS[p.status] || STATUS.upcoming;
    const seq = seqMap.get(p.id) || '001';
    const { start, end } = getProjectDates(p);
    const hasDate = Boolean(start || end);
    const paid = getProjectPaidTotal(p);
    const paidPct = payment > 0 ? Math.min(100, Math.round(paid / payment * 100)) : 0;
    const remaining = Math.max(0, payment - paid);
    const hasExp = Array.isArray(p.expenseItems) && p.expenseItems.length > 0;

    return `<div class="project-card" style="--card-status-color:${st.color};">
      <div class="project-card-top">
        <div>
          <div class="project-id">PROJECT #${seq}</div>
          <div class="project-title">${escapeHTML(p.title)}</div>
        </div>
        ${renderStatusPickerHTML(p, st, 'grd_' + p.id)}
      </div>
      <div class="project-dates ${hasDate ? '' : 'no-date'}">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        <span>${escapeHTML(fmtDateRange(start, end))}</span>
      </div>
      ${p.deliverables ? `<div class="project-deliverables">${escapeHTML(p.deliverables)}</div>` : ''}
      ${hasExp ? `
        <div class="expense-breakdown-card">
          <button type="button" class="expense-breakdown-title" data-action="toggle-expense-accordion" aria-expanded="true">
            <span>Expenses (${p.expenseItems.length})</span><span class="expense-chevron">${ICONS.chevronDown}</span>
          </button>
          <div class="expense-items-list">
            ${p.expenseItems.map(i => `<div class="expense-item-row"><span>${escapeHTML(i.title || 'Expense')}</span><span class="expense-item-amt">${fmtMoney(i.amount)}</span></div>`).join('')}
          </div>
        </div>` : (expenses > 0 ? `
        <div class="expense-breakdown-card">
          <div class="expense-item-row"><span>General Expenses</span><span class="expense-item-amt">${fmtMoney(expenses)}</span></div>
        </div>` : '')}
      
      <!-- Payment Bar -->
      <button type="button" class="pay-progress-mini" data-action="open-payment-recorder" data-project-id="${safeId}" style="margin-top:4px;">
        <div class="pay-progress-label">
          <span>Collected: <strong style="color:${paidPct >= 100 ? 'var(--status-completed)' : 'var(--accent)'};">${fmtMoney(paid)}</strong> / ${fmtMoney(payment)}</span>
          <span style="color:var(--text-muted);">${paidPct}%</span>
        </div>
        <div class="pay-progress-track">
          <div class="pay-progress-fill" style="width:${paidPct}%;background:${paidPct >= 100 ? 'var(--status-completed)' : 'var(--accent)'};"></div>
        </div>
        <div style="font-size:10.5px;color:${remaining > 0 ? 'var(--status-pending)' : 'var(--status-completed)'};font-family:var(--font-mono);display:flex;justify-content:space-between;">
          <span style="display:inline-flex;align-items:center;gap:4px;">${remaining > 0 ? `${fmtMoney(remaining)} Remaining` : `Fully Settled ${ICONS.check}`}</span>
          <span style="text-decoration:underline;cursor:pointer;display:inline-flex;align-items:center;gap:4px;">${ICONS.card} Manage Payments</span>
        </div>
      </button>

      <div class="project-finances">
        <div><div class="fin-label">Quotation</div><div class="fin-value">${fmtMoney(payment)}</div></div>
        <div><div class="fin-label">Expenses</div><div class="fin-value">${fmtMoney(expenses)}</div></div>
        <div><div class="fin-label">Net Profit</div><div class="fin-value ${profitClass}">${fmtMoney(profit)}</div></div>
      </div>

      <div class="project-card-bottom">
        <div class="card-actions">
          <button type="button" class="btn btn-sm btn-ghost action-btn" data-action="open-invoice-generator" data-project-id="${safeId}" aria-label="Generate Official Invoice">${ICONS.invoice} Official Inv ${ICONS.arrowUpRight}</button>
          <button type="button" class="btn btn-sm btn-ghost action-btn" data-action="open-payment-recorder" data-project-id="${safeId}" aria-label="Record Payment">${ICONS.card} Pay</button>
          <button type="button" class="btn btn-sm btn-ghost action-btn" data-action="duplicate-project" data-project-id="${safeId}" title="Duplicate Project" aria-label="Duplicate project">${ICONS.copy} Clone</button>
          <button type="button" class="btn btn-sm btn-ghost action-btn" data-action="edit-project" data-project-id="${safeId}" aria-label="Edit project">Edit</button>
          <button type="button" class="btn btn-sm btn-ghost btn-danger action-btn" data-action="delete-project" data-project-id="${safeId}" aria-label="Delete project">Del</button>
        </div>
      </div>
    </div>`;
  }

  function updateCompletedDrawerSection(prefix, settledList, renderItems) {
    const section = $('#' + prefix + 'CompletedSection');
    const toggleBtn = $('#' + prefix + 'CompletedToggleBtn');
    const drawer = $('#' + prefix + 'CompletedDrawer');
    const countEl = $('#' + prefix + 'CompletedCount');
    const hintEl = $('#' + prefix + 'CompletedHint');
    if (!section || !toggleBtn || !drawer) return;

    if (!settledList.length) {
      section.style.display = 'none';
      return;
    }

    section.style.display = 'flex';
    if (countEl) countEl.textContent = settledList.length;
    if (hintEl) hintEl.textContent = state.showCompletedProjects ? 'Hide completed' : 'Show completed';
    toggleBtn.classList.toggle('open', state.showCompletedProjects);
    toggleBtn.setAttribute('aria-expanded', String(state.showCompletedProjects));
    drawer.classList.toggle('open', state.showCompletedProjects);
    renderItems();
  }

  function renderTable(list) {
    $$('.data-table th.sortable').forEach(th => {
      th.classList.remove('sorted-asc', 'sorted-desc');
      const ind = th.querySelector('.sort-indicator');
      if (ind) ind.textContent = '';
      if (th.dataset.sort === state.sortColumn) {
        th.classList.add(state.sortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc');
        if (ind) ind.textContent = state.sortDirection === 'asc' ? '▲' : '▼';
      }
    });

    const { mainList, settledList } = splitVisibleAndCompleted(list);
    const seqMap = buildProjectSeqMap();

    if (dom.tableBody) {
      if (!mainList.length) {
        let emptyHTML;
        if (settledList.length) {
          emptyHTML = 'All matching projects are completed &amp; settled. Use the button below to view them.';
        } else if (!state.projects.length) {
          emptyHTML = '<div class="empty-title">No projects logged yet</div><div class="empty-desc" style="margin-bottom:0;">Tap "+ New Project" below to log your first shoot or client project.</div>';
        } else {
          emptyHTML = 'No projects found matching your filters.';
        }
        dom.tableBody.innerHTML = `<tr><td colspan="10" style="text-align:center;padding:48px;color:var(--text-muted);">${emptyHTML}</td></tr>`;
      } else {
        dom.tableBody.innerHTML = mainList.map(p => renderProjectTableRow(p, seqMap)).join('');
      }
    }

    updateCompletedDrawerSection('table', settledList, () => {
      if (dom.completedTableBody) {
        dom.completedTableBody.innerHTML = settledList.map(p => renderProjectTableRow(p, seqMap)).join('');
      }
    });
  }

  function renderGrid(list) {
    const { mainList, settledList } = splitVisibleAndCompleted(list);
    const seqMap = buildProjectSeqMap();
    const mobile = typeof T.isMobile === 'function' && T.isMobile();

    if (dom.projectsGrid) {
      if (!mainList.length) {
        let emptyTitle;
        let emptyDesc;
        if (settledList.length) {
          emptyTitle = 'All matching projects completed & settled';
          emptyDesc = mobile
            ? 'Expand Completed & Paid below to view archived jobs.'
            : 'Expand the Completed & Settled Projects section below to view archived jobs.';
        } else if (mobile) {
          emptyTitle = state.projects.length ? 'No matching projects' : 'No projects yet';
          emptyDesc = state.projects.length
            ? 'Clear your search or status filter to view all projects.'
            : 'Tap + to log your first shoot, payment schedule, and expenses.';
        } else {
          emptyTitle = state.projects.length ? 'No matching projects' : 'No projects logged yet';
          emptyDesc = state.projects.length
            ? 'Try adjusting your search query or filters.'
            : 'Tap "+ New Project" below to log your first shoot or client project.';
        }
        dom.projectsGrid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
          <div class="empty-icon">${settledList.length ? ICONS.checkLg : ICONS.folder}</div>
          <div class="empty-title">${emptyTitle}</div>
          <div class="empty-desc">${emptyDesc}</div>
        </div>`;
      } else {
        dom.projectsGrid.innerHTML = mainList.map(p => renderProjectGridCard(p, seqMap)).join('');
      }
    }

    updateCompletedDrawerSection('grid', settledList, () => {
      if (dom.completedProjectsGrid) {
        dom.completedProjectsGrid.innerHTML = settledList.map(p => renderProjectGridCard(p, seqMap)).join('');
      }
    });
  }

  function buildPieSlicePath(cx, cy, r, startAngle, endAngle) {
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = (endAngle - startAngle) > Math.PI ? 1 : 0;
    return `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;
  }

  function setPieHighlight(key, slices, totalCount) {
    const svg = $('#statusPieSvg');
    const readout = $('#statusPieReadout');
    if (svg) svg.classList.toggle('has-highlight', Boolean(key));
    $$('#statusPieSvg .status-pie-slice').forEach(el => {
      el.classList.toggle('highlighted', Boolean(key && el.dataset.statusSlice === key));
    });
    $$('#statusPieLegend .status-legend-row').forEach(row => {
      row.classList.toggle('highlighted', Boolean(key && row.dataset.statusSlice === key));
    });
    if (readout) {
      if (!key) {
        readout.textContent = totalCount > 0 ? `${totalCount} total project${totalCount === 1 ? '' : 's'} \u2022 hover to inspect` : 'No projects in current timeframe';
      } else {
        const s = slices.find(x => x.key === key);
        const pct = s && totalCount > 0 ? Math.round(s.count / totalCount * 100) : 0;
        readout.textContent = s ? `${s.label}: ${s.count} project${s.count === 1 ? '' : 's'} (${pct}%)` : '';
      }
    }
  }

  function renderStatusPieChart(slices, totalCount) {
    const svg = $('#statusPieSvg');
    if (!svg) return;
    const cx = 90;
    const cy = 90;
    const r = 78;

    if (totalCount <= 0) {
      svg.innerHTML = `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#7a7568" font-size="12" font-family="JetBrains Mono, monospace">No Data</text>
      `;
      $$('#statusPieLegend .status-legend-row').forEach(el => {
        el.onmouseenter = null;
        el.onmouseleave = null;
      });
      setPieHighlight(null, slices, 0);
      return;
    }

    let angle = -Math.PI / 2;
    const shapes = [];
    slices.forEach(s => {
      if (s.count <= 0) return;
      const frac = s.count / totalCount;
      const pct = Math.round(frac * 100);
      if (frac >= 0.9999) {
        shapes.push(`<circle class="status-pie-slice" data-status-slice="${s.key}" cx="${cx}" cy="${cy}" r="${r}" fill="${s.color}" stroke="#1c1a17" stroke-width="2"><title>${s.label}: ${s.count} (${pct}%)</title></circle>`);
      } else {
        const nextAngle = angle + frac * Math.PI * 2;
        const d = buildPieSlicePath(cx, cy, r, angle, nextAngle);
        shapes.push(`<path class="status-pie-slice" data-status-slice="${s.key}" d="${d}" fill="${s.color}" stroke="#1c1a17" stroke-width="2" stroke-linejoin="round"><title>${s.label}: ${s.count} (${pct}%)</title></path>`);
        angle = nextAngle;
      }
    });

    svg.innerHTML = shapes.join('');
    setPieHighlight(null, slices, totalCount);

    $$('#statusPieSvg .status-pie-slice, #statusPieLegend .status-legend-row').forEach(el => {
      el.onmouseenter = () => setPieHighlight(el.dataset.statusSlice, slices, totalCount);
      el.onmouseleave = () => setPieHighlight(null, slices, totalCount);
    });
  }

  function renderStats(list) {
    let rev = 0;
    let exp = 0;
    let cU = 0;
    let cO = 0;
    let cP = 0;
    let cC = 0;
    let totalPaidInflow = 0;
    let pendingMoney = 0;

    list.forEach(p => {
      const pay = Number(p.payment) || 0;
      const e = getProjectExpensesTotal(p);
      const paid = getProjectPaidTotal(p);
      rev += pay;
      exp += e;
      totalPaidInflow += paid;
      if (pay > paid) pendingMoney += (pay - paid);

      if (p.status === 'upcoming') cU++;
      if (p.status === 'ongoing') cO++;
      if (p.status === 'pending') cP++;
      if (p.status === 'completed') cC++;
    });

    const net = rev - exp;
    const margin = rev > 0 ? Math.round(net / rev * 100) : 0;
    const eRatio = rev > 0 ? Math.round(exp / rev * 100) : 0;

    $('#kpiNetProfit').textContent = fmtMoney(net);
    $('#kpiMargin').textContent = 'Margin: ' + margin + '%';
    $('#kpiRevenue').textContent = fmtMoney(rev);
    $('#kpiAvgRevenue').textContent = 'Avg: ' + fmtMoney(list.length ? rev / list.length : 0);
    $('#kpiExpenses').textContent = fmtMoney(exp);
    $('#kpiExpenseRatio').textContent = 'Ratio: ' + eRatio + '%';
    $('#kpiTotalProjects').textContent = list.length;
    $('#kpiCompletedProjects').textContent = cC + ' Completed';

    const statusSlices = [
      { key: 'completed', idSuffix: 'Completed', label: 'Completed',       count: cC, color: '#68bb76' },
      { key: 'ongoing',   idSuffix: 'Ongoing',   label: 'Ongoing',         count: cO, color: '#4da8da' },
      { key: 'pending',   idSuffix: 'Pending',   label: 'Payment Pending', count: cP, color: '#d9a463' },
      { key: 'upcoming',  idSuffix: 'Upcoming',  label: 'Upcoming',        count: cU, color: '#e07a5f' }
    ];
    const totalCount = list.length;
    statusSlices.forEach(slice => {
      const pct = totalCount > 0 ? Math.round(slice.count / totalCount * 100) : 0;
      const el = $(`#statCount${slice.idSuffix}`);
      if (el) el.textContent = `${slice.count} (${pct}%)`;
    });
    renderStatusPieChart(statusSlices, totalCount);

    $('#statCashCollected').textContent = fmtMoney(totalPaidInflow);
    $('#statPendingMoney').textContent = fmtMoney(Math.max(0, pendingMoney));
    $('#statAvgExpense').textContent = fmtMoney(list.length ? exp / list.length : 0);

    const s = dom.filterStart ? dom.filterStart.value : '';
    const e = dom.filterEnd ? dom.filterEnd.value : '';
    if (s && e) $('#statsPeriodLabel').innerHTML = 'Timeframe: <span>' + escapeHTML(fmtDateSingle(s)) + ' — ' + escapeHTML(fmtDateSingle(e)) + '</span>';
    else if (s) $('#statsPeriodLabel').innerHTML = 'Timeframe: <span>From ' + escapeHTML(fmtDateSingle(s)) + '</span>';
    else if (e) $('#statsPeriodLabel').innerHTML = 'Timeframe: <span>Up to ' + escapeHTML(fmtDateSingle(e)) + '</span>';
    else $('#statsPeriodLabel').innerHTML = 'Timeframe: <span>All Time</span>';
  }

  function updateHeaderBadge() {
    let totalPending = 0;
    state.projects.forEach(p => {
      const pay = Number(p.payment) || 0;
      const paid = getProjectPaidTotal(p);
      if (pay > paid) totalPending += (pay - paid);
    });
    if (dom.headerPendingBadge) {
      dom.headerPendingBadge.textContent = fmtMoney(totalPending);
      dom.headerPendingBadge.className = 'badge-chip' + (totalPending > 0 ? '' : ' success');
    }
  }

  function syncStatusFilterUI() {
    const meta = FILTER_META[state.currentFilter] || FILTER_META.all;
    const labelEl = $('#statusFilterLabel');
    const dotEl = $('#statusFilterDot');
    if (labelEl) labelEl.textContent = 'Status: ' + meta.label;
    if (dotEl) dotEl.style.background = meta.color;
    $$('#statusFilterMenu .status-filter-option').forEach(opt => {
      const isSelected = opt.dataset.filter === state.currentFilter;
      opt.classList.toggle('active', isSelected);
      opt.setAttribute('aria-selected', String(isSelected));
    });
  }

  function closeStatusFilterDropdown() {
    const dd = $('#statusFilterDropdown');
    const btn = $('#statusFilterBtn');
    if (dd) dd.classList.remove('open');
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function getEffectiveView() {
    const mobile = typeof T.isMobile === 'function' && T.isMobile();
    if (mobile && state.currentView === 'table') return 'grid';
    return state.currentView;
  }

  function syncActiveViewUI() {
    const effectiveView = getEffectiveView();
    const isStats = effectiveView === 'stats';
    const isClients = effectiveView === 'clients';
    const activeListMode = (isStats || isClients) ? state.lastListView : effectiveView;
    const toggleBtn = $('#viewToggleBtn');
    const toggleIcon = $('#viewToggleIcon');
    const toggleLabel = $('#viewToggleLabel');
    const analyticsBtn = $('#analyticsBtn');
    const viewClientsBtn = $('#viewClientsBtn');

    if (toggleBtn) {
      toggleBtn.classList.toggle('active', !isStats && !isClients);
      toggleBtn.classList.toggle('is-grid', activeListMode === 'grid');
      toggleBtn.setAttribute('aria-pressed', String(!isStats && !isClients && activeListMode === 'grid'));
      toggleBtn.title = (isStats || isClients)
        ? `Return to ${activeListMode === 'grid' ? 'Grid' : 'Table'} View`
        : `Switch to ${activeListMode === 'grid' ? 'Table' : 'Grid'} View`;
    }
    if (toggleIcon) toggleIcon.innerHTML = VIEW_TOGGLE_ICONS[activeListMode] || VIEW_TOGGLE_ICONS.table;
    if (toggleLabel) toggleLabel.textContent = activeListMode === 'grid' ? 'Grid' : 'Table';
    if (analyticsBtn) {
      analyticsBtn.classList.toggle('active', isStats);
      analyticsBtn.setAttribute('aria-pressed', String(isStats));
    }
    if (viewClientsBtn) {
      viewClientsBtn.classList.toggle('active', isClients);
      viewClientsBtn.setAttribute('aria-pressed', String(isClients));
    }

    const statusFilterDropdown = $('#statusFilterDropdown');
    const dateFilterGroup = $('.date-filter-group');
    const projectSearchWrapper = dom.searchInput
      ? dom.searchInput.closest('.search-wrapper')
      : $('.controls-card > .search-wrapper');
    if (statusFilterDropdown) statusFilterDropdown.style.display = isClients ? 'none' : '';
    if (dateFilterGroup) dateFilterGroup.style.display = isClients ? 'none' : '';
    if (projectSearchWrapper) projectSearchWrapper.style.display = isClients ? 'none' : '';

    $$('.view-panel').forEach(p => p.classList.remove('active'));
    const ap = $('#' + effectiveView + 'View');
    if (ap) ap.classList.add('active');
  }

  function renderAll() {
    const list = getFilteredProjects();
    const effectiveView = getEffectiveView();
    if (effectiveView === 'table') {
      renderTable(list);
    } else if (effectiveView === 'grid') {
      renderGrid(list);
    } else if (effectiveView === 'stats') {
      renderStats(list);
    } else if (effectiveView === 'clients' && T.clients && typeof T.clients.renderClients === 'function') {
      T.clients.renderClients();
    }
    updateHeaderBadge();
    if (T.reminders && typeof T.reminders.renderReminders === 'function') {
      T.reminders.renderReminders();
    }

    syncStatusFilterUI();
    syncActiveViewUI();

    if (dom.searchClearBtn && dom.searchInput) {
      dom.searchClearBtn.style.display = dom.searchInput.value ? 'block' : 'none';
    }
    if (T.mobile && typeof T.mobile.sync === 'function') {
      T.mobile.sync();
    }
  }

  // Inline HTML event handlers
  window.toggleCompletedProjects = function () {
    state.showCompletedProjects = !state.showCompletedProjects;
    renderAll();
  };

  window.toggleExpenseAccordion = function (titleEl) {
    const isCollapsed = titleEl.classList.toggle('collapsed');
    titleEl.setAttribute('aria-expanded', String(!isCollapsed));
    const list = titleEl.nextElementSibling;
    if (list) list.classList.toggle('hidden-exp');
  };

  window.toggleStatusNavbar = function (e, id) {
    e.stopPropagation();
    const all = $$('.status-navbar-popup');
    const tgt = document.getElementById('statusNav_' + id);
    all.forEach(p => { if (p !== tgt) p.classList.remove('open'); });
    if (tgt) tgt.classList.toggle('open');
  };

  window.updateProjectStatus = async function (id, st) {
    const p = state.projects.find(x => x.id === id);
    if (p && p.status !== st) {
      p.status = st;
      if (st === 'pending') p.pendingDate = getLocalTodayISO();
      p.updatedAt = Date.now();
      await saveProject(p);
      renderAll();
      if (dom.paymentsModalOverlay && dom.paymentsModalOverlay.classList.contains('open') && T.modals) {
        T.modals.renderPaymentsModal();
      }
      showToast('Status changed to ' + (STATUS[st] ? STATUS[st].label : st));
    }
  };

  T.render = {
    renderStatusPickerHTML,
    renderProjectTableRow,
    renderProjectMobileCard,
    renderProjectGridCard,
    updateCompletedDrawerSection,
    renderTable,
    renderGrid,
    buildPieSlicePath,
    setPieHighlight,
    renderStatusPieChart,
    renderStats,
    updateHeaderBadge,
    syncStatusFilterUI,
    closeStatusFilterDropdown,
    syncActiveViewUI,
    renderAll
  };
  T.renderAll = renderAll;
})(window);
