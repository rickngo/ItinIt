"use client";

import type { ReactNode } from "react";
import {
  BadgeCheck,
  CalendarDays,
  CalendarX2,
  CircleCheck,
  CircleDashed,
  Clock3,
  Columns2,
  ExternalLink,
  Users,
  Wallet,
} from "lucide-react";
import { dateRange, nightsLabel, quoteAmounts, sameDates } from "@/lib/stays";
import {
  type ActivityId,
  differentStayDates,
  formatDate,
  formatTime,
  type SavedActivity,
  travelerNames,
  type Trip,
  leadPlaceToStay,
} from "@/lib/model";
import { choosePlaceToStay, dropPlaceToStay, optionOf } from "@/lib/planning";
import type { ActivityDetails } from "../library/activityDetails";
import { AddressLine, policyLabel, PolicyLine, TypeLine, WebsiteLine } from "../library/ActivityLines";
import { useItineraryNames } from "../travelers/ItineraryNames";
import { BookingMark } from "../ui/marks/BookingMark";
import { ChoiceList } from "../ui/fields/ChoiceList";
import { BackLine, DetailLine } from "../ui/windows/DetailLine";
import { DetailAction, RemoveLine } from "../ui/windows/DetailAction";
import { LineHeading } from "../ui/windows/LineHeading";
import type { OpenWindow } from "../ui/windows/useOpenWindow";
import { NotesLine } from "../ui/windows/NotesLine";
import { RemoveChoice } from "../ui/windows/RemoveChoice";
import { CompareWindow, StayNotesWindow, TimesWindow } from "./PlaceToStayWindows";
import { taxesLabel } from "./PriceFields";
import type { StayPlan, StayWindowName, StayWindowProps } from "./stayPlan";
import { BookingWindow, CancellationWindow, DatesWindow, GuestsWindow, PriceWindow } from "./StayWindows";
import { firstOf } from "@/lib/sure";

export type StayLinesProps = {
  trip: Trip;
  plan: StayPlan;
  placeToStay?: ActivityId;
  placed: boolean;
  detailsOf: (id: ActivityId) => ActivityDetails;
  placesToStay: SavedActivity[];
  window: OpenWindow<StayWindowName>;
  unsaved?: { plan: StayPlan; base: Trip };
  disabled: boolean;
  save: StayWindowProps["save"];
  act: (plan: StayPlan) => void;
  openPlaceToStay: (id?: ActivityId) => void;
  schedule?: (placeToStay: ActivityId, kind: "check-in" | "check-out", time?: string) => void;
  remove?: () => void;
  children?: ReactNode;
};

const longDate = (day: string) => formatDate(day, { weekday: "short", month: "short", day: "numeric" });

export function StayLines(props: StayLinesProps) {
  const { trip, plan, placed, window, unsaved, disabled, save } = props;
  const { stay } = plan;
  const options = stay.options;
  const several = options.length > 1;
  const one = several ? options.find((o) => o.activityId === props.placeToStay) : firstOf(options);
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
      {several && !one && <PlacesToStay {...props} />}
      {one && details && (
        <>
          <AddressLine details={details} window={window} disabled={disabled} />
          <BookingLine {...props} placeToStay={one.activityId} form={form} />
          <PriceLine {...props} placeToStay={one.activityId} form={form} />
          <CancellationLine {...props} placeToStay={one.activityId} details={details} form={form} />
        </>
      )}
      {!several && <TimesLine {...props} form={form} />}
      {several && details && <PolicyLine details={details} window={window} disabled={disabled} />}
      {whole && trip.travelers.length > 1 && <GuestsLine {...props} form={form} />}
      <NotesLine text={notes.join("\n")} {...line("notes")}>
        {window.name === "notes" && (
          <StayNotesWindow {...form} details={details} placeToStay={one?.activityId} whole={whole} />
        )}
      </NotesLine>
      {several && whole && !!stay.primaryActivityId && <TimesLine {...props} form={form} />}
      {details && <WebsiteLine details={details} window={window} disabled={disabled} />}
      <StayActions {...props} one={one?.activityId} details={details} form={form} />
    </div>
  );
}

function StayActions({
  one,
  details,
  form,
  ...props
}: StayLinesProps & {
  one?: ActivityId;
  details?: ReturnType<StayLinesProps["detailsOf"]>;
  form: FormProps;
}) {
  const { window, disabled } = props;
  const several = props.plan.stay.options.length > 1;
  return (
    <>
      <div className="detail-actions">
        {!several && !!details?.values.title.trim() && (
          <DetailAction
            icon={Columns2}
            words="Compare places to stay"
            disabled={disabled}
            expanded={window.name === "places to stay"}
            onClick={() => window.open("places to stay")}
          >
            {window.name === "places to stay" && (
              <CompareWindow {...form} placesToStay={props.placesToStay} />
            )}
          </DetailAction>
        )}
        {several && one && <ChoosePlaceToStay {...props} placeToStay={one} />}
        {props.children}
      </div>
      {several && one && details ? (
        <DropPlaceToStay {...props} placeToStay={one} name={details.values.title} />
      ) : (
        props.remove && <RemoveLine words="Remove from itinerary" disabled={disabled} remove={props.remove} />
      )}
    </>
  );
}

