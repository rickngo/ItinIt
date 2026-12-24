import { createClient, isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { accountSettings, type AccountSettings } from "./accountSettings";
import { z } from "zod";
import { rememberAddress, returnToAddress } from "./address";
import {
  accountName,
  workspaceIdentity,
  type AccountName,
  type WorkspaceIdentity,
  decodeTrip,
  isTrip,
  validTravelerAccess,
  type TravelerAccess,
  type TravelerAction,
  type Trip,
} from "./model";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
export const cloudConfigured = Boolean(supabaseUrl && supabaseKey);

export interface CloudTrip extends WorkspaceIdentity {
  trip: Trip;
  revision: number;
  role: "owner" | "editor";
  access: TravelerAccess;
}

export interface ActivityInterest {
  activityId: string;
  userId: string;
  name: string;
}

export class CloudConflictError extends Error {
  /** The trip as it now stands, once it has been loaded. */
  latest?: Trip;
  constructor(message = "Someone else changed this too.") {
    super(message);
    this.name = "CloudConflictError";
  }
}

/** The trip was deleted, or this account no longer has access to it. */
export class TripAccessError extends Error {
  constructor() {
    super("You no longer have access to this trip.");
    this.name = "TripAccessError";
  }
}

/** What to say about a failed database call. Only our own functions use these codes, with a reason to pass on. */
export function databaseMessage({ code, message }: { code?: string; message: string }) {
  return code && ["22023", "40001", "42501"].includes(code)
    ? message
    : "Something went wrong. Please try again.";
}

// Browsers word a dropped connection differently, and none of them helpfully.
function readable(error: { code?: string; message: string }) {
  console.error(error);
  return new Error(
    /fetch|network|load failed/i.test(error.message)
      ? "Couldn’t connect. Check your connection and try again."
      : databaseMessage(error),
  );
}

let client: SupabaseClient | undefined;
function browserClient() {
  if (!cloudConfigured) throw new Error("Connect Supabase to enable Google sign-in and sharing.");
  return (client ??= createClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "pkce" },
  }));
}

export type Account = AccountName & { id: string; email: string; settings: AccountSettings };

