# Explorer desktop rollout, finished

This is a record of finished work. For current instructions, read the [implementation guide](../implementation.md).

**Design approved.** Start from the [Phase 7 desktop](implementation.md#phase-7-handoff) on `codex/beta`. The [brief](../first-release.md#desktop-redesign) records decisions. Use [Explorer](../design/README.md#explorer-desktop-study) for layout, the [existing appearance references](../design/README.md#phase-7-appearance) for Rosewood and the [comparison](../design/explorer-audit.md) to catch behavior the prototypes omit. Phone redesign remains Phase 8 of the original handoff.

The first review should answer one question. Can a traveler see as many readable days as before while keeping trip actions, save status and recovery within reach? Settle that before reworking individual tabs.

## How to review each stage

- Follow the [preparation checklist](../implementation.md#before-editing). Capture matching before and after screenshots with fictional data. Include 1440 × 900, 1280 × 800 and 1024 × 640. Check narrow fallback at 800 px and phone access at 390 × 844. Use the short Kyoto example and the six-traveler Singapore and Japan scenario. Record the measured day count, scroll position and active traveler where applicable.
- Keep React components and existing permissions, IDs, model validation and planning operations. No schema changes are anticipated. Keep preferences personal. Never copy sample names, array indexes, fixed flight arithmetic or simulated saves into application logic.
- Run relevant Playwright specs and type checking. Compare browser captures against the approved studies. Fix and verify clear defects. Discuss subjective departures first.
- Present the working flow, screenshots, tests and remaining issues for review before moving on. Keep each stage independently reviewable. Follow the [beta workflow](../../AGENTS.md#release-workflow) for releases. Approval of the design does not authorize production.

### Impeccable review schedule

The completed critiques are listed below. Follow the [review policy](../../AGENTS.md#impeccable-review) when the user explicitly requests Impeccable.

| Stage | Review |
| --- | --- |
| 1 · Workspace, navigation and Appearance | The [focused Impeccable critique](explorer-stage-1.md#focused-impeccable-review) is complete. Reuse its findings. |
| 2 · Calendar and Library | The [focused Impeccable critique](explorer-stage-2.md#review-and-fixes) is complete. Reuse its findings. |
| 3 · Activities | The [focused Impeccable critique](explorer-stage-3.md#focused-review-and-fixes) is complete. Reuse its findings. |
| 4 · Accommodation | The [focused Impeccable critique](explorer-stage-4.md#focused-review-and-fixes) is complete. Reuse its findings. |
| 5 · Transport | The [focused Impeccable critique](explorer-stage-5.md#focused-review-and-fixes) is complete. Reuse its findings. |
| 6 · Integrated desktop | The [integrated Impeccable critique](explorer-stage-6.md) across all three themes is complete. Reuse its findings. |

## 1. Workspace, navigation and Appearance

Start with [Planner](../../components/planner/Planner.tsx), [Appearance](../../components/planner/Appearance.tsx), [workspace layout](../../app/workspace.css) and [theme tokens](../../app/appearance.css). Keep Daybreak as default and retain Rosewood. Add Explorer inside Appearance. Use one compact trip header and an accessible icon rail. Switch to labeled top tabs when the rail would cost a readable day. Keep the navigation stable when the Library opens or closes.

**Review** the [group calendar](../design/prototypes/explorer.html#group) at each width. Compare the same working date with the Library open, closed and an editor alongside. Test long names, zoom, keyboard labels, light and dark modes, failed preference storage and theme changes mid-draft. Verify trip switching, save destination, Undo, Redo, Resume, account, sharing and Legend. Start with the workspace and appearance specs.

**Decision at review** — Measure the prototype’s 176 px day width against real split cards, time labels and booking marks. Choose the minimum from those captures before finalizing the grid.

## 2. Calendar and Library

Adapt [Agenda](../../components/agenda/Agenda.tsx), [cards](../../components/agenda/AgendaCard.tsx), [Library](../../components/library/Library.tsx) and [settings](../../components/agenda/AgendaSettings.tsx). Combine search and type selection with separated rows, relevant creation actions and keyboard scheduling. Keep visible Focus, traveler selection, day count, Grid / List and View. Preserve precision, local dates, day overview, nested outings and booking warnings.

**Review** saving two identically named ideas, assigning one to Anytime, dropping it onto the grid for one hour and moving it by keyboard. Verify identity, duration, warning preferences, Undo and reopening. Compare Everyone with each personal view during parallel plans and shared lunch. Exercise agenda, traveler, split, attendance and time-zone specs.

## 3. Activities

Update [ActivityCollection](../../components/library/ActivityCollection.tsx) and [row logic](../../components/library/activityRows.ts) using the [list](../design/prototypes/explorer.html#japan-activities) and [regional groups](../design/prototypes/explorer.html#japan-region-activities). Keep compact stacked Location and Category values, Interest hearts and an accessible calendar-plus action. Reuse filters, gallery, selection, sorting, column preferences and bulk edits.

**Review** single and multiple regions, unassigned entries, search narrowing to one group, collapsed groups and duplicate names. Preserve grouping preferences independently from hotels. Check that clearing filters restores the preferred grouping, scheduling targets the correct idea and bulk actions affect only the selection. Run activity-entry and group-edits specs.

## 4. Accommodation

Use [TripLogistics](../../components/stays/Accommodation.tsx), [coverage](../../lib/accommodation.ts), [StayEditor](../../components/stays/StayEditor.tsx) and [StayOptions](../../components/stays/StayOptions.tsx). Follow the [night strip and saved hotels](../design/prototypes/explorer.html#group-stays). Wrap after seven dates. Show itinerary status, cancellation terms and nightly price. Group by saved region alphabetically. Keep distinct reservations selectable.

**Review** opening the same four-night stay across a week boundary from either row and its Booked action. Test two bookings at one hotel. Cycle through several gaps from the earliest, wrap, fill them and verify the shortcut disappears. Recheck after traveler changes, a qualifying overnight journey, a manual override and an undecided comparison. Verify drag, resize, backups, deadlines, quote changes and original confirmations with accommodation and attendance specs.

**Approved** — Keep dated hotel comparisons without a three-hotel limit.

## 5. Transport

Apply the [departure layout](../design/prototypes/explorer.html#group-transport) to [Transport](../../components/transport/Transport.tsx). Keep [JourneyEditor](../../components/transport/JourneyEditor.tsx) and [journey calculations](../../components/transport/journeyDraft.ts). Group by departure date and align mode, endpoints, local times, elapsed time, transfers, status and actions. Show next-day arrivals explicitly. Include intended departures without tickets. Remove the dedicated “Needs a time” section while keeping untimed and partial journeys searchable and editable through the Library.

**Review** the overnight flight, a same-day return, an untimed route and a multi-leg connection with different passengers. Change one leg and check elapsed time, transfer warnings, overnight coverage and the original ticket after reload. Run transport, time-zone and attendance specs.

**Approved** — Keep the departure layout and the existing Library workflow for untimed journeys.

## 6. Integrated desktop review and beta handoff

Use the [original Phase 7 scenarios](implementation.md#7-integrated-review) for the single Stage 6 critique. Follow the [verification instructions](../../README.md#verify-changes) for type checking, production build and the full Playwright suite with the local cloud fixture. Exercise two trips, drafts, failed saves, recovery, public reading, invited editing, competing changes and link revocation. Verify public data excludes private details. Record any hosted checks that remain unverified.

Present the tested beta commit, matching preview, outstanding issues and screenshots in all three themes. Keep the phone navigation and after-trip default open for the separate phone phase. Wait for explicit approval of that exact beta revision before production.
