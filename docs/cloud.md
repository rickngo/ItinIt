# Google sign-in and shared trips

This page covers setup and database rules. [How sign-in and sharing work](sharing.md) explains the design in plain terms, including its limits.

Planning needs this setup, because trips live only in the cloud. Use a Supabase project and credentials for a Google OAuth web client.

1. In Supabase, turn on `pg_cron` under Database, Extensions. It deletes old map positions every day.
2. Apply every SQL file in `supabase/migrations` to the selected project, in filename order, before using this client. The [list below](#migrations) says what each one does.
3. In Supabase Authentication, enable Google. Register the provider callback URL displayed by Supabase as an authorized redirect URI in the Google client. Enter the Google client ID and secret in Supabase. [Google OAuth setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
4. Under Supabase Authentication URL Configuration, set the deployed site origin and allow the development URL used for sign-in, such as `http://localhost:3000/`.
5. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the project's ignored `.env.local`. See [.env.example](../.env.example). Restart the development server or rebuild the deployment.
6. Sign in with Google and create a trip. The owner can copy an invite link for friends. Joining opens the shared trip.
7. A read-only link shows scheduled plans and excludes private booking details, candidate lists and library-only activities. Resetting the link replaces it. Turning it off takes effect on future reads.

## Migrations

| | File | What it adds |
| --- | --- | --- |
| 1 | `202612070001_trip_planner` | Trips and editor access |
| 2 | `202612070002_agenda_records` | Activities and agenda entries in individually versioned rows |
| 3 | `202612070003_public_travel_details` | Transport endpoints and subcategory icons on the view link |
| 4 | `202612070004_activity_interest` | Each traveler's interest in a saved activity |
| 5 | `202612080001_group_splits` | Validation of group splits |
| 6 | `202612170001_separate_plans` | Periods of several days, attendance exceptions and anonymous schedules |
| 7 | `202612170002_accommodation` | Stay guests, hotel options and private overnight overrides |
| 8 | `202612180001_transport` | Journeys, local dates, connections and passengers per leg |
| 9 | `202612180002_traveler_links` | Private links between accounts and travelers, and a protected roster |
| 10 | `202612180003_joining` | Account names, what happens on first joining, and owner corrections |
| 11 | `202612220001_sharing` | One lasting view link, live signals, deleting and leaving a trip |
| 12 | `202612220002_traveler_links_account` | An index for finding an account's traveler |
| 13 | `202612220003_load_one_trip` | A save reads one trip instead of all of them |
| 14 | `202612230001_account_settings` | A person's appearance, and deleting their account |
| 15 | `202612230002_invite_link` | One link per trip that lets people join as editors |
| 16 | `202612230003_owner_clock` | Whose clock everyone's calendar and the view link show |
| 17 | `202612230004_profile_photos` | One photo per account, shown to people on the same trips |
| 18 | `202612240001_parent_activities` | Checks which visits are parents and what is inside them, and shows it on view links |
| 19 | `202612240002_outings_to_parents` | Turns saved outings into parent activities. Apply it once the app that reads them is live |
| 20 | `202612240003_quick_items` | Marks quick items on a view link, so that they are gray there too |
| 21 | `202612250001_invite_by_link_only` | The invite link is the only way to add somebody |
| 22 | `202612250002_flat_functions` | One function for each action, one set of checks for a trip, and saved trips in one format |
| 23 | `202612250003_drop_replaced_functions` | Drops what only the app before migration 22 calls. Apply it once the app after it is live |
| 24 | `202612250004_check_what_the_app_checks` | Refuses trips with mistakes that only the app checked, such as a visit outside the trip |
| 25 | `202612250005_accept_gmt_zones` | Accepts GMT0, GMT+0 and GMT-0, which the app offers and migration 24 refused |
| 26 | `202612250006_check_the_home_zone` | Refuses a trip whose home time zone is missing or unknown |
| 27 | `202612260001_missing_journeys` | Tells a view link which time zones nobody chose and which day transport without times leaves |
| 28 | `202612280001_trip_tables` | A table for each kind of record, and trip format 3. Apply it right before the app that reads it goes live, because the app before it can’t open a trip after it |
| 29 | `202612280002_drop_trip_documents` | Drops where trips were stored before migration 28. Apply it once the app after migration 28 is live and every trip opens |
| 30 | `202612280003_drop_home_airport` | Drops the home airport from the profile |
| 31 | `202612290001_load_what_changed` | Leaves out the trips and photos that the page already has. Apply it before the app that asks for this |
| 32 | `202612290002_limit_trips` | Lets one account own at most 100 trips |
| 33 | `202612290003_save_one_change` | Saves one change instead of the whole trip, and sends friends only what changed. Apply it before the app that asks for this |
| 34 | `202612290004_drop_whole_trip_functions` | Drops the functions that the one before replaced |
| 35 | `202612290005_note_every_change` | Notes what changed when somebody joins, or travelers and their links change |
| 36 | `202612290006_load_only_what_is_open` | Sends whole only the trips a page opens, answers about one trip or one activity's interest, and names that activity in the signal |
| 37 | `202612290007_one_word_per_thing` | Renames tables, columns and values to the words in the [glossary](../GLOSSARY.md), and trip format 4. |
| 38 | `202612290008_feedback` | Keeps [what people report](feedback.md) from the app, which can add to it but not read it. Apply it before the app that sends it |
| 39 | `202612290009_only_todays_words` | Drops the translation to the words and trip format from before migration 37 |
| 40 | `202612300001_land_before_leaving` | Lets a flight that lands within the trip leave the day after its last day, over the date line |
| 41 | `202612300002_drop_restaurant` | Clears the Restaurant subcategory, which kinds of food replaced |
| 42 | `202612300003_day_twice` | Keeps which of two days with the same date a plan without a time is on, when a flight lands before it leaves |
| 43 | `202612300004_anytime_for_some` | Keeps who an Anytime item is for, and trip format 5 |
| 44 | `202612300005_stay_estimates` | Keeps a nightly price and cancellation policy on saved places to stay, and trip format 6 |
| 45 | `202701010001_real_ids` | Makes every ID a real UUID and keeps every link, indexes the links, gives each kind of record its own functions, and trip format 7. Apply it right before the app that reads it goes live |
| 46 | `202701010002_honest_promises` | Stops telling Postgres that the answers of five functions never change |
| 47 | `202701020001_map` | Keeps the Google place of an activity, positions for 30 days, and how many requests went to Google each day. Apply it before the app that shows the map |
| 48 | `202701020002_spots` | Keeps the pin or area that people set for an activity, and lets looked-up positions be areas. Apply it right before the app that uses it |
| 49 | `202701020003_count_searches` | Counts searches at Google apart from place lookups. Apply it before the app that uses it |
| 50 | `202701020004_limit_requests_by_month` | Stops requests to Google at 7,000 a month, raises the daily limits, and keeps the count when an account is deleted |
| 51 | `202701020005_flights_apart_on_view_links` | Says on the view link which transport belongs to which separate plan. The app works before and after it |
| 52 | `202701020006_map_for_members` | Counts requests to Google only for people on the trip, and deletes old positions in a daily job. Turn on `pg_cron` first, and apply it right before the app that uses it |
| 53 | `202701020007_clear_answers` | Lets a trip whose answer got lost be created again, and keeps error 42501 for missing access |
| 54 | `202701020008_same_rules` | Refuses what the app refuses too: two bookings of one activity, check-in hours on other activities, and visits to places to stay |
| 55 | `202701020009_everyone_by_name` | Makes stays and Anytime items that name every traveler for everyone |

A migration that adds a rule converts the trips already saved and runs `check_trip` on each of them. A trip that fails then cancels the whole migration.

## How a trip is stored

Each kind of record has a table with a column for each detail, and so does each list inside one, such as the options of a visit or the guests of a stay. The tables check single values and the links between records. `itinit_private.check_trip` checks the rules that compare several records, such as a train that leaves before the last one arrives.

Every ID is a UUID, and is used once in a trip. Which traveler belongs to which account is only in `traveler_links`. Who a stay, a leg or an Anytime item is for is the list of its travelers, and an empty list means everyone. The chosen option is marked on the option.

Each kind of record has a function that writes it, such as `write_stays`, and one that reads it, such as `read_stays`, for all its records or only the ones asked for. A new detail needs its column, a line in both, and a decision about the view link. A test fails when a link between tables has no index, or when a migration copies a function that it doesn’t change.

`itinit_save_change` saves one change. The `changes` table notes in which revision each record last changed. That tells whether two people changed the same or related things, and what a friend’s page still has to load. When a friend was faster with something related, nothing is saved. The answer holds what they changed, and the app merges the edit with it and sends it again. Everything that raises a trip’s revision goes through `raise_revision`, and `note_changes` writes those notes for the last 1,000 revisions. A page loads a trip whole only when it opens it for the first time, or when its version is from before the notes began.

`TRIP_FORMAT` in [schema.ts](../lib/model/schema.ts) goes up with every change to what a saved trip looks like. A migration changes the number that the database expects at the same time. An older app that is still open then asks the traveler to reload instead of saving a trip without the new details.

## Beta setup

Beta uses its own Supabase project, holding only test data. Set it up in this order. Never commit the Google client secret, the database password or a Supabase secret key. To empty it, change the date in [beta-reset.txt](../.github/beta-reset.txt) and push. Everything goes except the test users.

1. **Database.** Apply the migrations as described above. Beta's list of applied migrations matches the file names, so `supabase migration list` and `supabase db push` work. The Supabase connector records its own timestamp instead. After applying a file with it, set that row's `version` in `supabase_migrations.schema_migrations` to the number at the start of the file name.
2. **Google Cloud.** Use an **External** audience and only the `openid`, `userinfo.email` and `userinfo.profile` scopes. Create a **Web application** client for beta.
   - Authorized JavaScript origin: the beta site origin.
   - Authorized redirect URI: `https://<beta-project-ref>.supabase.co/auth/v1/callback`.
3. **Supabase Auth.** Enable Google with that client's ID and secret. Set the Site URL to the beta origin. Add `<beta-origin>/**` to the redirect URLs, and `http://localhost:3000/**` for local work. If email sign-in is enabled for test accounts, keep **Confirm email** on.
4. **Vercel.** Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` for **Preview** only, limited to the `codex/beta` branch. Leave **Production** unticked. Redeploy, because these values are fixed when the site is built. `regions` in `vercel.json` runs saves in Portland, next to beta's database in Oregon. Keep the two together, because each save asks the database twice.
5. **Check.** Sign in, create a trip and reload. Invite a second account and change the trip in both browsers. Open the view link signed out, turn it off and check that it stops working.

## Google Maps

The [map](decisions.md#map) and the suggested places are hidden until `NEXT_PUBLIC_GOOGLE_MAPS_KEY` is set. Like the other public values, it is fixed when the site is built.

- **Beta** uses a [Maps Demo Key](https://developers.google.com/maps/documentation/javascript/demo-key), for **Preview** only. It needs no card and stops at 100 requests a day for each service. Never use it on live.
- **Live** needs its own key from a Google Cloud project with billing. Turn on only Maps JavaScript API and Places API (New), and set [daily limits](https://developers.google.com/maps/billing-and-pricing/manage-costs) for each. At 300, Google itself keeps a month under the 10,000 that are [free](https://developers.google.com/maps/billing-and-pricing/overview). For a big planning day raise them to 1,500, and lower them again afterwards, because then only ItinIt’s own count keeps the month free. The browser sees that key, so allow it only on the live address and only for Maps JavaScript API. Put a second key, only for Places API (New), in `GOOGLE_MAPS_SERVER_KEY`, because requests from the server come from no address. Without it, the server uses the public key.

The server asks Google for places, after `itinit_count_map_requests` has counted the requests and found room. That function holds ItinIt’s own limits, 7,000 a month and 1,500 a day for everyone and 750 a day for one person, for each kind of request: map openings, suggestions, searches and place lookups. Finding a typed address is a search and then a place lookup. Google’s searches are [free without a limit](https://developers.google.com/maps/billing-and-pricing/pricing) only while they ask for nothing but the place’s ID. To see what was used, read the `map_requests` table.

## Production

Production has its own Supabase project and Google client, as [decided](decisions.md#sites-and-services). It is set up like beta, with these differences:

- The Supabase project is in the same region (West US, Oregon). Enable Google only, and add no localhost or beta addresses.
- The Google client is a second one in the same Google Cloud project, with the production origin and the live project’s callback address.
- The two variables in Vercel are for **Production** only.

Accounts and trips do not carry over from beta. [Releases](releases.md) says how both change, and how to undo it.

## Collaboration and database rules

Updates to separate records can merge across editors. Concurrent changes to the same record are reported for review. Moving a parent activity commits it and the visits inside together. The warning preference belongs to the signed-in account.

Trip owners and invited editors can see each other's activity interest and change their own. The interest belongs to the saved activity and is removed when that activity is deleted. It stays private to the planning workspace when a public link is active.

Traveler profiles describe participation only. An editor can add a guest by name without granting access. Profile selection is stored in session storage per trip and signed-in viewer. Switching profiles never changes the authenticated account or its activity interest.

### Live signals

The eleventh migration adds one read policy on `realtime.messages`. An account can receive private broadcasts only on the topic `itinit:<its own ID>`. It cannot send any. Triggers on trips, editors and activity interest call `realtime.send` for each current member. The payload holds only IDs and the revision. `realtime.send` reports a failure as a warning, so a Realtime problem never blocks a save. Realtime must be enabled for the project. No table is added to a publication.

## Traveler identity and account linking

A traveler is linked to an account only when its person chooses it, joins, or creates the trip, or when the owner corrects it. Names alone never establish an association. A suggestion in the joining prompt requires the person to choose it.

New trips link the creator on the initial save. `itinit_join_trip` makes the account an editor. Only joining can create a traveler automatically: the database locks the trip, checks for unlinked profiles and, if there are none, creates and links a traveler in the same transaction. The new traveler joins the original group in all separate plans. Existing assignments and reservations stay intact. **I'm just helping plan** releases the link while preserving the traveler and access. Reloading cannot recreate a link.

`itinit_account_name` reads the caller's saved names or Google account defaults. `itinit_save_name` accepts changes only for the authenticated account at the reviewed name revision. A conflict shows the newer name and retains the draft. The private workspace supplies itinerary labels separately from the editable trip. Only the owner gets the accepted member list with account emails and the corresponding profile IDs. The public itinerary projection is unchanged.

The private `traveler_links` table allows one traveler per account and one account per traveler on each trip. The private workspace returns linked traveler IDs, the caller’s own traveler ID and whether to offer a choice. The editor’s row records whether that choice is settled. Deferring or helping plan from the name list creates no traveler and suppresses further prompts. If deferral fails to save, the app remembers it for the session and offers a retry.

`PATCH /api/trips` accepts a traveler action. When it deletes somebody, the server works out what changes on the itinerary from the reviewed revision. The database locks the trip, checks editor access and applies the decision in one transaction. A competing claim or an outdated switch requires a fresh choice. Only the linked person or owner may unlink. Removing editor access releases that person's link in the same transaction. No link changes another trip or grants access.

For a correction, the owner reviews the affected profiles and accounts in **Manage travelers → Link an account**. The `itinit_assign_traveler` function checks ownership, trip revision, profile ID and current membership under the trip lock. It releases the two previous associations if necessary, then writes one new link. A stale decision must be reviewed again. No plans move and no sharing rights change.

Any editor can permanently remove an unlinked traveler after review. The server checks confirmed bookings and the database requires an override when affected. Shared records keep remaining participants and reservations. Only plans assigned exclusively to the departing person are removed. Ordinary saves cannot replace existing profiles or bring back a retired ID. Account decisions and permanent deletion never enter personal history.

## Public itineraries

The read-only RPC returns the public schedule and an ordered set of anonymous groups for each period. Each group contains only the IDs of its visible separate visits. A linked occurrence can appear in multiple groups and still has one public visit record. Shared visits appear in every view. The public page assigns labels such as **Group A** and **Group B** locally. Check the RPC response as well as the rendered page when testing privacy and link revocation.

## Stays and public links

A stay and its options share one revision. Properties keep their own revisions, and so do private overnight overrides. The API validates the trip and merges against the latest revision. The database writer checks access inside the existing transaction and rejects unknown places to stay and guests.

On a public link, an undecided comparison exposes dates and a generated **Comparing · X options** label. A chosen stay exposes its scheduled property. Keep backups, traveler assignments, notes, overrides, quotes, deadlines, booking links and confirmation references out of the public response. Test both the raw RPC and the phone page after changing these projections.

## Transport and public links

Transport and its legs share one revision. A leg holds everything about its ride, and has either times or only the local days and zones. Setting or clearing times keeps the other details and the leg ID.

The database writer uses the existing membership and revision checks within the same transaction. It rejects duplicate legs, unknown modes or travelers and impossible connections. The public itinerary shows scheduled transport routes and times. It excludes unscheduled legs, passenger lists, notes, seat and service details, references and original tickets. Selecting passengers never grants access to a trip.

## Group edits and personal recovery

A group change goes the same way as any other edit. The app compares the selected records, which the traveler reviewed, with the latest trip, and the database refuses the change when anything was saved in between. So nested plans and transport that depend on them are checked too. This protects a duplicate even if the operation would only write new rows. A concurrent change that introduces an unreviewed overlap requires a fresh review. The membership check and the revision lock govern the single database transaction.

The browser keeps each editor’s history in memory, scoped to the trip and account. It records the proposed change only after a successful write. A reversal compares the expected record contents before adopting fresh revisions from earlier reversals. The normal merge and permission checks run again on save. Unrelated writes from the server never become part of the personal undo step. No history, selection or review state enters the saved trip or the public projection.
