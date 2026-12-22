"use client";

import { CalendarPlus, Plus } from "lucide-react";
import { dateRange, nightCount, nightsLabel, stayWord } from "@/lib/accommodation";
import { addDays, formatDate, formatTime, travelerNames, tripDays } from "@/lib/model";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { candidate } from "./StayOptions";
import type { StayFormState } from "./useStayForm";

/** A night without a stay of its own. */
export function NightFields({ form }: { form: StayFormState }) {
  const { info, initial, person, reason, setReason, setStatus, status } = form;
  const labels = useItineraryNames();
  return (
    <>
      <h3>
        {formatDate(initial.date!)} ·{" "}
        {info.override && !info.override.travelerId
          ? "Everyone"
          : person
            ? (labels.get(person.id) ?? person.name)
            : "Your night"}
      </h3>
      <label>
        Night
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)}>
          <option value="">Automatic · {stayWord(info.automatic)}</option>
          <option value="No accommodation needed">{stayWord("No accommodation needed")}</option>
          <option value="Needs accommodation">{stayWord("Needs accommodation")}</option>
          <option>In transit</option>
        </select>
      </label>
      {info.leg && (
        <small>
          {info.leg.route ? info.leg.route.from + " → " + info.leg.route.to : "Transport"} covers midnight to
          5 AM on the departure clock.
        </small>
      )}
      {status && (
        <label>
          Explanation
          <input value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      )}
      <small>Applies only to this night. Existing stays take priority.</small>
    </>
  );
}

