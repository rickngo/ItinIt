# Explorer desktop comparison

**Recommendation** — Use Explorer’s layout with the existing planner’s behavior. The four prototype tabs cover the ordinary reading experience. They leave important decisions about editing, group planning and recovery invisible. Treat the HTML as a visual reference. Keep the React components, trip records, edit operations and access checks as the starting point for implementation.

**Scope** — Local `codex/beta` at `72fc2b2` compared with [Explorer](prototypes/explorer.html), its [collection and editor logic](prototypes/explorer.js) and [two-week sample](prototypes/explorer-japan.js). This is a pre-implementation review. No hosted deployment or live account was used. The [brief](../first-release.md) also describes future ideas. Only behavior backed by application code or tests is counted as current.

## What to design before changing the app

| Priority | What the traveler could lose | Recommended design |
| --- | --- | --- |
| 1 | A saved draft, research edit or original reservation | Keep a visible save destination, failure recovery, Resume, Undo and Redo in the compact header. Give schedule editors explicit Save and Cancel. Show old and proposed booking values before and after a move. |
| 2 | The ability to save a place once, assign it to a day, move it, or use it twice | Prototype the day picker, Anytime row, gap actions, overlap review, move and resize, alternate choices and nested outings. Keep activity and visit identities separate. |
| 3 | The correct personal or shared itinerary | Restore a clear traveler context, separate plans, guest and passenger controls, access management and the public reader. Review these with overlapping plans, not just a solo itinerary. |
| 4 | A hotel backup, cancellation deadline, untimed route or connection | Extend the two-week example with a live hotel comparison, an overnight flight and different travelers. Keep existing untimed journeys reachable without a dedicated queue. |
| 5 | Efficient work on a large trip | Restore Select, bulk edits, filters, sorting, column controls and shared sidebar state. Test at laptop width with an editor open. |

The first four items affect data or what a traveler believes is booked. They deserve review before the team treats the ordinary screens as complete. Priority is review order, not permission to drop the remaining features.

## Where the prototype can mislead

