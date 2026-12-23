"use client";

import { useEffect, useState } from "react";
import { Copy, UserPlus, X } from "lucide-react";
import {
  changeInviteLink,
  type CloudTrip,
  enableViewLink,
  getInviteLink,
  getViewLink,
  inviteEditor,
  listEditors,
  removeEditor,
  resetViewLink,
  revokeViewLink,
} from "@/lib/cloud";
import { message } from "../ui/message";
import { ShareLink } from "./ShareLink";

// ItinIt sends no email. The owner passes this on however the group talks.
const invitation = (title: string, email: string) =>
  `Help plan “${title}” on ItinIt: ${window.location.origin}/\nSign in with Google as ${email}.`;

export function Sharing({ entry, onRevoke }: { entry: CloudTrip; onRevoke: () => Promise<void> }) {
  const { trip, members } = entry;
  const owner = entry.role === "owner";
  const [email, setEmail] = useState("");
  const [editors, setEditors] = useState<{ email: string; accepted: boolean }[]>([]);
  const [invited, setInvited] = useState("");
  const [url, setUrl] = useState<string>();
  const [inviteUrl, setInviteUrl] = useState<string>();
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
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
        note="Anyone with the link can sign in and edit the trip."
        url={inviteUrl}
        {...links}
        create={async () => setInviteUrl(await changeInviteLink(trip.id, "create"))}
        reset={async () => setInviteUrl(await changeInviteLink(trip.id, "reset"))}
        turnOff={async () => setInviteUrl(await changeInviteLink(trip.id, "off"))}
      />
      <hr />
      <h3>People who can edit</h3>
      <form
        className="invite"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            const address = email.trim().toLowerCase();
            await inviteEditor(trip.id, address);
            setEmail("");
            setInvited(address);
            setEditors(await listEditors(trip.id));
          });
        }}
      >
        <input
          type="email"
          aria-label="Editor email address"
          placeholder="Friend’s Google email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button className="primary" disabled={pending}>
          <UserPlus size={16} />
          Invite
        </button>
      </form>
      {editors.some((ed) => ed.email === invited && !ed.accepted) && (
        <div className="invitation">
          <label>
            Send this to your friend
            <textarea
              readOnly
              rows={3}
              value={invitation(trip.title, invited)}
              onFocus={(e) => e.target.select()}
            />
          </label>
          <button
            className="outline-new"
            disabled={pending}
            onClick={() => copy(invitation(trip.title, invited), "Message copied.")}
          >
            <Copy size={16} />
            Copy message
          </button>
        </div>
      )}
      {editors.map((ed) => {
        const name = members?.find((m) => m.email.toLowerCase() === ed.email)?.name;
        return (
          <div className="person" key={ed.email} role="group" aria-label={ed.email}>
            <span>
              {name && <strong>{name}</strong>} {ed.email}
              <small>{ed.accepted ? "Joined" : "Invited, not joined yet"}</small>
            </span>
            {!ed.accepted && ed.email !== invited && (
              <button className="activity-link" onClick={() => setInvited(ed.email)}>
                Show message
              </button>
            )}
            <button
              disabled={pending}
              aria-label={"Remove " + ed.email}
              data-hint="Remove access"
              className="icon"
              onClick={() =>
                void run(async () => {
                  await removeEditor(trip.id, ed.email);
                  await onRevoke();
                  setEditors(await listEditors(trip.id));
                  return (
                    "Editor access removed. Their traveler and plans stay." +
                    (inviteUrl ? " Reset the invite link too, or they can join again." : "")
                  );
                })
              }
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
      <hr />
      <ShareLink
        name="View link"
        note="Anyone with the link can see the schedule and hotel address."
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
