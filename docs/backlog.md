# Backlog

Only what is still open. Take an item out when it is built.

## To fix

- When a friend deletes a trip while you are offline, coming back shows only **No trips yet**. It should say that the trip was deleted.
- Opening another trip’s address while offline shows the last opened trip, the only one kept on the device, without saying so.
- View links have no offline copy, so reloading one offline shows the browser’s own page.
- In **Fit day** zoom, a short gap at the end of the day lets its hidden hover controls poke past the bottom of the calendar, adding a few pixels of scroll space that can clip the top of the opening hour.

## Waiting for a decision

- Show who is editing an activity, without locking it.
- Give a trip a cost total.
- Add a map beside the agenda, with numbered stops and grouping by area, hidden by default. The provider is open.
- Add an overview of the whole trip with dates, places, stays and major connections, from which travelers can jump to any day.
- Make **Add transport**, **Plan separately** and **Select** easier to recognize without adding much text. **Add transport** has the same icon as the Transport tab.
- Bring back a **Now** button in the agenda toolbar. It was removed for now.
- Add a welcome page for people who are signed out.

## Later

- Check that the way data is stored is good for **Anytime** items meant for certain travelers, and for travelers’ own subcategories.
- Find airports by their code, such as YVR, when adding transport.
- On the **Transport** page, write out the city or airport name, not only the code.
- When somebody adds transport with details that differ from the others’, put them on a separate plan automatically. What counts as different is open.
- Have TypeScript check calls to the database. `lib/cloud/call.ts` takes any function name and arguments, so only a test finds a typo. Supabase can generate the types.
- Replace the places where the code tells TypeScript that a value is always there (`!`), about 285 outside the tests, with a check or a better type. Each wrong one could crash part of the app. Add a lint against new ones.
- A review of security and privacy, and alerts about packages with known security problems.
- Speed up first page load (first paint) with CDN caching or a similar approach, while keeping the Content Security Policy protection that per-request nonces in `proxy.ts` provide.
- Build benchmarks for usual use cases to test against.
- An AI of the app’s own that reads emails, PDFs and screenshots, in place of the prompt for the traveler’s own AI. Review data handling and verification first.
- Let people send feedback while a large dialog such as **Edit trip** is open, or on the phone while a window for adding is open. Both cover the way to **Send feedback**, so its picture can’t show a problem there. How it works is open.
- Adding many activities at once. How it works is open.
- Notifications outside the app, such as for cancellation deadlines.
- Rooms within a stay, merging visits planned separately, reusing earlier groups for separate plans, and sharing links for one traveler.
- More filters for research details, once a map is designed.

## The live site

- Sign in, open an invite link with a second account and open a view link. Then enter the real trip.
