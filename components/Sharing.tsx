import { useEffect, useState } from "react";
import { Copy, Link2, UserPlus, X } from "lucide-react";
import {
  enableViewLink,
  getViewLink,
  inviteEditor,
  listEditors,
  removeEditor,
  resetViewLink,
  revokeViewLink,
  type CloudTrip,
} from "@/lib/cloud";

const message = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");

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
  const [resetting, reset] = useState(false);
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
      getViewLink(trip.id)
        .then(setUrl)
        .catch((e) => setStatus(message(e)));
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
  if (!owner)
    return (
      <div className="form">
        <p>The trip owner manages invitations and the view link.</p>
      </div>
    );
  return (
    <div className="form">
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
                  return "Editor access removed. Their traveler and plans stay.";
                })
              }
            >
              <X size={16} />
            </button>
          </div>
        );
      })}
      <hr />
      <h3>View link</h3>
      <p>Anyone with the link can see the schedule and hotel address.</p>
      {url && <input readOnly aria-label="View link" value={url} onFocus={(e) => e.target.select()} />}
      {resetting ? (
        <div className="buttons" role="group" aria-label="Reset link">
          <span>The current link will stop working.</span>
          <button disabled={pending} onClick={() => reset(false)}>
            Cancel
          </button>
          <button
            disabled={pending}
            onClick={() =>
              void run(async () => {
                setUrl(await resetViewLink(trip.id));
                reset(false);
                return "New link created.";
              })
            }
          >
            Reset link
          </button>
        </div>
      ) : url ? (
        <div className="buttons">
          <button disabled={pending} onClick={() => copy(url, "Link copied.")}>
            <Copy size={16} />
            Copy link
          </button>
          <button disabled={pending} onClick={() => reset(true)}>
            Reset link…
          </button>
          <button
            disabled={pending}
            onClick={() =>
              void run(async () => {
                await revokeViewLink(trip.id);
                setUrl("");
                return "Link turned off.";
              })
            }
          >
            Turn off
          </button>
        </div>
      ) : (
        <div className="buttons">
          <button
            disabled={pending || url === undefined}
            onClick={() => void run(async () => setUrl(await enableViewLink(trip.id)))}
          >
            <Link2 size={16} />
            Create link
          </button>
        </div>
      )}
      {status && <p role="status">{status}</p>}
    </div>
  );
}
