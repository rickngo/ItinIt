# Working on the ItinIt interface

## Before editing

1. Fetch origin, start from the latest `codex/beta` and follow the [release workflow](../AGENTS.md#release-workflow). Read the relevant installed Next.js guides before writing code.
2. Read the [product context](../PRODUCT.md), the [brief](first-release.md), the [glossary](../GLOSSARY.md) and the [design rules](../DESIGN.md). If they disagree, the user’s explicit decisions win, including keeping things simple. Leave open decisions visible.
3. Run the planner with the [fictional Kyoto trip](../lib/sampleTrip.ts) and note how it behaves before the change. The [README](../README.md) and [cloud setup](cloud.md) say how.
4. Keep one shared source of trip data. Normalize, validate references and read older data in [lib/model](../lib/model/index.ts). Apply edits and resolve concurrent changes in [lib/planning](../lib/planning/index.ts). The [code map](code-map.md) shows the rest. For a new saved field, also check [lib/cloud.ts](../lib/cloud.ts), the application routes and the Supabase migrations. Keep per-traveler view preferences out of public trip data.

## Verify and hand off

- Run the related tests while working and the [full set](../README.md#verify-changes) once before pushing. Keep assertions about traveler outcomes when updating selectors. Exercise the two-trip flow and the sharing and split checks in [AGENTS.md](../AGENTS.md#development) that apply.
- Look at the actual UI. Check light and dark, long names, zoom, keyboard navigation, failed saves, rapid repeat edits and reopening. Compare before and after, and send the user a picture of the result. Report actual results and gaps.
- After pushing, test the change on beta and give the user the commit and the preview.

## Impeccable

Use it only when the user asks, under the [review policy](../AGENTS.md#impeccable-review). It is not in the repository. To install it, use the skill installer with [pbakaus/impeccable at the reviewed revision](https://github.com/pbakaus/impeccable/tree/98f0b42c348da5d7beb45b7f438b8cb98d397e90/.agents/skills/impeccable) (version 4.13.8), path `.agents/skills/impeccable`, and the project’s `.agents/skills` as destination. Check launcher execute permissions. Set `policy.allow_implicit_invocation` to `false` in the skill’s `agents/openai.yaml`, and keep automatic hooks disabled.
