import { type AuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { z } from "zod";
import { accountSettings, type AccountSettings } from "../accountSettings";
import { rememberAddress, returnToAddress } from "../address";
import { asId, type AccountId, accountName, type AccountName } from "../model";
import { askDatabase, browserClient, failure, rpc } from "./client";
import { cloudConfigured } from "./config";
import { rememberSignedIn } from "./signedIn";
import { loadTripList, noTrips, type TripList } from "./tripList";

const authFailure = (error: AuthError) => failure(error, isAuthRetryableFetchError(error) ? 0 : error.status);

export type Account = AccountName & { id: AccountId; email: string; settings: AccountSettings };

async function signedIn<T>(load: () => Promise<T>): Promise<{ account: Account; loaded: T } | null> {
  if (!cloudConfigured) return null;
  const auth = browserClient().auth;
  const {
    data: { session },
    error: sessionError,
  } = await auth.getSession();
  if (sessionError) {
    if (isAuthRetryableFetchError(sessionError)) throw authFailure(sessionError);
    return null;
  }
  if (!session) return null;
  const settings = rpc("itinit_account_settings", accountSettings).catch(() => ({}));
  const rest = Promise.all([rpc("itinit_account_name", accountName), settings, load()]);
  rest.catch(() => {});
  const { data, error } = await auth.getUser();
  if (error) {
    // The account was removed or signed out elsewhere. Offline is not that.
    if (error.status === 401 || error.status === 403) {
      await auth.signOut({ scope: "local" });
      return null;
    }
    throw authFailure(error);
  }
  const { email = "" } = data.user;
  const id = asId(data.user.id);
  const [name, saved, loaded] = await rest;
  return { account: { id, email, ...name, settings: saved }, loaded };
}

async function getAccount(): Promise<Account | null> {
  return (await signedIn(async () => {}))?.account ?? null;
}

export async function openAccount(): Promise<{ account: Account | null } & TripList> {
  const opened = await signedIn(() => {
    returnToAddress();
    return loadTripList(() => noTrips);
  });
  rememberSignedIn(!!opened);
  return { account: opened?.account ?? null, ...(opened?.loaded ?? noTrips) };
}

export async function saveAccountName(account: Account, first: string, last: string, preferred: string) {
  const { data, error, status } = await askDatabase("itinit_save_name", {
    p_first: first.trim(),
    p_last: last.trim(),
    p_preferred: preferred.trim(),
    p_revision: account.revision,
  });
  if (error?.code === "40001") {
    const latest = await getAccount();
    if (latest?.id !== account.id) throw new Error("Sign in again to edit your account.");
    return { updated: latest, conflict: true };
  }
  if (error) throw failure(error, status);
  return { updated: { ...account, ...accountName.parse(data) }, conflict: false };
}

export async function saveAccountSettings(change: Partial<AccountSettings>): Promise<AccountSettings> {
  return rpc("itinit_save_settings", accountSettings, { p_settings: change });
}

const photos = z.object({
  photos: z.record(z.string(), z.string().startsWith("data:image/jpeg;base64,")),
  travelers: z.record(z.string(), z.record(z.string(), z.string())),
  versions: z.record(z.string(), z.string()),
});
export type Photos = z.infer<typeof photos>;

/** Photos that are known already aren't sent again. */
export async function loadPhotos(known?: Photos): Promise<Photos> {
  const { versions, ...loaded } = await rpc("itinit_photos", photos, { p_known: known?.versions ?? {} });
  const all = { ...known?.photos, ...loaded.photos };
  const current = Object.entries(all).filter(([account]) => account in versions);
  return { ...loaded, versions, photos: Object.fromEntries(current) };
}

export async function savePhoto(photo: string | null): Promise<void> {
  await rpc("itinit_save_photo", z.unknown(), { p_photo: photo });
}

export async function deleteAccount(heirs: Record<string, string>): Promise<void> {
  await rpc("itinit_delete_account", z.unknown(), { p_heirs: heirs });
  await browserClient()
    .auth.signOut({ scope: "local" })
    .catch(() => {});
}

export async function signInGoogle(): Promise<void> {
  rememberAddress();
  rememberSignedIn(true);
  const { error } = await browserClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + "/" },
  });
  if (error) throw authFailure(error);
}

export async function signOut(): Promise<void> {
  const { error } = await browserClient().auth.signOut({ scope: "local" });
  if (error) throw authFailure(error);
}

export function onSignedOut(run: () => void) {
  const { data } = browserClient().auth.onAuthStateChange((event) => {
    if (event !== "SIGNED_OUT") return;
    rememberSignedIn(false);
    run();
  });
  return () => data.subscription.unsubscribe();
}
