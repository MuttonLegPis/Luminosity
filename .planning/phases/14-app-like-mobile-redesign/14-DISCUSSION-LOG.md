# Phase 14: App-Like Mobile Redesign - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-30
**Phase:** 14-app-like-mobile-redesign
**Areas discussed:** Tracker Bottom Bar & Header, Tracker Cards & Full-Screen Forms, Invoice Studio Mobile Flow, Admin, Portal & Mockup Approval

---

## Tracker Bottom Bar & Header

### Q1: Which tabs should live in Tracker's bottom tab bar at <= 768px?
| Option | Description | Selected |
|--------|-------------|----------|
| Projects · Clients · Analytics · Invoices | 4 bottom tabs; collapses Table/Grid into mobile Projects card list and replaces desktop Invoices edge-strip with a 1-tap tab | ✓ |
| Projects · Clients · Analytics | 3 view tabs; keep Invoice Studio as a top header button | |
| Projects · Clients · Analytics · More | 4 bottom tabs where "More" opens a sheet for Invoices, Data/Export, Sound, and Sign out | |
| You decide | Pick the cleanest mobile app navigation layout | |

**User's choice:** Projects · Clients · Analytics · Invoices

### Q2: Where should the primary "+ New Project" / "+ Add Client" button live on mobile?
| Option | Description | Selected |
|--------|-------------|----------|
| Context-aware Floating Action Button (FAB) | Gold "+" button above bottom-right of the tab bar (adds Project on Projects tab, Client on Clients tab; hidden on Analytics) | ✓ |
| Compact "+" button in the top app bar | Stays out of the way of scrolling cards and never overlaps bottom cards | |
| Raised center "+" button in the bottom tab bar | 5 slots (Projects · Clients · + · Analytics · Invoices) | |
| You decide | Match standard Android/mobile app ergonomics | |

**User's choice:** Context-aware Floating Action Button (FAB)

### Q3: What should stay in Tracker's compact mobile top app bar vs. move into an overflow menu?
| Option | Description | Selected |
|--------|-------------|----------|
| Brand/Title + Cloud dot + Reminders bell + Overflow menu (⋯) | Keeps the top bar clean; "⋯" opens a bottom sheet with Sound toggle, Data & Export, and Sign out (shortcuts hidden on mobile) | ✓ |
| Icon-only top bar | Keep Cloud dot, Reminders bell, Sound, Data & Export, and Sign out as compact icon buttons with no overflow menu | |
| Minimal top bar (Brand + Reminders bell + ⋯) | Cloud status lives inside the "⋯" menu and only surfaces as a top banner when offline/error | |
| You decide | Balance cleanliness and quick access | |

**User's choice:** Brand/Title + Cloud dot + Reminders bell + Overflow menu (⋯)

### Q4: How should the KPI summary cards and search/filters appear on Tracker's mobile Projects tab?
| Option | Description | Selected |
|--------|-------------|----------|
| Horizontal snap-scrolling KPI strip + compact search & filter/sort chips | Keeps key numbers glanceable in one row so project cards appear immediately above the fold | ✓ |
| Compact 2x2 KPI grid that scrolls away + search bar and filter chips below | 2x2 KPI grid above list | |
| Projects tab is list-first (Search + filter chips + cards only) | Full KPIs live on the Analytics tab on mobile | |
| You decide | Optimize for above-the-fold readability on 360px–390px screens | |

**User's choice:** Horizontal snap-scrolling KPI strip + compact search & filter/sort chips

---

## Tracker Cards & Full-Screen Forms

### Q1: What info and direct actions should appear on each mobile Project card?
| Option | Description | Selected |
|--------|-------------|----------|
| Scannable card + Payments & Invoice quick buttons + ⋯ menu | Shows Title, Client, tappable Status pill, Dates, Total/Balance bar; tapping the card edits, while Payments & Official Invoice are 1 tap away (Summary & Delete in ⋯) | ✓ |
| Clean card (tap card for action sheet) | Shows Title, Client, Status pill, Dates, and Balance bar only; tapping opens an action sheet | |
| Full 4-button action footer on every card | Edit, Payments, Invoice, and Delete all shown directly at the bottom of each card | |
| You decide | Optimize for 1-handed thumb reach without clutter | |

