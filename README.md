# ItinIt

ItinIt is a trip planner organized around a horizontal agenda. Scroll across days to compare plans, then read a day from morning to evening. Save a possible stop, put it on a day, move it when plans change and see where you are staying each night. Each trip has its own itinerary and ideas.

The tests use a [fictional Kyoto trip](lib/sampleTrip.ts). The [product brief](docs/first-release.md) describes what the planner should do and what is still open. The [code map](docs/code-map.md) shows where everything is, and the [contributor guide](AGENTS.md) explains how to work on it.

For work on the interface, start with the [implementation guide](docs/implementation.md). The [product context](PRODUCT.md), [design rules](DESIGN.md) and [glossary](GLOSSARY.md) explain the decisions behind it.

## Run the planner

Use Node.js 22.12 to 26 and npm.

```sh
npm ci
npm run dev
```

Open [the local app](http://localhost:3000). Planning needs a Google sign-in, so complete the [cloud setup](docs/cloud.md) first. A new account starts with no trips. Choose **Create trip**. Later, select the trip title, then **Create trip** for a separate itinerary.

The [guide to the planner](docs/using-itinit.md) covers what a traveler can do and where. Friends’ changes appear without a reload. The last trip opened stays readable without a connection. See [how sign-in and sharing work](docs/sharing.md) for who can see and change what.

## Verify changes

```sh
npm run typecheck
npm run lint
npm run format:check
npm run test:quick
npx playwright install chromium
npm run test:browser
```

[docs/test-requirements.md](docs/test-requirements.md) lists what must always work and which kind of test proves it. Start there before adding a test.

- `npm run test:quick` runs the rule, database and page tests with [Vitest](vitest.config.mts). They need no browser or build. Add a file name to run only that file, or `--project rules` for one kind.
- `npm run test:browser` builds the app and runs the tests that need a real browser, with Playwright.
- `npm test` runs both.

Start tests from a prepared trip ([tests/trips.ts](tests/trips.ts)) unless filling in the form is what you test. Tests run side by side, so each one needs its own account and trip. GitHub runs the type check, the linter and all tests on every push to `codex/beta` and `main`, with the browser tests in Chrome and in Safari’s engine, WebKit, each split over three machines ([workflow](.github/workflows/checks.yml)).

Every Monday Dependabot opens one pull request into `codex/beta` with the small package updates, and one for each major version ([settings](.github/dependabot.yml)). The same checks run on it. GitHub reads those settings from `main`.

For Safari’s engine, run `npx playwright install webkit` and `npm run test:browser -- --browser=webkit`. It isn’t a real iPhone or iPad, and it can’t imitate a swipe.

For installed Google Chrome, use `PLAYWRIGHT_CHANNEL=chrome npm run test:browser`. To use another installed Chromium, set `PLAYWRIGHT_EXECUTABLE_PATH` to its path. In a Claude cloud thread that is `/opt/pw-browsers/chromium`. Leave ports 3100, 3165, 3166 and 3167 free for the app and a [local cloud fixture](tests/cloudFixture.ts), one for each kind of runner. The fixture runs the migrations in PGlite with fictional sessions. No hosted credentials are needed.

To test an existing server, set `PLAYWRIGHT_BASE_URL` to its origin. Build it with the fixture settings below, because every test signs in with a fictional account. The offline checks need a production build. Run the server and the tests in separate terminals.

```sh
VERCEL_ENV=preview NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:3165 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture npm run build
npm run start -- --hostname 127.0.0.1 --port 3100
PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:browser
```

## Releasing changes

Push to `codex/beta` first and review the change on the [beta preview](https://itinit-git-codex-beta-argo-ce75.vercel.app/). Vercel deploys `main` to production automatically. Merge the reviewed revision into `main` only after the user explicitly approves its production release. See the [agent release workflow](AGENTS.md#release-workflow).

## Application stack

ItinIt uses **React and TypeScript with the Next.js App Router, Supabase Auth and Supabase Postgres**. Next.js handles application requests, invitations and the public itinerary page. Supabase handles Google sign-in and sessions. Postgres stores trips and enforces who can read or change them. [Next.js backend guide](https://nextjs.org/docs/app/guides/backend-for-frontend) · [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Postgres access policies](https://supabase.com/docs/guides/database/postgres/row-level-security)

When a traveler moves lunch to Saturday, React shows the move immediately. Next.js validates the request, and Postgres checks the traveler’s permissions and saves the change. If a friend has already moved the same lunch, the traveler sees the newer plan and chooses which to keep.
