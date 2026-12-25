import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Repeat, Trash2, UserCheck } from "lucide-react";
import { newRow, type Traveler, type Trip } from "@/lib/model";
import { addTravelers } from "@/lib/planning";
import { Avatar, useTravelerPhotos } from "../ui/marks/Avatar";
import { useItineraryNames } from "./ItineraryNames";
import { NewTravelerButton } from "./JoinTraveler";
import { GuestEntry } from "./SplitParts";
import { TravelerDialog, type TravelerScreen } from "./TravelerDialog";

function TravelerRow({
  screen,
  person: t,
  disabled,
  remove,
}: {
  screen: TravelerScreen;
  person: Traveler;
  disabled: boolean;
  /** Only for somebody who isn't saved yet. */
  remove?: () => void;
}) {
  const { entry, locked, me, returnTo, show, submit } = screen;
  const label = useItineraryNames().get(t.id) ?? t.name;
  const photos = useTravelerPhotos();
  const claimed = entry.access.linkedIds.includes(t.id);
  const member = entry.members?.find((m) => m.travelerId === t.id);
  const draft = !!remove;
  return (
    <div role="group" aria-label={t.name} className="traveler-row">
      <Avatar name={label} photo={photos.get(t.id)} />
      <div>
        <strong>{t.name}</strong>
        {(draft || claimed) && (
          <small>{draft ? "Ready to add" : t === me ? "Your account" : "Account linked"}</small>
        )}
        {claimed && label !== t.name && <small>On itinerary · {label}</small>}
        {member && <small>{member.email}</small>}
      </div>
      {draft ? (
        <button className="activity-link" disabled={locked} onClick={remove}>
          Remove
        </button>
      ) : claimed ? (
        (t === me || entry.role === "owner") && (
          <button
            className="activity-link"
            disabled={disabled}
            data-autofocus={returnTo === "unlink" + t.id || undefined}
            onClick={() => show("unlink", t)}
          >
            Unlink account
          </button>
        )
      ) : (
        <>
          <button
            className="icon"
            aria-label={me ? "Switch to " + t.name : "This is me"}
            data-hint={me ? "Switch to " + t.name : "This is me"}
            disabled={disabled}
            data-autofocus={returnTo === "switch" + t.id || undefined}
            onClick={() => (me ? show("switch", t) : submit({ action: "claim", id: t.id }))}
          >
            {me ? <Repeat size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
          </button>
          <button
            className="icon"
            aria-label="Delete traveler"
            data-hint="Delete traveler"
            disabled={disabled}
            data-autofocus={returnTo === "delete" + t.id || undefined}
            onClick={() => show("delete", t)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}

export function ManageTravelers({
  screen,
  refresh,
  save,
}: {
  screen: TravelerScreen;
  refresh: () => Promise<void>;
  save: (next: Trip) => Promise<void>;
}) {
  const { entry, locked, me, returnTo, run, show, trip } = screen;
  const [pending, setPending] = useState("");
  const [guests, setGuests] = useState<Traveler[]>([]);
  const editing = !!pending.trim() || !!guests.length;
  const roster = [...trip.travelers, ...guests];
  const guestArea = useRef<HTMLDivElement>(null);
  function invite(next: Traveler[]) {
    flushSync(() => setGuests(next));
    const field = guestArea.current?.querySelector("input");
    if (!field || !next.length) return;
    field.focus({ preventScroll: true });
    field.scrollIntoView({ block: "nearest" });
  }
  return (
    <TravelerDialog
      screen={screen}
      title="Manage travelers"
      leave={editing ? "Cancel" : "Close"}
      action={
        editing && (
          <button
            className="primary"
            disabled={locked || !!pending.trim() || !guests.length}
            onClick={() => void run(() => save(addTravelers(trip, guests)))}
          >
            Save travelers
          </button>
        )
      }
    >
      {!trip.travelers.length && <p>Add everyone who’s coming.</p>}
      {entry.role === "owner" && trip.travelers.length > 0 && (
        <button
          className="outline-new"
          disabled={locked || editing}
          data-autofocus={returnTo === "links" || undefined}
          onClick={() =>
            void run(async () => {
              await refresh();
              show("links");
            })
          }
        >
          Link an account
        </button>
      )}
      {roster.length > 0 && (
        <div className="traveler-list">
          {roster.map((t) => (
            <TravelerRow
              key={t.id}
              screen={screen}
              person={t}
              disabled={locked || editing}
              remove={guests.includes(t) ? () => invite(guests.filter((p) => p !== t)) : undefined}
            />
          ))}
        </div>
      )}
      {!me && <NewTravelerButton screen={screen} disabled={locked || editing} />}
      <div ref={guestArea}>
        <strong>Add a traveler</strong>
        <GuestEntry
          people={roster}
          name={pending}
          setName={setPending}
          add={(name) => invite([...guests, { ...newRow(trip), name }])}
        />
      </div>
    </TravelerDialog>
  );
}
