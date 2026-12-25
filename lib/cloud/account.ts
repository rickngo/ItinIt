import { type AuthError, isAuthRetryableFetchError } from "@supabase/supabase-js";
import { z } from "zod";
import { accountSettings, type AccountSettings } from "../accountSettings";
import { rememberAddress, returnToAddress } from "../address";
import { accountName, type AccountName } from "../model";
import { browserClient, failure, rpc } from "./client";
import { cloudConfigured } from "./config";
import { loadTripList, type TripList } from "./trips";

export const authFailure = (error: AuthError) =>
  failure(error, isAuthRetryableFetchError(error) ? 0 : error.status);

export type Account = AccountName & { id: string; email: string; settings: AccountSettings };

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
  // Whether the account still exists comes first. Its answer explains a failure here.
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
  const { id, email = "" } = data.user;
  const [name, saved, loaded] = await rest;
  return { account: { id, email, ...name, settings: saved }, loaded };
}

export async function getAccount(): Promise<Account | null> {
  return (await signedIn(async () => {}))?.account ?? null;
}

export async function openAccount(): Promise<{ account: Account | null } & TripList> {
  const opened = await signedIn(() => loadTripList());
  if (opened) returnToAddress();
  return { account: opened?.account ?? null, ...(opened?.loaded ?? { trips: [], unreadable: [] }) };
}

export async function saveAccountName(account: Account, first: string, last: string, preferred: string) {
  const { data, error, status } = await browserClient().rpc("itinit_save_name", {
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
});
export type Photos = z.infer<typeof photos>;

export async function loadPhotos(): Promise<Photos> {
  return rpc("itinit_photos", photos);
}

export async function savePhoto(photo: string | null): Promise<void> {
  await rpc("itinit_save_photo", z.unknown(), { p_photo: photo });
}

export async function deleteAccount(heirs: Record<string, string>): Promise<void> {
  await rpc("itinit_delete_account", z.unknown(), { p_heirs: heirs });
  // The account is gone, so only this device still has to forget it.
  await browserClient()
    .auth.signOut({ scope: "local" })
    .catch(() => {});
}

export async function signInGoogle(): Promise<void> {
  rememberAddress();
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
    if (event === "SIGNED_OUT") run();
  });
  return () => data.subscription.unsubscribe();
}
