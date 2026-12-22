import { useId } from "react";
import { Check } from "lucide-react";
import {
  formatDate,
  formatTime,
  stayOptions,
  type StayOption,
  type HotelStay,
  type SavedActivity,
  type Trip,
} from "@/lib/model";
import { dateRange, datesOf, nightsLabel, quoteAmounts, sameDates, type Dates } from "@/lib/accommodation";

type Quote = NonNullable<StayOption["quote"]>;
export type Candidate = StayOption & {
  property: SavedActivity;
  booking?: HotelStay["bookings"][number];
  currency: string;
  basis: Quote["basis"];
  fees: Quote["fees"];
};

export function candidate(property: SavedActivity, stay?: HotelStay): Candidate {
  const option = stay && stayOptions(stay).find((o) => o.activityId === property.id);
  const booking = stay?.bookings.find((b) => b.activityId === property.id);
  return {
    ...option,
    activityId: property.id,
    property,
    booking: stay && booking ? { ...booking, reserved: booking.reserved ?? datesOf(stay) } : undefined,
    currency: option?.quote?.currency ?? "",
    basis: option?.quote?.basis ?? "total",
    fees: option?.quote?.fees ?? "unknown",
  };
}

export function money(option: Candidate, dates: Dates) {
  if (
    !option.quote ||
    !/^[A-Z]{3}$/.test(option.currency) ||
    !Number.isFinite(option.quote.amount) ||
    !dates.checkIn ||
    !dates.checkOut ||
    dates.checkOut <= dates.checkIn
  )
    return;
  return quoteAmounts(option.quote, dates);
}

