import { type ReactNode, useMemo, useState } from "react";
import {
  agendaItems,
  formatDate,
  formatTime,
  type AgendaItem,
  itineraryNames,
  localEndpoint,
  travelerNames,
  type Trip,
  timedPlans,
} from "@/lib/model";
import { dateRange } from "@/lib/accommodation";
import { commitmentName, visitTime } from "@/lib/editQuestions";
import type { OfflineCopy } from "@/lib/offline";
import Agenda from "../agenda/Agenda";
import { useAgendaSettings } from "../agenda/controls/AgendaSettings";
import { designColors } from "../ui/marks/CategoryColors";
import type { Design } from "@/lib/accountSettings";
import { Dialog } from "../ui/windows/Dialog";
import { ItineraryNames } from "../travelers/ItineraryNames";
import { usePhone } from "../ui/hooks/useMedia";
import { WebsiteLink } from "../ui/marks/WebsiteLink";
import { ReadOnlyTrip } from "./ReadOnlyTrip";

function when(item: AgendaItem) {
  if (item.kind === "stay") return dateRange({ checkIn: item.date, checkOut: item.endDate });
  return item.kind === "idea" ? formatDate(item.date) + " · Anytime" : visitTime(item);
}

function Details({
  trip,
  item,
  labels,
  close,
}: {
  trip: Trip;
  item: AgendaItem;
  labels: Map<string, string>;
  close: () => void;
}) {
  const record = timedPlans(trip).find((v) => v.id === item.id) ?? trip.stays.find((s) => s.id === item.id);
  const leg = trip.journeys.flatMap((j) => j.legs).find((l) => l.id === item.id);
  const activity = trip.activities.find((a) => a.id === item.activityId);
  const visit = item.kind === "visit" ? item : undefined;
  const travelers = item.kind === "visit" || item.kind === "stay" ? item.attendeeIds : undefined;
  const name = (id?: string) => trip.activities.find((a) => a.id === id)?.name;
  const reserved = record?.bookings ?? [];
  const bookings = reserved.map((b) =>
    [reserved.length > 1 && name(b.activityId), b.reference || "Booked"].filter(Boolean).join(" · "),
  );
  const rows: [string, ReactNode][] = [
    ["When", when(item)],
    ["Route", visit?.route && commitmentName(visit)],
    ["Address", item.location],
    ["Booking", bookings.join("\n")],
    ["Service", [leg?.service, leg?.seat && "Seat " + leg.seat].filter(Boolean).join(" · ")],
    [
      "Hotel hours",
      activity?.kind === "hotel" &&
        [
          activity.policyIn && "Check-in from " + formatTime(activity.policyIn),
          activity.policyOut && "Checkout by " + formatTime(activity.policyOut),
        ]
          .filter(Boolean)
          .join(" · "),
    ],
    [
      "Travelers",
      !!travelers?.length && trip.travelers.length > 1 && travelerNames(trip, travelers, undefined, labels),
    ],
    ["Options", visit?.options?.map((o) => o.title).join("\n")],
    ["Notes", item.notes],
    ["About", item.activityNotes],
    ["Website", item.url && <WebsiteLink url={item.url} />],
  ];
  return (
    <Dialog title={item.title} onClose={close}>
      <div className="form">
        <dl className="offline-details">
          {rows.map(
            ([label, value]) =>
              value && (
                <div key={label} style={{ display: "contents" }}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ),
          )}
        </dl>
      </div>
    </Dialog>
  );
}

export function OfflineTrip({ copy, design }: { copy: OfflineCopy; design: Design }) {
  const { trip, access, labels: names } = copy.entry;
  const labels = useMemo(() => itineraryNames(trip, names), [trip, names]);
  const [person, choose] = useState(access.selfId ?? trip.travelers[0]?.id);
  const [selected, select] = useState<string>();
  const settings = useAgendaSettings(trip, copy.account.id, { person, phone: usePhone() });
  const items = useMemo(() => agendaItems(trip, person), [trip, person]);
  const item = items.find((i) => i.id === selected);
  const saved = localEndpoint({
    instant: copy.savedAt,
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  });
  return (
    <ItineraryNames.Provider value={labels}>
      <ReadOnlyTrip
        trip={trip}
        aside={
          trip.travelers.length > 1 && (
            <label className="day-select">
              <select aria-label="Viewing itinerary" value={person} onChange={(e) => choose(e.target.value)}>
                {trip.travelers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {labels.get(t.id) ?? t.name}
                  </option>
                ))}
              </select>
            </label>
          )
        }
        notice={
          <>
            <strong>Offline</strong> Read-only copy from {formatDate(saved.date)}, {formatTime(saved.time)}.
          </>
        }
      >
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
      </ReadOnlyTrip>
      {item && <Details trip={trip} item={item} labels={labels} close={() => select(undefined)} />}
    </ItineraryNames.Provider>
  );
}
