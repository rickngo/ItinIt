/** What to show for a failure: its own words, or the fallback when it has none. */
export const message = (e: unknown, fallback = "Something went wrong. Please try again.") =>
  e instanceof Error ? e.message : fallback;
