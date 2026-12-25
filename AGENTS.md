# Working on ItinIt

Read the [product brief](docs/first-release.md) for the traveler experience and the [README](README.md) for the stack. Record confirmed product decisions in the brief, and sharing and account decisions in [docs/sharing.md](docs/sharing.md#decisions). Leave unresolved product choices visible. Do not create separate decision records (ADRs) in `docs/adr/`, even when a skill offers them.

For interface work, follow the [implementation guide](docs/implementation.md). Read [PRODUCT.md](PRODUCT.md), [DESIGN.md](DESIGN.md) and the [glossary](GLOSSARY.md) before changing the UI. Keep the app’s data and permission boundaries. Keep Impeccable’s automatic hooks disabled.

## UI rules

- **Consistent everywhere.** The same thing looks and behaves the same on every screen and in every state. Reuse the shared components and the sizes in [DESIGN.md](DESIGN.md), including corner sizes.
- **Ask before a special case.** Reuse what exists. Ask before adding a one-off component, a size or color outside [DESIGN.md](DESIGN.md), or behavior that differs from the same control elsewhere. Fixes that bring a screen back in line with DESIGN.md need no approval.
- **Nothing jumps.** Controls and content stay where they are when the user clicks, drags, or opens and closes panels. Only the thing being dragged moves.
- **Less text.** Prefer the shorter wording, or none when the meaning is already clear. Toolbar actions can be icon buttons with an accessible name and a hint on hover and focus.
- **Two layouts.** Planning is designed for desktop first. The phone has its own layout, described in [DESIGN.md](DESIGN.md#phones). Check a change on both, and don’t let one hold back the other.

## Code rules

- **One job per file.** Split a file or function when it starts doing a second thing. Code and style files stay under 500 lines, except tests. The linter checks this.
- **Reuse before writing.** Look for a component, hook or rule that already does it, and extend that.
- **Remove what you replace.** Old code, styles and tests go in the same change.
- **No comments by default.** Use clear names, and a test where one can catch the mistake. Comment only to warn about something the code can’t show. Fix causes, and ask Rick before any workaround.
- **No `useEffect` directly in screens.** Use it only inside small named hooks that connect to the browser or the server, never to copy data or react to a click. The linter checks this. Look in `components/ui/hooks` for the hook first: `useListener`, `useEscape`, `useOutsidePress`, `useTimer`, `useResize`, `useLoaded` and `useInView`.
- **No waiting and hoping.** Act when the page has changed, not after a guessed delay. Use `flushSync` in a click, or an effect in a named hook. A real pause, such as holding a card, uses `useTimer`. The linter checks this.
- **Exceptions need a reason.** Every `eslint-disable`, `stylelint-disable` and `@ts-expect-error` says why.
- **Test each bug fix.** Add a test that fails without the fix.

## Deciding what to do

Never let time or effort decide, including deadlines, the trip date or how much work something takes. Choose the best solution, even if it means rewriting something. Fix bad code when you find it, and never leave it for later. If it is outside the task at hand, make it its own piece of work.

## Database rules

- Try every change on the beta database first.
- Never break existing trips. Write each migration so that trips already saved still open and keep their data.
- Ask the user before touching the live database, each time.

## Impeccable review

Use the Impeccable skill only when the user explicitly asks to use it, for example with `$impeccable`. Keep automatic hooks disabled. Review what the user asked for, whether that is one component or the whole app. Read the brief, DESIGN.md and the [sharing decisions](docs/sharing.md#decisions) first so settled points are not raised again.

When you change the interface, compare browser screenshots from before and after with [DESIGN.md](DESIGN.md), run relevant tests and type checking, and fix and verify clear usability defects and visual inconsistencies. Ask before changing a screen’s layout, navigation or theme. Fix spacing, alignment, wrapping and contrast defects without asking, and list them in your summary.

## Release workflow

1. When a code or docs change is finished, commit it and push it straight to `codex/beta` without asking. Do not leave finished work uncommitted or waiting in another branch. This is the user's explicit permission for cloud sessions too, even when a session is assigned its own branch. It does not cover `main`. If you were asked only to review or suggest, report first and change nothing.
2. Check the change before pushing. Run the related tests while working. Before pushing, run type checking, `npm run lint`, `npm run format:check` and all the tests once. Afterwards, check that the GitHub checks pass on the commit. Commit only the files that belong to the change and leave other people's edits alone. The repository is public, so keep credentials and personal travel details out of it.
3. Several threads push to this branch. Fetch and merge the latest `origin/codex/beta` before pushing. If the push is rejected, fetch, merge and push again. Never force-push.
4. After the push, run the sync check below from the checkout you pushed from. An ahead/behind count of `0 0` confirms that the commit matches GitHub. If you pushed from another checkout, bring the user's workspace branch forward when you can do so without touching uncommitted edits. Otherwise say that it is behind.
5. Verify that the [beta preview](https://itinit-git-codex-beta-argo-ce75.vercel.app/) serves the same commit and check the change there. If you cannot open the preview, say so. Give the user the preview link and commit.
6. **Production always needs the user's explicit approval, each time.** This applies to pushes or merges into `main`, which Vercel deploys automatically, and to direct production deployments or promotions in Vercel. Approval covers only the revision the user reviewed. If it changes, repeat the sync and preview checks and ask again.

```sh
git fetch origin
git rev-list --left-right --count HEAD...origin/codex/beta
git status --short --branch
```

## Product behavior to preserve

- A traveler can save an idea, assign it a day, give it a time and move it again without re-entering its details.
- Every timed visit has a start and an end. A new visit dropped on the grid lasts one hour by default. Sidebar drops create visits and calendar moves preserve the existing visit.
- Follow the [rules for moving parent activities](docs/first-release.md#how-the-planner-should-feel) for nested visits, booking warnings and the traveler’s saved warning preference.
- Make the agenda the first thing a traveler can use. Keep the date, time, activity and overnight stay easy to scan. Provide a move action for travelers using touch or a keyboard.
- Each itinerary is a separate trip. A group weighing alternatives can leave its choice undecided until an editor marks an option **Chosen**.
- Use destination-local dates and times. Account for late-night activities and hotel stays spanning several nights.
- Anyone with an active public link can read the shared plan. Enforce editing permissions at the data boundary. Keep fictional examples in the repository because the reference sheet contains personal travel information.

## Development

Use React and TypeScript. Follow the application and database boundaries in the README. Find your way with the [code map](docs/code-map.md), and update it when a folder changes its purpose. Keep normalization and reference validation in lib/model. Apply edits and resolve concurrent changes through lib/planning. Use the README for development and verification commands.

Test the traveler’s experience through ordinary actions. Create two trips, schedule an idea, move it between days by drag and by keyboard, and edit a multi-night stay. Reopen the trip and check that the plan survived. For changes to collaboration, also check competing edits, an anonymous viewer, an invited editor and a revoked view link. For split planning changes, verify that parallel paths can overlap, personal views retain shared events, and removing a split keeps its visits on the agenda.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