export function Comparison({
  trip,
  options,
  active,
  chosen,
  dates,
  select,
  choose,
}: {
  trip: Trip;
  options: Candidate[];
  active: number;
  chosen?: string;
  dates: Dates;
  select: (index: number) => void;
  choose: (id?: string) => void;
}) {
  const current = options.find((o) => o.activityId === chosen);
  return (
    <section className="stay-comparison" aria-label="Compare hotels">
      <div className="buttons">
        <h3>
          {dates.checkIn && dates.checkOut && dates.checkIn < dates.checkOut
            ? dateRange(dates) + " · " + nightsLabel(dates)
            : "Check dates"}
        </h3>
        {chosen && (
          <button className="activity-link" type="button" onClick={() => choose()}>
            Leave undecided
          </button>
        )}
      </div>
      <p>
        {current ? current.property.name + " chosen · Others kept as backups" : "No hotel chosen"} · Save to
        update the itinerary
      </p>
      <div className="stay-options">
        {options.map((o, i) => {
          const a = o.property;
          const area = [trip.regions.find((r) => r.id === a.regionId)?.name, a.subRegion]
            .filter(Boolean)
            .join(" · ");
          const price = money(o, dates);
          const selected = chosen === a.id;
          return (
            <article key={a.id} data-active={i === active}>
              <button
                className="activity-link"
                type="button"
                onClick={() => select(i)}
                aria-label={"Edit option " + a.name}
              >
                {i === active ? "Editing" : "Edit"}
              </button>
              <h4>{a.name || "New hotel"}</h4>
              <small className="stay-area">{area}</small>
              <div>
                <b>{price?.total ?? "No quote for these dates"}</b>
                {price && " total"}
              </div>
              {price && (
                <small>
                  {price.nightly} per night
                  {o.fees !== "unknown" && (o.fees === "extra" ? " · Fees extra" : " · Fees included")}
                </small>
              )}
              {o.quote && !sameDates(o.quote.dates, dates) && (
                <strong>Review quote · {dateRange(o.quote.dates)}</strong>
              )}
              {(a.policyIn || a.policyOut) && (
                <span>
                  In {a.policyIn ? formatTime(a.policyIn) : "—"} · Out{" "}
                  {a.policyOut ? formatTime(a.policyOut) : "—"}
                </span>
              )}
              {o.deadline && <span>Cancel by {formatDate(o.deadline)}</span>}
              {o.booking && <strong>Booked · {dateRange(o.booking.reserved ?? dates)}</strong>}
              {(o.notes || a.notes) && <small>{o.notes || a.notes}</small>}
              <button
                type="button"
                className={selected ? "primary" : "outline-new"}
                disabled={selected || !a.name.trim()}
                onClick={() => choose(a.id)}
              >
                {selected ? (
                  <>
                    <Check size={16} />
                    Chosen
                  </>
                ) : (
                  "Choose " + a.name
                )}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function OptionFields({
  active,
  original,
  multi,
  dates,
  validDates,
  update,
}: {
  active: Candidate;
  original?: HotelStay;
  multi: boolean;
  dates: Dates;
  validDates: boolean;
  update: (patch: Partial<Candidate>) => void;
}) {
  const currencyList = useId();
  const price = money(active, dates);
  function editQuote(
    patch: Partial<Pick<Candidate, "currency" | "basis" | "fees">>,
    amount = active.quote?.amount,
    confirm = false,
  ) {
    const { currency, basis, fees } = { ...active, ...patch };
    update({
      ...patch,
      quote:
        amount == null
          ? undefined
          : {
              currency,
              basis,
              fees,
              amount,
              dates: !confirm && active.quote ? active.quote.dates : datesOf(dates),
            },
    });
  }

  return (
    <>
      <div className="fields stay-price">
        <label>
          Price
          <input
            disabled={!validDates}
            name="price"
            type="number"
            step="any"
            min="0"
            value={active.quote?.amount ?? ""}
            onChange={(e) =>
              e.target.value === ""
                ? update({ quote: undefined })
                : editQuote({}, Number(e.target.value), validDates)
            }
          />
        </label>
        <label>
          Rate
          <select
            value={active.basis}
            onChange={(e) => editQuote({ basis: e.target.value as Quote["basis"] })}
          >
            <option value="total">Total</option>
            <option value="nightly">Per night</option>
          </select>
        </label>
        <label>
          Currency
          <input
            name="currency"
            list={currencyList}
            placeholder="USD"
            maxLength={3}
            value={active.currency}
            onChange={(e) => editQuote({ currency: e.target.value.toUpperCase() })}
          />
        </label>
        <datalist id={currencyList}>
          {Intl.supportedValuesOf("currency").map((c) => (
            <option key={c}>{c}</option>
          ))}
        </datalist>
      </div>
      {active.quote && (
        <>
          {price && (
            <strong>
              {price.total} total · {price.nightly} per night
            </strong>
          )}
          <label>
            Taxes and fees
            <select
              value={active.fees}
              onChange={(e) => editQuote({ fees: e.target.value as Quote["fees"] })}
            >
              <option value="unknown">Unknown</option>
              <option value="included">Included</option>
              <option value="extra">Extra</option>
            </select>
          </label>
          {!sameDates(active.quote.dates, dates) && validDates && (
            <button
              className="outline-new"
              type="button"
              onClick={() => editQuote({}, active.quote?.amount, true)}
            >
              Confirm quote for these dates
            </button>
          )}
        </>
      )}
      <details key={active.activityId}>
        <summary>
          Notes & booking{active.booking && " · Booked"}
          {active.deadline && " · Cancel by " + formatDate(active.deadline)}
        </summary>
        <div className="extra">
          <label className="check">
            <input
              type="checkbox"
              checked={!!active.booking}
              onChange={(e) =>
                update({
                  booking: e.target.checked
                    ? (original?.bookings.find((b) => b.activityId === active.activityId) ?? {
                        activityId: active.activityId,
                      })
                    : undefined,
                })
              }
            />
            Booked
          </label>
          {active.booking && (
            <label>
              Confirmation number
              <input
                value={active.booking.reference ?? ""}
                onChange={(e) => update({ booking: { ...active.booking!, reference: e.target.value } })}
              />
            </label>
          )}
          <label>
            Cancellation deadline
            <input
              type="date"
              value={active.deadline ?? ""}
              onChange={(e) => update({ deadline: e.target.value || undefined })}
            />
          </label>
          <label>
            Booking link
            <input
              name="bookingLink"
              type="text"
              inputMode="url"
              value={active.link ?? ""}
              placeholder="https://"
              onChange={(e) => update({ link: e.target.value || undefined })}
            />
          </label>
          {active.link && /^https?:\/\//i.test(active.link) && (
            <a href={active.link} target="_blank" rel="noreferrer">
              Open booking
            </a>
          )}
          <label>
            {multi ? "Hotel option notes" : "Booking notes"}
            <textarea
              rows={2}
              value={active.notes ?? ""}
              onChange={(e) => update({ notes: e.target.value })}
            />
          </label>
        </div>
      </details>
    </>
  );
}