function ComparedLine({ openPlaceToStay, plan: { stay } }: StayLinesProps) {
  return (
    <BackLine
      label="Comparing"
      icon={<Columns2 size={16} />}
      title={stay.options.length + " places to stay"}
      text={(!stay.primaryActivityId ? "Comparing" : "Chosen, with backups") + " · " + dateRange(stay)}
      open={() => openPlaceToStay()}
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

function ChoosePlaceToStay({
  act,
  disabled,
  placeToStay,
  plan,
}: StayLinesProps & { placeToStay: ActivityId }) {
  const chosen = plan.stay.primaryActivityId === placeToStay;
  return (
    <DetailAction
      icon={chosen ? CircleDashed : CircleCheck}
      words={chosen ? "Leave undecided" : "Choose this place to stay"}
      disabled={disabled}
      onClick={() => act({ ...plan, stay: choosePlaceToStay(plan.stay, chosen ? undefined : placeToStay) })}
    />
  );
}

function DropPlaceToStay({
  act,
  disabled,
  placeToStay,
  name,
  plan,
}: StayLinesProps & { placeToStay: ActivityId; name: string }) {
  return (
    <RemoveChoice
      words="Remove from comparison"
      name={name}
      booking={plan.stay.bookings.find((b) => b.activityId === placeToStay)}
      disabled={disabled}
      remove={() =>
        act({
          stay: dropPlaceToStay(plan.stay, placeToStay),
          added: plan.added.filter((each) => each.id !== placeToStay),
        })
      }
    />
  );
}

function PlacesToStay(props: StayLinesProps) {
  const { act, detailsOf, disabled, placesToStay, openPlaceToStay, plan, save, trip, window } = props;
  const { stay } = plan;
  return (
    <>
      <LineHeading
        words="Places to stay"
        add={{
          label: "Add a place to stay to compare",
          expanded: window.name === "places to stay",
          disabled,
          onClick: () => window.open("places to stay"),
        }}
      >
        {window.name === "places to stay" && (
          <CompareWindow
            trip={trip}
            plan={plan}
            save={save}
            close={window.close}
            placesToStay={placesToStay}
          />
        )}
      </LineHeading>
      <ChoiceList
        label="Places to stay"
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
        choose={(id) => act({ ...plan, stay: choosePlaceToStay(stay, id) })}
        open={openPlaceToStay}
      />
    </>
  );
}

type FormProps = Pick<StayWindowProps, "trip" | "plan" | "unsaved" | "save" | "close">;
type PlaceToStayLineProps = StayLinesProps & { placeToStay: ActivityId; form: FormProps };

function BookingLine({ plan: { stay }, placeToStay, form, window, disabled }: PlaceToStayLineProps) {
  const { link } = optionOf(stay, placeToStay);
  const booking = stay.bookings.find((b) => b.activityId === placeToStay);
  const reserved = differentStayDates(stay, placeToStay);
  return (
    <DetailLine
      label="Booking"
      icon={booking ? <BookingMark mismatch={!!reserved} /> : <BadgeCheck size={16} />}
      title={booking && "Booked"}
      text={[booking?.reference, !booking && link && "Link"].filter(Boolean).join(" · ")}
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
      {window.name === "booking" && <BookingWindow {...form} placeToStay={placeToStay} />}
    </DetailLine>
  );
}

function PriceLine({ plan: { stay }, placeToStay, form, window, disabled }: PlaceToStayLineProps) {
  const { quote } = optionOf(stay, placeToStay);
  const price = quote && quoteAmounts(quote, stay);
  return (
    <DetailLine
      label="Price"
      icon={<Wallet size={16} />}
      title={price?.total}
      text={price && price.nightly + " per night" + taxesLabel(quote.fees)}
      warning={quote && !sameDates(quote.dates, stay) ? "Price for " + dateRange(quote.dates) : undefined}
      expanded={window.name === "price"}
      disabled={disabled}
      onOpen={() => window.open("price")}
    >
      {window.name === "price" && <PriceWindow {...form} placeToStay={placeToStay} />}
    </DetailLine>
  );
}

function CancellationLine({
  plan: { stay },
  placeToStay,
  details,
  form,
  window,
  disabled,
}: PlaceToStayLineProps & { details: ActivityDetails }) {
  const { deadline } = optionOf(stay, placeToStay);
  const policy = details.values.cancellationPolicy.trim();
  return (
    <DetailLine
      label="Cancellation"
      icon={<CalendarX2 size={16} />}
      title={deadline ? "Cancel by " + formatDate(deadline) : undefined}
      text={policy || undefined}
      expanded={window.name === "cancellation"}
      disabled={disabled}
      onOpen={() => window.open("cancellation")}
    >
      {window.name === "cancellation" && (
        <CancellationWindow {...form} placeToStay={placeToStay} details={details} />
      )}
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
  const activityId = leadPlaceToStay(plan.stay);
  const details = detailsOf(activityId);
  const hours = policyLabel(details.values);
  return (
    <DetailLine
      label="Arrival and departure"
      icon={<Clock3 size={16} />}
      title={[arrival && "Arrive " + formatTime(arrival), departure && "Leave " + formatTime(departure)]
        .filter(Boolean)
        .join(" · ")}
      text={hours && "Check " + hours}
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