/** Runs `load` beside the account checks, so that opening the app waits once and not for each in turn. */
async function signedIn<T>(load: () => Promise<T>): Promise<{ account: Account; loaded: T } | null> {
  if (!cloudConfigured) return null;
  const auth = browserClient().auth;
  const {
    data: { session },
    error: sessionError,
  } = await auth.getSession();
  if (sessionError) {
    if (isAuthRetryableFetchError(sessionError)) throw readable(sessionError);
    return null;
  }
  if (!session) return null;
  const settings = rpc("itinit_account_settings").catch(() => ({}));
  const rest = Promise.all([rpc("itinit_account_name"), settings, load()]);
  // Whether the account still exists comes first. Its answer explains a failure here.
  rest.catch(() => {});
  const { data, error } = await auth.getUser();
  if (error) {
    // The account was removed or signed out elsewhere. Offline is not that.
    if (error.status === 401 || error.status === 403) {
      await auth.signOut({ scope: "local" });
      return null;
    }
    throw readable(error);
  }
  const { id, email = "" } = data.user;
  const [name, saved, loaded] = await rest;
  return {
    account: { id, email, ...accountName.parse(name), settings: accountSettings.parse(saved) },
    loaded,
  };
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
  const { data, error } = await browserClient().rpc("itinit_save_name", {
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
  if (error) throw readable(error);
  return { updated: { ...account, ...accountName.parse(data) }, conflict: false };
}

/** Changes only the choices it is given. */
export async function saveAccountSettings(change: Partial<AccountSettings>): Promise<AccountSettings> {
  return accountSettings.parse(await rpc("itinit_save_settings", { p_settings: change }));
}

const photos = z.object({
  /** By account. */
  photos: z.record(z.string(), z.string().startsWith("data:image/jpeg;base64,")),
  /** The account of each traveler with a photo, by trip and traveler. */
  travelers: z.record(z.string(), z.record(z.string(), z.string())),
});
export type Photos = z.infer<typeof photos>;

/** The account's own photo and those of the travelers on its trips. */
export async function loadPhotos(): Promise<Photos> {
  return photos.parse(await rpc("itinit_photos"));
}

/** Null removes it. */
export async function savePhoto(photo: string | null): Promise<void> {
  await rpc("itinit_save_photo", { p_photo: photo });
}

/** Permanent. `heirs` names the account that takes over each trip somebody else joined. */
export async function deleteAccount(heirs: Record<string, string>): Promise<void> {
  await rpc("itinit_delete_account", { p_heirs: heirs });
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
  if (error) throw readable(error);
}

export async function signOut(): Promise<void> {
  const { error } = await browserClient().auth.signOut({ scope: "local" });
  if (error) throw readable(error);
}

async function rpc(name: string, args?: Record<string, unknown>) {
  const { data, error } = await browserClient().rpc(name, args);
  if (error) throw error.code === "42501" && args ? new TripAccessError() : readable(error);
  return data;
}

function validCloudTrip(value: unknown): value is CloudTrip {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<CloudTrip>;
  const identity = workspaceIdentity.safeParse(row).data;
  return (
    isTrip(row.trip) &&
    validTravelerAccess(row.trip, row.access) &&
    !!identity &&
    identity.labels.every((l) => row.access?.linkedIds.includes(l.id)) &&
    (row.role === "owner" ? !!identity.members : !identity.members) &&
    Number.isSafeInteger(row.revision) &&
    (row.role === "owner" || row.role === "editor")
  );
}

// Account-only operations can return an older document unchanged. Fill in what
// it lacks on those replies as on the initial workspace load.
export function decodeCloudTrip(value: unknown): CloudTrip {
  if (value && typeof value === "object" && "trip" in value) {
    const entry = { ...value, trip: decodeTrip(value.trip) };
    if (validCloudTrip(entry)) return entry;
  }
  throw new Error("The shared trip data could not be read.");
}

const damagedTrip = z.object({ trip: z.object({ id: z.string(), title: z.string() }) });
export type DamagedTrip = z.infer<typeof damagedTrip>["trip"];
type TripList = { trips: CloudTrip[]; unreadable: DamagedTrip[] };

/**
 * One trip that can't be read never keeps the others from opening. It isn't gone, so a
 * trip that is already in `known` stays as it was.
 */
async function loadTripList(known: CloudTrip[] = []): Promise<TripList> {
  const rows: unknown = await rpc("itinit_load_trips");
  if (!Array.isArray(rows)) throw new Error("The shared trip data could not be read.");
  const list: TripList = { trips: [], unreadable: [] };
  for (const row of rows) {
    try {
      list.trips.push(decodeCloudTrip(row));
    } catch (e) {
      const damaged = damagedTrip.safeParse(row).data?.trip;
      if (!damaged) throw e;
      console.error("Trip " + damaged.id, e);
      const kept = known.find((c) => c.trip.id === damaged.id);
      if (kept) list.trips.push(kept);
      else list.unreadable.push(damaged);
    }
  }
  // An empty list would say that there are no trips.
  if (!list.trips.length && list.unreadable.length)
    throw new Error("The shared trip data could not be read.");
  return list;
}

export const loadCloudTrips = async (known: CloudTrip[]) => (await loadTripList(known)).trips;

function decodeActivityInterests(value: unknown): ActivityInterest[] {
  if (
    !Array.isArray(value) ||
    !value.every(
      (row) =>
        row &&
        typeof row.activityId === "string" &&
        typeof row.userId === "string" &&
        typeof row.name === "string",
    )
  )
    throw new Error("The activity interest data could not be read.");
  return value;
}

export async function loadActivityInterests(tripId: string): Promise<ActivityInterest[]> {
  return decodeActivityInterests(await rpc("itinit_activity_interests", { p_id: tripId }));
}

export async function setActivityInterest(
  tripId: string,
  activityId: string,
  interested: boolean,
): Promise<ActivityInterest[]> {
  return decodeActivityInterests(
    await rpc("itinit_set_activity_interest", {
      p_id: tripId,
      p_activity_id: activityId,
      p_interested: interested,
    }),
  );
}

export async function saveCloudTrip(
  trip: Trip,
  revision: number | null,
  base?: Trip,
  reviewed?: string[],
): Promise<CloudTrip> {
  return writeCloud("POST", { trip, revision, base, reviewed });
}

export function changeCloudTraveler(entry: CloudTrip, change: TravelerAction) {
  return writeCloud("PATCH", { id: entry.trip.id, revision: entry.revision, change });
}

async function writeCloud(method: "POST" | "PATCH", body: unknown): Promise<CloudTrip> {
  const {
    data: { session },
    error,
  } = await browserClient().auth.getSession();
  if (error) throw readable(error);
  if (!session) throw new Error("Sign in to save this trip.");
  const response = await fetch("/api/trips", {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify(body),
  }).catch((e) => {
    throw readable(e);
  });
  // A server that is down answers with a page instead.
  const result = await response.json().catch(() => ({}));
  if (response.status === 403 && method === "POST") throw new TripAccessError();
  if (response.status === 409) throw new CloudConflictError(method === "PATCH" ? result.error : undefined);
  if (!response.ok) throw new Error(result.error || "The trip could not be saved.");
  return decodeCloudTrip(result);
}

export async function inviteEditor(tripId: string, email: string): Promise<void> {
  await rpc("itinit_invite_editor", { p_id: tripId, p_email: email });
}

export async function listEditors(tripId: string): Promise<{ email: string; accepted: boolean }[]> {
  return await rpc("itinit_list_editors", { p_id: tripId });
}

export async function removeEditor(tripId: string, email: string): Promise<void> {
  await rpc("itinit_remove_editor", { p_id: tripId, p_email: email });
}

const viewUrl = (token: string) => window.location.origin + "/share/" + encodeURIComponent(token);

export async function getViewLink(tripId: string): Promise<string> {
  const token = await rpc("itinit_view_link", { p_id: tripId });
  return token ? viewUrl(token) : "";
}

/** Returns the trip's existing link when there is one. */
export async function enableViewLink(tripId: string): Promise<string> {
  return viewUrl(await rpc("itinit_enable_link", { p_id: tripId }));
}

/** The previous address stops working. */
export async function resetViewLink(tripId: string): Promise<string> {
  return viewUrl(await rpc("itinit_reset_link", { p_id: tripId }));
}

export async function revokeViewLink(tripId: string): Promise<void> {
  await rpc("itinit_revoke_link", { p_id: tripId });
}

const inviteUrl = (token: string | null) => (token ? window.location.origin + "/invite/" + token : "");

export async function getInviteLink(tripId: string): Promise<string> {
  return inviteUrl(await rpc("itinit_invite_link", { p_id: tripId }));
}

/** `create` returns the trip's existing link when there is one. `reset` replaces it. */
export async function changeInviteLink(tripId: string, change: "create" | "reset" | "off"): Promise<string> {
  return inviteUrl(await rpc("itinit_change_invite_link", { p_id: tripId, p_change: change }));
}

/** `trip` is the trip's ID, for somebody who is already on it. */
export type InvitedTrip = { title: string; trip: string | null };

/** The trip behind an invite link, or null when the link no longer works. */
export async function readInvitation(token: string): Promise<InvitedTrip | null> {
  return await rpc("itinit_invitation", { p_token: token });
}

/** Returns the trip's ID. Loading the trips finishes joining. */
export async function joinTrip(token: string): Promise<string> {
  return await rpc("itinit_join_trip", { p_token: token });
}

export async function deleteTrip(tripId: string): Promise<void> {
  await rpc("itinit_delete_trip", { p_id: tripId });
}

export async function leaveTrip(tripId: string): Promise<void> {
  await rpc("itinit_leave_trip", { p_id: tripId });
}

export type TripSignal =
  | { event: "trip" | "interest"; trip: string; revision: number | null }
  /** Somebody on one of the account's trips changed their photo. */
  | { event: "photo"; trip: null; revision: null };

/**
 * Listen on the account's own private topic. The database addresses signals to
 * current trip members, so a signal only says what to load. `connected` runs on
 * every (re)connection, since anything sent in between was missed.
 */
export function watchTrips(accountId: string, receive: (signal: TripSignal) => void, connected: () => void) {
  const db = browserClient();
  let stopped = false;
  let channel: ReturnType<typeof db.channel> | undefined;
  void db.realtime.setAuth().then(() => {
    if (stopped) return;
    channel = db.channel("itinit:" + accountId, { config: { private: true } });
    for (const event of ["trip", "interest", "photo"] as const)
      channel.on("broadcast", { event }, ({ payload }) => receive({ ...payload, event }));
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") connected();
    });
  });
  return () => {
    stopped = true;
    if (channel) void db.removeChannel(channel);
  };
}

/** Also reports a sign-out from another tab. */
export function onSignedOut(run: () => void) {
  const { data } = browserClient().auth.onAuthStateChange((event) => {
    if (event === "SIGNED_OUT") run();
  });
  return () => data.subscription.unsubscribe();
}

export async function getWarningPreference(): Promise<boolean> {
  // The copy on this device. Asking the server would delay every outing that is moved.
  const { data, error } = await browserClient().auth.getSession();
  if (error) throw readable(error);
  return data.session?.user.user_metadata?.skipRegionMoveWarning === true;
}
export async function setWarningPreference() {
  const { error } = await browserClient().auth.updateUser({
    data: { skipRegionMoveWarning: true },
  });
  if (error) throw readable(error);
}
