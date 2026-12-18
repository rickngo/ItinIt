import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { decodeTrip, isTrip, type Trip } from "./model";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "";
export const cloudConfigured = Boolean(supabaseUrl && supabaseKey);

export interface CloudTrip {
  trip: Trip;
  revision: number;
  role: "owner" | "editor";
  needsRecordUpgrade?: boolean;
}

export interface ActivityInterest {
  activityId: string;
  userId: string;
  name: string;
}

export class CloudConflictError extends Error {
  constructor() {
    super(
      "This trip changed in another session. Reload the latest plan before retrying your edit.",
    );
    this.name = "CloudConflictError";
  }
}

let client: SupabaseClient | undefined;
function browserClient() {
  if (!cloudConfigured)
    throw new Error("Connect Supabase to enable Google sign-in and sharing.");
  return (client ??= createClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "pkce" },
  }));
}

export async function getAccount(): Promise<{
  id: string;
  email: string;
  name: string;
} | null> {
  if (!cloudConfigured) return null;
  const auth = browserClient().auth;
  const {
    data: { session },
    error: sessionError,
  } = await auth.getSession();
  if (sessionError) throw sessionError;
  if (!session) return null;
  const { data, error } = await auth.getUser();
  if (error) throw error;
  const { id, email = "", user_metadata: metadata } = data.user;
  const name = [metadata.full_name, metadata.name].find(
    (value): value is string => typeof value === "string" && Boolean(value.trim()),
  );
  return { id, email, name: name?.trim() || email.split("@")[0] || "You" };
}

export async function signInGoogle(): Promise<void> {
  const { error } = await browserClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + "/" },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const { error } = await browserClient().auth.signOut({ scope: "local" });
  if (error) throw error;
}

async function rpc(name: string, args?: Record<string, unknown>) {
  const { data, error } = await browserClient().rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

function validCloudTrip(value: unknown): value is CloudTrip {
  if (!value || typeof value !== "object") return false;
  const row = value as Partial<CloudTrip>;
  return (
    isTrip(row.trip) &&
    Number.isSafeInteger(row.revision) &&
    (row.role === "owner" || row.role === "editor")
  );
}

export async function loadCloudTrips(): Promise<CloudTrip[]> {
  const rows: unknown = await rpc("itinit_load_trips");
  if (Array.isArray(rows)) {
    for (const row of rows) {
      const needsRecordUpgrade = row.trip?.schemaVersion !== 2;
      row.trip = decodeTrip(row.trip);
      if (needsRecordUpgrade) row.needsRecordUpgrade = true;
    }
  }
  if (!Array.isArray(rows) || !rows.every(validCloudTrip))
    throw new Error("The shared trip data could not be read.");
  return rows;
}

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

export async function loadActivityInterests(
  tripId: string,
): Promise<ActivityInterest[]> {
  return decodeActivityInterests(
    await rpc("itinit_activity_interests", { p_id: tripId }),
  );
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
  const {
    data: { session },
    error,
  } = await browserClient().auth.getSession();
  if (error) throw error;
  if (!session) throw new Error("Sign in to save this trip.");
  const response = await fetch("/api/trips", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + session.access_token,
    },
    body: JSON.stringify({ trip, revision, base, reviewed }),
  });
  if (response.status === 409) throw new CloudConflictError();
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "The trip could not be saved.");
  if (!validCloudTrip(result))
    throw new Error("The saved trip could not be read.");
  return result;
}

export async function inviteEditor(
  tripId: string,
  email: string,
): Promise<void> {
  await rpc("itinit_invite_editor", { p_id: tripId, p_email: email });
}

export async function listEditors(
  tripId: string,
): Promise<{ email: string; accepted: boolean }[]> {
  return await rpc("itinit_list_editors", { p_id: tripId });
}

export async function removeEditor(
  tripId: string,
  email: string,
): Promise<void> {
  await rpc("itinit_remove_editor", { p_id: tripId, p_email: email });
}

/** Enabling again replaces the previous URL. */
export async function enableViewLink(tripId: string): Promise<string> {
  const token = await rpc("itinit_enable_link", { p_id: tripId });
  return window.location.origin + "/share/" + encodeURIComponent(token);
}

export async function revokeViewLink(tripId: string): Promise<void> {
  await rpc("itinit_revoke_link", { p_id: tripId });
}

export async function getWarningPreference(): Promise<boolean> {
  const { data, error } = await browserClient().auth.getUser();
  if (error) throw error;
  return data.user?.user_metadata?.skipRegionMoveWarning === true;
}
export async function setWarningPreference() {
  const { error } = await browserClient().auth.updateUser({
    data: { skipRegionMoveWarning: true },
  });
  if (error) throw error;
}
