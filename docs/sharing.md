# How sign-in and sharing work

This page explains the current design, the decisions behind it and the plan. For setup steps and the rules behind each migration, see [cloud setup](cloud.md). For the intended traveler experience, see [accounts and sharing](first-release.md#accounts-and-sharing).

## The short version

- Trips live only in the cloud. Planning needs a Google sign-in, and a new account starts with no trips.
- Google sign-in identifies a person. It gives no access to a trip by itself.
- A trip has one owner. The owner invites editors with one invite link, or by Google email address.
- A view link lets anyone who has it read the schedule without signing in.
- Friends' changes appear live. The last trip opened can be read without a connection.
- Every read and write of a trip is checked in the database, so a modified browser gains nothing.

## Who can do what

| | Owner | Editor | Anyone with the view link |
| --- | --- | --- | --- |
| See the schedule | Yes | Yes | Yes |
| See place names, addresses and the chosen hotel | Yes | Yes | Yes |
| See traveler names, notes, prices, booking details and unscheduled ideas | Yes | Yes | No |
| Change or remove plans, and delete an unlinked traveler | Yes | Yes | No |
| Mark interest in an activity | Yes | Yes | No |
| Invite or remove editors | Yes | No | No |
| See the email addresses of invited people | Yes | No | No |
| Copy, reset or turn off the invite link and the view link | Yes | No | No |
| Connect another person's account to a traveler | Yes | No | No |
| Delete the trip | Yes | No | No |
| Leave the trip | No | Yes | No |

There is no signed-in, view-only role. A friend either edits the whole trip or uses the view link.

The view link can show that the group is away, on which dates, and the name and address of the hotel. An undecided hotel comparison shows only its dates and the number of options. The calendar follows the owner’s clock. For that, the link’s data says which transport changes it, and the arrival day and time zones of transport without times, but not who travels.

## Signing in with Google

1. **Continue with Google** opens Google's sign-in page through Supabase Auth, using the PKCE flow.
2. Google confirms the person and returns to the Supabase callback address. Supabase then returns them to the ItinIt site they started from. Both addresses must be on an allowlist: the callback in the Google client, and the ItinIt address in Supabase.
3. Supabase creates an account on the first sign-in and finds the same one after that. Beta and production have separate accounts if they use separate Supabase projects.
4. The session is kept in that browser. An access token lasts an hour by default and is renewed automatically. By default the [session itself has no end date](https://supabase.com/docs/guides/auth/sessions), so a person stays signed in until they sign out. **Sign out** ends the session in that browser only.

ItinIt needs only the person's identity: `openid`, email and profile. It does not ask for Gmail, Calendar or Drive, and it does not use Google access after sign-in. With only these scopes, Google does [not require a test user list](https://support.google.com/cloud/answer/15549945?hl=en), even while the consent screen is in **Testing**. Adding any other scope changes that and can require Google's review.

Without a custom domain, Google's screen names the [Supabase project address](https://supabase.com/docs/guides/auth/social-login/auth-google) instead of ItinIt. Friends should be told to expect it.

Any Google account can sign in and create its own trips. Signing in shows nobody else's trips.

## Page addresses

- Each trip and section has its own address: `/trips/<trip id>`, then `/activities`, `/stays` or `/transport`. Refresh, Back, Forward and bookmarks keep the place. The plain site address opens the last trip.
- The address gives no access. Somebody who can't open the trip is told so, with the Google address in use. The page doesn't say whether the trip exists.
- Google always returns to the plain address, which is the one on the allowlist. The browser tab remembers where the person was going and takes them there.
- Back never reaches behind an open form. A changed visit, stay or journey is paused, like when switching tabs.
- One page serves every address ([lib/address.ts](../lib/address.ts)), so switching loads nothing. The view link keeps its own address.

## Accounts, invitations and travelers

These are three separate things:

| | What it is | What it controls |
| --- | --- | --- |
| Account | A person signed in with Google | Who is asking |
| Invitation | An email address on a trip, added by the owner or by joining with the invite link | Whether that account can edit |
| Traveler | A person on the itinerary, with or without an account | Whose plans are shown |

1. The owner sends the [invite link](#the-invite-link), or enters a friend's Google email in **Share trip** for an invitation that only that person can use. ItinIt sends no email. After an email invitation it shows a message with the site address and the invited Google address for the owner to copy and send. **Share trip** then lists each person as **Joined** or **Invited, not joined yet**.
2. When the friend signs in, the database compares the account's verified email with waiting invitations. A match attaches the invitation to that account. From then on access follows the account, not the email address.
3. If every traveler already has an account, or there are none, the friend is added as a new traveler. Otherwise they choose a traveler, join as a new one, or only help plan.
4. Removing an editor blocks their next read or save and releases their traveler link. The traveler and plans stay. A page already open closes the trip and erases its offline copy as soon as it hears about the change. If there is an unsaved draft, the trip stays readable until the draft is discarded.

An email invitation must match the address of the Google account the friend uses. If they sign in with a different one, they see **No trips yet** with the address they are using.

Email matching is only as safe as email verification. Supabase [joins sign-in methods with the same email](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-identity-linking.mdx) into one account. If email and password sign-in is enabled on a project, keep email confirmation on. Otherwise somebody could register a friend's address and take their invitation. The app offers only Google.

## Profile

**Profile** opens from the header, and from the page an account without trips sees. It holds what belongs to a person on every trip:

- **Name.** The name friends see.
- **Home airport.** The first flight of a trip starts from it and the next one goes back to it. It is only a suggestion.
- **Appearance.** Theme, light or dark, and the trip illustration. The account keeps them, so they follow the person to other devices. Each device also keeps the last look, for before the account has loaded and for reading offline.

How the agenda is shown (**View settings** in its toolbar) stays on the device.

### Deleting an account

The person chooses who takes over each trip that a friend has joined. That friend becomes the owner and keeps the same traveler. All plans, other editors and the view link stay, and the former owner’s traveler stays without an account. Trips nobody else has joined are deleted, also when an invitation is still open. The database does all of it in one transaction and stops if somebody joined or left in the meantime.

### The invite link

- Each trip has at most one working invite link, `/invite/<token>`, with no end date. The owner can copy, reset or turn it off in **Share trip**, like the view link. The two are separate.
- Whoever opens it sees the trip's title and nothing else. After signing in they see which account they are using, and **Join trip** makes that account an editor. Somebody who is already on the trip goes straight to it.
- Anyone who gets the link can join. The owner sees each person and their email address in **Share trip**.
- Resetting the link or turning it off keeps the people who joined. A person who was removed can join again while the link works, and **Share trip** says so.
- Joining leaves a waiting invitation for the account's verified email address. The next load accepts it, so travelers and live changes work as they do for email invitations.

## Saving together

- A save sends the edited trip and the version it started from. The server merges it with the latest version. Edits to different items both survive.
- Each device sends one save at a time, in order ([useSaveQueue](../components/planner/useSaveQueue.ts)). The planner shows the plan it expects back, worked out with the server's own merge. If a save fails, the edits waiting behind it aren't sent.
- If two people change the same item, the second save is stopped for review. Neither edit is lost silently.
- Undo covers only your own changes in the open page. There is no trip history or restore after a reload.

### Live changes

1. After a trip changes, the database sends a signal to each current member through [Supabase Realtime](https://supabase.com/docs/guides/realtime/broadcast). It carries the trip's ID and version, never any plans.
2. Each account can listen only to its own private channel, and the database decides who is addressed. Someone removed from a trip gets one last signal and nothing after it.
3. The app then loads the latest version through the usual permission checks. It also loads when a person returns to the tab, reconnects or gets back online, so a lost signal only delays a change.
4. A change waits while it could disturb something: a drag, a group selection, an open trip, traveler or separate-plan form, or a question on screen. An open visit, stay or journey keeps what was typed. If the same item changed, saving asks for a review.

## The view link

Each trip has at most one working link, with no end date. The owner can copy it again at any time in **Share trip**. **Reset link** replaces it and **Turn off** stops it. The link contains a long random token, which the database stores so that it can be shown again. Search engines are asked not to index the page.

## Reading without a connection

- The device keeps one read-only copy of the last trip opened, including booking details. It shows the agenda and the details of each entry. Unscheduled ideas are not shown.
- The copy opens when the device is offline or the server does not answer. It says when it was saved. The planner returns by itself once there is a connection.
- Signing out erases the copy. So does the next successful load after a person loses access to their trips.
- The page itself is kept by [a service worker](../public/sw.js), in production builds only. It never stores trips.

## Deleting and leaving

Both are in **Edit trip**. Deleting is permanent right away. The confirmation names everyone who loses access, including people who have not joined yet and anyone with the view link. When an editor leaves, their traveler and plans stay, and they need an invitation or the invite link to come back.

## Beta and production

| | Beta | Production |
| --- | --- | --- |
| Site | Preview deployment of `codex/beta`, open to anyone with the address | `main` |
| Supabase | A project used only for beta | Planned: its own project. Not connected as of December 22, 2026 |
| Vercel variables | Preview only, limited to the `codex/beta` branch | Not set |
| Google | One client in the ItinIt Google Cloud project | Planned: a second client in the same Google Cloud project |

Vercel's own sign-in has been off for beta since December 22, 2026. Anyone with the address can open beta and sign in with Google, and sees only their own trips. Beta is for testing. Real trips belong on production.

## Known limits

- An owner can pass a trip to somebody else only by deleting their account in **Profile**.
- Deleting an owner’s account in the Supabase dashboard instead deletes their trips for everybody.
- A copy on a device that never reconnects cannot be erased from elsewhere.
- Changes need a connection. Nothing typed offline is queued.
- Supabase's [free plan](https://supabase.com/pricing) pauses a project after a week of inactivity and has no automatic backups. Pro starts at $25 a month, does not pause and keeps daily backups for seven days.
- Automated tests run the real database rules with made-up accounts. They do not cover Google's own sign-in screen or the hosted Realtime service.

## Decisions

- **Every invited friend can edit the whole trip** (Rick, December 22, 2026). The group is small and plans together. Anyone who should only look gets the view link. A signed-in, view-only role and owner approval of each change were considered and set aside.
- **No restore points for now** (Rick, December 22, 2026). If somebody removes plans by mistake, that person can undo it until they reload. After that the group enters the plans again by hand. Daily copies of each trip inside ItinIt were considered and set aside.
- **Beta and production are separate** (Rick, December 22, 2026). Each site has its own Supabase project. Both use one Google Cloud project, with a client for each site. A test or a bad change on beta cannot reach real trips.
- **Anyone with a Google account can sign in to the live site** (Rick, December 22, 2026). A stranger sees only their own trips. The owner does not approve accounts.
- **Google's screen can show the Supabase address for the February trip** (Rick, December 22, 2026). Changing it needs a custom domain. Tell friends to expect it.
- **The view link shows the hotel's name and address** (Rick, December 22, 2026). It helps family know where the group is. The owner chooses who gets the link.
- **Production uses Supabase's free plan for now** (Rick, December 22, 2026). The paid plan's daily backups were considered and set aside. Accepted risks: the project pauses after a week without activity, and there is no automatic backup if the database is lost.

- **One lasting view link per trip** (Rick, December 22, 2026). The owner can copy it again at any time. Only **Reset link** replaces it. The database stores the link itself, so anyone with full access to the database could read it.
- **Clearer invitations** (Rick, December 22, 2026). Inviting somebody gives the owner a message to send. A friend with no trips sees which Google address they are signed in with.
- **One invite link per trip** (Rick, December 23, 2026). The owner sends one link instead of collecting email addresses. Anyone who gets it can sign in and edit, so the owner can replace it or turn it off. People who joined stay until they are removed. Email invitations remain for a trip that only named people may join.
- **Trips live only in the cloud** (Rick, December 22, 2026). Planning needs a Google sign-in. Signed-out visitors see no sample trip. A proper welcome page may come later. Nobody depended on trips saved in a browser, so nothing moves them to an account and the app no longer reads them. A new account starts with no trips, **Create trip** and the Google address in use.
- **Beta can fill in a sample trip** (Rick, December 22, 2026). For development, **Create trip** has **Use sample trip**, which saves the fictional Kyoto trip as a new trip. Production never shows it.
- **A read-only copy works without a connection** (Rick, December 22, 2026). The device keeps the last trip opened, for reading while traveling. Changes still need a connection. The copy includes booking details. It is erased on sign-out. If a person is removed from the trip, their copy is erased the next time they connect.
- **The offline copy has its own simpler page** (Rick, December 22, 2026). It keeps the calendar and cards under a plain title bar, without planning buttons. This is an approved special case. The view link uses the same page, in the app’s look.
- **Owners can delete a trip and editors can leave one** (Rick, December 22, 2026). Deleting is permanent right away, after a warning that names everyone who will lose access. When an editor leaves, their traveler and plans stay.
- **Deleting an account passes shared trips to a friend** (Rick, December 23, 2026). The person picks who takes over. Deleting those trips for everyone, and blocking the deletion until they are gone, were considered and set aside.
- **Appearance and home follow the account** (Rick, December 23, 2026). **Profile** stays a pop-up.
- **Every trip and section has its own address** (Rick, December 23, 2026). The address uses the trip’s ID, which gives no access by itself.
- **Friends' changes appear live** (Rick, December 22, 2026). The database signals the trip's members that something changed, and the app loads the latest version. It also checks when a person returns to the tab. A change must never disturb an edit in progress.
- **The app is stable before anybody is invited** (Rick, December 22, 2026). Once it is live, anyone who receives the site address can sign in and try it. There is no trial with a single friend first.

## Plan

Rick confirmed this plan on December 22, 2026. Work happens on beta until step 4. Steps 1 and 2 are built. For step 3, the made-up owner and friend passed on beta: live changes both ways, two saves at once, a dropped connection, the offline copy, the view link, leaving and deleting. Saving through beta's own address passed with them too. Rick checked Google sign-in with a real account. Production still runs an older version, and releasing this one before step 4 would leave the live site without a way to sign in.

1. **Database changes, together.** The lasting view link, the live signal, deleting a trip and leaving a trip all need new migrations. Finishing them before launch means the live database starts in its final shape for this release.
2. **App changes.** Cloud-only trips, the empty start for new accounts, clearer invitations and applying live changes safely. The read-only offline copy needed no migration.
3. **Check on beta.** Use the made-up owner and friend to test each change, two people editing at once and a dropped connection. Test Google sign-in with a real account.
4. **Set up production** in the [order in the setup guide](cloud.md#production-order), with Rick's approval.
5. **Check the live site, then share its address.** Enter the real trip there.

Later features may still need migrations. Try each one on beta first, and write it so that existing trips keep working.