**User's choice:** Scannable card + Payments & Invoice quick buttons + ⋯ menu

### Q2: How should mobile Client cards be structured on the Clients tab?
| Option | Description | Selected |
|--------|-------------|----------|
| Compact Client cards with 1-tap Call/Email + Edit/Delete | Shows Name, Company, project count & total, tappable tel:/mailto: chips, and clean Edit/Delete buttons | ✓ |
| Simple list rows | Name, Company, and project count; tap the row to open full-screen Client Edit/Details | |
| Card with ⋯ menu | Shows Name, Company, contact info, and stats; Edit/Delete tucked into a ⋯ menu | |
| You decide | Keep Clients fast to scan and contact from a phone | |

**User's choice:** Compact Client cards with 1-tap Call/Email + Edit/Delete

### Q3: How should Tracker's forms, ledgers, trays, and confirm dialogs present on mobile?
| Option | Description | Selected |
|--------|-------------|----------|
| Full-screen for forms & ledgers + bottom sheets for trays & confirms | Project Form, Client Form, Payment Ledger, and Financial Summary take 100dvh with sticky header/footer; Reminders, Data/Export, Overflow, and Confirm slide up as bottom sheets | ✓ |
| Full-screen for all modals & trays | Everything except small Confirm dialogs opens full-screen | |
| Rounded bottom sheets everywhere | Tall ~92dvh sheets for forms/ledgers, compact bottom sheets for trays and confirms | |
| You decide | Match native Android Material/app sheet conventions | |

**User's choice:** Full-screen for forms & ledgers + bottom sheets for trays & confirms

### Q4: How should the "Completed & Paid" drawer and Analytics view adapt on mobile?
| Option | Description | Selected |
|--------|-------------|----------|
| Keep collapsible Completed & Paid drawer + single-column Analytics cards | Preserves desktop mental model (collapsed by default with count badge), and stacks Analytics cards full-width on mobile | ✓ |
| Replace Completed drawer with a filter chip on mobile | Active projects show by default; tap "Completed" chip to see completed projects | |
| You decide | Keep behavior consistent with desktop while fitting 360px–390px cleanly | |

**User's choice:** Keep collapsible Completed & Paid drawer + single-column Analytics cards

---

## Invoice Studio Mobile Flow

### Q1: At <= 768px, how should Invoice Studio's bottom tab bar organize its views?
| Option | Description | Selected |
|--------|-------------|----------|
| 4-tab bottom bar: Edit · Preview · Saved · Defaults | Flattens the old 2-level switcher into 1-tap bottom tabs; top app bar has [← Tracker], title, and sound/cloud controls | ✓ |
| 3-tab bottom bar: Edit · Preview · Saved | Defaults opens via a gear icon (⚙) in the top app bar | |
| 3-tab bottom bar: New · Defaults · Database | Keeps a top/floating Preview toggle button for the A4 sheet | |
| You decide | Pick the most intuitive mobile invoice workflow | |

**User's choice:** 4-tab bottom bar: Edit · Preview · Saved · Defaults

### Q2: Where should Save, Export PDF, Print, and New Draft live on Invoice Studio's mobile Edit and Preview tabs?
| Option | Description | Selected |
|--------|-------------|----------|
| Contextual sticky action bar above the bottom tabs | On Edit: Save + Preview; on Preview: Export PDF (primary) + Print + New draft, always within thumb reach | ✓ |
| Inline scrolling actions | Keep Save/Clear at the bottom of the Edit form and stage toolbar at the top of Preview | |
| Top-bar primary action | Put Save in the top app bar on Edit and Export PDF in the top app bar on Preview | |
| You decide | Optimize for quick invoicing on a phone | |

**User's choice:** Contextual sticky action bar above the bottom tabs

### Q3: How should the Saved (Database) tab display saved invoices at <= 768px?
| Option | Description | Selected |
|--------|-------------|----------|
| Saved invoice cards + compact Export/Backup bar | Converts the database table into mobile cards (ID, Client, Date, Total, Load & Delete) matching Tracker's card style, with CSV/Backup actions in a compact top row or ⋯ sheet | ✓ |
| Horizontal-scrolling table | Keep the existing table layout with touch scrolling and Export/Backup buttons below | |
| You decide | Match Tracker's mobile card language | |

