"use client";

import { endpointLabel } from "@/lib/model";
import { ClockTimes } from "./TimeFields";
import { TicketFields, TicketSummary } from "./TicketTimes";
import type { VisitFormState } from "./useVisitForm";

export function BookingFields({ form }: { form: VisitFormState }) {
  const { booked, change, changeBooked, initial, item } = form;
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={booked} onChange={(event) => changeBooked(event.target.checked)} />
        Booked
      </label>
      <label>
        Confirmation number
        <input
          placeholder="Optional"
          value={(booked && item.bookingReference) || ""}
          onChange={(event) => {
            if (!booked) changeBooked(true);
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
    changeTicketStart,
    editTicket,
    enteringTicket,
    item,
    itineraryStart,
    localEnd,
    localStart,
    setTicketEnd,
    ticket,
    toggleTicket,
    trip,
  } = form;
  return (
    <>
      {item.ticketTime && <TicketSummary ticket={item.ticketTime} flight={false} />}
      <label className="check">
        <input
          type="checkbox"
          checked={editTicket}
          onChange={(event) => toggleTicket(event.target.checked)}
        />
        The booking has other times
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
                {endpointLabel(itineraryStart)} → {endpointLabel({ ...ticket.end, zone: agendaZone })}
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
