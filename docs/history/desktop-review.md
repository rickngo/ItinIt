# Phase 7 desktop review

The clearest trust problem was a booked pottery visit. Moving it from April 7 to April 8 correctly preserved the original ticket, but the new card still looked confirmed for April 8. The second problem was losing work. Closing a panel dropped unsaved edits, and travelers with three open drafts could see only two of them.

This report records observations and fixes. The [product brief](../first-release.md) holds the confirmed decisions. The [handoff](implementation.md) records verification and rollout.

## How we reviewed the planner

Two independent Impeccable assessments covered the integrated desktop at `/` on beta revision `58e764f`. One reviewer walked through fictional trips. The other examined source and browser findings. We compared Chrome screenshots with the [approved references](../design/README.md), including the two interactive archives. Automatic hooks stayed off.

- **Weekend.** Create a Friday–Sunday trip, save lunch, give it a day and time, add a two-night hotel, edit and reopen. The agenda worked without setup. The sidebar plus was hard to distinguish from the one beside a date. After pressing Enter on a new name, the reviewer needed 85 Tab presses to reach the panel and arrived at Delete.
- **Two weeks with six travelers.** Check a Tokyo–Odawara–Kyoto connection, correct an impossible arrival to 09:50, verify the ten-minute transfer and return from another tab. Check personal views, shared visits, separate plans, an undecided slot, hotel options and flights crossing the date line. Route validation and shared plans held up. Reviewing several unfinished edits exposed the draft selection problem.
- **Changes under pressure.** Move a confirmed visit, change hotel nights, inspect a booked backup, retry a failed group edit and reload. Compare Grid and List, including a short visit and an early train. Check the owner's, editor's and anonymous viewer's boundaries with fictional local accounts.

The initial critique scored **25/40**. Status, user control, recognition, minimalism and help each scored 2/4. Real-world language, consistency, prevention, efficiency and recovery each scored 3/4. There were four high-priority findings, seven medium and four lower. These scores describe the starting point.

## What changed

| Priority | Finding | Result |
| --- | --- | --- |
| High | F1. A moved reservation looked confirmed for the new plan. | Mark differences in the private agenda and collections. Show the original visit time or hotel nights and keep full details available when a card is short. |
| High | F2. Closing an editor discarded changes. | × pauses a changed visit, stay or journey. Resume returns to it. Cancel in the editor discards that draft. |
| High | F3. Keyboard focus vanished after adding a name. | Focus the new activity name once its details mount. Keep full-list entry focused on its new row. |
| High | F15. Switching between booked alternatives lost a reference. | Restore the option's own reference and time when switching back. Preserve other existing confirmations when saving unrelated edits. |
| Medium | F4. Resume cycled between the first two drafts. | Offer every paused draft in the trip. Show a selector only when needed. |
| Medium | F5. A bare plus could mean save or schedule. | Label creation above search and explain the day plus in the empty sidebar. |
| Medium | F6. Settings crowded the toolbar. | Group zoom, hours and card style in Display. Keep day count, Focus and Grid / List directly available. |
| Medium | F7. The next Tab after moving a visit could scroll away. | Return focus to the saved entry. After a group retry, restore Select once the review closes. |
| Medium | F8. A failed automatic save left travelers searching for the field. | Associate the error with its field. Review edits focuses the invalid input or recovery action. |
| Medium | F9. The default date for new plans was unclear. | Mark the working date and explain its role separately from today. |
| Medium | F10. Custom card controls covered the itinerary at laptop zoom. | Scroll the choices independently above Apply and Cancel. Keep the dates and nights in view on short desktops. |
| Lower | F11. An empty journey produced a placeholder route. | Wait for useful route information and match the title to Add journey. |
| Lower | F12. Local sign-in and sharing described infrastructure. | Explain where the trip is saved and which actions are available here. |
| Lower | F13. Subcategory choices were clipped. | Show an explicit count and a way to expand long lists. |
| Lower | F14. Unchanged hotel confirmations looked like errors. | Keep unchanged details neutral and emphasize changes and coverage issues. |

## Navigation and visual identity

The interactive comparison led to three approved changes covering Display, sidebar creation and closing edited panels. At 1280 × 800 the default toolbar went from 84 to 47 CSS pixels inside its border. A narrower editor can still wrap the controls. Display costs one extra click for occasional settings. Its values are visible together, with zoom available in Grid.

The four trip tabs still correspond to distinct tasks. My trips switches itineraries, Edit trip owns trip details and Share trip owns access. Account settings holds the person's name. Travelers changes whose plan is visible and leads to roster management. Keeping these scopes separate matters when an editor is planning for someone else. Legend stays with save status, with personal colors inside it. Undo and Redo remain available across tabs.

The **distill** and **clarify** passes removed repeated pencil decorations, excess button outlines, empty route summaries and setup terminology. The first pass kept teal selection and category stripes for short visits. The visual review below revisited that decision. The same controls and labels work across the collections.

## Technical audit, layout and final polish

The in-progress **audit** scored **14/20** across accessibility, performance, theming, responsive layout and implementation. It used a different rubric from the initial critique. It exposed a footer covering focused checkboxes, a clipped first day with both panels open, compact column choices, a truncated booking warning, long filter lists and small traveler initials.

