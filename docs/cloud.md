# Google sign-in and shared trips

The agenda and activity library work with browser storage immediately. To enable cloud trips, use a Supabase project and credentials for a Google OAuth web client.

1. Apply the SQL files in `supabase/migrations` to the selected project in filename order. The first migration creates trips and editor access. The second stores activities and agenda entries in individually versioned rows. The third exposes transport endpoints and subcategory icons on public itineraries. The fourth stores each traveler's interest in a saved activity. The fifth validates group splits. The sixth, [separate plans](../supabase/migrations/202612170001_separate_plans.sql), supports multi-day periods, validates attendance exceptions and projects anonymous schedules. Apply it before using Phase 3.5 with cloud trips. Earlier database functions still expose old path labels and cannot project linked guests correctly. Existing cloud trips upgrade on their next edit.
2. In Supabase Authentication, enable Google. Register the provider callback URL displayed by Supabase as an authorized redirect URI in the Google client. Enter the Google client ID and secret in Supabase. [Google OAuth setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)
3. Under Supabase Authentication URL Configuration, set the deployed site origin and allow the development URL used for sign-in, such as `http://localhost:3000/`.
4. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in the project's ignored `.env.local`. See [.env.example](../.env.example). Restart the development server or rebuild the deployment.
5. Open the account menu and sign in with Google. New trips are saved to the account. To share a device-local trip, choose **Share trip → Save a cloud copy**. The owner can grant editor access by verified Google email. Send the app URL to the invited person. Signing in with that account opens the shared workspace on their next load.
6. A read-only link shows scheduled plans and excludes private booking details, candidate lists and library-only activities. Creating a new link replaces the previous link; disabling it takes effect on future reads.

Updates to separate records can merge across editors. Concurrent changes to the same record are reported for review. A region move commits the outing and its timed visits together. The warning preference belongs to the signed-in account or the local browser when signed out.

Trip owners and invited editors can see each other's activity interest and change their own. The interest belongs to the saved activity and is removed when that activity is deleted. It stays private to the planning workspace when a public link is active.

Traveler profiles describe participation only. An editor can add a guest by name without granting access. Profile selection is stored in session storage per trip and signed-in viewer. Switching profiles never changes the authenticated account or its activity interest.

The read-only RPC returns the public schedule and an ordered set of anonymous groups for each period. Each group contains only the IDs of its visible separate visits. A linked occurrence can appear in multiple groups and still has one public visit record. Shared visits appear in every view. The public page assigns labels such as **Group A** and **Group B** locally. Check the RPC response as well as the rendered page when testing privacy and link revocation.
