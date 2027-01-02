# Backlog

Only what is still open. Take an item out when it is built.

## Waiting for a decision

- Show who is editing an activity, without locking it.
- Give a trip a cost total.
- Add an overview of the whole trip with dates, places, stays and major connections, from which travelers can jump to any day.
- Make **Add transport**, **Plan separately** and **Select** easier to recognize without adding much text. **Add transport** has the same icon as the Transport tab.
- Bring back a **Now** button in the agenda toolbar. It was removed for now.
- Add a welcome page for people who are signed out.

## Later

- Check that the way data is stored is good for travelers’ own subcategories.
- On the **Transport** page, write out the city or airport name, not only the code.
- A review of security and privacy, and alerts about packages with known security problems.
- Speed up first page load (first paint) with CDN caching or a similar approach, while keeping the Content Security Policy protection that per-request nonces in `proxy.ts` provide.
- Build benchmarks for usual use cases to test against.
- An AI of the app’s own that reads emails, PDFs and screenshots, in place of the prompt for the traveler’s own AI. Review data handling and verification first.
- Notifications outside the app, such as for cancellation deadlines.
- Rooms within a stay, merging visits planned separately, reusing earlier groups for separate plans, and sharing links for one traveler.
- More filters for research details, once a map is designed.

### Code and tests

From a review of the interface and the tests, checked on 2 January 2027. Travelers don’t notice these.

- Trips: `openTrip` on a trip that isn’t listed loads it and then drops it. Signing out leaves `closed`, `incoming` and `error` as they were.
- Loading: the wait after failures isn’t reset once loading works again, and a change heard during a save can load up to a second late.
- Map: after the limit is reached, one needless request still goes out. Lookups that overlap can finish in any order, and one function is named like a hook but isn’t one.
- Saving: `queue.returned` is never cleared.
- The interest store is created in `useMemo`, which React may throw away.
- Drawing: `SidebarRow` never profits from its `memo`, and hand-written memoization that doesn’t work should go. The clock of a trip is worked out twice, in `useAgendaSettings` and `useAgendaDays`. `useParents` works out the items again.
- Remove `useWhenReady` and do each of its eight uses directly.
- The service worker’s file list cuts paths at the first `.next`, which breaks in a folder whose own name contains it.
- GitHub checks: the weekly check has no summary when installing fails, and each push builds the app three times.
- Page tests: `intercept` can leak into the next test, requests lose their abort signal, and `matchMedia` never reports a change.
- The Google stand-in’s `Overlay.setMap(null)` doesn’t remove the overlay.
- Replace the fixed waits in tests: `hear()` and the one in `tests/friends.spec.ts`.

## The live site

- Give the live site its own [Google Maps key](cloud.md#google-maps), with Rick’s billing account, daily limits and emails about usage.
- Sign in, open an invite link with a second account and open a view link. Then enter the real trip.
