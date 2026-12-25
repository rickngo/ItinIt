import { createClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "./config";

/** The database as seen by one request: by the account in `authorization`, or by anybody. */
export const requestDatabase = (authorization?: string) =>
  createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      headers: authorization ? { Authorization: authorization } : {},
      fetch: (url, init) => fetch(url, { ...init, cache: "no-store" }),
    },
  });
