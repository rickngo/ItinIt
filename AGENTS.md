# Working on ItinIt

Read the [product brief](docs/first-release.md) for the traveler experience and the [README](README.md) for the stack recommendation. The MVP is implemented in the workspace. Record confirmed decisions in the brief and leave unresolved product choices visible.

## Product behavior to preserve

- A traveler can save an idea, assign it a day, give it a time and move it again without re-entering its details.
- Every timed visit has a start and an end. A new visit dropped on the grid lasts one hour by default. Sidebar drops create visits and calendar moves preserve the existing visit.
- Follow the [region move rules](docs/first-release.md#how-the-planner-should-feel) for nested visits, booking warnings and the traveler’s saved warning preference.
- Make the agenda the first thing a traveler can use. Keep the date, time, activity and overnight stay easy to scan on desktop and phone. Use visible labels for meaning and provide a move action for travelers using touch or a keyboard.
- Each itinerary is a separate trip. A group weighing alternatives can leave its choice undecided until it selects a primary.
- Use destination-local dates and times. Account for late-night activities and hotel stays spanning several nights.
- Anyone with an active public link can read the shared plan. Enforce editing permissions at the data boundary. Keep fictional examples in the repository because the reference sheet contains personal travel information.

## Development

Use React and TypeScript. Follow the recommended application and database boundaries in the README. Keep normalization, reference validation and legacy migration in lib/model.ts. Apply edits and resolve concurrent changes through lib/planning.ts. Use the README for development and verification commands.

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
