import { type AccountId, type TripId, idKinds } from "../model";
import { z } from "zod";
import { rpc } from "./client";

const token = z.string().nullable();
export type LinkChange = "create" | "reset" | "off";

const address = (path: string, value: string | null) => (value ? window.location.origin + path + value : "");

export const getViewLink = async (tripId: TripId) =>
  address("/share/", await rpc("itinit_view_link", token, { p_id: tripId }));

export const changeViewLink = async (tripId: TripId, change: LinkChange) =>
  address("/share/", await rpc("itinit_change_view_link", token, { p_id: tripId, p_change: change }));

export const getInviteLink = async (tripId: TripId) =>
  address("/invite/", await rpc("itinit_invite_link", token, { p_id: tripId }));

export const changeInviteLink = async (tripId: TripId, change: LinkChange) =>
  address("/invite/", await rpc("itinit_change_invite_link", token, { p_id: tripId, p_change: change }));

const invitation = z.object({ title: z.string(), trip: idKinds.trip.nullable() });
export type InvitedTrip = z.infer<typeof invitation>;

export const readInvitation = (invite: string) =>
  rpc("itinit_invitation", invitation.nullable(), { p_token: invite });

export const joinTrip = (invite: string) => rpc("itinit_join_trip", idKinds.trip, { p_token: invite });

export async function removeEditor(tripId: TripId, account: AccountId): Promise<void> {
  await rpc("itinit_remove_editor", z.unknown(), { p_id: tripId, p_account: account });
}