**User's choice:** Saved invoice cards + compact Export/Backup bar

### Q4: Which tab should Invoice Studio open on first on mobile?
| Option | Description | Selected |
|--------|-------------|----------|
| Smart default | Open on Preview when arriving via Tracker "Official Invoice" handoff (ready to check & export immediately), and open on Edit when opening Invoice Studio directly | ✓ |
| Always open on Edit | Let the user review/adjust fields before tapping Preview | |
| Always open on Preview | Show the live A4 sheet first on every mobile visit | |
| You decide | Optimize for the most common phone invoicing flow | |

**User's choice:** Smart default (Preview on handoff, Edit on direct visit)

---

## Admin, Portal & Mockup Approval

### Q1: How should the Admin console (/admin) structure Users and Provisioning at <= 768px?
| Option | Description | Selected |
|--------|-------------|----------|
| 2-tab bottom bar (Users · Add User) | Users tab shows mobile account cards (Reset, Suspend/Activate, Delete); Add User tab is a focused provisioning form; top bar has Brand, Refresh & Lock | ✓ |
| Single Users view + gold "+" FAB | No bottom tab bar on Admin; tapping "+" opens the Provision User form as a full-screen sheet | |
| Single scrolling screen | Provision form on top, User cards below, no bottom bar or sheets | |
| You decide | Pick what fits MOB-04 best | |

**User's choice:** 2-tab bottom bar (Users · Add User)

### Q2: How should the Portal login screen feel on a phone (<= 768px)?
| Option | Description | Selected |
|--------|-------------|----------|
| Full-bleed app launch screen | Borderless obsidian canvas with centered brand header, 48px+ touch inputs, full-width primary button, and 100dvh keyboard-safe scrolling (no bottom tab bar) | ✓ |
| Bottom-anchored login sheet | Brand hero in the upper space with the login form in a rounded dark sheet at the bottom | |
| Refined centered card | Keeps the desktop bordered card look, tuned for 360–390px spacing and 100dvh keyboard safety | |
| You decide | Make Portal feel like a native dark-mode studio app on launch | |

**User's choice:** Full-bleed app launch screen

### Q3: What visual style should anchor the mobile app chrome (top bar, bottom tab bar, cards, sheets) across all four screens?
| Option | Description | Selected |
|--------|-------------|----------|
| Frosted obsidian glass chrome + warm gold active accent | Translucent blurred top/bottom bars, gold active tab pill, elevated dark cards, and env(safe-area-inset-*) padding for gesture bars | ✓ |
| Solid matte obsidian chrome | Opaque dark top/bottom bars with crisp 1px borders and gold active state | |
| You decide | Match Luminosity's existing obsidian & gold tokens cleanly | |

**User's choice:** Frosted obsidian glass chrome + warm gold active accent

### Q4: For MOB-01, how do you want to review the mobile mockups before any mobile code is written?
| Option | Description | Selected |
|--------|-------------|----------|
| Interactive HTML/CSS phone-frame mockups + 14-UI-SPEC.md | Clickable 390px phone frames you can open in your browser (or phone) to tap through Tracker, Invoices, Admin, and Portal before approving | ✓ |
| Static rendered mockup images (PNG) + 14-UI-SPEC.md | Visual images of each screen to inspect and approve | |
| Detailed 14-UI-SPEC.md with structured wireframes only | Fastest review, no separate HTML/image mockups | |
| You decide | Pick the clearest approval format for MOB-01 | |

**User's choice:** Interactive HTML/CSS phone-frame mockups + 14-UI-SPEC.md

---

## the agent's Discretion

- Exact CSS token names, spacing rhythm, icon SVGs, and transition timing curves for the frosted obsidian glass bars, FAB, and bottom sheets
- CSS file organization (existing stylesheets vs. shared `mobile.css`) while keeping `> 768px` unchanged and `script-src 'self'` CSP clean
- Exact touch-gesture details (swipe-to-dismiss vs. backdrop tap + close handle) and A4 sheet scaling math on Invoice Preview

## Deferred Ideas

None — discussion stayed within phase scope.
