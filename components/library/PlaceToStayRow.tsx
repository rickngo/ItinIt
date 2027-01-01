import { CalendarDays, ChevronRight, GripVertical, Square, SquareCheck } from "lucide-react";
import { dateRange, formatNightly, quoteAmounts, sameDates } from "@/lib/stays";
import {
  type StayId,
  type ActivityId,
  areaLabel,
  differentStayDates,
  formatDate,
  type NightlyPrice,
  type SavedActivity,
} from "@/lib/model";
import { endActivityDrag, startActivityDrag } from "../agenda/agendaDrag";
import { BookingMark } from "../ui/marks/BookingMark";
import { areaPrompts, missingArea, type PlaceFillTarget } from "./areaPrompt";
import { type PlaceToStayRow, type Reservation, reservations } from "./placeToStayRows";

function NightlyRate({
  amount,
  fees,
  warning,
}: {
  amount: string;
  fees: NightlyPrice["fees"];
  warning?: string;
}) {
  return (
    <>
      <span className="place-to-stay-rate">{amount}</span>
      {warning && <small className="booking-warning">{warning}</small>}
      {fees !== "unknown" && <small>{fees === "extra" ? "Fees extra" : "Fees included"}</small>}
    </>
  );
}

function ReservationLine({
  stay,
  booked,
  status,
  deadline,
  quote,
  placeToStay,
  dated,
  disabled,
  open,
}: Reservation & { placeToStay: SavedActivity; dated: boolean; disabled: boolean; open: () => void }) {
  const mismatch = !!differentStayDates(stay, placeToStay.id);
  const policy = placeToStay.cancellationPolicy;
  return (
    <div data-stay={stay.id}>
      <button
        disabled={disabled}
        aria-label={
          "Open " + placeToStay.name + " stay starting " + formatDate(stay.checkIn) + " · " + status
        }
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
      <span>
        {deadline ? (
          <>
            {"Cancel by " + formatDate(deadline)}
            {policy && <small>{policy}</small>}
          </>
        ) : (
          policy || "—"
        )}
      </span>
      <span>
        {quote ? (
          <NightlyRate
            amount={quoteAmounts(quote, quote.dates).nightly}
            fees={quote.fees}
            warning={!sameDates(quote.dates, stay) ? "Review · " + dateRange(quote.dates) : undefined}
          />
        ) : (
          "—"
        )}
      </span>
    </div>
  );
}

export function PlaceToStayLine({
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
  row: PlaceToStayRow;
  grouped: boolean;
  selected: boolean;
  comparing: boolean;
  checked: boolean;
  disabled: boolean;
  pick: () => void;
  edit: (id: ActivityId) => void;
  fill: (id: ActivityId, part: PlaceFillTarget) => void;
  add: (id: ActivityId) => void;
  open: (id: StayId, placeToStay: ActivityId) => void;
}) {
  const { a, regionName } = row;
  const stays = reservations(row);
  const Check = checked ? SquareCheck : Square;
  const location = areaLabel(grouped ? "" : regionName, a.subRegion);
  const missing = missingArea(regionName, a.subRegion);
  return (
    <div className="place-to-stay-item" data-activity={comparing ? undefined : a.id}>
      <div className="place-to-stay-row" data-selected={comparing ? checked : selected}>
        <button
          className="idea-card place-to-stay-name"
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
        <span className="place-to-stay-area">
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
        <div className="place-to-stay-reservations">
          {!stays.length && (
            <div>
              <span>Saved</span>
              <span>
                {a.cancellationPolicy || (
                  <button
                    type="button"
                    className="area-prompt"
                    disabled={disabled || comparing}
                    aria-label={"Add cancellation policy to " + a.name}
                    onClick={() => fill(a.id, "cancellation")}
                  >
                    Add policy
                  </button>
                )}
              </span>
              <span>
                {a.nightlyPrice ? (
                  <NightlyRate amount={formatNightly(a.nightlyPrice)} fees={a.nightlyPrice.fees} />
                ) : (
                  <button
                    type="button"
                    className="area-prompt"
                    disabled={disabled || comparing}
                    aria-label={"Add price per night to " + a.name}
                    onClick={() => fill(a.id, "price")}
                  >
                    Add price
                  </button>
                )}
              </span>
            </div>
          )}
          {stays.map((each) => (
            <ReservationLine
              key={each.stay.id}
              {...each}
              placeToStay={a}
              dated={stays.length > 1}
              disabled={disabled}
              open={() => open(each.stay.id, a.id)}
            />
          ))}
        </div>
        <button
          className="place-to-stay-add"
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
