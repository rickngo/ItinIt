# Working on ItinIt

ItinIt is a trip planner for groups: an agenda, saved activities, stays, transport and shared trips.

## Working on this? Read that

| Working on | Read |
| --- | --- |
| Anything a traveler sees or can do | [Decisions](docs/decisions.md), chosen on purpose. Don’t change one without asking |
| The interface | [DESIGN.md](DESIGN.md) for how things look and behave, and the [glossary](GLOSSARY.md) for what they are called |
| Finding or moving code | [Code map](docs/code-map.md) |
| Sharing, sign-in or accounts | [How sign-in and sharing work](docs/sharing.md) |
| The database or a site’s settings | [Google sign-in and shared trips](docs/cloud.md) |
| Releasing, or undoing a release | [Releases](docs/releases.md) |
| Reading what people reported | [Reading feedback](docs/feedback.md) |
| Tests | [Test requirements](docs/test-requirements.md) |
| Running and checking the app | [README](README.md) |
| What to build next | [Backlog](docs/backlog.md) |

Write down a decision Rick makes in [docs/decisions.md](docs/decisions.md), with its reason. Do not create separate decision records (ADRs) in `docs/adr/`, even when a skill offers them. Say each thing in one document only, and leave out what the code, a linter or a test already shows.

## Deciding what to do

- **Time and effort never decide,** including deadlines, the trip date or how much work something takes. Choose the best solution, even if it means rewriting something.
- **Fix every code smell when you find it,** and never leave it for later. Judge it by its design, not by whether it is slow or has caused a bug. Before every push, look through your own change for them: hooks or functions doing several jobs, copied code, the same fact stored twice, links between tables without an index, silenced lint rules, and workarounds such as a lint rule avoided by rebuilding the same thing in another form. Leave one only if the claim is wrong or Rick decided it, and tell Rick which and why. Ask before fixing one that an earlier note left alone. If one is outside the task at hand, make it its own piece of work.
- **Rick picks between real design options** before anything is built.
- **Leave open product choices visible.** Ask, or put them in the backlog.

## UI rules

- **Consistent everywhere.** The same thing looks and behaves the same on every screen and in every state. Reuse the shared components and the sizes in [DESIGN.md](DESIGN.md).
- **Ask before a special case,** such as a one-off component, panel or type of item, a size or color outside DESIGN.md, or a change to a screen’s layout, navigation or theme. Fixes that bring a screen back in line with DESIGN.md need no approval. List them in your summary.
- **Nothing jumps.** Controls and content stay where they are when the user clicks, drags, or opens and closes panels. Only the thing being dragged moves.
- **Less text.** Prefer the shorter wording, or none when the meaning is already clear.
- **Two layouts.** Planning is designed for desktop first, and the phone has [its own layout](DESIGN.md#phones). Don’t let one hold back the other.
- **Use it before calling it done.** Go through the change on desktop and phone as a first-time traveler, in light and dark, by keyboard, with long names and with a failed save. Compare before and after, fix what is unclear or misaligned, and send Rick a picture.

## Code rules

- **One job per file.** Split a file or function when it starts doing a second thing.
- **Reuse before writing.** Look for a component, hook or rule that already does it, and extend that.
- **Remove what you replace.** Old code, styles and tests go in the same change.
- **No comments.** Use clear names, types and tests instead, and never use a comment to excuse a problem or workaround: fix its cause. The only exception is a cause outside our code, such as a browser bug, written as `// Outside: …`. The linter refuses the rest. Tell Rick about each new one.
- **Fix causes,** and ask Rick before any workaround.
- **Tell Rick about each new exception to a lint rule,** with its reason in one plain sentence. If the same reason keeps coming up, suggest changing the rule.

## Tests

- **Test each bug fix.** Add a test that fails without the fix. When you fix a kind of problem, add a lint or test that stops it from coming back, if one can.
- **Ask Rick before changing what an existing test checks,** and say why it fails. Making it wait properly needs no approval. Tell Rick afterwards.
- **Tests never ask Google.** They use the [stand-in](tests/googleStandIn.ts), so that they don’t use up the map’s free requests. Ask Rick before trying the real Google, also by hand on beta or live.

## Database rules

- Try every change on the beta database first.
- Beta’s data can be [emptied](docs/cloud.md#beta-setup) at any time, so never keep or convert it for its own sake. On live, when saved data changes form, one migration converts all of it, and each trip still opens afterwards with all its data. Never support old forms or offline copies.
- When a rule about trips changes, change it in both the app and the database, and test a wrong trip against both.
- Ask Rick before touching the live database, each time, and back it up before every change.

## Release workflow

1. When a change is finished, commit it and push it straight to `codex/beta` without asking. This is Rick’s explicit permission for cloud sessions too, even when a session is assigned its own branch. It does not cover `main`. If you were asked only to review or suggest, report first and change nothing.
2. Run the related tests while working, and [all checks](README.md#verify-changes) once before pushing. Test only in Chrome, and in Safari’s engine only when Rick asks. Commit only the files that belong to the change. The repository is public, so keep credentials and personal travel details out of it, also out of examples and screenshots.
3. Several sessions push to this branch. Fetch and merge the latest `origin/codex/beta` before pushing, and again if the push is rejected. Never force-push. While a pull request to `main` is open, hold your push, because it would join that release.
4. After the push, `git rev-list --left-right --count HEAD...origin/codex/beta` shows `0 0` when GitHub has the commit. Check that the GitHub checks pass on it. A newer push cancels them. If that happens, check the run on the newest commit instead.
5. Check the change on the [beta preview](https://itinit-git-codex-beta-argo-ce75.vercel.app/) once it serves that commit, or say that you couldn’t. Give Rick the link and the commit.
6. **Production always needs Rick’s explicit approval, each time.** A release is a [pull request](docs/releases.md#releasing) from `codex/beta` to `main`, which Rick approves by merging it. Never push to `main`, or merge that pull request yourself. Deployments and promotions in Vercel need the same approval. Approval covers only the revision Rick reviewed. If it changes, repeat the checks and ask again.

## Impeccable

Use this design skill only when Rick asks for it, for example with `$impeccable`, and only for what Rick named. Keep its automatic hooks disabled. Read the decisions and DESIGN.md first, so that settled points are not raised again. It is not in the repository. Install `.agents/skills/impeccable` from [the reviewed revision](https://github.com/pbakaus/impeccable/tree/98f0b42c348da5d7beb45b7f438b8cb98d397e90/.agents/skills/impeccable), and set `policy.allow_implicit_invocation` to `false` in its `agents/openai.yaml`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
