import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronRight, UserPlus } from "lucide-react";
import { CloudConflictError, type CloudTrip } from "@/lib/cloud";
import { newRow, type Traveler, type TravelerAction, type Trip } from "@/lib/model";
import { addTravelers, EditConflict, travelerPlans } from "@/lib/planning";
import { useItineraryNames } from "./ItineraryNames";
import { AccountLinks } from "./Account";
import { Dialog } from "./Forms";
import { GuestEntry } from "./SplitEditor";
import "./travelers.css";

type Props = {
  trip: Trip;
  entry?: CloudTrip;
  accountName?: string;
  joining: boolean;
  helping: boolean;
  refresh: () => Promise<void>;
  busy: boolean;
  close: () => void;
  saveGuests: (next: Trip) => Promise<void>;
  change: (action: TravelerAction) => Promise<void>;
};
type Screen = "links" | "help" | "join" | "manage" | "create" | "switch" | "unlink" | "delete";

function suggested(people: Traveler[], name: string) {
  const normalize = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  const full = normalize(name);
  const exact = people.find((t) => normalize(t.name) === full);
  if (exact) return exact;
  const first = people.filter((t) => normalize(t.name).split(" ")[0] === full.split(" ")[0]);
  return first.length === 1 ? first[0] : undefined;
}

