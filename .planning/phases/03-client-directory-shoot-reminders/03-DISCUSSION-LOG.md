# Phase 3: Client Directory & Shoot Reminders - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 3-Client Directory & Shoot Reminders
**Areas discussed:** Client Data Model & Linking, Client Directory & Shoot Reminders UI

---

## Client Data Model & Linking

| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated `public.clients` table (`(user_id, id)` PK + RLS) + nullable `client_id` on `projects` & `invoices` | Multi-tenant relational table with offline cache + tombstones and non-breaking nullable linking | ✓ |
| Single JSON blob in `studio_kv` (`clients:list`) | No new SQL table; coarser sync granularity | |
| You decide | Defer choice to agent | |

**User's choice:** Accept recommended: Dedicated `public.clients` table with `(user_id, id)` RLS + nullable `client_id` on `projects` & `invoices`

---

## Client Directory & Shoot Reminders UI

| Option | Description | Selected |
|--------|-------------|----------|
| Dedicated `Clients` view tab in Tracker header + saved-client selector in Project Modal and Invoice Studio | Roomy workspace for searching/editing clients; adds 4th view tab | ✓ |
| Clients Directory modal/drawer launched from Tracker header | Keeps 3 view tabs unchanged; tighter modal space | |

| Option | Description | Selected |
|--------|-------------|----------|
| Header Bell button with count badge opening a Reminders Tray | Always 1 click away without taking vertical workspace height | ✓ |
| Collapsible Reminders Banner above Tracker views | Immediately visible on load; uses vertical space | |

**User's choice:** Dedicated `Clients` view tab + Header Bell button opening Reminders Tray

---

## Decided autonomously

[auto] [Reminder State (QOL-02)] — Q: "How should reminder lead-time preferences and dismissed/acknowledged reminder IDs be persisted?" → Selected: "Store per-user JSON under studio_kv (reminders:prefs, e.g. { leadDays: 3, dismissed: {} }) mirrored in user-namespaced localStorage" (reversible technical — decided autonomously: single KV key read/written via existing StudioDB.storeGet and storeSet)
[auto] [Reminder Classification (QOL-02)] — Q: "Which projects trigger shoot/delivery reminders?" → Selected: "Non-completed (status !== completed) projects with valid startDate or endDate: overdue when date < today, upcoming when within leadDays (0..leadDays)" (reversible technical — decided autonomously: pure client filter calculation over existing projects array)

## the agent's Discretion

Client form fields, auto-populate mappings, reminder badge styling, and test harness structure.

## Deferred Ideas

None.
