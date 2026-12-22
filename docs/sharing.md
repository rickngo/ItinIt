# How sign-in and sharing work

This page explains the current design, the decisions behind it and the plan. For setup steps and the rules behind each migration, see [cloud setup](cloud.md). For the intended traveler experience, see [accounts and sharing](first-release.md#accounts-and-sharing).

## The short version

- Without an account, trips live in one browser on one device. Nobody else can see them.
- Google sign-in identifies a person. It gives no access to a trip by itself.
- A cloud trip has one owner. The owner invites editors by Google email address.
- A view link lets anyone who has it read the schedule without signing in.
- Every read and write of a cloud trip is checked in the database, so a modified browser gains nothing.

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
| Create, replace or disable the view link | Yes | No | No |
| Connect another person's account to a traveler | Yes | No | No |

There is no signed-in, view-only role. A friend either edits the whole trip or uses the view link.

The view link can show that the group is away, on which dates, and the name and address of the hotel. An undecided hotel comparison shows only its dates and the number of options.

## Signing in with Google

1. **Continue with Google** opens Google's sign-in page through Supabase Auth, using the PKCE flow.
2. Google confirms the person and returns to the Supabase callback address. Supabase then returns them to the ItinIt site they started from. Both addresses must be on an allowlist: the callback in the Google client, and the ItinIt address in Supabase.
3. Supabase creates an account on the first sign-in and finds the same one after that. Beta and production have separate accounts if they use separate Supabase projects.
4. The session is kept in that browser. An access token lasts an hour by default and is renewed automatically. By default the [session itself has no end date](https://supabase.com/docs/guides/auth/sessions), so a person stays signed in until they sign out. **Sign out** ends the session in that browser only.

ItinIt needs only the person's identity: `openid`, email and profile. It does not ask for Gmail, Calendar or Drive, and it does not use Google access after sign-in. With only these scopes, Google does [not require a test user list](https://support.google.com/cloud/answer/15549945?hl=en), even while the consent screen is in **Testing**. Adding any other scope changes that and can require Google's review.

Without a custom domain, Google's screen names the [Supabase project address](https://supabase.com/docs/guides/auth/social-login/auth-google) instead of ItinIt. Friends should be told to expect it.

Any Google account can sign in and create its own trips. Signing in shows nobody else's trips.

## Accounts, invitations and travelers

These are three separate things:

| | What it is | What it controls |
| --- | --- | --- |
| Account | A person signed in with Google | Who is asking |
| Invitation | An email address the owner added to a trip | Whether that account can edit |
| Traveler | A person on the itinerary, with or without an account | Whose plans are shown |

1. The owner enters a friend's Google email in **Share trip**. ItinIt sends no email, so the owner must also send the friend the site address.
2. When the friend signs in, the database compares the account's verified email with waiting invitations. A match attaches the invitation to that account. From then on access follows the account, not the email address.
3. If every traveler already has an account, or there are none, the friend is added as a new traveler. Otherwise they choose a traveler, join as a new one, or only help plan.
4. Removing an editor blocks their next read or save and releases their traveler link. The traveler and plans stay. A page already open keeps showing what it had loaded.

The invitation must match the address of the Google account the friend uses. If they sign in with a different one, they see no shared trip and no explanation.

Email matching is only as safe as email verification. Supabase [joins sign-in methods with the same email](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-identity-linking.mdx) into one account. If email and password sign-in is enabled on a project, keep email confirmation on. Otherwise somebody could register a friend's address and take their invitation. The app offers only Google.

## Saving together

- The browser loads trips when the page opens. A friend's later change appears after a reload or after your own next save. There are no live updates.
- A save sends the edited trip and the version it started from. The server merges it with the latest version. Edits to different items both survive.
- If two people change the same item, the second save is stopped for review. Neither edit is lost silently.
- Undo covers only your own changes in the open page. There is no trip history or restore after a reload.

## The view link

The link contains a long random token. The database stores only a hash of it, so ItinIt can check a link but cannot show it again. **Create link** therefore always makes a new one and breaks the previous one. Each trip has at most one working link, with no end date. Search engines are asked not to index the page.

## Trips saved in a browser

- Signed-out trips are in browser storage. Clearing site data, or changing browser or device, loses sight of them. They are not backed up.
- Trips created while signed in go to the cloud. Signing in does not upload earlier ones. **Share trip → Save a cloud copy** does that, one trip at a time.
- The copy is a new trip. The original stays in the browser, and the two do not stay in step. Both appear in **My trips**, marked **Cloud** or **This device**.
- Browser trips belong to one site address. A trip made on beta does not appear on production.

## Beta and production

| | Beta | Production |
| --- | --- | --- |
| Site | Preview deployment of `codex/beta`, behind Vercel sign-in | `main` |
| Supabase | A project used only for beta | Planned: its own project. Not connected as of December 22, 2026 |
| Vercel variables | Preview only, limited to the `codex/beta` branch | Not set |
| Google | One client in the ItinIt Google Cloud project | Planned: a second client in the same Google Cloud project |

Friends cannot open beta because of Vercel sign-in. Testing with real friends needs production.

## Known limits

- An owner cannot transfer a trip. The app has no way to delete a cloud trip or an account.
- Deleting the owner's account in Supabase deletes their trips for everybody.
- An editor cannot leave a trip. The owner has to remove them.
- **Share trip** does not say which invited people have joined.
- If the database is paused or unreachable, cloud trips do not load. There is no offline copy.
- Supabase's [free plan](https://supabase.com/pricing) pauses a project after a week of inactivity and has no automatic backups. Pro starts at $25 a month, does not pause and keeps daily backups for seven days.
- Automated tests run the real database rules with made-up accounts. They do not cover Google's own sign-in screen.

## Decisions

- **Every invited friend can edit the whole trip** (Rick, December 22, 2026). The group is small and plans together. Anyone who should only look gets the view link. A signed-in, view-only role and owner approval of each change were considered and set aside.
- **No restore points for now** (Rick, December 22, 2026). If somebody removes plans by mistake, that person can undo it until they reload. After that the group enters the plans again by hand. Daily copies of each trip inside ItinIt were considered and set aside.
- **Beta and production are separate** (Rick, December 22, 2026). Each site has its own Supabase project. Both use one Google Cloud project, with a client for each site. A test or a bad change on beta cannot reach real trips.
- **Anyone with a Google account can sign in to the live site** (Rick, December 22, 2026). A stranger sees only their own trips. The owner does not approve accounts.
- **Google's screen can show the Supabase address for the February trip** (Rick, December 22, 2026). Changing it needs a custom domain. Tell friends to expect it.
- **The view link shows the hotel's name and address** (Rick, December 22, 2026). It helps family know where the group is. The owner chooses who gets the link.
- **Production uses Supabase's free plan for now** (Rick, December 22, 2026). The paid plan's daily backups were considered and set aside. Accepted risks: the project pauses after a week without activity, and there is no automatic backup if the database is lost.

Decided, but not built yet. The sections above still describe the app as it is.

- **One lasting view link per trip** (Rick, December 22, 2026). The owner can copy it again at any time. Only **Reset link** replaces it. The database will have to store the link itself instead of a hash, so anyone with full access to the database could read it.
- **Clearer invitations** (Rick, December 22, 2026). Inviting somebody gives the owner a message to send. A friend with no trips sees which Google address they are signed in with.
- **Trips live only in the cloud** (Rick, December 22, 2026). Planning needs a Google sign-in. Signed-out visitors see no sample trip. A proper welcome page may come later. Nobody depends on trips saved in a browser, so nothing moves them to an account and the app stops using them. A new account starts with no trips, **Create trip** and the Google address in use.
- **A read-only copy works without a connection** (Rick, December 22, 2026). The device keeps the last trip opened, for reading while traveling. Changes still need a connection. The copy includes booking details. It is erased on sign-out. If a person is removed from the trip, their copy is erased the next time they connect.
- **Owners can delete a trip and editors can leave one** (Rick, December 22, 2026). Deleting is permanent right away, after a warning that names everyone who will lose access. When an editor leaves, their traveler and plans stay.
- **Friends' changes appear live** (Rick, December 22, 2026). The database signals the trip's members that something changed, and the app loads the latest version. It also checks when a person returns to the tab. A change must never disturb an edit in progress.
- **The app is stable before anybody is invited** (Rick, December 22, 2026). Once it is live, anyone who receives the site address can sign in and try it. There is no trial with a single friend first.

## Plan

Rick confirmed this plan on December 22, 2026. Work happens on beta until step 4.

1. **Database changes, together.** The lasting view link, the live signal, deleting a trip and leaving a trip all need new migrations. Finishing them before launch means the live database starts in its final shape for this release.
2. **App changes.** Cloud-only trips, the empty start for new accounts, clearer invitations and applying live changes safely. The read-only offline copy needs no migration. It can follow the launch, but must be ready before the group travels.
3. **Check on beta.** Use the made-up owner and friend to test each change, two people editing at once and a dropped connection. Test Google sign-in with a real account.
4. **Set up production** in the [order in the setup guide](cloud.md#production-order), with Rick's approval.
5. **Check the live site, then share its address.** Enter the real trip there.

Later features may still need migrations. Try each one on beta first, and write it so that existing trips keep working.
