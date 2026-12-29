# Releases and undoing them

A release changes two things: the database, then the app. Each step on the live site needs [Rick’s approval](../AGENTS.md#release-workflow).

## Database changes come in two releases

The app from before a release must keep working with the updated database. Pages that are still open use it, and so does everybody after an undo.

1. **Add first.** The first release adds the new table, column or function, and the app starts using it.
2. **Remove later.** What the app before no longer needs goes in the next release, once nothing uses it.

The `live-app` check proves this. It runs the app that is live now, with its own tests, on the new database. When it fails, split the change. Don’t skip the check.

## Releasing

1. All [checks](../.github/workflows/checks.yml) pass on the commit that Rick reviewed.
2. Save a copy of the live trips, if there are any. The copy never goes into the repository, because it is public.
3. Start the [Database workflow](../.github/workflows/database.yml) for `live`. It tries the migrations on an empty database, waits for Rick’s approval, applies them and compares the result with the files.
4. Move `main` to the commit, without force. Vercel builds it, and shows it to people once the checks pass.
5. Sign in, create a trip, reload it, and open a view link.

A push to `codex/beta` with a new migration updates the beta database by itself.

## Undoing a release

1. **Bring back the app.** In Vercel, open the project and choose **Instant Rollback**. It takes effect at once. The free plan offers only the release right before this one.
2. **Leave the database as it is.** The app from before works with it. Never undo a migration by hand.
3. **Check** that a trip opens and saves.
4. **Fix it with a new release.** A rollback stops new releases from going live by themselves, so press **Manage** on the live version in Vercel and promote the new one.

If trips were changed wrongly, the app alone can’t bring them back. Stop, keep the last copy, and write a migration that repairs them. Try it on beta first.

## Setting up the Database workflow

Until this is done, the workflow only tries the migrations, and they are applied by hand as in [cloud setup](cloud.md#beta-setup).

1. On GitHub, under **Settings → Environments**, create `beta` and `live`. Allow only the branches `codex/beta` and `main` in both. In `live`, add Rick as a required reviewer.
2. In each environment, add a secret `DATABASE_URL`: the **Session pooler** address from **Connect** in that Supabase project, with its database password.

## Settings that guard the live site

- **Vercel → Settings → Build and Deployment → Deployment Checks:** `code` and the three `tests` checks from GitHub. Live waits for them.
- **GitHub → Settings → Rules → Rulesets:** a rule for `main` that blocks force pushes and deletion, and requires the same checks.
