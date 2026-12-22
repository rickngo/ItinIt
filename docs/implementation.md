# ItinIt desktop implementation handoff

**The Explorer desktop is ready for beta review.** See the [integrated review](explorer-stage-6.md) for fixes and verification across all three themes and the [Explorer rollout](explorer-plan.md) for the earlier stages. The Phase 7 handoff below records the previous baseline. Phase 8 has not started. The phone agenda’s day navigation and after-trip default remain open. Production requires separate explicit approval of the reviewed revision.

## Phase 7 handoff

The [desktop review](desktop-review.md) records the initial critique, technical audit, design rationale, fixes and limitations separately from the [confirmed brief](first-release.md). Two independent reviewers assessed the fictional planner at `/`. The simple weekend and two-week multi-city cases exposed 15 issues. The main risks were losing drafts, losing a confirmation while reviewing alternatives, confusing a moved plan with a reservation and losing keyboard focus during entry.

- [Appearance](../components/Appearance.tsx) switches between [Daybreak and Rosewood](design/README.md#phase-7-appearance) across the private workspace. Daybreak is the default. Both support the existing light or dark preference. Illustration visibility, theme and color mode stay in this browser. The [day overview](../components/DayPlaces.tsx) opens from a place below a date. A single uninterrupted stay can share one label while keeping the overnight controls.
- [Display](../components/AgendaSettings.tsx) groups zoom, planning hours and card style. Day count, Focus and Grid / List stay on the desktop toolbar. The [Library heading](../components/CollectionHeading.tsx) doubles as the type menu, with a plus opposite it for a new activity, stay or journey. [View options](../components/Library.tsx) inside search holds filters, sorting and layout. General is a group in the list. The working day is underlined.
- The [collection headers](../components/CollectionHeading.tsx) put creation on the left. [Workspace tests](../tests/workspace.spec.ts) compare button positions across the full tabs, check the inline name field and verify sidebar keyboard order.
- [Editor sessions](../components/useVisitPanels.ts) keep changed visits, stays and journeys available through × and Resume. Cancel discards the current draft. Drafts last for the open page. Shared activity details still save automatically. Failed edits lead back to the affected field.
- [Private agenda items](../lib/model.ts) derive warnings from existing reservations. Review the booked pottery visit, move it to April 8, then reload. The plan should show April 8 and flag the April 7 reservation. Choosing a different option and returning before saving restores its confirmation. This phase adds no trip fields, public data, permissions or migrations. The ten existing migrations remain required for cloud trips.

Type checking, the optimized build and all 155 Playwright tests passed in Chrome. The suite covers two trips, drag and keyboard moves, reopening multi-night stays, separate plans, group recovery, competing edits, invited editors, anonymous viewing and revocation. The [desktop checks](../tests/desktop-review.spec.ts) cover editing and recovery. The [appearance checks](../tests/appearance.spec.ts) cover switching during a draft, booked alternatives, keyboard access, saved preferences and failed writes. Browser and API checks use fictional sessions and the [local PostgreSQL fixture](../tests/cloudFixture.ts). Hosted Google sign-in, invitation delivery and live changes to access remain unverified. Touch checks use Chrome emulation. Automatic Impeccable hooks stayed disabled.

## Phase 6.5 follow-up — Joining and owner corrections

The earlier beta opened the Kyoto agenda at 1440 × 900 and 390 × 844. **Travelers** worked without a selector. A new editor with no available names had to add themselves manually. The new loader creates and links a traveler once during invitation acceptance when no profiles are available. It retains the name chooser when there are guests to claim. Creators are linked on the first cloud save.

- [Account settings and joining](../components/Account.tsx) support a single name, separate first and last names and a preferred display name. Initials and numeric suffixes distinguish duplicates. Names never grant access. A nonblocking notice flags shared bookings and offers **I'm just helping plan**. Opting out releases the link without deleting the profile. Prior decisions and deliberate unlinks survive reopening.
- Owners can correct a link in [Manage travelers](../components/Travelers.tsx). The review names the affected accounts and profiles. The database enforces owner-only reassignment among current members. Both profiles keep their plans, including when both were already linked. The displaced account keeps its access.
- Apply [migration ten](../supabase/migrations/202612180003_joining.sql) after the previous nine **before enabling this client for cloud trips**. It preserves existing links, decisions and assignments. See [cloud setup](cloud.md#traveler-identity-and-account-linking).

The single focused Impeccable review scored 32/40 before corrections. The source scan and five browser overlays found no flags in scope. The five fixes address stale name recovery, explicit account and traveler wording, pending status, obsolete errors and keyboard retry focus. Chrome checks compared the [approved planner and booking references](design/README.md) and verified the fixes in both appearances at 1440 × 900, 1280 × 800, 1024 × 640, 800 × 640 and 390 × 844. Automatic hooks stayed off.

Type checking, the optimized build and all 142 Playwright checks passed. The [account tests](../tests/traveler-links.spec.ts) include the revised no-available-profiles case. The full suite covered two trips, drag and keyboard moves, multi-night stays, split attendance, competing edits, anonymous viewing and revocation. An isolated PostgreSQL 17 instance ran all ten migrations. Five sessions waiting on the same trip lock added exactly four invited travelers, including one retried load. Two competing owner corrections produced one commit and one conflict with an unchanged trip document. Browser and API checks used fictional sessions and a local PostgREST substitute. Hosted Google sign-in, invitations and live account changes remain unverified.

## Phase 6.5 handoff

This section records the earlier beta. The follow-up above supersedes its first-join behavior and migration count.

The Kyoto baseline opened on the agenda at 1440 × 900 and 390 × 844. The original dialog added guests and the planner inferred identity from a traveler ID. [Manage travelers](../components/Travelers.tsx) now opens from the solo **Travelers** button, the person-plus button or the cloud itinerary selector. Viewing a plan changes only the session selection. The device profile stays with this browser.

- An invited editor can choose an available name, join as a new traveler, decide later or just help plan. The prompt skips trips with no available names. A failed deferral still opens the agenda and offers a retry. **This is me** links an available profile. Switching names requires one confirmation and preserves both itineraries. Owners can unlink anyone and editors can unlink themselves.
- [Deletion review](../lib/planning.ts) separates removed plans from shared visits, hotel nights and journey legs. Unassigned plans for everyone stay on the itinerary. Removing an unlinked traveler preserves other attendees, their reservations and library records. Confirmed bookings require an explicit override. Deletion and link changes stay outside Undo and Redo.
- Apply [migration nine](../supabase/migrations/202612180002_traveler_links.sql) after the first eight **before enabling the cloud client**. Valid legacy links keep the original traveler IDs. The [API](../app/api/trips/route.ts) recomputes roster changes against the reviewed version. Database constraints, trip locks and retired IDs protect links and prevent stale writes from restoring a deleted traveler. Revoking editor access releases the link. See [cloud setup](cloud.md#traveler-identity-and-account-linking).

The single Phase 6.5 Impeccable critique scored 29/40 before corrections. The source check had two typography advisories. Two browser findings concerned wrapping in the new controls. Existing agenda geometry was outside scope. Eight fixes covered failed deferral, booking warnings at the override, duplicate names, repeated guest entry, the solo label, focus after canceling, time zones and shorter instructions. Hooks stayed off. Chrome comparisons used the [archived planner and booking references](design/README.md) in both appearances at 1440 × 900 and 1280 × 800, the 1024 × 640 zoom equivalent, 800 × 640 and 390 × 844. Checks included long names, keyboard navigation, failures and reopening.

Type checking, the optimized build and all 135 Playwright checks passed, including two trips, drag and keyboard moves, multi-night stays and parallel plans. The [account checks](../tests/traveler-links.spec.ts) and [deletion checks](../tests/traveler-deletion.spec.ts) cover optional joining, competing claims, failed switches, unlinking, revocation, reclaiming, protected travelers, booking overrides, attendance exceptions, stale edits and history.

The [local fixture](../tests/cloudFixture.ts) ran all nine migrations in isolated PostgreSQL. Fictional sessions and a loopback service stood in for hosted Auth and PostgREST. Owner, invited editor and unauthorized requests went through the app and database. The public phone view retained shared events, switched between anonymous groups and returned 404 after revocation. The public response excluded identities and private booking data. Hosted sign-in, invitation delivery and live access changes remain unverified.

## Phase 6 handoff

The Kyoto baseline opened on the agenda at desktop and phone widths. It had 17 saved activities, an outing with a visit and a possible stop, and separate one-step Undo actions for research and some visits. Ordinary clicks still open the same editors. [Select](../components/selection.ts), Cmd/Ctrl-click and Shift-click now work across the full Activities collection and the personal agenda. Calendar selection disables dragging, resizing and insertion until the traveler finishes. Escape or Cancel exits. A canceled review keeps the selection.

- [Activity edits](../components/GroupEdits.tsx) apply category, subcategory, region, subregion and suggested duration together. Filters restrict **Select all shown**. Unchanged fields, existing visits and confirmations stay intact. Bulk entry remains deferred.
- [Planning operations](../lib/planning.ts) expand outings and separate plans once, including possible stops and hidden paths. Move the first day, shift timed plans by minutes, duplicate independently or remove from the itinerary. Stays move by whole nights. Copies leave bookings and seats on the originals. Ending separate plans keeps visits by default. [Review](../components/changeReview.ts) includes changed nights, connections, reservations and overlaps. Keep overlap leaves neighboring plans in place.
- [Personal history](../components/Recovery.tsx) is in memory for the current page, editor and trip. Profile changes keep the same editor. Only successful trip writes add a step. Undo and Redo check record contents, dependencies and current permissions. A competing edit blocks reversal and can be skipped. Reloading ends the history. Personal interest, view settings, sharing and account changes stay separate. The [API](../app/api/trips/route.ts) checks reviewed records before merging. No new trip fields, public data or database migration. See [group edits and recovery](cloud.md#group-edits-and-personal-recovery).

The single Phase 6 Impeccable review scored 31/40 before corrections. The source detector flagged three style differences. All browser hits across five states belonged to existing calendar geometry outside the phase. The eight fixes cover storage errors, failed status, validation precedence, separate clear labels, keyboard focus, title alignment, category wording and keyboard hints. Hooks remained disabled. Chrome screenshots compared the approved agenda, Activities and booking references at 1440 × 900 and 1280 × 800, in both appearances, at 1024 × 640, 800 px and the 390 × 844 fallback. Selected rows keep their icons beside their names and the booking decision remains reachable.

Type checking, the optimized build and all 118 Playwright checks passed. The 15 [group edit and recovery checks](../tests/group-edits.spec.ts) cover selection by keyboard and touch, filters, booking decisions, nested plans, independent copies, failed saves, repeated edits and two competing tabs. The full suite also covered the two-trip, drag, keyboard, multi-night stay and separate plan flows.

Isolated PostgreSQL ran all eight migrations. The optimized API accepted an invited editor’s group edit and its reversal around an unrelated owner edit, and rejected stale, unauthorized and malformed requests. A read-only phone view using the fictional public response preserved shared events, switched anonymous groups, withheld private details and returned 404 after revocation. Hosted Google sign-in, invitation delivery and live revocation remain unverified.

## Phase 5 handoff

The Kyoto baseline showed two standalone trains, a separate collection of modes and an editor requiring times. The [journey list](../components/Transport.tsx) now shares search and chronological order with the sidebar. The [editor](../components/JourneyEditor.tsx) opens beside the saved route on desktop and uses the available width on phones. Start on the working day, from a gap or by dragging onto the agenda. A new route starts as a train. Choose a different mode to change the fields or manage a custom mode in place.

- Save a day and route, then reopen or drop the untimed entry to schedule it once. Flights use local airport dates and searchable zones. Walks calculate the end from duration. The [leg fields](../components/LegFields.tsx) keep notes, service details, passengers and confirmations out of the basic flow until relevant.
- **Add connection** continues from the last destination. The [draft](../components/journeyDraft.ts) checks the order of local days and actual instants, including daylight saving changes and the date line. Changes name each route. A booking review preserves the original confirmation. Only consecutive timed legs have a measured connection.
- Each leg can have different passengers. Personal agendas follow their own flights. [Overnight coverage](../lib/accommodation.ts) requires one leg to cover the full midnight–5 am interval in the departure zone for that passenger. Layovers never qualify. Existing hotels and manual overrides stay in place.
- [Journey records](../lib/model.ts) link timed visits and retain private untimed details. Older visits still open independently. [Planning operations](../lib/planning.ts) save the changes together and reject competing edits across connected legs. Apply the [eighth migration](../supabase/migrations/202612180001_transport.sql) before cloud use. See [transport and public links](cloud.md#transport-and-public-links).

The single Phase 5 Impeccable critique scored the initial implementation 29/40. The source check and five browser states found no automated flags in scope. Ten corrections kept the changed transfer and booking warning visible, checked partial schedules, removed false layovers, restored removed draft legs, showed known endpoint times, focused invalid fields, clarified optional times, removed a stray divider and named the full saved route. Automatic hooks stayed off. The integrated review remains in Phase 7.

Chrome comparisons against the [interactive reference](design/prototypes/activity-review.html) and [connection screenshot](design/screenshots/connection.png) covered 1440 × 900 and 1280 × 800, light and dark appearances, 1024 × 640, 800 px and the 390 × 844 fallback. Moving the first arrival to 09:50 left ten minutes at Odawara and a 90-minute journey. [Transport checks](../tests/transport.spec.ts) cover sidebar placement, mixed timing, changing and restoring legs, booking preservation, traveler switching, local clocks, competing edits, keyboard use, long names, failed saves and reopening.

Type checking, the optimized build and all 103 local Playwright checks passed, including the two-trip, drag, keyboard, multi-night stay and separate plan flows. Isolated PostgreSQL ran all eight migrations and verified owner and invited editor access, stale writes, invalid references, unauthorized edits, anonymous reads and revocation. The optimized phone page with the fictional RPC response retained shared events, switched anonymous groups, withheld private fields and returned 404 after revocation. Hosted sign-in, invitation delivery and live revocation remain unverified.

## Phase 4 handoff

The original Kyoto trip showed five booked nights at Hana House on desktop and phone. A single dialog edited saved and dated details. The [night strip](../components/TripLogistics.tsx) now follows the selected traveler on the accommodation tab and shares coverage rules with the agenda. Select an open night or drop a property to begin. Drag the middle or either end to propose a move or resize. The last day only adds a night when a stay covers it. Concurrent stays remain selectable.

- Save a property with **New**. The [property panel](../components/ActivityPanel.tsx) autosaves shared details and hotel policy times. The [stay editor](../components/StayEditor.tsx) keeps intended times and guest lists separate. A new stay defaults to the selected group at arrival, then hotel check-in time or 3 pm, otherwise everyone. Assigned guests stay independent of subsequent split changes. Optional check-in and checkout actions open ordinary timed visit drafts.
- [Hotel options](../components/StayOptions.tsx) share dates and retain separate quotes, fees, deadlines and confirmations. **Comparing · X options** counts separately. Choosing a hotel keeps backups. Changing dates preserves the quoted dates and flags the original price until reviewed. Cancellation deadlines appear seven days ahead. The timeline shows saved coverage while the editor previews changes. Switching tabs preserves pending drafts.
- [Coverage](../lib/accommodation.ts) uses actual transport instants against midnight and 5 am on the following morning in the departure zone. Timed transport uses existing attendance. Manual overrides persist independently and hotel stays take priority. Phase 5 now feeds per-leg passenger assignments into this calculation. Room management and external notifications remain deferred.
- Apply the [seventh migration](../supabase/migrations/202612170002_accommodation.sql) before cloud use. [Model validation](../lib/model.ts) and [planning operations](../lib/planning.ts) retain previous stays, anchor existing reservation dates and merge versioned records. The public projection publishes a synthetic label for an undecided stay. See [cloud setup](cloud.md#accommodation-and-public-links).

The one phase-scoped Impeccable critique scored the initial implementation 28/40. Six corrections isolated confirmations when switching properties, retained quote review after fee edits, distinguished saved from proposed coverage, announced dates and overnight status, restored comparison regions and revealed invalid booking links. The form scrolls separately from its action area. Chrome checks compared the approved stay and comparison references at 1440 × 900 and 1280 × 800 in both appearances, with long-name and zoom checks at 1024 × 640 and narrow fallbacks at 800 and 390 px. Hooks remained disabled.

Type checking, the optimized build and all 92 local Playwright checks passed. [Accommodation tests](../tests/accommodation.spec.ts) cover guest defaults, different hotels, missing nights, drag, resizing, quote and confirmation preservation, failed saves, deadlines, legacy records, concurrent edits, clock changes, the date line and manual overrides. The existing two-trip, visit, split and phone checks passed. Isolated PostgreSQL ran all seven migrations with owner, invited editor, competing edit, denied access, invalid references, anonymous projection and revocation checks. A local optimized build using the fictional RPC response verified the phone view, anonymous group switching and revoked-link 404. Hosted sign-in, invitation delivery and live revocation remain unverified.

## Phase 3.5 handoff

The Kyoto baseline used a path picker and a separate calendar layout for splits. It now opens on the familiar agenda. The [profile selector](../components/Planner.tsx) appears for trips with multiple travelers. The working day and zoom stay in place as the viewer switches people. The selection lasts for the tab session, scoped to the trip and account. A known viewer starts on their own itinerary in a new session. Guests have no account access through participation.

- Start [Plan separately](../components/SplitEditor.tsx) from the toolbar, a drop or a timed activity. Choose companions and review any existing activities, exceptions and confirmed reservations. The interval header opens a read-only preview with links to the people attending. Use it to split again for the same period, change membership, move the period or return to a shared agenda. Ending the last split keeps visits by default.
- The [trip model](../lib/model.ts) keeps one occurrence for linked visits. [Planning operations](../lib/planning.ts) preserve explicit guests when groups change, warn about affected bookings and leave reservations on the original when making independent copies. Previously unassigned travelers join the original plan. Older empty paths keep their private labels so their visits remain reachable. A conflicting edit to a split and its visits requires review.
- Apply the [migration](../supabase/migrations/202612170001_separate_plans.sql) before enabling cloud use. The public RPC returns anonymous schedules by period. [SharedAgenda](../components/SharedAgenda.tsx) lets viewers choose a group without receiving private identities, group labels or reservations.

The single phase-scoped Impeccable critique scored the initial implementation 28/40. The nine fixes clarified booking and crossing overrides, retained custom choices, linked previews to actual attendees, protected pending attendance and guest input, restored dialog focus, shortened interval times, guided solo planners and flagged empty groups as membership changed. A beta screenshot at 1280 px also caught a name wrapping mid-word in List. Names and time ranges now have separate lines. Automatic hooks stayed off. Chrome comparisons with the approved Kyoto references covered light and dark appearances, 1440 × 900 and 1280 × 800 desktop layouts and the 390 × 844 fallback.

Type checking, the optimized build and all 83 local Playwright checks passed. [Traveler flows](../tests/split-paths.spec.ts) and [attendance tests](../tests/attendance.spec.ts) cover overlapping plans, multi-day moves, profile scope, linked edits, independent copies, booking warnings, keyboard and drag scheduling, long names, failed saves and reopening. An isolated PostgreSQL run exercised all migrations, an invited editor, competing edits, denied access, anonymous projection and revoked access. A local production build with the fictional RPC response verified group switching, shared events, read-only rendering and a revoked link returning 404. The beta preview has no configured Supabase environment. Hosted sign-in, invitation delivery and live link revocation remain unverified.

Phase 3.5 was approved for continued development. The accommodation decisions are recorded in [the brief](first-release.md#overnight-stays). Bulk operations and the integrated review stay in Phases 6 and 7.

## Phase 3 handoff

The Kyoto baseline opened in the Phase 1 workspace with a fixed-scale grid and Phase 2 visit editing. The same workspace now opens in Grid with Auto days, Comfortable zoom and Essentials cards. The right-hand switch changes to a chronological List with the same dates, stays, nested outings and split paths. Both views share [agenda layout and gap calculations](../components/agendaLayout.ts). Keep the day headers and Stay row pinned, the time axis fixed during horizontal scrolling and the destination out of the summary rows.

- Comfortable uses the reference’s 53 px hour. Compact uses 40 px, Detailed uses 86 px and Fit day measures the remaining height. Planning hours default to 7 am through midnight. Earlier and later commitments extend the grid. A short card keeps its title, icon and booking mark as space permits, with exact times in its accessible name and editor. List wraps long names. Lanes account for minimum card heights separately from real time conflicts.
- [Display settings](../components/AgendaSettings.tsx) are personal on this device. View, day count, zoom, hours and Anytime belong to the trip. [Card appearance](../components/AgendaCard.tsx) applies across the traveler’s trips. The four samples update before Apply. Category colors remain per trip. Focus is temporary and hides editing controls. Today’s heading carries the exact local time. The line runs behind cards, and Now scrolls only on request. List marks the ongoing entry or opening.
- [Placement previews](../components/agendaPreview.ts) use the existing planning operations. Sidebar drops create occurrences. Calendar moves retain the occurrence, and resizing changes its end. Overlaps require a choice and leave other plans in place. A small opening starts at its beginning. Larger Grid openings use the selected quarter hour, and List and keyboard actions use the start. Gap transport suggestions are editable. Dated stay moves retain their length. A booked stay date change compares the current and proposed plan without changing the reservation. Existing visit confirmations, region warning preferences and split rules remain in force.
- The only model change exposes conflict IDs for region blocks in the agenda projection. The trip schema, shared data, permissions, save and merge boundaries are unchanged. The existing visit panel supplies keyboard and touch edits. Mobile retains the single-day fallback.

The single Phase 3 Impeccable critique scored the first implementation 28/40. The focused corrections kept short gap clicks inside their intervals, protected bookings from the Now label, fixed List ordering, made narrow train times fit, removed repeated same-zone endpoint text, clarified stay announcements and toolbar hints, enlarged gutter labels and added preference retry. Automatic hooks stayed off. Phase 7 retains the integrated review.

Chrome comparisons with the archived prototype, dark appearance and card references covered 1440 × 900, 1280 × 800 and the 390 × 844 fallback. Auto fits five 228 px or 196 px days at the desktop sizes with the sidebar open. The optimized build, type checking and all 73 local Playwright checks passed. [Agenda view tests](../tests/agenda-views.spec.ts) cover scrolling, view and preference scope, failed saves, touch and keyboard moves, actual drag and resize, booked stays, overlap choices, reopening, short visits, a two-week group plan and a date-line connection. Live invitations and public link revocation were not exercised.

## Phase 2 handoff

The Kyoto baseline opened on the agenda on desktop and phone. Activities previously opened a dialog for creation and editing. The workspace now keeps the list available beside saved details or a single visit. A narrow screen gives the editor the available width. Name-only creation, Recently added, inline editing, filter chips, sorting, grouping, column controls and traveler interest use the existing trip and workspace. The sidebar shares the collection preferences and schedules directly.

Saved research autosaves with retry and Undo. Visits require an explicit save. Unfinished visits can be resumed within the session, and ordinary unbooked visit edits can be undone from the save notice. A booked move compares the reservation and proposed plan, including when a region warning was previously dismissed. The original confirmation is preserved for older records too. Optional notes on day ideas keep a visit’s notes when it moves between Anytime and a time. Existing trip documents remain valid. The public projection, database schema and permissions are unchanged.

Chrome comparisons with the interactive prototype and approved Activities and booking screenshots covered 1440 × 900, 1280 × 800, both appearances, long names and the 390 × 844 fallback. The 312 px details panel allows paired fields, subcategories and interest alongside the selected row. The focused Impeccable review led to fixes for keyboard focus, controls hidden behind sticky actions, change summaries, booking wording, the required name prompt, occurrence labels and recovery buttons. A separate 125% scale check at 1152 × 720 CSS pixels caught a selection moving out of view when the list narrowed. The list now keeps the selected row in view. [Activity entry tests](../tests/activity-entry.spec.ts) check these flows alongside retry, repeat visits and reloading.

Type checking, the optimized build and all 60 local Playwright checks passed. Live account invitations and public link revocation were not exercised. Broader Undo and Redo remain in Phase 6.

## Phase 1 handoff

The fictional Kyoto baseline opened on the agenda on desktop and phone. The shared header, trip tabs, save state, Legend and agenda toolbar now sit above the working surface. The desktop sidebar moved to the left. A narrow screen can open it in place of the calendar. General exposes the existing routines. Expand shares each collection’s search, filters, sort and layout during the session. The browser remembers the working day and sidebar settings for each trip and traveler. Appearance is a device preference. No database or permission changes were required.

Chrome comparisons at 1440 × 900 and 1280 × 800 matched the reference’s 68 px trip header and 224 px sidebar. The working grid fits five days at both sizes. The existing editors and time scale remain in use. The Phase 1 Impeccable review identified day alignment on resize, dark filter clipping, search wording, interest error recovery and phone time-zone legibility. All five were addressed. The integrated review remains in Phase 7.

Type checking, the optimized build and all 49 Playwright checks passed locally, including [workspace navigation and failure recovery](../tests/workspace.spec.ts), repeat visits, competing local edits, split groups, stays and time zones. Live account invitations and public link revocation were not exercised.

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

### 3.5. Travelers and separate plans

Use the [traveler-first split design](first-release.md#split-paths-and-personal-itineraries) before building traveler-specific stays and journeys. Replace the one-path picker with personal itineraries, quick profile switching, a **Plan separately** dialog, guest names, a subtle split interval, a read-only preview of other plans and linked visits. Keep legacy data readable. Keep access rights independent of participation and hide private identities on public links.

- Test starting alone or with a companion, starting from an existing visit, splitting again within the same period, multiple days, changing membership, linked exceptions, independent copies, confirmed bookings and removing a split without losing visits. Verify shared edits appear exactly once per attendee and activity attendance outside a split remains shared. Verify switching profiles retains the working day and zoom. Leave bulk operations to Phase 6.
- Verify profile selection survives tab changes within the session and resets to the viewer's own profile in a new session when known. Add a late traveler to the original group and verify reservation review. Test anonymous plan switching on public links and inspect the public response for private fields. Defer reusing groups and personalized sharing links.

### 4. Accommodation

Reuse traveler selection for stays independently of splits. Verify two travelers at different hotels on the same night, including a missing night for only one traveler. Keep room management deferred.

Build date-based coverage and separate saved properties from dated stays using [TripLogistics](../components/TripLogistics.tsx) and the shared editor. Include optional quotes, comparisons, deadlines, overrides and in-transit coverage. Coordinate the overnight inference with Phase 5. Resolve the clock and undecided coverage questions in the brief first.

- Add a property by name. Fill two nights. Move the whole stay and then shorten it. Verify coverage, cost and warning changes before saving. Compare three hotels, choose one and retain the others with their own quotes and reservations. Test a day trip with an unchanged hotel, a final checkout and an overnight transport override.

### 5. Transport

Reuse traveler selection for journeys independently of splits. Verify separate arrivals and an overnight journey covering only its passengers. Preserve hotel overrides.

Build the chronological journey list and sidebar, mode-specific editor, untimed journeys, gap entry and optional connections. Reuse [TicketTimes](../components/TicketTimes.tsx), [TimeZoneField](../components/TimeZoneField.tsx) and [time zone logic](../lib/timeZones.ts). Support existing custom modes and ticket details through migration.

- Add an untimed train and time it later. Change one leg and verify the other leg, elapsed time, layover and confirmation. Show the affected route in each change summary. Reject impossible connections without losing entered data. Test landing in another zone, a repeated hour and overnight travel.

### 6. Group edits and recovery

Implement deliberate multi-selection, bulk changes and session-only personal Undo / Redo. Decide initial bulk fields before building. Check that cancel leaves everything unchanged, a region or split carries each child once, intentional overlaps are still possible and one undo restores a whole change. Reconcile a concurrent edit without erasing someone else’s work.

### 6.5. Traveler identity and account linking

Follow [Linking an account to a traveler](first-release.md#linking-an-account-to-a-traveler). Keep viewing a plan, linking an account and deleting a traveler distinct. Preserve existing trips and valid account associations. Keep the joining prompt optional and **Manage travelers** reachable even when the profile switcher is hidden.

- Enforce permissions and unique links per trip at the data boundary. Test competing claims, failed switches, self and owner unlinking, revocation and reclaiming. Verify other trips and editing rights remain unchanged. Keep account links and private identities out of public responses.
- Exercise joining as an existing traveler, a new traveler or a planning-only editor, deferring and returning later. Verify switching keeps both plans intact. Test protected linked profiles, permanent deletion with shared and exclusive visits, splits, hotel nights, individual journey legs and booking overrides. Ensure stale edits and history cannot restore deleted profiles or change account associations.
- Verify owner, invited editor and read-only behavior. Record which checks ran against hosted services and which used local fixtures. Include any migration and rollout requirements in the handoff.

#### Joining and owner corrections

Implement the revised [account and traveler rules](first-release.md#linking-an-account-to-a-traveler). Replace the no-available-names skip in the trip loader with one atomic create-and-link operation on first join. Preserve existing links and prior decisions. Support account names, creator linking, a planning-only opt-out and owner-managed links for current trip members.

Test simultaneous loads, retries, identical names, existing guest selection, opting out and reopening, and owner corrections involving already-linked profiles. Verify failed changes preserve all links, plans and permissions. Enforce owner-only reassignment at the data boundary. Verify public responses exclude account data. Update cloud setup and the existing no-available-profiles test.

### 7. Integrated review

Review the working desktop after implementation using a real route and fictional data. Walk through a simple weekend and a complex multi-city trip. Prioritize lost edits, misleading save states, inaccessible actions and booking integrity. Review the [known prototype gaps](design/README.md#prototype-limitations-to-test-explicitly) and compare screenshots. Record findings separately from approved requirements.

### 8. Phone experience

Design the chronological agenda around today during the trip and the first day before departure. Resolve after-trip defaults and day navigation. Check a shared trip, narrow screens, touch moves and keyboard operation. Keep AI imports and map integration out of these phases until explicitly reprioritized.

## Verify and hand off each phase

- Run the [verification commands](../README.md#verify-changes). Use the relevant Playwright suites while iterating. Run the full suite for integration. Keep assertions about traveler outcomes when updating selectors. Exercise the ordinary two-trip flow and applicable sharing and split checks in [AGENTS.md](../AGENTS.md#development).
- Inspect the actual UI. Check both appearances, long names, zoom, keyboard navigation, submission failures, rapid repeat edits and reopening. Compare before and after. Record actual results, gaps and the next phase in the handoff.
- Fetch before pushing. Match local beta and remote beta, verify the deployed SHA and test the changed experience on beta. Give the reviewer the commit and preview. Production requires separate explicit approval for that revision.

## Impeccable

The original checkout has Impeccable 4.13.8 installed at `.agents/skills/impeccable`. The installation stays local. For a new checkout, use the Codex skill installer with [pbakaus/impeccable at the reviewed revision](https://github.com/pbakaus/impeccable/tree/98f0b42c348da5d7beb45b7f438b8cb98d397e90/.agents/skills/impeccable), path `.agents/skills/impeccable`, and the project’s `.agents/skills` as destination. Check launcher execute permissions and verify its version. Keep automatic hooks disabled.

Set `policy.allow_implicit_invocation` to `false` in the installed skill’s `agents/openai.yaml`. Use Impeccable only when the user explicitly requests it. Follow the [phase-scoped review policy](../AGENTS.md#phase-scoped-impeccable-review) and use the approved design and implemented tokens and components in [DESIGN.md](../DESIGN.md). The [rollout schedule](explorer-plan.md#impeccable-review-schedule) links to the completed critiques.
