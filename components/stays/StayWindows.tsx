"use client";

import { useId, useState } from "react";
import { dateRange, datesOf, nightCount, nightsLabel, sameDates } from "@/lib/accommodation";
import { addDays, formatDate, stayOptions } from "@/lib/model";
import { changeHotel } from "@/lib/planning";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { EntryWindow, FieldProblem } from "../ui/EntryWindow";
import { missingNights } from "./missingNights";
import { type StayWindowProps, useStayDraft } from "./stayPlan";

type HotelWindowProps = StayWindowProps & { hotel: string };

/** The nights that a change to a stay on the itinerary leaves open. */
function OpenNights({ draft, placed }: { draft: ReturnType<typeof useStayDraft>; placed: boolean }) {
  const { trip, original, stay } = draft;
  const missing =
    placed && draft.dirty && stay.checkIn < stay.checkOut ? missingNights(trip, original, stay) : [];
  return (
    <small className="booking-warning" role="status">
      {missing.length > 0 && "No stay yet · " + missing.join(" / ")}
    </small>
  );
}

export function DatesWindow({ placed, ...props }: StayWindowProps & { placed: boolean }) {
  const draft = useStayDraft(props);
  const { trip, original, stay, change } = draft;
  const [together, setTogether] = useState(true);
  const latest = addDays(trip.endDate, 1);
  function changeCheckIn(day: string) {
    const nights = nightCount(original);
    change((now) => ({
      ...now,
      checkIn: day,
      checkOut:
        day && (together || !now.checkOut || day >= now.checkOut)
          ? addDays(day, together ? nights : 1)
          : now.checkOut,
    }));
  }
  function keep() {
    if (!stay.checkIn || stay.checkIn < trip.startDate || stay.checkIn > trip.endDate)
      throw new FieldProblem("checkIn", "Choose a check-in during the trip.");
    if (!stay.checkOut || stay.checkOut <= stay.checkIn || stay.checkOut > latest)
      throw new FieldProblem(
        "checkOut",
        "Choose a checkout after check-in, by " + formatDate(latest) + " at the latest.",
      );
    return draft.keep();
  }
  return (
    <EntryWindow label="Dates" dirty={draft.dirty} close={props.close} keep={keep}>
      <div className="fields">
        <label>
          Check-in
          <input
            type="date"
            data-field="checkIn"
            min={trip.startDate}
            max={trip.endDate}
            value={stay.checkIn}
            onChange={(event) => changeCheckIn(event.target.value)}
          />
        </label>
        <label>
          Checkout
          <input
            type="date"
            data-field="checkOut"
            min={stay.checkIn && addDays(stay.checkIn, 1)}
            max={latest}
            value={stay.checkOut}
            onChange={(event) => change((now) => ({ ...now, checkOut: event.target.value }))}
          />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={together} onChange={(event) => setTogether(event.target.checked)} />
        Keep {nightsLabel(original)} when check-in moves
      </label>
      <OpenNights draft={draft} placed={placed} />
    </EntryWindow>
  );
}

export function GuestsWindow({ placed, ...props }: StayWindowProps & { placed: boolean }) {
  const draft = useStayDraft(props);
  const labels = useItineraryNames();
  const { trip, stay } = draft;
  const everyone = trip.travelers.map((person) => person.id);
  const guests = stay.travelerIds ?? everyone;
  function toggle(id: string, staying: boolean) {
    const next = everyone.filter((each) => (each === id ? staying : guests.includes(each)));
    draft.change((now) => ({ ...now, travelerIds: next.length === everyone.length ? undefined : next }));
  }
  function keep() {
    if (!guests.length) throw new FieldProblem("guests", "Select at least one traveler.");
    return draft.keep();
  }
  return (
    <EntryWindow label="Staying" dirty={draft.dirty} close={props.close} keep={keep}>
      {trip.travelers.map((person, index) => (
        <label key={person.id} className="check">
          <input
            type="checkbox"
            data-field={index ? undefined : "guests"}
            checked={guests.includes(person.id)}
            onChange={(event) => toggle(person.id, event.target.checked)}
          />
          {labels.get(person.id) ?? person.name}
        </label>
      ))}
      <OpenNights draft={draft} placed={placed} />
    </EntryWindow>
  );
}

