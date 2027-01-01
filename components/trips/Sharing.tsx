"use client";

import type { TravelerId } from "@/lib/model";
import { useState } from "react";
import { X } from "lucide-react";
import {
  changeInviteLink,
  type CloudTrip,
  changeViewLink,
  getInviteLink,
  getViewLink,
  removeEditor,
} from "@/lib/cloud";
import { attempt } from "../ui/attempt";
import { message } from "../ui/message";
import { Avatar, useTravelerPhotos } from "../ui/marks/Avatar";
import { useLoaded } from "../ui/hooks/useLoaded";
import { RemoveDialog } from "../ui/windows/RemoveDialog";
import { ShareLink } from "./ShareLink";

export function Sharing({ cloudTrip, onRevoke }: { cloudTrip: CloudTrip; onRevoke: () => Promise<void> }) {
  const { trip, members = [] } = cloudTrip;
  const owner = cloudTrip.role === "owner";
  const [removing, setRemoving] = useState<(typeof members)[number]>();
  const view = useLoaded(() => getViewLink(trip.id), owner);
  const invite = useLoaded(() => getInviteLink(trip.id), owner);
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const photos = useTravelerPhotos();
  const [me, ...editors] = members;
  const photo = (person: { travelerId: TravelerId | null }) => photos.get(person.travelerId ?? "");
  async function run(action: () => Promise<string | void>) {
    if (pending) return;
    setPending(true);
    setStatus("");
    await attempt(async () => setStatus((await action()) ?? ""), {
      failed: (e) => setStatus(message(e)),
      done: () => setPending(false),
    });
  }
  const copy = (text: string, done: string) =>
    void run(async () => {
      await navigator.clipboard.writeText(text);
      return done;
    });
  const links = { pending, run, copy };
  if (!owner)
    return (
      <div className="form">
        <p>The trip owner manages invitations and links.</p>
      </div>
    );
  return (
    <div className="form">
      <ShareLink
        name="Invite link"
        note="Anyone with the link can sign in and edit."
        url={invite.value}
        {...links}
        create={async () => invite.set(await changeInviteLink(trip.id, "create"))}
        reset={async () => invite.set(await changeInviteLink(trip.id, "reset"))}
        turnOff={async () => invite.set(await changeInviteLink(trip.id, "off"))}
      />
      <hr />
      <section className="share-people" aria-label="People">
        <h3>People</h3>
        {me && (
          <div className="person" role="group" aria-label={me.name}>
            <Avatar name={me.name} photo={photo(me)} />
            <span>
              <strong>{me.name}</strong>
              <small>You · Owner</small>
            </span>
          </div>
        )}
        {editors.map((member) => (
          <div className="person" key={member.id} role="group" aria-label={member.name}>
            <Avatar name={member.name} photo={photo(member)} />
            <span>
              <strong>{member.name}</strong>
              <small>{member.email}</small>
            </span>
            <button
              disabled={pending}
              aria-label={"Remove " + member.name}
              data-hint="Remove"
              className="icon"
              onClick={() => setRemoving(member)}
            >
              <X size={16} />
            </button>
          </div>
        ))}
      </section>
      {removing && (
        <RemoveDialog
          name={removing.name}
          busy={pending}
          close={() => setRemoving(undefined)}
          remove={async () => {
            setPending(true);
            await attempt(
              async () => {
                await removeEditor(trip.id, removing.id);
                invite.set(await getInviteLink(trip.id));
                await onRevoke();
                setRemoving(undefined);
              },
              { done: () => setPending(false) },
            );
          }}
        >
          <p>
            They can no longer open the trip. Their plans stay.
            {invite.value && " The invite link changes too, so they can’t come back with it."}
          </p>
        </RemoveDialog>
      )}
      <hr />
      <ShareLink
        name="View link"
        note="Anyone with the link can look, stay addresses included."
        url={view.value}
        {...links}
        create={async () => view.set(await changeViewLink(trip.id, "create"))}
        reset={async () => view.set(await changeViewLink(trip.id, "reset"))}
        turnOff={async () => view.set(await changeViewLink(trip.id, "off"))}
      />
      <p role="status" className="share-status">
        {status || view.error || invite.error}
      </p>
    </div>
  );
}
