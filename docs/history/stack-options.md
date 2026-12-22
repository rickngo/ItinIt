# Other stack options

ItinIt uses [Next.js and Supabase](../../README.md#application-stack). These were the alternatives when that was chosen.

| Option | When it would be a better fit | Trade-off |
| --- | --- | --- |
| React or Next.js with a Go API and Supabase | A team already ships faster in Go, or several clients need an independently released API. | The team maintains a second service and the contract between TypeScript and Go. Google sign-in and Postgres can stay the same. [Go HTTP services](https://go.dev/doc/tutorial/web-service-gin) |
| React with Vite and Supabase | The priority is a statically hosted frontend with the same relational data model. | Public views load in the browser, and invitation and share-link operations need backend functions. [Vite](https://vite.dev/guide/) · [Supabase functions](https://supabase.com/docs/guides/database/functions) |
| React with Firebase Auth and Firestore | Editing without connectivity becomes a first-release priority. | Firestore offers offline sync. Concurrent edits to one document need care because the last write wins. [Firestore offline behavior](https://firebase.google.com/docs/firestore/manage-data/enable-offline) |

The Next.js and Supabase recommendation fits the current scope of one online web app. The choice of calendar layout and drag-and-drop library can follow the interaction design.
