"use client";

import { endpointLabel } from "@/lib/model";
import { ClockTimes } from "./TimeFields";
import { TicketFields, TicketSummary } from "./TicketTimes";
import type { VisitFormState } from "./useVisitForm";

export function BookingFields({ form }: { form: VisitFormState }) {
  const { booked, change, dispatch, initial, item } = form;
  const setBooked = (booked: boolean) => dispatch({ type: "booked", booked, option: form.option });
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={booked} onChange={(event) => setBooked(event.target.checked)} />
        Booked
      </label>
      <label>
        Confirmation number
        <input
          placeholder="Optional"
          value={(booked && item.bookingReference) || ""}
          onChange={(event) => {
            if (!booked) setBooked(true);
            change("bookingReference", event.target.value);
          }}
        />
      </label>
      {booked && !initial.time && <ClockTimes form={form} />}
      {booked && <TicketTimes form={form} />}
      {initial.booked && !booked && (
        <small className="booking-warning">
          Removes the original booking
          {initial.bookingReference ? " · " + initial.bookingReference : ""} from this trip only.
        </small>
      )}
    </>
  );
}

function TicketTimes({ form }: { form: VisitFormState }) {
  const {
    agendaZone,
    dispatch,
    enteringTicket,
    item,
    itineraryStart,
    localEnd,
    localStart,
    ticket,
    ticketOpen,
    trip,
  } = form;
  return (
    <>
      {item.ticketTime && <TicketSummary ticket={item.ticketTime} flight={false} />}
      <label className="check">
        <input
          type="checkbox"
          checked={ticketOpen}
          onChange={(event) => dispatch({ type: "ticket", open: event.target.checked })}
        />
        The booking has other times
      </label>
      {enteringTicket && (
        <>
          <TicketFields
            label="Booking start"
            field="ticketStart"
            value={localStart}
            onChange={(start) => dispatch({ type: "ticketStart", start })}
            showZone
            suggestedZones={[trip.timeZone]}
          />
          <TicketFields
            label="Booking end"
            field="ticketEnd"
            value={localEnd}
            onChange={(end) => dispatch({ type: "ticketEnd", end })}
            showZone={false}
          />
          {itineraryStart && ticket && (
            <div className="ticket-summary">
              <strong>On the itinerary</strong>
              <div>
                {endpointLabel(itineraryStart)} → {endpointLabel({ ...ticket.end, zone: agendaZone })}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
