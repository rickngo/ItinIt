"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  changeInviteLink,
  type CloudTrip,
  enableViewLink,
  getInviteLink,
  getViewLink,
  listEditors,
  removeEditor,
  resetViewLink,
  revokeViewLink,
} from "@/lib/cloud";
import { message } from "../ui/message";
import { Avatar, useTravelerPhotos } from "../ui/Avatar";
import { RemoveDialog } from "../ui/RemoveDialog";
import { ShareLink } from "./ShareLink";

export function Sharing({ entry, onRevoke }: { entry: CloudTrip; onRevoke: () => Promise<void> }) {
  const { trip, members } = entry;
  const owner = entry.role === "owner";
  const [editors, setEditors] = useState<{ email: string; accepted: boolean }[]>([]);
  const [removing, setRemoving] = useState<{ email: string; accepted: boolean; name: string }>();
  const [url, setUrl] = useState<string>();
  const [inviteUrl, setInviteUrl] = useState<string>();
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const photos = useTravelerPhotos();
  // The database lists the owner first.
  const me = members?.[0];
  const photo = (person?: { travelerId?: string | null }) => photos.get(person?.travelerId ?? "");
  // Reload the list when somebody joins while this is open.
  const joined = members?.map((m) => m.id).join();
  useEffect(() => {
    if (owner)
      listEditors(trip.id)
        .then(setEditors)
        .catch((e) => setStatus(message(e)));
  }, [owner, trip.id, joined]);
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
        {editors
          .toSorted((a, b) => Number(b.accepted) - Number(a.accepted))
          .map((ed) => {
            const member = members?.find((m) => m.email.toLowerCase() === ed.email);
            const name = member?.name || ed.email;
            return (
              <div className="person" key={ed.email} role="group" aria-label={name}>
                <Avatar name={name} photo={photo(member)} />
                <span>
                  <strong>{name}</strong>
                  <small>
                    {ed.accepted ? (member?.name ? ed.email : "Joined") : "Invited, not joined yet"}
                  </small>
                </span>
                <button
                  disabled={pending}
                  aria-label={"Remove " + name}
                  data-hint="Remove"
                  className="icon"
                  onClick={() => setRemoving({ ...ed, name })}
                >
                  <X size={16} />
                </button>
              </div>
            );
          })}
      </section>
      {removing && (
        <RemoveDialog
          name={removing.name}
          busy={pending}
          close={() => setRemoving(undefined)}
          remove={async () => {
            setPending(true);
            try {
              await removeEditor(trip.id, removing.email);
              // A working link was replaced with it.
              setInviteUrl(await getInviteLink(trip.id));
              await onRevoke();
              setEditors(await listEditors(trip.id));
              setRemoving(undefined);
            } finally {
              setPending(false);
            }
          }}
        >
          <p>
            {removing.accepted
              ? "They can no longer open the trip. Their plans stay."
              : "They can no longer join."}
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
        create={async () => setUrl(await enableViewLink(trip.id))}
        reset={async () => setUrl(await resetViewLink(trip.id))}
        turnOff={async () => {
          await revokeViewLink(trip.id);
          setUrl("");
        }}
      />
      <p role="status" className="share-status">
        {status}
      </p>
    </div>
  );
}
