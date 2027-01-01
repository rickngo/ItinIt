# Releases and undoing them

A release changes two things: the database, then the app. Each step on the live site needs [Rick’s approval](../AGENTS.md#release-workflow).

## A release converts everything at once

A migration converts all saved trips to the new form, and removes the old one in the same step. The app and the database never support both. The app from before therefore stops working until the new one is live, which takes a few minutes.

## Releasing

1. Open a pull request from `codex/beta` to `main` that names the commit to release and its new migrations. Rick reviews it there.
2. All [checks](../.github/workflows/checks.yml) pass on that commit.
3. Save a copy of the live trips, if there are any. The copy never goes into the repository, because it is public.
4. With a new migration, start the [Database workflow](../.github/workflows/database.yml) for `live` from `codex/beta`, right before the merge. It tries the migrations on an empty database, waits for Rick’s approval, applies them and compares the result with the files.
5. Rick merges the pull request with **Create a merge commit**. Squashing or rebasing would make the next pull request list the same changes again. Vercel builds `main`, and shows it to people once the checks pass.
6. Sign in, create a trip, reload it, and open a view link.

A push to `codex/beta` with a new migration updates the beta database by itself.

## Undoing a release

**With a new migration in the release,** the app from before can’t work with the database. Fix the mistake and release again. Never undo a migration by hand.

**Without one,** bring back the app:

1. In Vercel, open the project and choose **Instant Rollback**. It takes effect at once. The free plan offers only the release right before this one.
2. Check that a trip opens and saves.
3. Fix it with a new release. A rollback stops new releases from going live by themselves, so press **Manage** on the live version in Vercel and promote the new one.

If trips were changed wrongly, the app alone can’t bring them back. Stop, keep the last copy, and write a migration that repairs them. Try it on beta first.

## Setting up the Database workflow

Until this is done, the workflow only tries the migrations, and they are applied by hand as in [cloud setup](cloud.md#beta-setup).

1. On GitHub, under **Settings → Environments**, create `beta` and `live`. Allow only the branches `codex/beta` and `main` in both. In `live`, add Rick as a required reviewer.
2. In each environment, add a secret `DATABASE_URL`: the **Session pooler** address from **Connect** in that Supabase project, with its database password.

## Settings that guard the live site

- **Vercel → Settings → Build and Deployment → Deployment Checks:** `code` and the three `tests` checks from GitHub. Live waits for them.
- **GitHub → Settings → Rules → Rulesets:** a rule for `main` that blocks force pushes and deletion, requires a pull request with no approvals (GitHub doesn’t let authors approve their own), and requires the same checks. Leave **Require branches to be up to date** off, because `codex/beta` never has `main`’s merge commits.
