import { useMemo } from "react";
import { z } from "zod";
import {
  type TravelerId,
  calendarDays,
  dayAt,
  duringTrip,
  localEndpoint,
  minuteTime,
  timeMinutes,
  type TravelClock,
  travelClock,
  type Trip,
  zoneAtInstant,
  idKinds,
} from "@/lib/model";
import { useScoped } from "../../ui/hooks/useScoped";
import { useMinute } from "../../ui/hooks/useMinute";
import { usePreference } from "../../ui/hooks/usePreference";
import { wayThereOrBack } from "../days/suggestedTransport";
import { cardSettings } from "../cards/AgendaCard";

export const densities = ["Auto", "1", "3", "5", "7"] as const;
export const zooms = ["Compact", "Comfortable", "Detailed", "Fit day"] as const;
export const phoneViews = ["Whole trip", "One day", "Three days"] as const;
export type PhoneView = (typeof phoneViews)[number];
const phoneLayouts = {
  "Whole trip": { list: true, days: "1" },
  "One day": { list: false, days: "1" },
  "Three days": { list: false, days: "3" },
} as const satisfies Record<PhoneView, Partial<AgendaSettings>>;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const settings = z.object({
  days: z.enum(densities),
  zoom: z.enum(zooms),
  start: time,
  end: time,
  list: z.boolean(),
  anytime: z.boolean(),
  follows: idKinds.traveler.optional().catch(undefined),
  phoneView: z.enum(phoneViews).optional(),
  closedStays: z.boolean().optional(),
  openEarlier: z.boolean().optional(),
  closedWays: z.array(wayThereOrBack).optional(),
});
type SavedSettings = z.infer<typeof settings>;
export type AgendaSettings = SavedSettings & {
  phone?: boolean;
};
export const initialSettings: SavedSettings = {
  days: "Auto",
  zoom: "Comfortable",
  start: "07:00",
  end: "00:00",
  list: false,
  anytime: true,
};

const defaultCards = cardSettings.parse({});
type Watch = {
  person?: TravelerId;
  owner?: string | null;
  ownClock?: TravelClock;
  phone?: boolean;
};

export function useAgendaSettings(
  trip: Trip,
  account: string,
  { person, owner, ownClock, phone = false }: Watch,
) {
  const key = account + "." + trip.id;
  const agenda = usePreference("itinit.agenda." + key, settings, initialSettings);
  const cards = usePreference("itinit.cards." + account, cardSettings, defaultCards);
  const [chosenMode, setReview] = useScoped<boolean | "everyone">(key, false);
  const mode = phone && chosenMode === true ? false : chosenMode;
  const phoneView = agenda.value.phoneView ?? "Whole trip";
  const everyone = mode === "everyone";
  const on = (id?: string | null) => trip.travelers.find((t) => t.id === id)?.id;
  const follows = on(agenda.value.follows) ?? on(owner) ?? trip.travelers[0]?.id;
  const watch = everyone ? follows : person;
  const [panel, setPanel] = useScoped<"style" | undefined>(key, undefined);
  const minute = useMinute();
  const clock = useMemo(() => ownClock ?? travelClock(trip, watch), [trip, watch, ownClock]);
  const dates = useMemo(() => calendarDays(clock, trip), [clock, trip]);
  const now = useMemo(() => {
    const instant = new Date(minute * 60_000).toISOString();
    const { date, time } = localEndpoint({ zone: zoneAtInstant(clock, instant), instant });
    const { day, shift } = dayAt(dates, date, instant);
    const until = dates.find((shown) => shown.day === day)?.until ?? Infinity;
    if (!duringTrip(trip, day)) return;
    return { day, time: minuteTime(Math.min(timeMinutes(time) + shift, until)) };
  }, [minute, trip, clock, dates]);
  return {
    ...agenda.value,
    ...(phone ? phoneLayouts[phoneView] : {}),
    phone,
    phoneView,
    follows,
    travelers: trip.travelers,
    cards: cards.value,
    saveCards: cards.save,
    now,
    dates,
    review: !!mode,
    everyone,
    setReview,
    panel,
    setPanel,
    failedSettings: [agenda.error && "agenda layout", cards.error && "card style"]
      .filter(Boolean)
      .join(" and "),
    retry: () => {
      if (agenda.error) agenda.save(agenda.value);
      if (cards.error) cards.save(cards.value);
    },
    change: (patch: Partial<SavedSettings>) => agenda.save({ ...agenda.value, ...patch }),
  };
}

export type Controls = ReturnType<typeof useAgendaSettings>;
