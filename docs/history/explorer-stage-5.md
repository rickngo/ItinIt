# Explorer Stage 5 review

The [Singapore & Japan study](../design/prototypes/explorer.html#group-transport), [Japan study](../design/prototypes/explorer.html#japan-transport) and [Kyoto study](../design/prototypes/explorer.html#transport) guide the Transport tab. The calendar retains its 176 px minimum day width in Auto. Dated accommodation comparisons still accept more than three hotels.

## Working flow

Transport groups journeys by the local date of the first visible departure. Timed trips stay in chronological order across the date line. Untimed journeys use their intended date and remain searchable in the Library. The same list includes planned, partially booked and booked journeys. There is no separate “Needs a time” section.

Choose a traveler to see their legs and applicable connections. A leg taken only by other passengers does not create a fictitious layover. Open a row to edit the journey. Set time focuses the first missing departure for the selected traveler. The Library also supports dragging an untimed route onto a time. The existing editor, ticket safeguards, journey calculations, planning operations, data model and permissions remain in place.

## Browser comparison

The group trip has seven journeys over 14 days. The table counts whole journeys visible at the top of the list with Kai selected, search empty and the editor closed. The initial scroll position was (0, 0). The last column covers the page, collection and individual rows.

| Chrome viewport | Before | Stage 5 | Horizontal overflow |
| --- | --- | --- | --- |
| 1440 × 900 | 7 | 6 | 0 px |
| 1280 × 800 | 7 | 6 | 0 px |
| 1024 × 640 | 6 | 4 | 0 px |
| 800 × 640 | 5 | 3 | 0 px |
| 390 × 844 | 7 | 2 | 0 px |

At 1280 × 800 the app and the group study both show six complete journeys, including the same-day Nara return. The date headings and larger clocks cost vertical space compared with the old list. On a phone the status moves beside the route, with the clocks and action below. Both journeys in the Kyoto starter trip fit at all five sizes.

The app keeps search, traveler selection and the side editor. It uses the saved endpoints as row titles and shows the mode and service beneath. Clocks on mixed-zone trips show the UTC offset in effect at each endpoint. The study uses fixed regional abbreviations. Single-zone lists name the time zone once above the journeys.

## Focused review and fixes

Two independent Impeccable reviewers assessed the new Transport list and its Library rows. The pre-fix score was 30/40. Automatic hooks stayed disabled. A source scan and five browser checks found no relevant automated issues. The Library scan flagged the existing calendar hour grid outside this scope.

| Finding | Verification |
| --- | --- |
| The Library missed changed ticket routes. | Both views flag a route-only mismatch and name both changes when the time also differs. |
| A lone connection time could be mistaken for the next departure. | The Osaka change shows “Arrive 11:30 · City loop · Departure pending”. The Odawara change shows both times and the 15-minute interval. |
| A matching service name disappeared from Library results. | Searching for City loop shows the service beside the modes. Enter focuses the visible second-leg departure field. |
| Untimed routes repeated “Anytime”. | Hakone → Kyoto shows it once, with both places and Set time. |
| Cancel dropped keyboard focus. | At 800 × 640, opening SIN → HND and activating Cancel with Enter returns focus to that journey. |

## Verification

In a fictional Chrome trip, a 10:10 train arrival triggered the warning for a 10:00 onward bus. Correcting the arrival to 09:50 and confirming the booking change and activity overlap left a 10-minute transfer and a 90-minute journey after reload. The original 09:45 ticket and confirmation remained intact. Mia saw only the bus and no transfer.

In a separate test, the 23:00 Singapore flight arrived at 08:00 in Tokyo the following day, eight hours later. Changing the arrival to 08:20 produced 8h 20m after reload. The ticket still showed 08:00 and the departure night remained in transit.

[Transport tests](../../tests/transport.spec.ts) cover departure groups, layout, keyboard access, service search, ticket discrepancies and saved leg IDs. [Time-zone tests](../../tests/time-zones.spec.ts) and [attendance tests](../../tests/attendance.spec.ts) cover date changes and traveler boundaries. Verification used local Chrome, fictional trips and simulated viewport sizes. Hosted accounts and physical devices remain unverified.

All 48 focused checks passed. The full local Playwright run with the cloud fixture passed all 178 tests, including the final check for a fully visible departure field. The optimized local build, type checking and whitespace check passed. No deployment was performed.
