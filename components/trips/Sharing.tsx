"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  changeInviteLink,
  type CloudTrip,
  changeViewLink,
  getInviteLink,
  getViewLink,
  removeEditor,
} from "@/lib/cloud";
import { message } from "../ui/message";
import { Avatar, useTravelerPhotos } from "../ui/Avatar";
import { RemoveDialog } from "../ui/RemoveDialog";
import { ShareLink } from "./ShareLink";

export function Sharing({ entry, onRevoke }: { entry: CloudTrip; onRevoke: () => Promise<void> }) {
  const { trip, members = [] } = entry;
  const owner = entry.role === "owner";
  const [removing, setRemoving] = useState<(typeof members)[number]>();
  const [url, setUrl] = useState<string>();
  const [inviteUrl, setInviteUrl] = useState<string>();
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const photos = useTravelerPhotos();
  // The database lists the owner first.
  const [me, ...editors] = members;
  const photo = (person: { travelerId: string | null }) => photos.get(person.travelerId ?? "");
  useEffect(() => {
    if (owner)
      Promise.all([getViewLink(trip.id).then(setUrl), getInviteLink(trip.id).then(setInviteUrl)]).catch((e) =>
        setStatus(message(e)),
      );
  }, [owner, trip.id]);
  async function run(action: () => Promise<string | void>) {
    if (pending) return;
    setPending(true);
    setStatus("");
    try {
      setStatus((await action()) ?? "");
    } catch (e) {
      setStatus(message(e));
    } finally {
      setPending(false);
    }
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
        url={inviteUrl}
        {...links}
        create={async () => setInviteUrl(await changeInviteLink(trip.id, "create"))}
        reset={async () => setInviteUrl(await changeInviteLink(trip.id, "reset"))}
        turnOff={async () => setInviteUrl(await changeInviteLink(trip.id, "off"))}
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
            try {
              await removeEditor(trip.id, removing.id);
              // A working link was replaced with it.
              setInviteUrl(await getInviteLink(trip.id));
              await onRevoke();
              setRemoving(undefined);
            } finally {
              setPending(false);
            }
          }}
        >
          <p>
            They can no longer open the trip. Their plans stay.
            {inviteUrl && " The invite link changes too, so they can’t come back with it."}
          </p>
        </RemoveDialog>
      )}
      <hr />
      <ShareLink
        name="View link"
        note="Anyone with the link can look, hotel address included."
        url={url}
        {...links}
        create={async () => setUrl(await changeViewLink(trip.id, "create"))}
        reset={async () => setUrl(await changeViewLink(trip.id, "reset"))}
        turnOff={async () => setUrl(await changeViewLink(trip.id, "off"))}
      />
      <p role="status" className="share-status">
        {status}
      </p>
    </div>
  );
}
