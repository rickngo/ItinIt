"use client";

import { Clock3, ClockFading } from "lucide-react";
import { endpointLabel } from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { RequiredLabel } from "../ui/RequiredLabel";
import { TicketFields, TicketSummary } from "./TicketTimes";
import type { ItemFormState } from "./useItemForm";

const placementOptions = [
  { value: "anytime", label: "Anytime", Icon: ClockFading },
  { value: "timed", label: "Timed", Icon: Clock3 },
] as const;

/** When it happens: a day, times, or the dates and times on a booking. */
export function ItemTimeFields({ form }: { form: ItemFormState }) {
  const {
    agendaZone,
    booked,
    changeDay,
    changePlacement,
    changeStart,
    changeTicketStart,
    choice,
    date,
    dayField,
    editTicket,
    end,
    enteringTicket,
    holds,
    inPlan,
    initial,
    item,
    itineraryStart,
    late,
    localEnd,
    localStart,
    placement,
    savedActivity,
    toggleTicket,
    setEnd,
    setEndEdited,
    setLate,
    setPlacement,
    setTicketEnd,
    severalZones,
    start,
    ticket,
    timed,
    trip,
  } = form;
  return (
    <>
      {inPlan && !choice && !savedActivity && (
        <div className="toggle" role="group" aria-label="Placement">
          {placementOptions.map(({ value, label, Icon }) => (
            <button
              key={value}
              type="button"
              disabled={value === "anytime" && (holds || !!initial.booked)}
              aria-pressed={placement === value}
              onClick={() => changePlacement(value)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      )}
      {timed && (!choice || booked) && (
        <>
          {booked && item.ticketTime && <TicketSummary ticket={item.ticketTime} flight={false} />}
          <label className="check">
            <input type="checkbox" checked={editTicket} onChange={(e) => toggleTicket(e.target.checked)} />
            Use dates and times from booking
          </label>
          {enteringTicket && (
            <>
              <TicketFields
                label="Booking start"
                field="ticketStart"
                value={localStart}
                onChange={changeTicketStart}
                showZone
                suggestedZones={[trip.timeZone]}
              />
              <TicketFields
                label="Booking end"
                field="ticketEnd"
                value={localEnd}
                onChange={setTicketEnd}
                showZone={false}
              />
              {itineraryStart && ticket && (
                <div className="ticket-summary">
                  <strong>On the itinerary</strong>
                  <div>
                    {endpointLabel(itineraryStart)} →{" "}
                    {endpointLabel({
                      ...ticket.end,
                      zone: agendaZone,
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
      {inPlan && !enteringTicket && (
        <label>
          <RequiredLabel>Day</RequiredLabel>
          <input
            type="date"
            ref={dayField}
            data-field="date"
            autoFocus={savedActivity}
            required
            min={trip.startDate}
            max={trip.endDate}
            value={date}
            onChange={(event) => changeDay(event.target.value)}
          />
        </label>
      )}
      {savedActivity && !enteringTicket && (
        <div className="fields">
          <label>
            {initial.booked || booked || holds ? <RequiredLabel>Start time</RequiredLabel> : "Start time"}
            <input
              type="time"
              aria-label="Start time"
              data-field="time"
              required={initial.booked || booked || holds}
              value={start}
              onChange={(e) => {
                if (e.target.value) setPlacement("timed");
                else if (!initial.booked && !booked && !holds) setPlacement("anytime");
                changeStart(e.target.value);
              }}
            />
          </label>
          <label>
            {timed ? <RequiredLabel>End time</RequiredLabel> : "End time"}
            <input
              type="time"
              data-field="endTime"
              required={timed}
              disabled={!timed}
              value={timed ? end : ""}
              onChange={(e) => {
                setEndEdited(true);
                setEnd(e.target.value);
              }}
            />
          </label>
        </div>
      )}
      {savedActivity && !enteringTicket && !booked && !initial.booked && (
        <small>{holds ? "A parent activity needs a time" : "No start time = Anytime"}</small>
      )}
      {timed && !enteringTicket && (
        <>
          {(item.ticketTime || severalZones) && <small>{zoneName(agendaZone)}</small>}
          {!savedActivity && (
            <div className="fields">
              <label>
                <RequiredLabel>Start time</RequiredLabel>
                <input
                  type="time"
                  data-field="time"
                  required
                  value={start}
                  onChange={(event) => changeStart(event.target.value)}
                />
              </label>
              <label>
                <RequiredLabel>End time</RequiredLabel>
                <input
                  type="time"
                  data-field="endTime"
                  required
                  value={end}
                  onChange={(event) => {
                    setEndEdited(true);
                    setEnd(event.target.value);
                  }}
                />
              </label>
            </div>
          )}
          <label className="check">
            <input type="checkbox" checked={late} onChange={(event) => setLate(event.target.checked)} />
            Starts after midnight
          </label>
        </>
      )}
    </>
  );
}
