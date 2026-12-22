# Explorer Stage 1 review

The workspace on `codex/beta` uses the [approved study](../design/README.md#explorer-desktop-study) for navigation and Appearance. The [rollout](explorer-plan.md) leaves the Library, card and toolbar redesign for Stage 2. There are no changes to trip records, planning operations, permissions or public links.

On desktop, the title opens My trips. Each row identifies its storage destination. Use the adjacent pencil for trip settings. Daybreak stays the default. Explorer uses a plain header and keeps the illustration preference for Daybreak and Rosewood. Appearance and per-trip colors remain personal.

## Visible days in Chrome

Each cell shows the previous count followed by the Stage 1 count in Auto. Counts exclude partial columns. The editor is the booked Art lab visit alongside the open Library.

| CSS viewport | Library open | Library closed | Visit editor | Open day width |
| --- | --- | --- | --- | --- |
| 1440 × 900 | 5 → 5 | 5 → 5 | 3 → 4 | 215.4 px |
| 1280 × 800 | 5 → 5 | 5 → 5 | 3 → 3 | 186.8 px |
| 1024 × 640 | 3 → 4 | 4 → 5 | 2 → 2 | 185.5 px |
| 800 × 640 | 2 → 3 | 3 → 4 | Full width | 176 px |
| 390 × 844 | Library replaces agenda | 1 → 1 | Full width | 332 px on agenda |

The six-traveler Singapore & Japan example used Kai’s April 8 itinerary, with 402 px of vertical scroll. His separate morning and shared lunch stayed on screen. At 1440, 1280 and 1024 px the horizontal offsets with the Library open changed from 685, 599 and 585 px to 646, 560 and 557 px as column widths changed. The short Kyoto sample started on April 5 at scroll position (0, 0). Both trips kept the same day counts without an editor.

**Approved minimum for Auto** is 176 px. At 1162 × 640, five such days fit with tabs. The split label, booking mark and time range fit, but the previous day heading rule hid the place shortcut at that width. The revised rule accounts for padding and the divider. Wider lanes for overlapping events and the existing manual day settings still apply.

Navigation accounts for the measured editor width and reserves room for both Library states. Toggling the Library keeps navigation in place. Opening an editor at 1440 px changes the rail to top tabs to preserve a fourth day. At 800 px the editor takes the full workspace. The phone still uses labeled tabs and a drawer.

## Focused Impeccable review

Two independent reviewers assessed the Stage 1 header, navigation, workspace sizing and Appearance. Automatic hooks stayed off. The design reviewer compared rendered Chrome captures with the prototype and source. A usage limit prevented that reviewer from launching a separate browser. The detector reviewer ran source checks and used isolated Chrome overlays at five widths from 390 to 1440 px. The only overlay warnings concerned the existing agenda card insets and hourly grid lines. Both belong outside this review.

The pre-fix score was 33/40. All three findings were minor. The follow-up used the actual app in Chrome.

| Finding | Verified result |
| --- | --- |
| The trip switcher omitted the visible title from its accessible name. | The full title comes first, followed by “My trips”. Renaming a trip and switching trips both update the name. The phone retains “My trips”. |
| Keyboard users had to guess the meaning of icons. | At 800 px, tabbing from Legend reveals Edit trip, Share trip, Account settings and Appearance in order. Hovering also reveals labels. |
| Appearance covered its trigger in the top tab layout. | The menu starts 6 px below the button at 1280 × 800, 1024 × 640, 800 × 420 and 390 × 844. At 420 px high it scrolls to the color modes. The trigger stays available to close it. |

## Verification

The optimized build, type checking and 160 Playwright checks passed on the final local run with Chrome and the fictional cloud fixture. The checks cover tab focus, menu placement, day counts, the trip switcher, long names, draft and booking recovery, failed preference writes, multiple trips, drag and keyboard moves, stays, personal plans, shared editing and revocation. The 1024 × 640 viewport also exercises the CSS space available at 125% zoom on a 1280 × 800 display. Phone checks used Chrome emulation. Hosted accounts and physical devices were not tested.

Stage 1 and the 176 px minimum in Auto were approved for Stage 2.
