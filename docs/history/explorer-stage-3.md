# Explorer Stage 3 review

The [approved list](../design/prototypes/explorer.html#japan-activities) and [regional example](../design/prototypes/explorer.html#japan-region-activities) guide the full Activities tab. The approved Stage 2 calendar, 176 px minimum in Auto and Library remain in place. The new grouping preference is local to Activities and the current viewer. It changes no trip records, permissions or hotel settings.

## Working flow

Open Activities in List or Gallery. Category and planning status shortcuts share the existing multi-select filters. At narrower widths the choices remain available through Filters. The default list stays alphabetical and ungrouped. The app retains adjustable columns, inline edits, suggested duration, itinerary times, bookings, Interest, the details panel and distinct saved activity and visit IDs.

Group by region, subregion, category or planning status. The heading supplies the shared value. Rows show the complementary field, with a dash for missing data. Unassigned appears last. A collection with just one region omits regional grouping. Narrowing the results to one region temporarily removes section headings and restores the full Location column. Clearing search restores the saved grouping and previously open sections. A failed preference write offers Retry.

## Browser comparison

The samples used 17 Kyoto activities, 42 activities in Kai’s six-traveler Singapore & Japan trip and the Japan study’s 31 activities with their saved locations. The initial list captured each at scroll position (0, 0). The measurements below use the first Kyoto row at default column widths.

| Chrome viewport | Stage 2 row | Stage 3 row |
| --- | --- | --- |
| 1440 × 900 | 63 px | 49 px |
| 1280 × 800 | 63 px | 49 px |
| 1024 × 640 | 63 px | 49 px |
| 800 × 640 | 91 px | 49 px |
| 390 × 844 | 91 px | 91 px |

The prototype uses 49 px rows. Rows grow for longer names and booking information. At 1280 px the first regional Gallery section has four 209 px cards across, as in the study. The real app keeps the shared New activity position and the existing side editor. It uses the current viewer’s Interest and real placement details. The phone retains its compact layout.

## Focused review and fixes

Two independent Impeccable reviewers assessed only the Stage 3 collection and controls. Automatic hooks stayed off. The design score was 30/40 before fixes. Two source scans and five isolated Chrome detector checks were clean. The follow-up reproduced the findings in the app.

| Finding | Verified result |
| --- | --- |
| Select all shown included a new idea outside the Booked filter. | Eight matches selected exactly eight activities. The unplanned duplicate remained available for individual selection. Closing groups also removes their activities from the selection. |
| Recently added and Choose columns disagreed with grouped headings. | Both use the visible field, including Subcategory when grouped by category. |
| Searching after a long scroll hid the first results. | Searching Tokyo from 1300 px down the grouped list showed all 13 matches from the top. |
| Icon actions lacked keyboard hints. | Expand all, Collapse all and calendar-plus identify their actions on focus. |
| The narrow search hint was clipped. | Search activities fits at 800 px with grouping and Booked active. |
| First and repeat scheduling looked identical. | Calendar-plus offers Schedule or Add another visit. The date still opens the existing placements. |
| Multiple missing fields can create several dashes in Gallery. | Retained the approved dash per missing value. Each field remains separately editable. |

The [regression tests](../../tests/activity-groups.spec.ts) cover single and multiple regions, collapse, restoring searches, preferences and failed writes, selection, duplicate names, matching filter controls, header labels, keyboard scheduling and the repeat action. All 170 Playwright tests passed, along with type checking and the optimized local build. Verification used local Chrome, emulated phone sizes and fictional data. Hosted accounts and physical devices remain unverified.