export function BookingWindow({ hotel, ...props }: HotelWindowProps) {
  const draft = useStayDraft(props);
  const { original, stay } = draft;
  const option = stayOptions(stay).find((o) => o.activityId === hotel)!;
  const booking = stay.bookings.find((b) => b.activityId === hotel);
  const before = original.bookings.find((b) => b.activityId === hotel);
  const update = (changes: Parameters<typeof changeHotel>[2]) =>
    draft.change((now) => changeHotel(now, hotel, changes));
  function keep() {
    if (option.link && (!URL.canParse(option.link) || !/^https?:\/\//i.test(option.link)))
      throw new FieldProblem("link", "Start the booking link with https:// or http://.");
    return draft.keep();
  }
  return (
    <EntryWindow label="Booking" dirty={draft.dirty} close={props.close} keep={keep}>
      <label className="check">
        <input
          type="checkbox"
          checked={!!booking}
          onChange={(event) =>
            update({ booking: event.target.checked ? (before ?? { activityId: hotel }) : null })
          }
        />
        Booked
      </label>
      <label>
        Confirmation number
        <input
          placeholder="Optional"
          disabled={!booking}
          value={booking?.reference ?? ""}
          onChange={(event) =>
            update({ booking: { ...booking!, reference: event.target.value || undefined } })
          }
        />
      </label>
      <label>
        Cancel by
        <input
          type="date"
          value={option.deadline ?? ""}
          onChange={(event) => update({ deadline: event.target.value || undefined })}
        />
      </label>
      <label>
        Booking link
        <input
          data-field="link"
          inputMode="url"
          placeholder="https://"
          value={option.link ?? ""}
          onChange={(event) => update({ link: event.target.value.trim() || undefined })}
        />
      </label>
      {before && !booking && (
        <small className="booking-warning">
          Removes the confirmation{before.reference ? " " + before.reference : ""} from this trip only.
        </small>
      )}
    </EntryWindow>
  );
}

type Quote = NonNullable<ReturnType<typeof stayOptions>[number]["quote"]>;

export function PriceWindow({ hotel, ...props }: HotelWindowProps) {
  const draft = useStayDraft(props);
  const { stay } = draft;
  const currencies = useId();
  const quotes = stayOptions(stay);
  const quote = quotes.find((o) => o.activityId === hotel)!.quote;
  const [amount, setAmount] = useState(quote?.amount.toString() ?? "");
  // Hotels that are compared are usually priced alike.
  const [currency, setCurrency] = useState(
    quote?.currency ?? quotes.find((o) => o.quote)?.quote!.currency ?? "",
  );
  const [basis, setBasis] = useState<Quote["basis"]>(quote?.basis ?? "total");
  const [fees, setFees] = useState<Quote["fees"]>(quote?.fees ?? "unknown");
  const [confirmed, confirm] = useState(false);
  const [edited, edit] = useState(draft.dirty);
  const stale = quote && !sameDates(quote.dates, stay);
  function keep() {
    const price = Number(amount);
    if (amount && !(price >= 0)) throw new FieldProblem("price", "Enter a price.");
    if (amount && !/^[A-Z]{3}$/.test(currency))
      throw new FieldProblem("currency", "Enter a three-letter currency, such as JPY.");
    // Another price is for the nights as they are now. Its taxes don't say anything about them.
    const dates = quote && !confirmed && price === quote.amount ? quote.dates : datesOf(stay);
    const next = amount ? { amount: price, currency, basis, fees, dates } : undefined;
    return draft.keep(changeHotel(stay, hotel, { quote: next }));
  }
  const change =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      edit(true);
      set(value);
    };
  return (
    <EntryWindow label="Price" dirty={edited} close={props.close} keep={keep}>
      <div className="fields">
        <label>
          Price
          <input
            type="number"
            step="any"
            min="0"
            data-field="price"
            placeholder="Optional"
            value={amount}
            onChange={(event) => change(setAmount)(event.target.value)}
          />
        </label>
        <label>
          Currency
          <input
            data-field="currency"
            list={currencies}
            placeholder="USD"
            maxLength={3}
            value={currency}
            onChange={(event) => change(setCurrency)(event.target.value.toUpperCase())}
          />
        </label>
        <datalist id={currencies}>
          {Intl.supportedValuesOf("currency").map((code) => (
            <option key={code}>{code}</option>
          ))}
        </datalist>
      </div>
      <div className="fields">
        <label>
          Rate
          <select value={basis} onChange={(event) => change(setBasis)(event.target.value as Quote["basis"])}>
            <option value="total">Total</option>
            <option value="nightly">Per night</option>
          </select>
        </label>
        <label>
          Taxes and fees
          <select value={fees} onChange={(event) => change(setFees)(event.target.value as Quote["fees"])}>
            <option value="unknown">Unknown</option>
            <option value="included">Included</option>
            <option value="extra">Extra</option>
          </select>
        </label>
      </div>
      {stale && (
        <label className="check">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(event) => change(confirm)(event.target.checked)}
          />
          Also the price for {dateRange(stay)}
        </label>
      )}
    </EntryWindow>
  );
}
