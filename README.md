# ItinIt

ItinIt is a trip planner organized around a horizontal agenda. Scroll across days to compare plans, then read a day from morning to evening. Save a possible stop, put it on a day, move it when plans change and see where you are staying each night. Each trip has its own itinerary and ideas.

The tests use a [fictional Kyoto trip](lib/sampleTrip.ts). The [MVP brief](docs/first-release.md) describes the planner, the experience on desktop and phone, and ideas for later. The [code map](docs/code-map.md) shows where everything is, and the [contributor guide](AGENTS.md) explains how to work on it.

For the desktop beta, start with the [implementation guide](docs/implementation.md). Finished phases are in [docs/history](docs/history/implementation.md). The [product context](PRODUCT.md), [design direction](DESIGN.md), [glossary](GLOSSARY.md) and [interactive prototypes and screenshots](docs/design/README.md) explain the decisions behind the planner. The separate phone design is pending.

## Run the planner

Use Node.js 22.12 to 26 and npm.

```sh
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). Planning needs a Google sign-in, so complete the [cloud setup](docs/cloud.md) first. A new account starts with no trips. Choose **Create trip**. Later, select the trip title on desktop or **My trips** on a phone, then **Create trip** for a separate itinerary.

The [guide to the planner](docs/using-itinit.md) covers what a traveler can do and where. Friends’ changes appear without a reload. The last trip opened stays readable without a connection. See [how sign-in and sharing work](docs/sharing.md) for who can see and change what.

## Verify changes

```sh
npm run typecheck
npm run lint
npm run format:check
npm run test:rules
npx playwright install chromium
npm test
```

`npm run test:rules` runs the tests tagged `@rules`. They need no browser or build, so they finish in seconds. Tag a new test that way when it doesn't open a page. GitHub runs the type check, the linter and all tests on every push to `codex/beta` and `main` ([workflow](.github/workflows/checks.yml)).

[eslint-suppressions.json](eslint-suppressions.json) counts the findings that were there before the linter. New ones fail. When you fix an old one, run `npx eslint . --prune-suppressions`.

For installed Google Chrome, use `PLAYWRIGHT_CHANNEL=chrome npm test`. To use another installed Chromium, set `PLAYWRIGHT_EXECUTABLE_PATH` to its path. In a Claude cloud thread that is `/opt/pw-browsers/chromium`. Leave ports 3100 and 3165 free so Playwright can start the app and a [local cloud fixture](tests/cloudFixture.ts). The fixture runs the migrations in PGlite with fictional sessions. No hosted credentials are needed.

To test an existing server, set `PLAYWRIGHT_BASE_URL` to its origin. Build it with the fixture settings below, because every test signs in with a fictional account. The offline checks need a production build. Run the server and the tests in separate terminals.

```sh
VERCEL_ENV=preview NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3165 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture npm run build
npm run start -- --hostname 127.0.0.1 --port 3100
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm test
```

## Releasing changes

Push to `codex/beta` first and review the change on the [beta preview](https://itinit-git-codex-beta-argo-ce75.vercel.app/). Vercel deploys `main` to production automatically. Merge the reviewed revision into `main` only after the user explicitly approves its production release. See the [agent release workflow](AGENTS.md#release-workflow).

## Application stack

Use **React and TypeScript with the Next.js App Router, Supabase Auth and Supabase Postgres**. Next.js handles application requests, invitations and the public itinerary page. Supabase handles Google sign-in and sessions. Postgres stores trips and enforces who can read or change them. [Next.js backend guide](https://nextjs.org/docs/app/guides/backend-for-frontend) · [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Postgres access policies](https://supabase.com/docs/guides/database/postgres/row-level-security)

Consider a traveler moving lunch to Saturday. React can show the move immediately. Next.js validates the request, and Postgres checks the traveler’s permissions and saves the change. If a friend has already moved the same lunch, the traveler should see the newer plan and have a chance to retry. This kind of short, shared edit is typical of the planned web app.

The [other options considered](docs/history/stack-options.md) say when a different stack would fit better.
