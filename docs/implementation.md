# ItinIt desktop implementation handoff

**Start with Phase 1.** The MVP already runs. This handoff records an approved design direction and planned work. It does not mean the redesign has shipped. Work in the existing React and TypeScript app. Keep each phase reviewable on beta.

## First message for a fresh Codex chat

> Implement Phase 1 of docs/implementation.md on codex/beta. Read AGENTS.md, README.md, PRODUCT.md, DESIGN.md, GLOSSARY.md, docs/first-release.md and docs/design/README.md. Open the archived agenda screenshot and integrated prototype. Keep the current data and traveler workflows working. Compare the implemented desktop against the references and test the phase’s acceptance checks. Review the actual implementation with Impeccable after it exists. Commit, push and verify beta following AGENTS.md. Stop before production and report what remains.

## Before editing

1. Check the branch, fetch origin and inspect local changes. Follow the [release workflow](../AGENTS.md#release-workflow). Preserve uncommitted work. Read the relevant installed Next.js guides before writing code.
2. Read [product context](../PRODUCT.md), [the brief](first-release.md), [terminology](../GLOSSARY.md) and [design direction](../DESIGN.md). Use the [interactive references](design/README.md) as visual evidence. Resolve contradictions in favor of explicit traveler decisions, including the simplicity principle. Leave open decisions visible.
3. Run the existing planner with the fictional Kyoto trip. Record the pre-change behavior on desktop and phone. Review the data boundary before changing any persisted shape. Follow the [README](../README.md) and [cloud setup](cloud.md).
4. Keep one shared source of trip data. Normalize, validate references and migrate older data at [lib/model.ts](../lib/model.ts). Apply edits and resolve concurrent changes in [lib/planning.ts](../lib/planning.ts). Check [lib/cloud.ts](../lib/cloud.ts), application routes and Supabase migrations for any new persisted fields. Keep per-traveler view preferences out of public trip data.

## Phases and acceptance checks

### 1. Workspace and navigation

Start in [Planner](../components/Planner.tsx), [Library](../components/Library.tsx), [Agenda](../components/Agenda.tsx), [global styles](../app/globals.css) and [agenda styles](../components/agenda.css). Establish shared typography, color, spacing, focus, field, selection and save-state styles. Unify the trip header, tabs, Legend and save status. Put the switchable, collapsible sidebar on the left and reserve an adaptable editor area on the right. Use the existing views and editors until their individual phases. Preserve all existing actions, access controls and real data.

- Open directly to the agenda. Reach each full tab in one click. Switch Activities, Stays and Transport in place. Use Expand and return without losing the working day, search or filters.
- Show unplanned ideas first and make General a small labeled-for-assistive-technology icon beside Expand. Expose existing routines here. Preserve sidebar creation versus calendar move behavior. Follow later phases for new entry types.
- Use Grid / List placement as a layout reference. Add new controls only with working behavior. Do not ship placeholder actions or hardcoded trip data.
- Compare the shared shell with the [agenda](design/screenshots/agenda.png) at 1440 × 900 and 1280 × 800. Verify keyboard focus, narrow-screen fallback, scroll alignment and existing trip tabs. Keep the phone usable through every phase.

### 2. Activities and visit editing

Use [Library](../components/Library.tsx), [Forms](../components/Forms.tsx), [ActivityPicker](../components/ActivityPicker.tsx) and [ActivityInterest](../components/ActivityInterest.tsx). Implement one-name creation, Recently added, inline editing, sortable and filterable views, and an editable right panel. Make saved activity and individual visit edits distinct. Keep booking details private.

- Add two names with a conflicting filter. Both remain visible once, newest first. Keyboard-switch rows and verify draft handling. Schedule one activity twice. Changing its default duration leaves both visits intact.
- Edit one visit’s notes and times. Confirm only that visit changes. Check warning and cancellation for a booked move, then reopen the trip. Verify failed edits retain input. Cover these flows in [activity entry tests](../tests/activity-entry.spec.ts).

### 3. Agenda and cards

Implement Grid / List, horizontal and vertical zoom, stable Stay row, personal card preferences with samples, Focus mode, gaps and Now. Preserve region nesting, alternative slots, split paths and visible booking protection. Use [agendaDrag](../components/agendaDrag.ts) and the existing move paths.

- Compare both views for an early train, a late visit, two overlapping activities, an overnight stay and a day trip. Verify keyboard and touch alternatives. Reopen another trip and check preferences have the intended scope. Exercise [agenda](../tests/agenda-backlog.spec.ts), [split](../tests/split-paths.spec.ts) and [clock](../tests/time-zones.spec.ts) cases.

### 4. Accommodation

Build date-based coverage and separate saved properties from dated stays using [TripLogistics](../components/TripLogistics.tsx) and the shared editor. Include optional quotes, comparisons, deadlines, overrides and in-transit coverage. Coordinate the overnight inference with Phase 5. Resolve the clock and undecided coverage questions in the brief first.

- Add a property by name. Fill two nights. Move the whole stay and then shorten it. Verify coverage, cost and warning changes before saving. Compare three hotels, choose one and retain the others with their own quotes and reservations. Test a day trip with an unchanged hotel, a final checkout and an overnight transport override.

### 5. Transport

Build the chronological journey list and sidebar, mode-specific editor, untimed journeys, gap entry and optional connections. Reuse [TicketTimes](../components/TicketTimes.tsx), [TimeZoneField](../components/TimeZoneField.tsx) and [time zone logic](../lib/timeZones.ts). Support existing custom modes and ticket details through migration.

- Add an untimed train and time it later. Change one leg and verify the other leg, elapsed time, layover and confirmation. Show the affected route in each change summary. Reject impossible connections without losing entered data. Test landing in another zone, a repeated hour and overnight travel.

### 6. Group edits and recovery

Implement deliberate multi-selection, bulk changes and session-only personal Undo / Redo. Decide initial bulk fields before building. Check that cancel leaves everything unchanged, a region or split carries each child once, intentional overlaps are still possible and one undo restores a whole change. Reconcile a concurrent edit without erasing someone else’s work.

### 7. Integrated review

Run Impeccable critique against the working desktop after implementation. Give it a real route and fictional data. Walk through a simple weekend and a complex multi-city trip. Prioritize lost edits, misleading save states, inaccessible actions and booking integrity. Review the [known prototype gaps](design/README.md#prototype-limitations-to-test-explicitly) and compare screenshots. Record findings separately from approved requirements.

### 8. Phone experience

Design the chronological agenda around today during the trip and the first day before departure. Resolve after-trip defaults and day navigation. Check a shared trip, narrow screens, touch moves and keyboard operation. Keep AI imports and map integration out of these phases until explicitly reprioritized.

## Verify and hand off each phase

- Run the [verification commands](../README.md#verify-changes). Use the relevant Playwright suites while iterating. Run the full suite for integration. Keep assertions about traveler outcomes when updating selectors. Exercise the ordinary two-trip flow and applicable sharing and split checks in [AGENTS.md](../AGENTS.md#development).
- Inspect the actual UI. Check both appearances, long names, zoom, keyboard navigation, submission failures, rapid repeat edits and reopening. Compare before and after. Record actual results, gaps and the next phase in the handoff.
- Fetch before pushing. Match local beta and remote beta, verify the deployed SHA and test the changed experience on beta. Give the reviewer the commit and preview. Production requires separate explicit approval for that revision.

## Impeccable

The original checkout has Impeccable 4.13.8 installed at `.agents/skills/impeccable`. The installation stays local. For a new checkout, use the Codex skill installer with [pbakaus/impeccable at the reviewed revision](https://github.com/pbakaus/impeccable/tree/98f0b42c348da5d7beb45b7f438b8cb98d397e90/.agents/skills/impeccable), path `.agents/skills/impeccable`, and the project’s `.agents/skills` as destination. Check launcher execute permissions and verify its version. No automatic hooks are required.

Use the approved design as the starting point. After the first working shell is reviewed, run `$impeccable document` to capture implemented tokens and components. Keep the full critique for implemented flows. The interrupted prototype review was exploratory.