export function Travelers({
  trip,
  entry,
  accountName = "",
  joining,
  helping,
  refresh,
  busy,
  close,
  saveGuests,
  change,
}: Props) {
  const labels = useItineraryNames();
  const [screen, setScreen] = useState<Screen>(helping ? "help" : joining ? "join" : "manage");
  const [target, choose] = useState<Traveler>();
  const [name, setName] = useState(accountName);
  const [pending, setPending] = useState("");
  const [guests, setGuests] = useState<Traveler[]>([]);
  const [confirmed, confirm] = useState(false);
  const [error, fail] = useState("");
  const [saving, setSaving] = useState(false);
  const linked = entry?.access.linkedIds ?? [];
  const me = trip.travelers.find((t) => t.id === entry?.access.selfId);
  const available = trip.travelers.filter((t) => !linked.includes(t.id));
  const match = suggested(available, accountName);
  const home = joining && !me && available.length ? "join" : "manage";
  const locked = busy || saving;
  const editing = !!pending.trim() || !!guests.length;
  const device = !entry && !trip.travelers.length ? [{ ...newRow(trip, "local-traveler"), name: "You" }] : [];
  const roster = [...trip.travelers, ...device, ...guests];

  const guestArea = useRef<HTMLDivElement>(null);
  const [returnTo, setReturnTo] = useState<string>();
  useLayoutEffect(() => {
    const field = guestArea.current?.querySelector("input");
    if (field && guests.length) {
      field.focus({ preventScroll: true });
      field.scrollIntoView({ block: "nearest" });
    }
  }, [guests]);
  function show(next: Screen, person?: Traveler) {
    setReturnTo(next === "manage" || next === "join" ? screen + (target?.id ?? "") : undefined);
    fail("");
    confirm(false);
    choose(person);
    setScreen(next);
  }
  async function run(action: () => Promise<void>) {
    if (locked) return;
    setSaving(true);
    fail("");
    try {
      await action();
    } catch (e) {
      if (e instanceof CloudConflictError || e instanceof EditConflict) {
        show(home);
        fail("The trip or traveler link changed. Check the latest travelers and try again.");
      } else fail(e instanceof Error ? e.message : "Couldn’t save. Try again.");
    } finally {
      setSaving(false);
    }
  }
  const submit = (action: TravelerAction) => void run(() => change(action));
  function cancel() {
    if (locked) return;
    if (screen === "help") close();
    else if (screen !== "join" && screen !== "manage") show(home);
    else if (joining) submit({ action: "dismiss" });
    else close();
  }
  function dialog(title: string, body: ReactNode, actions?: ReactNode, extra?: ReactNode) {
    return (
      <Dialog key={screen} title={title} onClose={cancel}>
        <div className="form traveler-form">
          <div className="traveler-body">{body}</div>
          <footer>
            {error && (
              <div className="error" role="alert">
                {error}
              </div>
            )}
            {extra}
            {locked ? <span role="status">Saving…</span> : null}
            <button type="button" disabled={locked} onClick={cancel}>
              {screen === "join" ? "Decide later" : screen === "manage" && !editing ? "Close" : "Cancel"}
            </button>
            {actions}
          </footer>
        </div>
      </Dialog>
    );
  }
  const create = (
    <button
      className="outline-new"
      data-autofocus={returnTo === "create" || undefined}
      disabled={locked || editing}
      onClick={() => show("create")}
    >
      <UserPlus size={16} />
      I'm a new traveler
    </button>
  );

  if (screen === "links" && entry?.role === "owner")
    return (
      <AccountLinks
        entry={entry}
        busy={locked}
        error={error}
        clearError={() => fail("")}
        cancel={cancel}
        apply={(id, account) => submit({ action: "assign", id, account })}
      />
    );
  if (screen === "help" && me)
    return dialog(
      "Just helping plan?",
      <p>
        Unlink your account from <strong>{me.name}</strong> on {trip.title}? You’ll keep editing access. The
        traveler and their plans stay on the trip. You won’t be added again automatically.
      </p>,
      <button className="primary" disabled={locked} onClick={() => submit({ action: "unlink", id: me.id })}>
        Help plan only
      </button>,
    );
  if (screen === "join" && !me && available.length) {
    const choices = match ? [match, ...available.filter((t) => t !== match)] : available;
    return dialog(
      "Which traveler are you?",
      <>
        <p>
          Choose your name to link your account on <strong>{trip.title}</strong>. You can decide later in
          Manage travelers.
        </p>
        <div className="traveler-choices">
          {choices.map((t) => (
            <button key={t.id} disabled={locked} onClick={() => submit({ action: "claim", id: t.id })}>
              <strong>{t.name}</strong>
              {t === match && <span>Suggested</span>}
              <ChevronRight size={16} />
            </button>
          ))}
        </div>
        {create}
      </>,
      undefined,
      <button
        className="activity-link footer-leading"
        disabled={locked}
        onClick={() => submit({ action: "dismiss" })}
      >
        I'm just helping plan
      </button>,
    );
  }
  if (screen === "create") {
    const duplicate = trip.travelers.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
    return dialog(
      "Join as a new traveler",
      <>
        <p>
          Your account will be linked to this name on {trip.title}. You’ll join the original group in separate
          plans.
        </p>
        <label>
          Your name
          <input data-autofocus value={name} onChange={(e) => setName(e.target.value)} disabled={locked} />
        </label>
        {duplicate && (
          <p role="alert">
            {linked.includes(duplicate.id)
              ? "That name is linked to an account. Enter a distinct name."
              : "That name is already on this trip. Go back to choose it or enter a distinct name."}
          </p>
        )}
      </>,
      <button
        className="primary"
        disabled={locked || !name.trim() || !!duplicate}
        onClick={() => submit({ action: "create", name: name.trim() })}
      >
        Join trip
      </button>,
    );
  }
  if (screen === "switch" && target && me) {
    return dialog(
      "Switch traveler?",
      <>
        <p>
          Link your account to <strong>{target.name}</strong> on this trip? <strong>{me.name}</strong> will be
          available for someone else to claim.
        </p>
        <p>Both travelers keep their own plans and reservations. Your editing access stays the same.</p>
      </>,
      <button
        className="primary"
        disabled={locked}
        onClick={() => submit({ action: "switch", from: me.id, id: target.id })}
      >
        Switch to {target.name}
      </button>,
    );
  }
  if (screen === "unlink" && target) {
    return dialog(
      "Unlink account?",
      <>
        <p>
          <strong>{target.name}</strong> will be available to claim again on this trip.
        </p>
        <p>All plans and reservations stay with {target.name}. The account keeps its editing access.</p>
      </>,
      <button
        className="primary"
        disabled={locked}
        onClick={() => submit({ action: "unlink", id: target.id })}
      >
        Unlink account
      </button>,
    );
  }
  if (screen === "delete" && target) {
    const rows = travelerPlans(trip, target.id);
    const bookings = rows.flatMap((r) => r.bookings);
    const zones = new Set(rows.flatMap((r) => (r.zone ? [r.zone] : [])));
    const section = (title: string, exclusive: boolean) => {
      const plans = rows.filter((r) => r.exclusive === exclusive);
      if (!plans.length) return null;
      return (
        <section className="change-lines">
          <strong>
            {title} ({plans.length})
          </strong>
          <ul>
            {plans.map((p) => (
              <li key={p.id}>
                {p.label}
                {zones.size > 1 && p.zone && " · " + p.zone}
                {p.bookings.length > 0 && <small>Booked · {p.bookings.join(", ")}</small>}
              </li>
            ))}
          </ul>
        </section>
      );
    };
    return dialog(
      "Delete traveler?",
      <>
        <p>
          Delete <strong>{target.name}</strong> permanently from {trip.title}? Saved activities and properties
          stay in your library. This can’t be undone.
        </p>
        {zones.size === 1 && <small>Times in {[...zones][0]}</small>}
        {section("Removed with " + target.name, true)}
        {section("Kept on the itinerary", false)}
        {!!trip.splits.length && <p>Separate plans lose this traveler. Groups with no one left will end.</p>}
      </>,
      <button
        className="confirm-delete"
        disabled={locked || (!!bookings.length && !confirmed)}
        onClick={() => submit({ action: "delete", id: target.id, confirmBookings: confirmed })}
      >
        Delete permanently
      </button>,
      !!bookings.length && (
        <div className="group-warning" role="group" aria-label="Confirmed bookings">
          <strong>
            {bookings.length} confirmed {bookings.length === 1 ? "booking" : "bookings"}
          </strong>
          <div>Deleting in ItinIt cannot cancel a reservation. Check group sizes with providers.</div>
          <label className="check">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={locked}
              onChange={(e) => confirm(e.target.checked)}
            />
            Delete despite confirmed bookings
          </label>
        </div>
      ),
    );
  }

  return dialog(
    "Manage travelers",
    <>
      {entry && (
        <p>
          {trip.travelers.length
            ? "Viewing another itinerary won’t change your account link or access."
            : "Add travelers by name to plan for a group. You can help plan without joining the trip."}
        </p>
      )}
      {entry?.role === "owner" && trip.travelers.length > 0 && (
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
          {roster.map((t) => {
            const local = !entry && t.id === "local-traveler";
            const claimed = linked.includes(t.id);
            const draft = guests.includes(t);
            return (
              <div key={t.id} role="group" aria-label={t.name} className="traveler-row">
                <div>
                  <strong>{t.name}</strong>
                  <small>
                    {draft
                      ? "Ready to add"
                      : local
                        ? "This device"
                        : t === me
                          ? "Your account"
                          : claimed
                            ? "Account linked"
                            : entry
                              ? "Unlinked"
                              : "Guest"}
                  </small>
                  {claimed && labels.has(t.id) && labels.get(t.id) !== t.name && (
                    <small>On itinerary · {labels.get(t.id)}</small>
                  )}
                  {entry?.members?.find((m) => m.travelerId === t.id) && (
                    <small>{entry.members.find((m) => m.travelerId === t.id)?.email}</small>
                  )}
                </div>
                {draft ? (
                  <button
                    className="activity-link"
                    disabled={locked}
                    onClick={() => setGuests(guests.filter((p) => p !== t))}
                  >
                    Remove
                  </button>
                ) : claimed ? (
                  (t === me || entry?.role === "owner") && (
                    <button
                      className="activity-link"
                      disabled={locked || editing}
                      data-autofocus={returnTo === "unlink" + t.id || undefined}
                      onClick={() => show("unlink", t)}
                    >
                      Unlink account
                    </button>
                  )
                ) : (
                  !local && (
                    <>
                      {entry && (
                        <button
                          className="outline-new"
                          disabled={locked || editing}
                          data-autofocus={returnTo === "switch" + t.id || undefined}
                          onClick={() => (me ? show("switch", t) : submit({ action: "claim", id: t.id }))}
                        >
                          This is me
                        </button>
                      )}
                      <button
                        className="activity-link plan-remove"
                        disabled={locked || editing}
                        data-autofocus={returnTo === "delete" + t.id || undefined}
                        onClick={() => show("delete", t)}
                      >
                        Delete traveler
                      </button>
                    </>
                  )
                )}
              </div>
            );
          })}
        </div>
      )}
      {entry && !me && create}
      <div ref={guestArea}>
        <strong>Add a guest</strong>
        <GuestEntry
          people={roster}
          name={pending}
          setName={setPending}
          add={(name) => setGuests([...guests, { ...newRow(trip), name }])}
        />
        <small>
          Guests join the original group in separate plans. Adding a name gives no account access.
        </small>
      </div>
    </>,
    editing && (
      <button
        className="primary"
        disabled={locked || !!pending.trim() || !guests.length}
        onClick={() => void run(() => saveGuests(addTravelers(trip, [...device, ...guests])))}
      >
        Save travelers
      </button>
    ),
  );
}