/** Which hotel, when, and who stays there. */
export function StayDetails({ form }: { form: StayFormState }) {
  const {
    active,
    assign,
    blank,
    dates,
    drafts,
    guests,
    hotels,
    multi,
    original,
    pending,
    property,
    setDates,
    setManual,
    setOptions,
    trip,
    update,
    validDates,
  } = form;
  const labels = useItineraryNames();
  return (
    <>
      {!original && !multi && (
        <>
          {!!hotels.length && (
            <label>
              Saved hotel
              <select
                value={pending.length ? "" : property.id}
                onChange={(e) => {
                  drafts.current.set(pending.length ? "" : property.id, active);
                  const a = hotels.find((a) => a.id === e.target.value);
                  setOptions([drafts.current.get(e.target.value) ?? candidate(a ?? blank())]);
                }}
              >
                <option value="">Enter a new place</option>
                {hotels.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!!pending.length && (
            <label>
              Name
              <input
                required
                placeholder="Hotel or place to stay"
                value={property.name}
                onChange={(e) => update({ property: { ...property, name: e.target.value } })}
              />
            </label>
          )}
        </>
      )}
      {original && !multi && <h3>{property.name}</h3>}
      <div className="fields">
        <label>
          Check-in
          <input
            type="date"
            required
            value={dates.checkIn}
            min={trip.startDate}
            max={trip.endDate}
            onChange={(e) => {
              const day = e.target.value;
              setDates({
                checkIn: day,
                checkOut:
                  day && (!dates.checkOut || day >= dates.checkOut)
                    ? addDays(day, validDates ? nightCount(dates) : 1)
                    : dates.checkOut,
              });
            }}
          />
        </label>
        <label>
          Checkout
          <input
            type="date"
            required
            min={dates.checkIn && addDays(dates.checkIn, 1)}
            max={addDays(trip.endDate, 1)}
            value={dates.checkOut}
            onChange={(e) => setDates({ ...dates, checkOut: e.target.value })}
          />
        </label>
      </div>
      {validDates && (
        <div className="stay-move">
          <strong>{nightsLabel(dates)}</strong>
          <label>
            Move entire stay
            <select
              value={dates.checkIn}
              onChange={(e) =>
                setDates({
                  checkIn: e.target.value,
                  checkOut: addDays(e.target.value, nightCount(dates)),
                })
              }
            >
              {tripDays(trip)
                .filter((d) => addDays(d, nightCount(dates)) <= addDays(trip.endDate, 1))
                .map((day) => (
                  <option key={day} value={day}>
                    {dateRange({ checkIn: day, checkOut: addDays(day, nightCount(dates)) })}
                  </option>
                ))}
            </select>
          </label>
        </div>
      )}
      {trip.travelers.length > 1 && (
        <details className="stay-guests">
          <summary>
            Staying ·{" "}
            {guests.length === trip.travelers.length
              ? "Everyone"
              : travelerNames(trip, guests, undefined, labels) || "Choose travelers"}
          </summary>
          <div className="buttons">
            {trip.travelers.map((t) => (
              <label key={t.id} className="check">
                <input
                  type="checkbox"
                  checked={guests.includes(t.id)}
                  onChange={(e) => {
                    setManual(true);
                    assign(e.target.checked ? [...guests, t.id] : guests.filter((id) => id !== t.id));
                  }}
                />
                {labels.get(t.id) ?? t.name}
              </label>
            ))}
          </div>
        </details>
      )}
    </>
  );
}

/** Adds hotels to compare with, and removes them. */
export function CompareFields({ form }: { form: StayFormState }) {
  const {
    active,
    addOption,
    adding,
    alternative,
    available,
    choose,
    chosen,
    dirty,
    drafts,
    multi,
    name,
    options,
    original,
    property,
    select,
    setAdding,
    setAlternative,
    setName,
    setOptions,
  } = form;
  return (
    <>
      {adding ? (
        <div className="extra">
          {!!available.length && (
            <label>
              Compare with
              <select value={alternative} onChange={(e) => setAlternative(e.target.value)}>
                <option value="">New hotel</option>
                {available.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {!alternative && (
            <label>
              Another hotel
              <input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          <div className="buttons">
            <button type="button" className="outline-new" onClick={addOption}>
              Add option
            </button>
            <button
              className="activity-link"
              type="button"
              onClick={() => {
                setAdding(false);
                setAlternative("");
                setName("");
              }}
            >
              Cancel option
            </button>
          </div>
        </div>
      ) : (
        <button
          className="outline-new"
          type="button"
          disabled={!property.name.trim()}
          onClick={() => setAdding(true)}
        >
          <Plus size={16} />
          {multi ? "Add another hotel" : "Compare hotels"}
        </button>
      )}
      {multi && !active.booking && !original?.bookings.some((b) => b.activityId === active.activityId) && (
        <button
          type="button"
          className="activity-link"
          onClick={() => {
            drafts.current.set(active.activityId, active);
            setOptions(options.filter((o) => o !== active));
            select(0);
            if (chosen === active.activityId) choose(undefined);
            dirty();
          }}
        >
          Remove {property.name} from comparison
        </button>
      )}
    </>
  );
}

/** Planned times at the hotel, with visits for them, and notes about the stay. */
export function ArrivalFields({ form }: { form: StayFormState }) {
  const {
    arrival,
    changed,
    dates,
    departure,
    notes,
    original,
    primary,
    schedule,
    setArrival,
    setDeparture,
    setNotes,
    trip,
  } = form;
  return (
    <details>
      <summary>Arrival, departure & stay notes</summary>
      <div className="extra">
        {primary && (
          <small>
            {primary.property.name} · Hotel policy · In{" "}
            {primary.property.policyIn ? formatTime(primary.property.policyIn) : "—"} · Out{" "}
            {primary.property.policyOut ? formatTime(primary.property.policyOut) : "—"}
          </small>
        )}
        <div className="fields">
          <label>
            Planned arrival
            <input
              type="time"
              value={arrival ?? ""}
              onChange={(e) => setArrival(e.target.value || undefined)}
            />
          </label>
          <label>
            Planned departure
            <input
              type="time"
              value={departure ?? ""}
              onChange={(e) => setDeparture(e.target.value || undefined)}
            />
          </label>
        </div>
        {primary && (
          <div className="buttons">
            <button
              type="button"
              className="outline-new"
              disabled={!original || changed}
              data-hint={!original || changed ? "Save the stay first" : undefined}
              onClick={() =>
                schedule(
                  dates.checkIn,
                  arrival || primary.property.policyIn || "15:00",
                  "check-in",
                  primary.property.name,
                )
              }
            >
              <CalendarPlus size={14} />
              Schedule check-in
            </button>
            {dates.checkOut <= trip.endDate && (
              <button
                type="button"
                className="outline-new"
                disabled={!original || changed}
                data-hint={!original || changed ? "Save the stay first" : undefined}
                onClick={() =>
                  schedule(
                    dates.checkOut,
                    departure || primary.property.policyOut || "11:00",
                    "check-out",
                    primary.property.name,
                  )
                }
              >
                <CalendarPlus size={14} />
                Schedule checkout
              </button>
            )}
          </div>
        )}
        <label>
          Stay notes
          <textarea rows={2} value={notes ?? ""} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </div>
    </details>
  );
}
