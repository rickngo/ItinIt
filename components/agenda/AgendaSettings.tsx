import { useEffect, useState } from "react";
import { z } from "zod";
import { localEndpoint, type TravelClock, travelClock, type Trip, zoneAtInstant } from "@/lib/model";
import { useScoped } from "../ui/useScoped";
import { usePreference } from "../ui/usePreference";
import { cardSettings } from "./AgendaCard";

export const densities = ["Auto", "1", "3", "5", "7"] as const;
export const zooms = ["Compact", "Comfortable", "Detailed", "Fit day"] as const;
/** What the itinerary looks like on a phone: the whole trip as one list, or a grid of one or three days. */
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
  follows: z.string().optional(),
  phoneView: z.enum(phoneViews).optional(),
});
type SavedSettings = z.infer<typeof settings>;
export type AgendaSettings = SavedSettings & {
  /** The page is as narrow as a phone. Then `days` and `list` follow the phone's own view. */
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
  /** Whose itinerary is open. */
  person?: string;
  /** Whose clock everyone's calendar shows until somebody chooses. */
  owner?: string | null;
  ownClock?: TravelClock;
  phone?: boolean;
};

export function useAgendaSettings(
  trip: Trip,
  traveler: string,
  { person, owner, ownClock, phone = false }: Watch,
) {
  const key = traveler + "." + trip.id;
  const agenda = usePreference("itinit.agenda." + key, settings, initialSettings);
  const cards = usePreference("itinit.cards." + traveler, cardSettings, defaultCards);
  const [chosenMode, setReview] = useScoped<boolean | "everyone">(key, false);
  // A phone has no focus mode, so a window that became this narrow leaves it.
  const mode = phone && chosenMode === true ? false : chosenMode;
  const phoneView = agenda.value.phoneView ?? "Whole trip";
  const everyone = mode === "everyone";
  const on = (id?: string | null) => trip.travelers.find((t) => t.id === id)?.id;
  const follows = on(agenda.value.follows) ?? on(owner) ?? trip.travelers[0]?.id;
  const watch = everyone ? follows : person;
  const [panel, setPanel] = useScoped<"style" | undefined>(key, undefined);
  const [now, setNow] = useState<{ day: string; time: string }>();
  useEffect(() => {
    const clock = ownClock ?? travelClock(trip, watch);
    function update() {
      const instant = new Date().toISOString();
      const zone = zoneAtInstant(clock, instant);
      const { date, time } = localEndpoint({ zone, instant });
      setNow((previous) => {
        if (date < trip.startDate || date > trip.endDate) return undefined;
        return previous?.day === date && previous.time === time ? previous : { day: date, time };
      });
    }
    update();
    const timer = window.setInterval(update, 15000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [trip, watch, ownClock]);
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
