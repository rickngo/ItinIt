"use client";

import type { ReactNode } from "react";
import {
  BadgeCheck,
  CalendarDays,
  CircleCheck,
  CircleDashed,
  Clock3,
  Columns2,
  ExternalLink,
  StickyNote,
  Users,
  Wallet,
} from "lucide-react";
import { dateRange, nightsLabel, quoteAmounts, sameDates } from "@/lib/accommodation";
import {
  differentStayDates,
  formatDate,
  formatTime,
  type SavedActivity,
  stayOptions,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { chooseHotel, dropHotel } from "@/lib/planning";
import type { ActivityDetails } from "../library/activityDetails";
import { AddressLine, KindLine, policyLabel, PolicyLine, WebsiteLine } from "../library/ActivityLines";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/BookingMark";
import { ChoiceList } from "../ui/ChoiceList";
import {
  BackLine,
  DetailAction,
  DetailLine,
  ListHeading,
  type OpenWindow,
  RemoveLine,
} from "../ui/DetailLine";
import { RemoveChoice } from "../ui/RemoveChoice";
import { CompareWindow, StayNotesWindow, TimesWindow } from "./HotelWindows";
import type { StayPlan, StayWindowName, StayWindowProps } from "./stayPlan";
import { BookingWindow, DatesWindow, GuestsWindow, PriceWindow } from "./StayWindows";

export type StayLinesProps = {
  trip: Trip;
  plan: StayPlan;
  /** The one of several hotels that is looked at. */
  hotel?: string;
  /** Whether it is on the itinerary already. */
  placed: boolean;
  /** Everything about a hotel itself, whether it is saved or new. */
  detailsOf: (id: string) => ActivityDetails;
  /** The saved hotels. */
  hotels: SavedActivity[];
  window: OpenWindow<StayWindowName>;
  /** Values for the open window that were never saved, and the plan they were entered on. */
  unsaved?: { plan: StayPlan; base: Trip };
  disabled: boolean;
  save: StayWindowProps["save"];
  /** Saves a change that has no window of its own to show an error in. */
  act: (plan: StayPlan) => void;
  openHotel: (id?: string) => void;
  schedule?: (hotel: string, kind: "check-in" | "check-out", time?: string) => void;
  remove?: () => void;
  /** Other things to do, before the last line. */
  children?: ReactNode;
};

const longDate = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

/** Every detail of a stay, a line each. Several hotels are a list, and each opens in the same panel. */
export function StayLines(props: StayLinesProps) {
  const { trip, plan, placed, window, unsaved, disabled, save, act, openHotel } = props;
  const { stay } = plan;
  const names = useItineraryNames();
  const options = stayOptions(stay);
  const several = options.length > 1;
  const one = several ? options.find((o) => o.activityId === props.hotel) : options[0]!;
  const whole = !several || !one;
  const details = one && props.detailsOf(one.activityId);
  const line = (name: StayWindowName) => ({
    expanded: window.name === name,
    disabled,
    onOpen: () => window.open(name),
  });
  const form = {
    trip: unsaved?.base ?? trip,
    plan: unsaved?.plan ?? plan,
    unsaved: !!unsaved,
    save,
    close: window.close,
  };
  const notes = [details?.values.activityNotes, whole && stay.notes, one?.notes]
    .map((text) => (text || "").trim())
    .filter(Boolean);
  const chosen = !stay.comparing && stay.activityId === one?.activityId;
  return (
    <div className="detail-lines">
      {several && one && (
        <BackLine
          label="Comparing"
          icon={<Columns2 size={16} />}
          title={options.length + " hotels"}
          text={(stay.comparing ? "Comparing" : "Chosen, with backups") + " · " + dateRange(stay)}
          open={() => openHotel()}
        />
      )}
      {whole && (
        <DetailLine
          label="Dates"
          icon={<CalendarDays size={16} />}
          title={longDate(stay.checkIn) + " – " + longDate(stay.checkOut)}
          text={nightsLabel(stay)}
          {...line("dates")}
        >
          {window.name === "dates" && <DatesWindow {...form} placed={placed} />}
        </DetailLine>
      )}
      {several && !one && <HotelList {...props} />}
      {one && details && (
        <>
          <AddressLine details={details} window={window} disabled={disabled} />
          <BookingLine {...props} hotel={one.activityId} form={form} />
          <PriceLine {...props} hotel={one.activityId} form={form} />
        </>
      )}
      {!several && <TimesLine {...props} form={form} />}
      {several && details && <PolicyLine details={details} window={window} disabled={disabled} />}
      {whole && trip.travelers.length > 1 && (
        <DetailLine
          label="Staying"
          icon={<Users size={16} />}
          title={stay.travelerIds ? travelerNames(trip, stay.travelerIds, undefined, names) : "Everyone"}
          text="Staying"
          {...line("guests")}
        >
          {window.name === "guests" && <GuestsWindow {...form} placed={placed} />}
        </DetailLine>
      )}
      <DetailLine label="Notes" icon={<StickyNote size={16} />} text={notes.join("\n")} {...line("notes")}>
        {window.name === "notes" && (
          <StayNotesWindow {...form} details={details} hotel={one?.activityId} whole={whole} />
        )}
      </DetailLine>
      {/* It comes and goes with the choice, so it stands under what stays. */}
      {several && whole && !stay.comparing && <TimesLine {...props} form={form} />}
      {details && (
        <>
          <WebsiteLine details={details} window={window} disabled={disabled} />
          <KindLine details={details} window={window} disabled={disabled} />
        </>
      )}
      <div className="detail-actions">
        {!several && !!details?.values.title.trim() && (
          <DetailAction
            icon={Columns2}
            words="Compare hotels"
            disabled={disabled}
            expanded={window.name === "hotels"}
            onClick={() => window.open("hotels")}
          >
            {window.name === "hotels" && <CompareWindow {...form} hotels={props.hotels} />}
          </DetailAction>
        )}
        {several && one && (
          <DetailAction
            icon={chosen ? CircleDashed : CircleCheck}
            words={chosen ? "Leave undecided" : "Choose this hotel"}
            disabled={disabled}
            onClick={() => act({ ...plan, stay: chooseHotel(stay, chosen ? undefined : one.activityId) })}
          />
        )}
        {props.children}
      </div>
      {several && one ? (
        <RemoveChoice
          words="Remove from comparison"
          name={details!.values.title}
          booking={stay.bookings.find((b) => b.activityId === one.activityId)}
          disabled={disabled}
          remove={() => {
            const { activityId } = one;
            act({
              stay: dropHotel(stay, activityId),
              added: plan.added.filter((hotel) => hotel.id !== activityId),
            });
          }}
        />
      ) : (
        props.remove && <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />
      )}
    </div>
  );
}

function HotelList(props: StayLinesProps) {
  const { act, detailsOf, disabled, hotels, openHotel, plan, save, trip, window } = props;
  const { stay } = plan;
  return (
    <>
      <ListHeading
        words="Hotels"
        add={{
          label: "Add a hotel to compare",
          expanded: window.name === "hotels",
          disabled,
          onClick: () => window.open("hotels"),
        }}
      >
        {window.name === "hotels" && (
          <CompareWindow trip={trip} plan={plan} save={save} close={window.close} hotels={hotels} />
        )}
      </ListHeading>
      <ChoiceList
        label="Hotels"
        rows={stayOptions(stay).map(({ activityId, quote }) => ({
          id: activityId,
          name: detailsOf(activityId).values.title,
          note: (
            <>
              {quote ? quoteAmounts(quote, stay).total : "No price"}
              {stay.bookings.some((b) => b.activityId === activityId) && <small>Booked</small>}
            </>
          ),
        }))}
        chosen={stay.comparing ? undefined : stay.activityId}
        disabled={disabled}
        choose={(id) => act({ ...plan, stay: chooseHotel(stay, id) })}
        open={openHotel}
      />
    </>
  );
}

type FormProps = Pick<StayWindowProps, "trip" | "plan" | "unsaved" | "save" | "close">;
type HotelLineProps = StayLinesProps & { hotel: string; form: FormProps };

function BookingLine({ plan: { stay }, hotel, form, window, disabled }: HotelLineProps) {
  const { deadline, link } = stayOptions(stay).find((o) => o.activityId === hotel)!;
  const booking = stay.bookings.find((b) => b.activityId === hotel);
  const reserved = differentStayDates(stay, hotel);
  return (
    <DetailLine
      label="Booking"
      icon={booking ? <BookingMark mismatch={!!reserved} /> : <BadgeCheck size={16} />}
      title={booking && "Booked"}
      text={[booking?.reference, deadline && "Cancel by " + formatDate(deadline), !booking && link && "Link"]
        .filter(Boolean)
        .join(" · ")}
      warning={reserved && "Reserved for " + dateRange(reserved)}
      expanded={window.name === "booking"}
      disabled={disabled}
      onOpen={() => window.open("booking")}
      end={
        link && (
          <a
            className="icon"
            href={link}
            target="_blank"
            rel="noreferrer"
            aria-label="Open booking"
            data-hint="Open booking"
          >
            <ExternalLink size={18} aria-hidden="true" />
          </a>
        )
      }
    >
      {window.name === "booking" && <BookingWindow {...form} hotel={hotel} />}
    </DetailLine>
  );
}

function PriceLine({ plan: { stay }, hotel, form, window, disabled }: HotelLineProps) {
  const { quote } = stayOptions(stay).find((o) => o.activityId === hotel)!;
  const price = quote && quoteAmounts(quote, stay);
  return (
    <DetailLine
      label="Price"
      icon={<Wallet size={16} />}
      title={price?.total}
      text={
        price &&
        price.nightly +
          " per night" +
          (quote.fees === "unknown" ? "" : quote.fees === "extra" ? " · Taxes extra" : " · Taxes included")
      }
      warning={quote && !sameDates(quote.dates, stay) ? "Price for " + dateRange(quote.dates) : undefined}
      expanded={window.name === "price"}
      disabled={disabled}
      onOpen={() => window.open("price")}
    >
      {window.name === "price" && <PriceWindow {...form} hotel={hotel} />}
    </DetailLine>
  );
}

function TimesLine({
  plan,
  detailsOf,
  form,
  window,
  disabled,
  schedule,
}: StayLinesProps & { form: FormProps }) {
  const { arrival, departure, activityId } = plan.stay;
  const details = detailsOf(activityId);
  const hours = policyLabel(details.values);
  return (
    <DetailLine
      label="Arrival and departure"
      icon={<Clock3 size={16} />}
      title={[arrival && "Arrive " + formatTime(arrival), departure && "Leave " + formatTime(departure)]
        .filter(Boolean)
        .join(" · ")}
      text={hours && "Hotel: " + hours}
      expanded={window.name === "times"}
      disabled={disabled}
      onOpen={() => window.open("times")}
    >
      {window.name === "times" && (
        <TimesWindow
          {...form}
          details={details}
          schedule={schedule && ((kind, time) => schedule(activityId, kind, time))}
        />
      )}
    </DetailLine>
  );
}
