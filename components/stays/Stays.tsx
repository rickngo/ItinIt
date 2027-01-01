import { type ReactNode, useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { z } from "zod";
import {
  type StayId,
  type TravelerId,
  daysBetween,
  formatDate,
  instantOf,
  localEndpoint,
  type Trip,
} from "@/lib/model";
import { coverage, type Dates, everyonesNights } from "@/lib/stays";
import { ListHeading } from "../ui/lists/ListHeading";
import { usePhone } from "../ui/hooks/useMedia";
import { useMinute } from "../ui/hooks/useMinute";
import { usePreference } from "../ui/hooks/usePreference";
import { LayoutToggle, nightsOrPlaces } from "../ui/lists/LayoutToggle";
import { EveryonesNights } from "./EveryonesNights";
import type { Night } from "./NightCell";
import { NightStrip, type NightsProps } from "./NightStrip";
import { StayRows } from "./StayRows";
import { StaysTable } from "./StaysTable";
import { sure } from "@/lib/sure";

const layouts = z.enum(["nights", "places"]);

export function Stays({
  trip,
  person,
  everyone,
  profiles,
  workingDay,
  disabled,
  selected,
  onEdit,
  onDates,
  onAdd,
  comparisonRef,
  onDeparture,
}: {
  trip: Trip;
  person: TravelerId;
  everyone: boolean;
  profiles: ReactNode;
  workingDay: string;
  disabled: boolean;
  selected?: string;
  onEdit: (id: StayId) => void;
  onDates: (id: StayId, dates: Dates) => void;
  onAdd: NightsProps["onAdd"];
  onDeparture: () => void;
  comparisonRef: (node: HTMLDivElement | null) => void;
}) {
  const nights: Night[] = useMemo(
    () => (everyone ? everyonesNights(trip) : coverage(trip, person)),
    [trip, person, everyone],
  );
  const chosen = usePreference("itinit.stays-layout", layouts, "places");
  const phone = usePhone();
  const minute = useMinute();
  const [lastGap, setLastGap] = useState("");
  const gaps = nights.filter((n) => n.status === "No stay yet");
  const guestsFor = (night: Night) => night.without?.find((group) => group.status === night.status)?.ids;
  const next = gaps.find((n) => n.day > lastGap) ?? gaps[0];
  const counts = new Map<string, number>();
  for (const { status } of nights) {
    const label = status.startsWith("Comparing") ? "comparing" : status.toLowerCase();
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const today = localEndpoint({ instant: instantOf(minute * 60_000), zone: trip.timeZone }).date;
  const visible = new Set(nights.flatMap((n) => n.stays));
  const deadlines = [...visible].flatMap((s) =>
    s.options.flatMap((o) => {
      if (!o.deadline || daysBetween(today, o.deadline) > 7 || o.deadline < today) return [];
      const placeToStay = sure(trip.activities.find((a) => a.id === o.activityId));
      return (
        <button className="activity-link" key={s.id + o.activityId} onClick={() => onEdit(s.id)}>
          {placeToStay.name} · Cancel by {formatDate(o.deadline)}
          {o.deadline === today && " (today)"}
        </button>
      );
    }),
  );
  const shown = { trip, nights, selected, disabled, onAdd, onEdit, onDates, onDeparture };
  return (
    <section className="logistics stays">
      <ListHeading title="Stays" action="Add stay" disabled={disabled} create={() => onAdd(workingDay)}>
        {everyone && <LayoutToggle choices={nightsOrPlaces} view={chosen.value} change={chosen.save} />}
        {profiles}
      </ListHeading>
      <div className="night-summary">
        {nights.length ? (
          <>
            <h3>
              {nights.length} {nights.length === 1 ? "night" : "nights"}
            </h3>
            <span>
              {["booked", "planned", "comparing", "in transit", "no stay needed", "no stay yet"]
                .filter((label) => counts.has(label))
                .map((label) => counts.get(label) + " " + label)
                .join(" · ")}
            </span>
          </>
        ) : (
          "No nights on this trip"
        )}
        {next && (
          <button
            className="outline-new gap-link"
            disabled={disabled}
            onClick={() => {
              setLastGap(next.day);
              onAdd(next.day, undefined, guestsFor(next));
            }}
          >
            <Plus size={16} /> {formatDate(next.day)}
            {gaps.length > 1 && (
              <span>
                {gaps.indexOf(next) + 1} of {gaps.length}
              </span>
            )}
            <ChevronRight size={14} />
          </button>
        )}
      </div>
      {!!deadlines.length && <div className="deadlines">Upcoming cancellation deadlines {deadlines}</div>}
      {phone ? (
        <StayRows {...shown} byNight={everyone && chosen.value === "nights"} />
      ) : !everyone ? (
        <NightStrip {...shown} person={person} />
      ) : chosen.value === "nights" ? (
        <EveryonesNights {...shown} />
      ) : (
        <StaysTable {...shown} />
      )}
      <div ref={comparisonRef} />
    </section>
  );
}
