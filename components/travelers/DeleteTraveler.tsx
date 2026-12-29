import { useState } from "react";
import type { Traveler } from "@/lib/model";
import { travelerPlans } from "@/lib/planning";
import { TravelerDialog, type TravelerScreen } from "./TravelerDialog";

function Plans({
  title,
  plans,
  zones,
}: {
  title: string;
  plans: ReturnType<typeof travelerPlans>;
  zones: boolean;
}) {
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
            {zones && p.zone && " · " + p.zone}
            {p.bookings.length > 0 && <small>Booked · {p.bookings.join(", ")}</small>}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function DeleteTraveler({ screen, person }: { screen: TravelerScreen; person: Traveler }) {
  const { locked, submit, trip } = screen;
  const [confirmed, confirm] = useState(false);
  const plans = travelerPlans(trip, person.id);
  const bookings = plans.flatMap((p) => p.bookings);
  const zones = new Set(plans.flatMap((p) => (p.zone ? [p.zone] : [])));
  return (
    <TravelerDialog
      screen={screen}
      title="Delete traveler?"
      action={
        <button
          className="confirm-delete"
          disabled={locked || (!!bookings.length && !confirmed)}
          onClick={() => submit({ action: "delete", id: person.id, confirmBookings: confirmed })}
        >
          Delete permanently
        </button>
      }
      extra={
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
        )
      }
    >
      <p>
        Delete <strong>{person.name}</strong> permanently from {trip.title}? Saved activities and properties
        stay in your library. This can’t be undone.
      </p>
      {zones.size === 1 && <small>Times in {[...zones][0]}</small>}
      <Plans
        title={"Removed with " + person.name}
        plans={plans.filter((p) => p.exclusive)}
        zones={zones.size > 1}
      />
      <Plans title="Kept on the itinerary" plans={plans.filter((p) => !p.exclusive)} zones={zones.size > 1} />
      {!!trip.separatePlans.length && (
        <p>Separate plans lose this traveler. Groups with no one left will end.</p>
      )}
    </TravelerDialog>
  );
}
