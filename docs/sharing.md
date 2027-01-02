# How sign-in and sharing work

This page explains the current design. The reasons are in the [decisions](decisions.md#sharing). For setup steps and the rules behind each migration, see [cloud setup](cloud.md).

## The short version

- Trips live only in the cloud. Planning needs a Google sign-in, and a new account starts with no trips.
- Google sign-in identifies a person. It gives no access to a trip by itself.
- A trip has one owner. The owner invites editors with one invite link.
- A view link lets anyone who has it read the schedule without signing in.
- Friends' changes appear live. The last trip opened can be read without a connection.
- Every read and write of a trip is checked in the database, so a modified browser gains nothing.

## Who can do what

| | Owner | Editor | Anyone with the view link |
| --- | --- | --- | --- |
| See the schedule | Yes | Yes | Yes |
| See place names, addresses and the chosen place to stay | Yes | Yes | Yes |
| See traveler names, notes, prices, booking details and unscheduled ideas | Yes | Yes | No |
| Change or remove plans, and delete an unlinked traveler | Yes | Yes | No |
| Mark interest in an activity | Yes | Yes | No |
| Invite or remove editors | Yes | No | No |
| See travelers’ profile photos | Yes | Yes | No |
| See the email addresses of invited people | Yes | No | No |
| Copy, reset or turn off the invite link and the view link | Yes | No | No |
| Connect another person's account to a traveler | Yes | No | No |
| Delete the trip | Yes | No | No |
| Leave the trip | No | Yes | No |

There is no signed-in, view-only role. A friend either edits the whole trip or uses the view link.

The view link can show that the group is away, on which dates, and the name and address of the place to stay. An undecided comparison shows only its dates and the number of options. The calendar follows the owner’s clock. For that, the link’s data says which transport changes it, and the arrival day and time zones of transport without times, but not who travels.

## Signing in with Google

1. **Continue with Google** opens Google's sign-in page through Supabase Auth, using the PKCE flow.
2. Google confirms the person and returns to the Supabase callback address. Supabase then returns them to the ItinIt site they started from. Both addresses must be on an allowlist: the callback in the Google client, and the ItinIt address in Supabase.
3. Supabase creates an account on the first sign-in and finds the same one after that. Beta and production have separate accounts.
4. The session is kept in that browser. An access token lasts an hour by default and is renewed automatically. By default the [session itself has no end date](https://supabase.com/docs/guides/auth/sessions), so a person stays signed in until they sign out. **Sign out** ends the session in that browser only.

ItinIt needs only the person's identity: `openid`, email and profile. It does not ask for Gmail, Calendar or Drive, and it does not use Google access after sign-in. With only these scopes, Google does [not require a test user list](https://support.google.com/cloud/answer/15549945?hl=en), even while the consent screen is in **Testing**. Adding any other scope changes that and can require Google's review.

Without a custom domain, Google's screen names the [Supabase project address](https://supabase.com/docs/guides/auth/social-login/auth-google) instead of ItinIt. Friends should be told to expect it.

Any Google account can sign in and create its own trips. Signing in shows nobody else's trips.

## Page addresses

- Each trip and section has its own address: `/trips/<trip id>`, then `/activities`, `/stays` or `/transport`. Refresh, Back, Forward and bookmarks keep the place. The plain site address opens the last trip.
- The address gives no access. Somebody who can't open the trip is told so, with the Google address in use. The page doesn't say whether the trip exists.
- Google always returns to the plain address, which is the one on the allowlist. The browser tab remembers where the person was going and takes them there.
- Back never reaches behind an open form. A changed visit, stay or transport is paused, like when switching tabs.
- One page serves every address ([lib/address.ts](../lib/address.ts)), so switching loads nothing. The view link keeps its own address.

## What a page may do

- [Each page's policy](../lib/contentSecurityPolicy.ts) lets the browser run only ItinIt's own scripts, and connect only to ItinIt and its database. The sign-in is kept in the browser, so a script that slipped in must not be able to run or send it anywhere. Each visit gets its own code for this, which is why pages are made on request.
- When the server refuses a sign-in, the app renews it once and tries again. If that fails, the message asks to reload the page, and what was typed stays until then.

## Accounts, invitations and travelers

These are three separate things:

| | What it is | What it controls |
| --- | --- | --- |
| Account | A person signed in with Google | Who is asking |
| Editor | An account that joined a trip with the invite link | Whether that account can edit |
| Traveler | A person on the itinerary, with or without an account | Whose plans are shown |

1. The owner sends the [invite link](#the-invite-link), and the friend presses **Join trip**. Nobody is put on a trip without choosing to. **Share trip** lists the owner and everyone who joined.
2. Joining makes that account an editor at once. Access follows the account, not the email address.
3. If every traveler already has an account, or there are none, the friend is added as a new traveler. Otherwise they choose a traveler, join as a new one, or only help plan. A new traveler joins the original group in separate plans and is then asked who they go with.
4. Removing an editor blocks their next read or save and releases their traveler link. The traveler and plans stay. A page already open closes the trip and erases its offline copy as soon as it hears about the change. If there is an unsaved draft, the trip stays readable until the draft is discarded.

## Profile

**Profile** opens from the header, and from the page an account without trips sees. It holds what belongs to a person on every trip:

- **Name.** The name friends see.
- **Photo.** Optional. The middle square of a picture, shrunk on the device before it is sent. The original never leaves the device. People on the same trips see it in place of the initial, and the view link never includes it. It is stored in the database, so it has no address of its own, and it is deleted with the account. Without one, the initial shows. The Google picture is not used.
- **Appearance.** Theme, light or dark, and the trip illustration. A choice shows at once and is kept with **Save changes**. The account keeps them, so they follow the person to other devices. Each device also keeps the last look, for before the account has loaded and for reading offline.

How the agenda is shown (**View settings** in its toolbar) stays on the device.

### Send feedback

Anyone signed in can report a problem or an idea from the header, up to 100 times a day. The app adds the trip’s ID, the section, its own version, the browser and the size of the window. The database adds the account and the time. A picture of the page is sent only when the person adds it, and they see it first. [Only Rick and the AI that reads for Rick](feedback.md) see a report. It is deleted with the account.

### Deleting an account

The person chooses who takes over each trip that a friend has joined. That friend becomes the owner and keeps the same traveler. All plans, other editors and the view link stay, and the former owner’s traveler stays without an account. Trips nobody else has joined are deleted. The database does all of it in one transaction and stops if somebody joined or left in the meantime.

### The invite link

- Each trip has at most one working invite link, `/invite/<token>`, with no end date. The owner can copy, reset or turn it off in **Share trip**, like the view link. The two are separate.
- Whoever opens it sees the trip's title and nothing else. After signing in they see which account they are using, and **Join trip** makes that account an editor. Somebody who is already on the trip goes straight to it.
- Anyone who gets the link can join. The owner sees each person and their email address in **Share trip**.
- Resetting the link or turning it off keeps the people who joined. Removing a person replaces a working link in the same step, so they can’t come back with the old one. Friends who haven’t joined yet need the new one. A link that is off stays off.

## Saving together

- A save sends what changed and the version it started from. The database writes only that, also when others saved different things in between. If they changed something it depends on, such as the same item, a visit at the same time or the travelers, the app sends the whole edit and the server merges the two or asks. Edits to different items both survive.
- Each device sends one save at a time, in order ([saveQueue](../components/planner/saving/saveQueue.ts)). The planner shows the plan it expects back, worked out with the same merge. If a save fails, the edits behind it that depend on it wait for **Retry**, and the others are still sent.
- If two people change the same item, the second save is stopped for review. Neither edit is lost silently.
- Undo covers only your own changes in the open page. There is no trip history or restore after a reload.

### Live changes

1. After a trip changes, the database sends a signal to each current member through [Supabase Realtime](https://supabase.com/docs/guides/realtime/broadcast). It carries the trip's ID and version, or the ID of the activity whose interest changed, never any plans.
2. Each account can listen only to its own private channel, and the database decides who is addressed. Someone removed from a trip gets one last signal and nothing after it.
3. The app then asks about that trip only. It says which version it has and loads the items that changed since, through the usual permission checks. It loads at most once a second, so several changes at once arrive together. It also loads when a person returns to the tab, reconnects or gets back online, so a lost signal only delays a change, and then it asks about all trips.
4. Opening the app loads one trip with its plans. My trips shows the others, and each loads when it is opened for the first time.
5. A change waits while it could disturb something: a drag, a group selection, an open trip, traveler or separate-plan form, or a question on screen. An open visit, stay or transport keeps what was typed. If the same item changed, saving asks for a review.

## The view link

Each trip has at most one working link, with no end date. The owner can copy it again at any time in **Share trip**. **Reset link** replaces it and **Turn off** stops it. The link contains a long random token, which the database stores so that it can be shown again. Search engines are asked not to index the page.

## Reading without a connection

- The device keeps one read-only copy of the last trip opened, including booking details. It shows the agenda and the details of each item. Unscheduled ideas are not shown. Another trip’s address says that only the last one is kept, and offers to open it.
- A device that opened a view link keeps a copy of the last one, with only what the link shows. It is erased when the link turns out to have ended.
- The copy opens when the device is offline, or the server does not answer or answers with an error. It says when it was saved. The planner returns by itself once there is a connection.
- Signing out erases both copies. The trip’s copy also goes with the next successful load after the trip was deleted or the person lost access to it, and ItinIt then says so.
- The page and all its files, also the fonts and the airport names, are kept by [a service worker](../app/sw.js/worker.js), in production builds only. [Each build](../app/sw.js/route.ts) lists its own files. Those of the build before stay until the next one, so that a tab that is still open keeps working after a release. It never stores trips.

## Deleting and leaving

Both are in **Edit trip**. Deleting is permanent right away. The confirmation names everyone who loses access, including anyone with the view link. When an editor leaves, their traveler and plans stay, and they need the invite link to come back.

## Beta and production

| | Beta | Production |
| --- | --- | --- |
| Site | Preview deployment of `codex/beta`, open to anyone with the address | `main` |
| Supabase | A project used only for beta | Its own project, in use since December 25, 2026 |
| Vercel variables | Preview only, limited to the `codex/beta` branch | Production only |
| Google | One client in the ItinIt Google Cloud project | A second client in the same Google Cloud project |

Vercel's own sign-in has been off for beta since December 22, 2026. Anyone with the address can open beta and sign in with Google, and sees only their own trips. Beta is for testing. Real trips belong on production.

## Known limits

- An owner can pass a trip to somebody else only by deleting their account in **Profile**.
- Deleting an owner’s account in the Supabase dashboard instead deletes their trips for everybody.
- A copy on a device that never reconnects cannot be erased from elsewhere.
- Changes need a connection. Nothing typed offline is queued.
- Supabase's [free plan](https://supabase.com/pricing) pauses a project after a week of inactivity and has no automatic backups. Pro starts at $25 a month, does not pause and keeps daily backups for seven days.
- Automated tests run the real database rules with made-up accounts. They do not cover Google's own sign-in screen or the hosted Realtime service.
