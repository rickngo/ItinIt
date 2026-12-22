# Explorer Stage 4 review

[Singapore & Japan](../design/prototypes/explorer.html#group-stays) and [two weeks in Japan](../design/prototypes/explorer.html#japan-stays) guide the Accommodation tab. The calendar keeps the approved 176 px minimum day width. No trip schema, planning operations, public projection or permissions changed.

## Working flow

Open any date in a stay to edit its full range. Each desktop row holds up to seven dates. A reservation that crosses the boundary shows its night range on both rows. The final date leads back to the itinerary on longer trips unless a stay covers that night. Concurrent stays keep their own actions. Dragging a hotel, moving a stay and resizing either edge still open a draft for explicit review.

Plan starts at the earliest uncovered night for the selected traveler. Repeated uses advance and wrap. It skips nights in transit, undecided comparisons and nights marked as needing no accommodation. It disappears when no gaps remain.

Saved hotels uses the recorded region, with Unassigned last. Search and filters temporarily reveal matches. The hotel grouping preference belongs to the viewer on this device and is independent of Activities. Booked opens the matching reservation. Repeat bookings show their check-in dates. Options and backups keep their own cancellation deadlines, quotes, currency, fee information and original dates. Missing data stays blank or uses a dash. Lowest price sorts by currency and nightly amount using quotes for the current dates only.

## Approved comparison decision

The Explorer study limits selection to three properties in a static table. The [dated comparison study](../design/prototypes/compare-stays.html) shows alternatives under a shared date range. Stage 4 lets a traveler select two or more saved hotels and start an undecided comparison at the first gap or the working day when fully covered. Existing single-stay editing and Add another hotel remain available. A new comparison starts without copying confirmations or prices from other reservations. More than three options remain supported. Additional cards scroll horizontally. Stage 4 was approved with dated comparisons and no three-hotel limit.

## Browser comparison

Initial captures were taken at scroll position (0, 0) in local Chrome with fictional Kyoto, two-week Japan and six-traveler Singapore & Japan trips. Kai was active in the group trip. The table measures that trip with the editor closed. The 14 dates include 13 nights and a departure day.

| Viewport | Previous horizontal overflow | Stage 4 dates per full row | Stage 4 horizontal overflow |
| --- | --- | --- | --- |
| 1440 × 900 | 588 px | 7 | 0 px |
| 1280 × 800 | 748 px | 7 | 0 px |
| 1024 × 640 | 940 px | 7 | 0 px |
| 800 × 640 | 1164 px | 7 | 0 px |
| 390 × 844 | 1566 px | 3 | 0 px |

At 1280 px the group strip measured 250 px high against 252 px in the prototype. The app retains Add stay beside Nightly stays, the traveler selector, drag handles, quoted totals and the existing side editor. The group example includes five booked nights, three planned, three comparing, one in transit and one uncovered. Smaller containers wrap earlier when the editor is open.

## Focused review and fixes

Two independent Impeccable reviewers assessed the Stage 4 strip, saved hotels and comparison controls. Automatic hooks remained disabled. The pre-fix score was 28/40. Three source scans returned no findings. Five browser checks produced six spacing warnings on controls with inset text and two observations on pre-existing editor surfaces.

| Issue | Verification |
| --- | --- |
| Card view inherited narrow list columns. | Card fields stack, the table heading disappears and the quoted rate fits one line. |
| Compare could open above the viewport. | Opening it after scrolling down reveals the options and retains editor focus. |
| Dark mode repeated the grouping arrow. | Explorer and Rosewood captures show a single arrow. The 390 px control fits the full grouping label. |
| A single saved hotel offered a dead-end checkbox. | Kyoto shows no comparison checkbox until there are at least two hotels. |
| Comparisons spanning weeks lacked a range. | The four-night comparison displays Night 1 of 4 and Nights 2–4 of 4. |
| Filters obscured selected hotels. | Selected names and removal actions remain visible while searching. |
| Selection minimum and quote scope were unclear. | The toolbar explains the minimum. A new comparison identifies missing quotes for its dates. |
| Cancel lost keyboard focus. | At 800 and 1024 px focus returns to the gap shortcut and to the activated date on either row. |

[Accommodation tests](../../tests/accommodation.spec.ts) exercise both weeks, distinct and concurrent reservations, the final night, gap cycling and overrides, local grouping, four-option comparisons, quote and confirmation safeguards, deadlines, drops and resizing. [Attendance tests](../../tests/attendance.spec.ts) cover guest boundaries. Verification used local Chrome, simulated phone sizes and fictional account fixtures. Hosted accounts and physical devices remain unverified.

The full run passed 173 of 175 tests. Two assertions still expected search inside the old three-control filter row. Both passed after updating them to verify the four controls and the phone line break. The final focused run passed all 34 Accommodation, attendance and activity-entry tests. The optimized local build, type checking and whitespace check passed. No deployment was performed.
