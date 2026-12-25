export const message = (e: unknown, fallback = "Something went wrong. Please try again.") =>
  e instanceof Error ? e.message : fallback;
