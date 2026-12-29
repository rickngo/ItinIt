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
  Users,
  Wallet,
} from "lucide-react";
import { dateRange, nightsLabel, quoteAmounts, sameDates } from "@/lib/accommodation";
import {
  differentStayDates,
  formatDate,
  formatTime,
  type SavedActivity,
  travelerNames,
  type Trip,
  leadHotel,
} from "@/lib/model";
import { chooseHotel, dropHotel } from "@/lib/planning";
import type { ActivityDetails } from "../library/activityDetails";
import { AddressLine, policyLabel, PolicyLine, TypeLine, WebsiteLine } from "../library/ActivityLines";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/marks/BookingMark";
import { ChoiceList } from "../ui/fields/ChoiceList";
import {
  BackLine,
  DetailAction,
  DetailLine,
  ListHeading,
  type OpenWindow,
  RemoveLine,
} from "../ui/windows/DetailLine";
import { NotesLine } from "../ui/windows/NotesLine";
import { RemoveChoice } from "../ui/windows/RemoveChoice";
import { CompareWindow, StayNotesWindow, TimesWindow } from "./HotelWindows";
import type { StayPlan, StayWindowName, StayWindowProps } from "./stayPlan";
import { BookingWindow, DatesWindow, GuestsWindow, PriceWindow } from "./StayWindows";

export type StayLinesProps = {
  trip: Trip;
  plan: StayPlan;
  hotel?: string;
  placed: boolean;
  detailsOf: (id: string) => ActivityDetails;
  hotels: SavedActivity[];
  window: OpenWindow<StayWindowName>;
  unsaved?: { plan: StayPlan; base: Trip };
  disabled: boolean;
  save: StayWindowProps["save"];
  act: (plan: StayPlan) => void;
  openHotel: (id?: string) => void;
  schedule?: (hotel: string, kind: "check-in" | "check-out", time?: string) => void;
  remove?: () => void;
  children?: ReactNode;
};

const longDate = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

export function StayLines(props: StayLinesProps) {
  const { trip, plan, placed, window, unsaved, disabled, save } = props;
  const { stay } = plan;
  const options = stay.options;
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
  return (
    <div className="detail-lines">
      {several && one && <ComparedLine {...props} />}
      {details && <TypeLine details={details} window={window} disabled={disabled} />}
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
      {whole && trip.travelers.length > 1 && <GuestsLine {...props} form={form} />}
      <NotesLine text={notes.join("\n")} {...line("notes")}>
        {window.name === "notes" && (
          <StayNotesWindow {...form} details={details} hotel={one?.activityId} whole={whole} />
        )}
      </NotesLine>
      {several && whole && !!stay.primaryActivityId && <TimesLine {...props} form={form} />}
      {details && <WebsiteLine details={details} window={window} disabled={disabled} />}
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
        {several && one && <ChooseHotel {...props} hotel={one.activityId} />}
        {props.children}
      </div>
      {several && one ? (
        <DropHotel {...props} hotel={one.activityId} name={details!.values.title} />
      ) : (
        props.remove && <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />
      )}
    </div>
  );
}

function ComparedLine({ openHotel, plan: { stay } }: StayLinesProps) {
  return (
    <BackLine
      label="Comparing"
      icon={<Columns2 size={16} />}
      title={stay.options.length + " hotels"}
      text={(!stay.primaryActivityId ? "Comparing" : "Chosen, with backups") + " · " + dateRange(stay)}
      open={() => openHotel()}
    />
  );
}

function GuestsLine({
  disabled,
  form,
  placed,
  plan: { stay },
  trip,
  window,
}: StayLinesProps & { form: FormProps }) {
  const names = useItineraryNames();
  return (
    <DetailLine
      label="Staying"
      icon={<Users size={16} />}
      title={stay.travelerIds ? travelerNames(trip, stay.travelerIds, undefined, names) : "Everyone"}
      text="Staying"
      expanded={window.name === "guests"}
      disabled={disabled}
      onOpen={() => window.open("guests")}
    >
      {window.name === "guests" && <GuestsWindow {...form} placed={placed} />}
    </DetailLine>
  );
}

function ChooseHotel({ act, disabled, hotel, plan }: StayLinesProps & { hotel: string }) {
  const chosen = plan.stay.primaryActivityId === hotel;
  return (
    <DetailAction
      icon={chosen ? CircleDashed : CircleCheck}
      words={chosen ? "Leave undecided" : "Choose this hotel"}
      disabled={disabled}
      onClick={() => act({ ...plan, stay: chooseHotel(plan.stay, chosen ? undefined : hotel) })}
    />
  );
}

function DropHotel({ act, disabled, hotel, name, plan }: StayLinesProps & { hotel: string; name: string }) {
  return (
    <RemoveChoice
      words="Remove from comparison"
      name={name}
      booking={plan.stay.bookings.find((b) => b.activityId === hotel)}
      disabled={disabled}
      remove={() =>
        act({ stay: dropHotel(plan.stay, hotel), added: plan.added.filter((each) => each.id !== hotel) })
      }
    />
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
        rows={stay.options.map(({ activityId, quote }) => ({
          id: activityId,
          name: detailsOf(activityId).values.title,
          note: (
            <>
              {quote ? quoteAmounts(quote, stay).total : "No price"}
              {stay.bookings.some((b) => b.activityId === activityId) && <small>Booked</small>}
            </>
          ),
        }))}
        chosen={stay.primaryActivityId ?? undefined}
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
  const { deadline, link } = stay.options.find((o) => o.activityId === hotel)!;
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
  const { quote } = stay.options.find((o) => o.activityId === hotel)!;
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
  const { arrival, departure } = plan.stay;
  const activityId = leadHotel(plan.stay);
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