The **layout** and **polish** checks covered light and dark Chrome, 1440 × 900 and 1280 × 800 desktops, 1024 × 640 as a zoom equivalent, narrower layouts and the 390 × 844 fallback. The seven Custom checkboxes now receive keyboard focus above Apply. Auto fits a full day when both panels narrow the calendar. Compact columns explain how to see hidden fields. The compact warning leads with the reservation date. Initials increased from about 8.6 to 10 CSS pixels. The tested foreground and fill pairs for initials range from 5.23 to 9.76 in contrast ratio.

The baseline source scan reported two category-edge warnings and 169 styling advisories. Five browser states produced 32 markers, including event edges, hour rules, spacing and nested actions. At that stage the layout scan returned no findings. The changed-file scan covered a different set of files and reported the two event edges plus 145 size, radius and color advisories across those files. Compact initials and the small date highlight are deliberate exceptions to the body and control scales. The scan does not establish accessibility conformance.

## Visual identity follow-up

The earlier review gave too much weight to the approved calendar styling. On a busy trip, repeated category edges drew the eye down the columns before the reader reached the names of places. The first interactive alternatives also felt too square and utilitarian. Comparing the same Kyoto agenda, open editor and booking warning led to two [approved themes](../design/README.md#phase-7-appearance). Travelers can switch in Appearance without rebuilding their itinerary or selecting a design while creating a trip.

- **Places first.** A serif name and category icon lead each visit. Daybreak uses a gentle fill to show time occupied. Rosewood leaves more space around the names and reveals the duration block on focus or hover. The exact range stays available in the description and List. Neither needs a colored side stripe. A working date, booked status and selection have distinct shapes or text.
- **Less repetition.** The swallow replaces the generic icon tile. One optional print sits beside the trip name. A full-trip stay gets one sticky label when the dates are unambiguous. Each night retains its own action. The sidebar uses underlines, creation verbs and plain icons. Hour lines stay faint because they line up events across days. Resize, booking review, separate plans and keyboard controls still need independent targets.
- **Fewer choices at once.** Appearance offers two visual samples and remembers the theme, color mode and desktop illustration independently. Display still controls agenda density and card contents. Custom colors take priority over either theme. A failed preference write offers a retry. No theme data travels with a booking or shared link.
- **Day overview.** Select a place under the date to scan the day's entries or edit one. A second area adds a count. A changed booking names the original ticket. Today’s clock and narrow columns take priority when space runs out.

Two independent reviewers checked the changed components against the interactive designs. Final polish aligned keyboard order with the wrapped navigation, highlighted the open menu, matched transport type, made the illustrated trees render consistently and recovered room for the neighborhood name with the editor open. The overview now distinguishes a booked backup from the primary and labels visits after midnight with +1. The [appearance checks](../../tests/appearance.spec.ts) exercise retry, persistence, custom colors, navigation, editing during a switch and the booked option.

Chrome comparisons covered both themes in light and dark, the 1280 × 800 and 1440 × 900 agenda, a 1024 × 640 editor, a narrow laptop and the existing 390 × 844 fallback. The changed-file Impeccable scan found no warnings and no layout findings. The remaining 82 style advisories across those files concern 29 type sizes, 25 radii and 28 colors. They include older controls, compact date and wordmark sizes, thumbnail colors and shadows. The final pass removed the decorative line from the Daybreak sample too. These checks do not establish accessibility conformance.

## Collection actions follow-up

The earlier sidebar check verified the presence of creation above search. It missed the different positions in the full tabs. At 1280 × 800 the left edge of New activity was 1135 px from the viewport edge, Add stay was at 172 px and Add transport was at 133 px. New hotel was between the saved properties count and the sorting controls, far from the title. The layout detector returned no findings on this baseline. A comparison of the rendered tabs exposed the inconsistency.

The [shared header](../../components/ui/CollectionHeading.tsx) now places the three primary actions on the left. At 1280 × 800 each starts at x 172, y 158 and measures 140 × 36 CSS pixels. The [name field](../design/screenshots/collection-entry.png) opens directly below New activity. Escape and Cancel return focus to it. New hotel stays beside Saved accommodation, distinct from Add stay. In the sidebar, keyboard focus now reaches creation before General and Expand on desktop.

The [workspace checks](../../tests/workspace.spec.ts) compare positions across tabs, test entry and focus return and check the three sidebars. Chrome comparisons included 1440, 1280, 1024 and 800 px widths and the 390 px fallback. With an editor open at 1024 and 851 px, the secondary controls wrapped as needed without overflowing the panel. The final Impeccable layout scan returned no findings.

## Regression checks and limits

The [new browser tests](../../tests/desktop-review.spec.ts) exercise a reference round trip, two existing confirmations, three paused drafts, the moved visit after reload, failed field recovery, Custom keyboard navigation and a paused hotel comparison. [Agenda](../../tests/agenda-views.spec.ts), [transport](../../tests/transport.spec.ts), [accommodation](../../tests/accommodation.spec.ts) and [group](../../tests/group-edits.spec.ts) tests cover the remaining [prototype gaps](../design/README.md#prototype-limitations-to-test-explicitly), including deliberate overlaps, early and late times, preserving stay length, impossible connections and failed writes.

Drafts stay in the current page. Reloading ends the session, and the browser can warn before leaving. Dense resize grips are still small, with equivalent date and time fields for keyboard and touch users. Touch was emulated in Chrome. Physical touchscreens, assistive technology, hosted sign-in and live invitations were outside the verified set. The phone redesign remains pending.
