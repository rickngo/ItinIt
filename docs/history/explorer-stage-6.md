# Explorer Stage 6 integrated desktop review

Two independent Impeccable reviewers used the running planner in Daybreak, Explorer and Rosewood. They compared it with the [interactive studies](../design/README.md#explorer-desktop-study) and [Rosewood reference](../design/README.md#phase-7-appearance). The review included keyboard scheduling for a short weekend and the six-traveler Singapore and Japan itinerary with parallel visits, shared meals, overnight travel and connecting tickets. Automatic hooks stayed off.

The combined **pre-fix score was 29/40**. The ten usability heuristics scored 3, 4, 3, 3, 3, 2, 3, 3, 3 and 2 in order. Both reviewers found keyboard recovery problems. Travelers also had to remember details that disappeared during editing. The source scan reported 148 advisory differences in color, font size and radius. Six browser flags matched intentional grid lines, cell edges and scroll insets. The follow-up verified the eight fixes below.

## Findings and verification

| Area | What changed | Browser check |
| --- | --- | --- |
| Calendar | Opening or resuming a timed visit keeps its day visible as the editor takes space. Resume returns to the agenda. | Open April 8 at the right edge, pause, switch tabs and resume. The visit stays visible at the original vertical position. |
| Journey | Confirmation returns focus to the updated journey. | Confirm a ticket change and an overlap by keyboard. Check focus and reopen the original ticket. |
| Separate plans | A visit outside the split shows its valid local interval and offers Restore original time. | Move outside the interval, restore the time and check that the new notes survive. |
| Overnight arrival | A tall flight block identifies the destination and arrival time at its lower end. | Scroll past departure and check for HND at 8 AM. |
| Accommodation | Identical gaps share a date range. Different gaps retain traveler names. | Move the six-person stay by four nights. April 10–13 appears once for Everyone. The original quote and reservation remain visible. |
| Ticket clocks | The journey editor uses 24-hour local times for timetable and ticket comparisons. | Compare a changed leg with the original after saving and reopening. |
| Cancel | Canceling a timed visit returns focus to its calendar card. | Cancel by keyboard and continue from the same visit. |
| Failed save | The visit editor restores focus when Save becomes available again. | Simulate a failed write, retry, switch themes and tabs, resume and reload in all three themes. |

## Calendar comparison

The table shows complete days with the Library open in Auto. Kai is viewing April 8. The numbers were unchanged from Stage 5. The Kyoto starter opened on April 5 at (0, 0) with the same counts and widths. Neither trip had page-level horizontal overflow.

| Chrome viewport | Days | Day width | Grid scroll (x, y) |
| --- | ---: | ---: | ---: |
| 1440 × 900 | 5 | 215.4 px | 646, 402 |
| 1280 × 800 | 5 | 186.8 px | 560, 402 |
| 1024 × 640 | 4 | 185.5 px | 557, 402 |
| 800 × 640 | 3 | 176 px | 528, 402 |
| 390 × 844 | 1 | 332 px | 996, 402 |

At 1280 × 800 all three themes show five days with the Library open or closed and three beside the editor. Wrapping the long time-zone note within its own column reduced the group toolbar from 87 to 52 px. The 176 px Auto minimum and uncapped dated hotel comparisons remain in place.

## Verification scope

The optimized build, type check and all 181 Chrome tests passed. Keyboard tests now wait for the planner to finish loading. A repeat check on the initial preview exposed intermittent focus loss after confirming a booking change followed by an overlap. The planner now waits for the dialog and editor to close and the journey row to become enabled. The [transport regression test](../../tests/transport.spec.ts) passed three consecutive runs. The same sequence passed twice per theme in the local browser.

Chrome checks covered grid, list, the three collections, light and dark appearance, and editing across themes. The [desktop tests](../../tests/desktop-review.spec.ts) cover keyboard recovery and booking warnings. The full suite exercises two trips, drag and keyboard moves, multi-night stays, split paths and reloading. The [local cloud fixture](../../tests/cloudFixture.ts) uses fictional accounts for competing edits, invitation permissions, anonymous reading, private data exclusions and revocation.

This stage changes no trip schema, public fields or access rules. Hosted sign-in, email delivery, live account changes and physical touch devices remain unverified. Phone day navigation and the after-trip default remain open for the phone phase. Production requires explicit approval of the reviewed beta commit.
