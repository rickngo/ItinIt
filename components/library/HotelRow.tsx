import { CalendarDays, ChevronRight, GripVertical, Square, SquareCheck } from "lucide-react";
import { dateRange, quoteAmounts, sameDates } from "@/lib/accommodation";
import { areaLabel, differentStayDates, formatDate, type SavedActivity } from "@/lib/model";
import { endActivityDrag, startActivityDrag } from "../agenda/agendaDrag";
import { BookingMark } from "../ui/marks/BookingMark";
import { type AreaPart, areaPrompts, missingArea } from "./areaPrompt";
import { type HotelRow, type Reservation, reservations } from "./hotelRows";

function ReservationLine({
  stay,
  booked,
  status,
  deadline,
  quote,
  hotel,
  dated,
  disabled,
  open,
}: Reservation & { hotel: SavedActivity; dated: boolean; disabled: boolean; open: () => void }) {
  const mismatch = !!differentStayDates(stay, hotel.id);
  return (
    <div>
      <button
        disabled={disabled}
        aria-label={"Open " + hotel.name + " stay starting " + formatDate(stay.checkIn) + " · " + status}
        onClick={open}
      >
        {booked ? <BookingMark mismatch={mismatch} /> : status === "Planned" && <CalendarDays size={16} />}
        <span>
          {status}
          {dated && " · " + formatDate(stay.checkIn)}
          {mismatch && <small className="booking-warning">Check booking dates</small>}
        </span>
        <ChevronRight size={14} />
      </button>
      <span>{deadline ? "Cancel by " + formatDate(deadline) : "—"}</span>
      <span>
        {quote ? (
          <>
            <span className="hotel-rate">{quoteAmounts(quote, quote.dates).nightly}</span>
            {!sameDates(quote.dates, stay) && (
              <small className="booking-warning">Review · {dateRange(quote.dates)}</small>
            )}
            {quote.fees !== "unknown" && (
              <small>{quote.fees === "extra" ? "Fees extra" : "Fees included"}</small>
            )}
          </>
        ) : (
          "—"
        )}
      </span>
    </div>
  );
}

export function HotelLine({
  row,
  grouped,
  selected,
  comparing,
  checked,
  disabled,
  pick,
  edit,
  fill,
  add,
  open,
}: {
  row: HotelRow;
  grouped: boolean;
  selected: boolean;
  comparing: boolean;
  checked: boolean;
  disabled: boolean;
  pick: () => void;
  edit: (id: string) => void;
  fill: (id: string, part: AreaPart) => void;
  add: (id: string) => void;
  open: (id: string, property: string) => void;
}) {
  const { a, regionName } = row;
  const stays = reservations(row);
  const Check = checked ? SquareCheck : Square;
  const location = areaLabel(grouped ? "" : regionName, a.subRegion);
  const missing = missingArea(regionName, a.subRegion);
  return (
    <div className="hotel-item">
      <div className="hotel-row" data-selected={comparing ? checked : selected}>
        <button
          className="idea-card hotel-name"
          draggable={!disabled && !comparing}
          disabled={disabled}
          aria-pressed={comparing ? checked : undefined}
          onClick={() => (comparing ? pick() : edit(a.id))}
          onDragStart={(e) => startActivityDrag(e, a.id)}
          onDragEnd={endActivityDrag}
        >
          {comparing ? (
            <Check className="compare-check" size={16} />
          ) : (
            <GripVertical size={16} data-hint="Drag to a night" />
          )}
          {a.name}
        </button>
        <span className="hotel-area">
          {location}
          {location && missing && " · "}
          {missing && (
            <button
              className="area-prompt"
              disabled={disabled || comparing}
              aria-label={areaPrompts[missing] + " to " + a.name}
              onClick={() => fill(a.id, missing)}
            >
              {areaPrompts[missing]}
            </button>
          )}
        </span>
        <div className="hotel-reservations">
          {!stays.length && (
            <div>
              <span>Saved</span>
              <span>—</span>
              <span>—</span>
            </div>
          )}
          {stays.map((each) => (
            <ReservationLine
              key={each.stay.id}
              {...each}
              hotel={a}
              dated={stays.length > 1}
              disabled={disabled}
              open={() => open(each.stay.id, a.id)}
            />
          ))}
        </div>
        <button
          className="hotel-add"
          disabled={disabled}
          aria-label={"Add stay at " + a.name}
          onClick={() => add(a.id)}
        >
          Add stay <ChevronRight size={16} />
        </button>
      </div>
    </div>
  );
}