These are defects or shortcuts in the study. They are not findings against the beta. Start each example from a fresh [Japan trip](prototypes/explorer.html#japan-activities).

| Reproduced in Chrome | Explorer result | Behavior to retain |
| --- | --- | --- |
| Add a second Kissa Aoi, search for it and toggle one heart | Both rows become interested. Visits are also matched by name in the source. | Store Interest and placements against stable IDs. Renaming or scheduling one idea must not modify another. |
| Open the planned Kanazawa stay, change checkout from Apr 10 to Apr 9, close and reopen | Checkout reverts to Apr 10. There is no Resume action. | Closing pauses the changed draft. Cancel explicitly discards it. Support several paused drafts. |
| Shorten booked Sumida House from three nights to two and accept the warning | The changed strip still says Booked for two nights, with no persistent mismatch. | Retain the original three-night reservation. Show the difference after save and reopen, including on the agenda. |
| Press the plus beside a calendar date | The form presumes 09:00. The Anytime text on the grid is a sample label. | Start with the selected day and no time. A grid slot supplies a time. Both paths allow a saved idea or a new one. |
| Select Transport in the Library and press New | New activity opens. | Offer the relevant creation action for the selected type. Never silently create a different kind of record. |

## Feature inventory

**Represented** means the interaction can be demonstrated with fictional data. **Partial** means a visible control or example omits important cases. **Missing** means the prototype provides no equivalent workflow. **Changed** identifies an intentional design choice. A represented interaction still needs the app’s real data and permissions.

### Workspace, editing and account access

| Current capability | Explorer | What to carry forward |
| --- | --- | --- |
| Start on Itinerary and switch between four tabs | Represented | Retain the working day, personal view, scroll, selection and filters when moving between tabs or opening panels. |
| Create, edit, reopen and switch trips | Partial | Two fictional trips switch in memory. Restore trip creation, dates, destination, zone, editing and local/cloud trip identification in the title menu. |
| Automatic descriptive edits and explicit scheduling | Partial | Existing fields often save on change, with no durable write. Distinguish research from visit notes. Retain field validation, failed input, retry, pending status and the real save destination. |
| Close, pause, resume and discard | Missing | Right-side dialogs block the page. Keep the working surface usable for ordinary details, preserve changed visits, stays and journeys, and make all paused drafts reachable. |
| Undo, Redo and competing edits | Partial | One snapshot is available. Preserve personal multi-step history, keyboard shortcuts outside text inputs, atomic group actions, unrelated edits and stale-change recovery. Keep Interest and account operations out of trip history. |
| Appearance, Legend and custom colors | Changed | Explorer deliberately starts with one light style and no illustration. The static Legend omits personal trip colors, category editing, preview and contrast checks. Decide how to support existing light/dark/system and theme choices before removing any preference. |
| Sign in, account settings, upload and sharing | Missing | Keep profile editing, Google sign-in, save a cloud copy, invite and revoke editors, create/replace/disable public links, and clear owner/editor controls. |
| Public itinerary | Missing | Retain a separate read-only view, anonymous group switching and the restricted server projection. Exclude unscheduled ideas, candidate lists, Interest, identities and private notes or confirmations. Test revoked links. |
| Device and responsive state | Partial | Explorer remembers grouping where browser storage works. It has a 920 px minimum and resets example plans on reload. Keep existing narrow-screen and touch access, logical focus, keyboard moves, zoom, reachable actions and browser preference recovery. |

Evidence — [Planner](../../components/planner/Planner.tsx), [draft handling](../../components/planner/useVisitPanels.ts), [workspace state](../../components/planner/useWorkspace.ts), [recovery](../../components/planner/Recovery.tsx), [account controls](../../components/trips/Account.tsx), [public reader](../../components/trips/SharedAgenda.tsx), [cloud setup](../cloud.md), [workspace tests](../../tests/workspace.spec.ts), [desktop review tests](../../tests/desktop-review.spec.ts) and [appearance tests](../../tests/appearance.spec.ts).

### Itinerary and Library

| Current capability | Explorer | What to carry forward |
| --- | --- | --- |
| Grid, List, day navigation and visible day count | Partial | Keep the quiet time axis and adaptive navigation. Restore the working date, day overview, local Today/Now, clock changes, independent view state, Focus, Fit day, grid zoom and planning hours. |
| Card appearance and dense days | Partial | Tonal cards show ordinary stops. Restore card presets, custom fields, short and overlapping visits, booked and mismatch marks, and selection on every segment. |
| Add an idea by name and schedule repeatedly | Partial | Keep a one-field start, picker, recently added item, existing research and suggested duration. Allow naming another activity during scheduling without overwriting the source. |
| Library navigation | Changed | Unified type selection is intentional. Retain type-specific creation, Expand, list/card, sorting, shared search/filter state, Interest, planned/unplanned groups and General routines with reusable names and durations. |
| Day-only entries and gap actions | Missing | Support dropping into or moving out of Anytime, collapsed targets, keyboard-selectable gaps, gap duration and suggested transport endpoints between stops. |
| Drag, resize and explicit moves | Partial | Explorer moves some cards and creates one-hour drops. Preserve existing visit identity and duration, previews, edge resizing, booked review, and equivalent date/time controls for keyboard and touch. |
| Time range and conflict handling | Partial | The study restricts most visits to half-hour starts, 1–3 hours and 07:00–22:00. It rejects overlaps. Preserve exact times, previous-evening entries, overnight spans, intentional overlaps and adjust/keep actions without rearranging later plans. |
| Region outings and possible stops | Missing | The sample “Explore Gion” is an ordinary card. Preserve nested timed and untimed stops, block moves, booking warnings and the saved warning preference. |
| Alternatives, removal and repeat use | Missing | Preserve undecided slots, choosing a primary, per-option bookings and backup decisions. Unscheduling should keep the saved idea. Deleting research requires dependency checks. |
| Multi-select and history | Missing | Restore Select, range and toggle selection, move day, shift time, duplicate and remove, including booking and overlap review. Never copy private ticket details. |

Evidence — [agenda](../../components/agenda/Agenda.tsx), [settings](../../components/agenda/AgendaSettings.tsx), [drag](../../components/agenda/agendaDrag.ts), [Library](../../components/library/Library.tsx), [alternatives](../../components/visits/Options.tsx), [group actions](../../components/selection/GroupEdits.tsx), [agenda tests](../../tests/agenda-views.spec.ts), [interaction tests](../../tests/agenda-backlog.spec.ts), [traveler tests](../../tests/traveler.spec.ts) and [group edit tests](../../tests/group-edits.spec.ts).

### Activities

| Current capability | Explorer | What to carry forward |
| --- | --- | --- |
| Continuous list, cards, grouped views and Interest | Represented | Keep the stacked fields, compact schedule button and heart stack. Reuse actual viewer identity and permissions. Preserve grouping by region, subregion, category and planning status. |
| Customizing the table | Partial | Restore duration, column sorting, resizing, visibility and inline cell editing. The mock details panel alone does not replace inline editing. |
| Finding an activity | Partial | Restore multi-select facets, removable chips, Clear all, address and tag search, duration, subcategory, interested people/count and richer planning statuses. |
| Saved research | Partial | Restore address, link, shared notes, default duration, suggestions, custom categories, optional geography, General routines, dependency-aware deletion and failure recovery. The study assigns a location to new names and requires one on edit. |
| Placements | Partial | Go beyond date ticks. Show each visit with exact range, Anytime, nested or alternative status, bookings, mismatches, and actions to edit or locate it on the agenda. |
| Bulk activity edits | Missing | Restore Select all shown and edits to category, subcategory, region, subregion and suggested duration. Existing visit times remain unchanged. |

Evidence — [collection](../../components/library/ActivityCollection.tsx), [columns and facets](../../components/library/activityRows.ts), [fields](../../components/library/ActivityFields.tsx), [details](../../components/library/ActivityPanel.tsx), [Interest](../../components/library/ActivityInterest.tsx) and [activity tests](../../tests/activity-entry.spec.ts).

### Accommodation

| Current capability | Explorer | What to carry forward |
| --- | --- | --- |
| Night coverage and property research | Represented | The connected weekly rows, active dates and independent saved list work for single stays. Use real stay IDs across row breaks. Keep distinct reservations separate even at the same property. |
| Accurate night counts | Partial | Explorer has one property index per night. It cannot represent concurrent stays, differing guests, undecided comparisons or multiple arrival/departure slots. Retain per-traveler coverage, same-day trips, final-night stays and destination-local dates. |
| Edit a stay | Partial | Restore hotel drops, move and both resize handles, Move entire stay, changed-night review and guest selection. Do not apply a date change to a hotel’s general check-in policy. |
| Arrival and departure | Missing | Distinguish property rules from intended times. Show check-in and checkout on their own dates. Restore the optional timed visits. |
| Compare hotels | Partial | Three checkboxes open a static property comparison. Restore a saved undecided comparison for specific nights, quotes with dates, fees and currency, per-property confirmations, a primary choice, backups and mismatch warnings. A chosen property is not automatically booked. |
| Exceptional nights | Missing | Restore automatic in-transit coverage for the relevant passenger, no accommodation needed, manual overrides, reasons and return to automatic coverage. Never erase another stay. |
| Cancellation reminders | Partial | A text policy and deadline field do not surface the beta’s seven-day alerts. Keep the deadline tied to the actual booking, including a backup. |

Evidence — [night strip](../../components/stays/Accommodation.tsx), [stay editor](../../components/stays/StayEditor.tsx), [comparison](../../components/stays/StayOptions.tsx), [coverage](../../lib/accommodation.ts) and [stay tests](../../tests/accommodation.spec.ts).

### Transport and local time

| Current capability | Explorer | What to carry forward |
| --- | --- | --- |
| Review scheduled transport | Represented | Keep departures the traveler intends to catch, including those without a reservation. Label Planned and Booked separately. |
| Untimed routes | Changed | Removing the queue is confirmed. Removing saved routes or making pre-existing ones unreachable is not. Recommend an optional Library filter and a Set time action. Set a time on the original route exactly once. |
| Journey building | Partial | A fixed Kyoto transfer illustrates a connection. Restore add/remove legs, mode-specific fields, custom modes, walking duration, editable transfer times and broken-connection review. |
| Dates, zones and elapsed time | Partial | The demo accepts minute precision on a single JST day. Retain independent departure and arrival dates and zones, time-zone suggestions from airport codes, overnight legs, daylight-saving ambiguity, date-line crossing, and clock changes for actual passengers. |
| Passengers and tickets | Partial | A journey-level checkbox cannot represent distinct passengers, confirmations, seats, references, notes or original times on separate legs. Keep each ticket with its leg and each passenger with their clock and coverage. |

Evidence — [journey list](../../components/transport/Transport.tsx), [journey editor](../../components/transport/JourneyEditor.tsx), [leg fields](../../components/transport/LegFields.tsx), [time logic](../../lib/timeZones.ts), [transport tests](../../tests/transport.spec.ts) and [zone tests](../../tests/time-zones.spec.ts).

### Travelers, collaboration and privacy

| Current capability | Explorer | What to carry forward |
| --- | --- | --- |
| Everyone and personal views | Partial | The example filters culture visits by day parity. It has no real membership. Keep everyone’s shared events, distinguish matching names and retain the selected traveler across tabs. Viewing someone else’s schedule must never change the signed-in identity or their Interest. |
| Manage people | Missing | Add guests, join now or later, help without joining, claim/switch/unlink a profile, owner correction and unlinked traveler deletion with impact review. Distinguish access revocation from removal of a traveler. |
| Parallel plans | Missing | Start from the toolbar or a visit. Support overlapping paths, shared or copied events, explicit attendance, independent copies without tickets, previews, changes to membership, another split, moving and resizing. Ending a split retains visits by default. |
| Shared writing | Missing | Merge independent changes, surface same-record conflicts, retain failed drafts and prevent stale actions from overwriting newer edits. Keep permissions and projection at the data boundary. |

Evidence — [travelers](../../components/travelers/Travelers.tsx), [split editor](../../components/travelers/SplitEditor.tsx), [planning operations](../../lib/planning.ts), [cloud operations](../../lib/cloud.ts), [split tests](../../tests/split-paths.spec.ts), [attendance tests](../../tests/attendance.spec.ts), [account and public-link tests](../../tests/traveler-links.spec.ts) and [deletion tests](../../tests/traveler-deletion.spec.ts).

## What should stay in the application layer

- **Identity and migration.** Keep [model normalization and validation](../../lib/model.ts) and [legacy conversion](../../lib/legacy.ts). Explorer’s names, array positions, sample dates and hard-coded clocks are presentation fixtures. Never use those to identify users, activities, bookings, legs, visits or trip boundaries.
- **Transactions.** Keep [planning operations](../../lib/planning.ts), reviewed moves, edit conflicts, history and autosave recovery. A redesigned component should issue the same action as its predecessor.
- **Access.** Keep local and account storage separate. Preserve server-checked ownership, editor access and revocable public links. Public, invited-editor and owner views need different controls and data. The prototype is not a permission test.
- **Separate future work.** AI imports, maps, a new whole-trip overview, bulk data entry and the dedicated phone redesign remain open or deferred. They are not lost beta features. Preserve the phone workflows that already exist.

## Recommended next review

Use these five walkthroughs as the next prototype review. Use the same scenarios as acceptance tests when each real surface changes.

1. **Weekend and recovery.** Create a second trip. Save a name with no region, place it in Anytime, schedule it twice, move one by drag and one by keyboard. Pause an edit, recover a failed save and reopen. Check research, placement notes, history and the unrelated trip.
2. **A full day.** Add an intentional overlap and a late train, move an outing with a booked child, and choose one of two lunch options. Inspect the original ticket in Grid, List and Activities. Undo and Redo. Repeat at laptop zoom.
3. **Two weeks.** Use the connected Kyoto stay. Compare three hotels for the gap, leave the choice undecided and preserve a booked backup. Move dates across the week break. Show a passenger in transit and a companion staying at a hotel.
4. **Different clocks.** Reopen an untimed train, schedule it once and connect two flights across midnight. Change one leg, review the transfer and ticket, and switch traveler. Verify departure-local and arrival-local dates, elapsed duration and each person’s nights.
5. **Friends and access.** Invite an editor, link a guest, split into overlapping plans, keep a shared visit and end the split. Simulate competing edits. Verify anonymous groups without private fields, then revoke the link. Verify narrow-screen and keyboard access throughout.

## Verification and limits

- Opened the four local application tabs with fictional data. Inspected the component code, model and planning operations, repository guidance and tests. Cross-checked the sample screens and interactions above in isolated Chrome sessions.
- Ran the existing suite using `PLAYWRIGHT_CHANNEL=chrome npm test -- --workers=3 --output=/private/tmp/itinit-parity-check --reporter=line`. **155 passed** in 2.5 minutes using the local fixture. These tests exercise the current app, not Explorer.
- Separately tested all four activity grouping choices and hotel grouping in Explorer at 920, 1024 and 1280 CSS pixels, including Expand all, Collapse all and reloading distinct tab preferences. The ordinary Activities entry defaults to a list and Accommodation to region groups. The explicit grouped example opens in region mode. Preview trip data resets on reload.
- This was a local comparison. No live Google login, hosted database, deployed beta, production release, screen reader session or physical-device review was performed. Source-confirmed gaps are distinguished above from the five manually reproduced examples.
