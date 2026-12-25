import { createClient } from "@supabase/supabase-js";
import { limitedFetch } from "./limitedFetch";
import { supabaseKey, supabaseUrl } from "./config";

/** Milliseconds, well within the time that the page itself waits. */
const databaseLimit = 10_000;
const ask = limitedFetch(databaseLimit);

export const requestDatabase = (authorization?: string) =>
  createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: authorization ? { Authorization: authorization } : {},
      fetch: (url, init) => ask(url, { ...init, cache: "no-store" }),
    },
  });
