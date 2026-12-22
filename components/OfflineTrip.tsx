import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  agendaItems,
  addDays,
  endpointLabel,
  formatDate,
  formatTime,
  itineraryNames,
  localEndpoint,
  timeMinutes,
  travelerNames,
  type Item,
  type Trip,
} from "@/lib/model";
import { dateRange } from "@/lib/accommodation";
import type { OfflineCopy } from "@/lib/offline";
import Agenda from "./Agenda";
import { useAgendaSettings } from "./AgendaSettings";
import { designColors } from "./CategoryColors";
import type { Design } from "./Appearance";
import { Dialog } from "./Forms";
import { ItineraryNames } from "./ItineraryNames";
import { timeGutter } from "./workspaceLayout";
import { WebsiteLink } from "./WebsiteLink";
import "./welcome.css";

function when(item: Item) {
  if (item.kind === "stay") return dateRange({ checkIn: item.date!, checkOut: item.endDate! });
  if (item.departure && item.arrival) return endpointLabel(item.departure) + " – " + endpointLabel(item.arrival);
  if (!item.date) return "";
  if (!item.time || !item.endTime) return formatDate(item.date) + " · Anytime";
  const day = addDays(item.date, Math.floor(timeMinutes(item.time) / 1440));
  return formatDate(day) + " · " + formatTime(item.time) + " – " + formatTime(item.endTime);
}

function Details({ trip, item, labels, close }: {
  trip: Trip; item: Item; labels: Map<string, string>; close: () => void;
}) {
  const record = trip.visits.find((v) => v.id === item.id) ?? trip.stays.find((s) => s.id === item.id);
  const leg = trip.journeys.flatMap((j) => j.legs).find((l) => l.id === item.id);
  const activity = trip.activities.find((a) => a.id === item.activityId);
  const name = (id: string) => trip.activities.find((a) => a.id === id)?.name;
  const bookings = (record?.bookings ?? []).map((b) =>
    [record!.bookings.length > 1 && name(b.activityId), b.reference || "Booked"].filter(Boolean).join(" · "));
  const rows: [string, ReactNode][] = [
    ["When", when(item)],
    ["Route", item.route && item.route.from + " → " + item.route.to],
    ["Address", item.location],
    ["Booking", bookings.join("\n")],
    ["Service", [leg?.service, leg?.seat && "Seat " + leg.seat].filter(Boolean).join(" · ")],
    ["Hotel hours", activity?.kind === "hotel" && [
      activity.policyIn && "Check-in from " + formatTime(activity.policyIn),
      activity.policyOut && "Checkout by " + formatTime(activity.policyOut),
    ].filter(Boolean).join(" · ")],
    ["Travelers", !!item.attendeeIds?.length && trip.travelers.length > 1 &&
      travelerNames(trip, item.attendeeIds, undefined, labels)],
    ["Options", item.options?.map((o) => o.title).join("\n")],
    ["Notes", item.notes],
    ["About", activity?.notes],
    ["Website", item.url && <WebsiteLink url={item.url} />],
  ];
  return (
    <Dialog title={item.title} onClose={close}>
      <div className="form">
        <dl className="offline-details">
          {rows.map(([label, value]) => value && (
            <div key={label} style={{ display: "contents" }}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Dialog>
  );
}

/** The last trip opened on this device. There is nothing here that could change it. */
export function OfflineTrip({ copy, design }: { copy: OfflineCopy; design: Design }) {
  const { trip, access, labels: names } = copy.entry;
  const labels = useMemo(() => itineraryNames(trip, names), [trip, names]);
  const [person, choose] = useState(access.selfId ?? trip.travelers[0]?.id);
  const [selected, select] = useState<string>();
  const settings = useAgendaSettings(trip, copy.account.id, person);
  const items = useMemo(() => agendaItems(trip, person), [trip, person]);
  const item = items.find((i) => i.id === selected);
  const saved = localEndpoint({
    instant: copy.savedAt,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
  return (
    <ItineraryNames.Provider value={labels}>
      <main className="planner offline-trip" style={{ "--time-gutter": timeGutter + "px" } as CSSProperties}>
        <header>
          <h1>{trip.title}</h1>
          <p>
            {dateRange({ checkIn: trip.startDate, checkOut: trip.endDate })} · {trip.destination}
          </p>
          {trip.travelers.length > 1 && (
            <label className="day-select">
              <select aria-label="Viewing itinerary" value={person} onChange={(e) => choose(e.target.value)}>
                {trip.travelers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {labels.get(t.id) ?? t.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        <div className="notice" role="status">
          <strong>Offline</strong> Read-only copy from {formatDate(saved.date)}, {formatTime(saved.time)}.
          Reconnect to make changes.
        </div>
        <div className="calendar-wrap">
          <Agenda
            workspaceAgenda
            trip={trip}
            settings={settings}
            now={settings.now}
            focusDay={settings.now?.day ?? trip.startDate}
            colors={designColors[design]}
            cards={settings.cards}
            travelerId={person}
            selfId={access.selfId ?? undefined}
            onEdit={select}
          />
        </div>
      </main>
      {item && <Details trip={trip} item={item} labels={labels} close={() => select(undefined)} />}
    </ItineraryNames.Provider>
  );
}
