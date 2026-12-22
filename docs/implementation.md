# Working on the ItinIt interface

The desktop planner is built, with three themes. Finished phases and their reviews are in [docs/history](history/implementation.md), so read those only to look up why something was done. The [brief](first-release.md#backlog-and-open-choices) lists what is open.

## Before editing

1. Check the branch, fetch origin and inspect local changes. Follow the [release workflow](../AGENTS.md#release-workflow). Preserve uncommitted work. Read the relevant installed Next.js guides before writing code.
2. Read [product context](../PRODUCT.md), [the brief](first-release.md), [terminology](../GLOSSARY.md) and [design direction](../DESIGN.md). Use the [interactive references](design/README.md) as visual evidence. Resolve contradictions in favor of explicit traveler decisions, including the simplicity principle. Leave open decisions visible.
3. Run the existing planner with the [fictional Kyoto trip](../lib/sampleTrip.ts). Record the pre-change behavior on desktop. Review the data boundary before changing any persisted shape. Follow the [README](../README.md) and [cloud setup](cloud.md).
4. Keep one shared source of trip data. Normalize, validate references and read older data in [lib/model](../lib/model/index.ts). Apply edits and resolve concurrent changes in [lib/planning](../lib/planning/index.ts). The [code map](code-map.md) shows the rest. Check [lib/cloud.ts](../lib/cloud.ts), application routes and Supabase migrations for any new persisted fields. Keep per-traveler view preferences out of public trip data.

## Verify and hand off

- Run the [verification commands](../README.md#verify-changes). Use the relevant Playwright suites while iterating. Run the full suite for integration. Keep assertions about traveler outcomes when updating selectors. Exercise the ordinary two-trip flow and applicable sharing and split checks in [AGENTS.md](../AGENTS.md#development).
- Inspect the actual UI. Check both appearances, long names, zoom, keyboard navigation, submission failures, rapid repeat edits and reopening. Compare before and after. Report actual results and gaps to the user.
- Fetch before pushing. Match local beta and remote beta, verify the deployed SHA and test the changed experience on beta. Give the reviewer the commit and preview. Production requires separate explicit approval for that revision.

## Phone experience, on hold

Design the chronological agenda around today during the trip and the first day before departure. Resolve after-trip defaults and day navigation. Check a shared trip, narrow screens, touch moves and keyboard operation. Keep AI imports and map integration out of this work until explicitly reprioritized.

## Impeccable

The original checkout has Impeccable 4.13.8 installed at `.agents/skills/impeccable`. The installation stays local. For a new checkout, use the Codex skill installer with [pbakaus/impeccable at the reviewed revision](https://github.com/pbakaus/impeccable/tree/98f0b42c348da5d7beb45b7f438b8cb98d397e90/.agents/skills/impeccable), path `.agents/skills/impeccable`, and the project’s `.agents/skills` as destination. Check launcher execute permissions and verify its version. Keep automatic hooks disabled.

Set `policy.allow_implicit_invocation` to `false` in the installed skill’s `agents/openai.yaml`. Use Impeccable only when the user explicitly requests it. Follow the [review policy](../AGENTS.md#impeccable-review) and use the approved design and implemented tokens and components in [DESIGN.md](../DESIGN.md). The [rollout schedule](history/explorer-plan.md#impeccable-review-schedule) links to the completed critiques.
