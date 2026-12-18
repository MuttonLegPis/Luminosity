# Phase 4: Mobile Experience, Navigation Flow & Audio Feedback - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 4-Mobile Experience, Navigation Flow & Audio Feedback
**Areas discussed:** Invoice Studio Mobile Layout, UI Audio Default

---

## Mobile Layout & UI Audio Preferences

| Option | Description | Selected |
|--------|-------------|----------|
| Mobile Segmented Switcher (Editor/Database/Settings vs scaled A4 Preview) | Keeps each pane full-screen on phones without long scrolling | ✓ |
| Stacked Vertical Flow | Sidebar controls above scaled A4 Preview in one continuous scroll | |
| You decide | Defer choice to agent | |

| Option | Description | Selected |
|--------|-------------|----------|
| Enabled by default with persistent mute toggle | Plays subtle low-volume tones after first gesture; 1-click mute | ✓ |
| Muted by default with persistent enable toggle | Silent until explicitly toggled on | |
| You decide | Defer choice to agent | |

**User's choice:** Mobile Segmented Switcher; Enabled by default with persistent mute toggle

---

## Decided autonomously

[auto] [Audio Engine (QOL-05)] — Q: "How should UI audio feedback be synthesized?" → Selected: "Zero-dependency Web Audio API synthesizer (assets/js/audio.js, window.LuminosityAudio) generating subtle low-gain tones (login, save, delete, export, reminder, nav) lazily unlocked on first user gesture and safely no-oping when AudioContext is unavailable" (reversible technical — decided autonomously: self-contained IIFE module with zero external dependencies)
[auto] [Safe Invoice Handoff (QOL-04)] — Q: "How should Official Invoice handoff survive page reloads without losing staged drafts?" → Selected: "Keep invoiceApp:incoming_project in user-namespaced localStorage with stagedAt and clear it only after StudioDB.storeSet(invoice:draft) commits, plus expose mobile-friendly header navigation links between Portal, Tracker views, and Invoice Studio and persist active Tracker tab hash" (reversible technical — decided autonomously: isolated to handoff staging/consumption in tracker-modals.js and invoices.js)
[auto] [Portal & Tracker Mobile (QOL-03)] — Q: "How should Portal, Admin, and Tracker viewports eliminate horizontal overflow and clipping?" → Selected: "Fix index.html/admin.html min-height: 100dvh overflow-y: auto clipping, wrap Tracker header controls cleanly with mobile-accessible Invoice Studio link, size #remindersTray as a full-width mobile sheet, and enforce 44px touch targets" (reversible technical — decided autonomously: scoped responsive CSS media queries and header nav link)

## the agent's Discretion

Web Audio synthesis parameters, A4 scaling math, mobile navigation placement, and test harness structure.

## Deferred Ideas

None.
