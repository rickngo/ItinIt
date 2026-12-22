# ItinIt

ItinIt is a trip planner organized around a horizontal agenda. Scroll across days to compare plans, then read a day from morning to evening. Save a possible stop, put it on a day, move it when plans change and see where you are staying each night. Each trip has its own itinerary and ideas.

The tests use a [fictional Kyoto trip](lib/sampleTrip.ts). The [MVP brief](docs/first-release.md) describes the planner, the experience on desktop and phone, and ideas for later. The [contributor guide](AGENTS.md) explains how to carry those priorities into future work.

For the desktop beta, start with the [implementation guide](docs/implementation.md). Finished phases are in [docs/history](docs/history/implementation.md). The [product context](PRODUCT.md), [design direction](DESIGN.md), [glossary](GLOSSARY.md) and [interactive prototypes and screenshots](docs/design/README.md) explain the decisions behind the planner. The separate phone design is pending.

## Run the planner

Use Node.js 22.12 to 26 and npm.

```sh
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). Planning needs a Google sign-in, so complete the [cloud setup](docs/cloud.md) first. A new account starts with no trips. Choose **Create trip**. Later, select the trip title on desktop or **My trips** on a phone, then **Create trip** for a separate itinerary.

Open the gear in the top bar and use **Theme** to choose **Daybreak**, **Explorer** or **Rosewood**. All three support light and dark mode. Explorer uses a plain header. You can hide the desktop illustration in Daybreak and Rosewood. This browser remembers the choices across trips. **Legend** keeps your custom colors for each trip. On the agenda, select a place beneath a date to scan that day's plans or open an entry.

In the desktop **Library**, choose the plus beside the heading and press Enter after typing a name. Open a row for details or use its calendar button to schedule it. Leave the time blank to put the visit in **Anytime**. Open its dated row to give it a time, or choose **Add another visit** to repeat it. Open the heading to choose **Stays**, **Transport** or **All types** and change what you can search and add.

Open the gear and use **View** for visible days, grid zoom, planning hours and card appearance. **Focus** gives the itinerary more room. On a group trip, select **Everyone · Overview** to compare separate plans and shared visits in a read-only calendar. Press Escape to return to your previous traveler.

In **Activities**, switch between **List** and **Gallery**. Group by region, subregion, category or planning status. Your browser remembers the grouping. Search reveals matches inside collapsed groups. Clear the search to restore the groups you had open. **Select all shown** includes only visible matches. You can select a recently added idea outside the current filters individually. Open an itinerary date to review existing visits or use the calendar-plus button to add a visit.

Close an edited visit, stay or journey with **×** to pause it. Choose a draft and **Resume** to continue, or use **Cancel** in the editor to discard it. Save changes before reloading the page. If a plan moves away from its reservation, check the warning mark and open the details for the original dates or times.

Choose **Travelers** in the agenda toolbar to add guests. Once there are several travelers, switch names to view each itinerary. The people button beside the selector opens **Manage travelers**. Viewing a plan leaves your account and access unchanged.

Open **Account settings** to edit your first name, optional last name and preferred display name. Your itinerary uses the preferred name or your first name. Matching names get a last initial when available.

Creating a trip links you to your traveler. On your first visit as an invited editor, choose an available name, join as a new traveler, help plan or decide later. If everyone is already linked, you start on your own new itinerary. Choose **I'm just helping plan → Help plan only** to unlink yourself and keep editing access. The traveler and their plans stay on the trip.

Use **Manage travelers → This is me** to claim an available profile later. Owners can also use **Link an account** to correct an association for someone already on the trip. Review who will be unlinked before confirming. All profiles and plans stay intact. Use **Share trip** to invite or revoke access and to copy the view link. **Edit trip** also has **Delete trip** for the owner and **Leave trip** for editors.

Owners and editors can **Delete traveler** only for an unlinked person. Review which plans stay and which disappear. Confirmed bookings require an extra acknowledgment. Contact the provider to change a reservation. Account links and permanent deletion are outside Undo and Redo.

Start a split with **Plan separately**. Open the tinted interval to preview other plans or change who goes together. Use **Customize** on a visit to change attendance, or **Make independent** to separate a copy without duplicating its reservation.

Open **Stays** to save a place by name or pick a night to plan a stay. Drag a saved property onto a night, drag the middle of a stay to move it or drag either edge to change its length. The date fields and **Move entire stay** offer the same changes by keyboard or touch. Review the affected nights before saving.

Use **Plan** to cycle through uncovered nights. In **Saved hotels**, select **Booked** to reopen a reservation by check-in date. Select two or more hotels and choose **Compare** to start a dated comparison. The region grouping preference is separate from Activities.

Use **Staying** to select guests independently of separate plans. **Compare hotels** keeps quotes and confirmations with each property. A comparison can stay undecided. Choosing an unbooked hotel leaves it planned. Open a night without a hotel to override automatic overnight coverage or add an explanation.

Open **Transport → Add transport** to save a route on the working day. Leave both times blank for an undecided schedule. Reopen the journey or drag it from the sidebar to set a time. Choose a mode to see its fields. Use **Add connection** to continue from the last stop. Review the transfer time and any booking or overnight changes before saving.

On group trips, use **Passengers** on each leg to change who goes. Switch travelers to see their journeys, landing clocks and nights. A single leg must cover midnight through 5 am in its departure zone to count as **In transit**.

Use **Select** on Itinerary to move plans to another day, shift their times, duplicate them or remove them together. Cmd/Ctrl-click toggles individual items and Shift-click includes a range. Review the affected plans before applying. Confirmed bookings stay with their originals. A change in ItinIt never updates a reservation with a provider.

In **Activities**, choose **Select → Edit activities** for shared categories, subcategories, regions, subregions and suggested durations. **Select all shown** uses the filtered list. Existing visits keep their scheduled times.

The **Undo** and **Redo** icons cover your own saved trip changes in this open page. Use Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z outside text fields. Each group edit is one step. A new edit clears Redo. If someone else changed the same item, review their latest work or skip the blocked step. Reloading clears history.

Friends’ changes appear without a reload. The last trip opened stays readable without a connection. See [how sign-in and sharing work](docs/sharing.md) for who can see and change what.

## Verify changes

```sh
npm run typecheck
npm run lint
npm run format:check
npm run test:rules
npx playwright install chromium
npm test
```

`npm run test:rules` runs the tests tagged `@rules`. They need no browser or build, so they finish in seconds. Tag a new test that way when it doesn't open a page. GitHub runs the type check, the linter and all tests on every push to `codex/beta` and `main` ([workflow](.github/workflows/checks.yml)).

[eslint-suppressions.json](eslint-suppressions.json) counts the findings that were there before the linter. New ones fail. When you fix an old one, run `npx eslint . --prune-suppressions`.

For installed Google Chrome, use `PLAYWRIGHT_CHANNEL=chrome npm test`. To use another installed Chromium, set `PLAYWRIGHT_EXECUTABLE_PATH` to its path. In a Claude cloud thread that is `/opt/pw-browsers/chromium`. Leave ports 3100 and 3165 free so Playwright can start the app and a [local cloud fixture](tests/cloudFixture.ts). The fixture runs the migrations in PGlite with fictional sessions. No hosted credentials are needed.

To test an existing server, set `PLAYWRIGHT_BASE_URL` to its origin. Build it with the fixture settings below, because every test signs in with a fictional account. The offline checks need a production build. Run the server and the tests in separate terminals.

```sh
VERCEL_ENV=preview NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3165 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture npm run build
npm run start -- --hostname 127.0.0.1 --port 3100
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm test
```

## Releasing changes

Push to `codex/beta` first and review the change on the [beta preview](https://itinit-git-codex-beta-argo-ce75.vercel.app/). Vercel deploys `main` to production automatically. Merge the reviewed revision into `main` only after the user explicitly approves its production release. See the [agent release workflow](AGENTS.md#release-workflow).

## Application stack

Use **React and TypeScript with the Next.js App Router, Supabase Auth and Supabase Postgres**. Next.js handles application requests, invitations and the public itinerary page. Supabase handles Google sign-in and sessions. Postgres stores trips and enforces who can read or change them. [Next.js backend guide](https://nextjs.org/docs/app/guides/backend-for-frontend) · [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Postgres access policies](https://supabase.com/docs/guides/database/postgres/row-level-security)

Consider a traveler moving lunch to Saturday. React can show the move immediately. Next.js validates the request, and Postgres checks the traveler’s permissions and saves the change. If a friend has already moved the same lunch, the traveler should see the newer plan and have a chance to retry. This kind of short, shared edit is typical of the planned web app.

## Other stack options

| Option | When it would be a better fit | Trade-off |
| --- | --- | --- |
| React or Next.js with a Go API and Supabase | A team already ships faster in Go, or several clients need an independently released API. | The team maintains a second service and the contract between TypeScript and Go. Google sign-in and Postgres can stay the same. [Go HTTP services](https://go.dev/doc/tutorial/web-service-gin) |
| React with Vite and Supabase | The priority is a statically hosted frontend with the same relational data model. | Public views load in the browser, and invitation and share-link operations need backend functions. [Vite](https://vite.dev/guide/) · [Supabase functions](https://supabase.com/docs/guides/database/functions) |
| React with Firebase Auth and Firestore | Editing without connectivity becomes a first-release priority. | Firestore offers offline sync. Concurrent edits to one document need care because the last write wins. [Firestore offline behavior](https://firebase.google.com/docs/firestore/manage-data/enable-offline) |

The Next.js and Supabase recommendation fits the current scope of one online web app. The choice of calendar layout and drag-and-drop library can follow the interaction design.
