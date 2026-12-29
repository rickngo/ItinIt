"use client";

import { useId, useState } from "react";
import { dateRange, datesOf, nightCount, nightsLabel, sameDates } from "@/lib/stays";
import type { StayOption } from "@/lib/model";
import { changePlaceToStay } from "@/lib/planning";
import { isWebsite } from "@/lib/website";
import { BookingWarning } from "../ui/marks/BookingWarning";
import { EditWindow, FieldProblem } from "../ui/windows/EditWindow";
import { PeopleField } from "../ui/fields/PeopleField";
import { moveCheckIn, wrongDates } from "./checkDates";
import { missingNights } from "./missingNights";
import { StayDates } from "./StayDates";
import { type StayWindowProps, useStayDraft } from "./stayPlan";

type PlaceToStayWindowProps = StayWindowProps & { placeToStay: string };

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
  function keep() {
    const wrong = wrongDates(trip, stay);
    if (wrong) throw new FieldProblem(wrong.field, wrong.problem);
    return draft.keep();
  }
  return (
    <EditWindow label="Dates" dirty={draft.dirty} close={props.close} keep={keep}>
      <StayDates
        trip={trip}
        stay={stay}
        changeCheckIn={(day) =>
          change((now) => moveCheckIn(now, day, together ? nightCount(original) : undefined))
        }
        changeCheckOut={(checkOut) => change((now) => ({ ...now, checkOut }))}
      />
      <label className="check">
        <input type="checkbox" checked={together} onChange={(event) => setTogether(event.target.checked)} />
        Keep {nightsLabel(original)} when check-in moves
      </label>
      <OpenNights draft={draft} placed={placed} />
    </EditWindow>
  );
}

export function GuestsWindow({ placed, ...props }: StayWindowProps & { placed: boolean }) {
  const draft = useStayDraft(props);
  const { trip, stay } = draft;
  function keep() {
    if (stay.travelerIds?.length === 0) throw new FieldProblem("guests", "Select at least one traveler.");
    return draft.keep();
  }
  return (
    <EditWindow label="Staying" dirty={draft.dirty} close={props.close} keep={keep}>
      <PeopleField
        trip={trip}
        ids={stay.travelerIds}
        field="guests"
        onChange={(travelerIds) => draft.change((now) => ({ ...now, travelerIds }))}
      />
      <OpenNights draft={draft} placed={placed} />
    </EditWindow>
  );
}

export function BookingWindow({ placeToStay, ...props }: PlaceToStayWindowProps) {
  const [adding] = useState(() => {
    const { stay } = props.plan;
    const { deadline, link } = stay.options.find((o) => o.activityId === placeToStay)!;
    return !props.unsaved && !deadline && !link && !stay.bookings.some((b) => b.activityId === placeToStay);
  });
  const [original] = useState(props.plan.stay);
  const draft = useStayDraft({
    ...props,
    plan: adding
      ? {
          ...props.plan,
          stay: changePlaceToStay(original, placeToStay, { booking: { activityId: placeToStay } }),
        }
      : props.plan,
  });
  const { stay } = draft;
  const option = stay.options.find((o) => o.activityId === placeToStay)!;
  const booking = stay.bookings.find((b) => b.activityId === placeToStay);
  const before = original.bookings.find((b) => b.activityId === placeToStay);
  const update = (changes: Parameters<typeof changePlaceToStay>[2]) =>
    draft.change((now) => changePlaceToStay(now, placeToStay, changes));
  function keep() {
    if (option.link && !isWebsite(option.link))
      throw new FieldProblem("link", "Start the booking link with https:// or http://.");
    return draft.keep();
  }
  return (
    <EditWindow label="Booking" dirty={draft.dirty} prefilled={adding} close={props.close} keep={keep}>
      <label className="check">
        <input
          type="checkbox"
          checked={!!booking}
          onChange={(event) =>
            update({ booking: event.target.checked ? (before ?? { activityId: placeToStay }) : null })
          }
        />
        Booked
      </label>
      <label>
        Confirmation number
        <input
          placeholder="Optional"
          value={booking?.reference ?? ""}
          onChange={(event) =>
            update({
              booking: {
                ...(booking ?? before ?? { activityId: placeToStay }),
                reference: event.target.value || undefined,
              },
            })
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
      {before && !booking && <BookingWarning reference={before.reference} />}
    </EditWindow>
  );
}

type Quote = NonNullable<StayOption["quote"]>;

export function PriceWindow({ placeToStay, ...props }: PlaceToStayWindowProps) {
  const draft = useStayDraft(props);
  const { stay } = draft;
  const currencies = useId();
  const quotes = stay.options;
  const quote = quotes.find((o) => o.activityId === placeToStay)!.quote;
  const [amount, setAmount] = useState(quote?.amount.toString() ?? "");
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
    const dates = quote && !confirmed && price === quote.amount ? quote.dates : datesOf(stay);
    const next = amount ? { amount: price, currency, basis, fees, dates } : undefined;
    return draft.keep(changePlaceToStay(stay, placeToStay, { quote: next }));
  }
  const change =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      edit(true);
      set(value);
    };
  return (
    <EditWindow label="Price" dirty={edited} close={props.close} keep={keep}>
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
    </EditWindow>
  );
}
