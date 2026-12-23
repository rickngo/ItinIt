import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { flightLandings, localEndpoint, type Trip, zoneAtInstant } from "@/lib/model";
import { useScoped } from "../ui/useScoped";
import { useStored } from "../ui/useStored";
import { cardSettings } from "./AgendaCard";

export const densities = ["Auto", "1", "3", "5", "7"] as const;
export const zooms = ["Compact", "Comfortable", "Detailed", "Fit day"] as const;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const settings = z.object({
  days: z.enum(densities),
  zoom: z.enum(zooms),
  start: time,
  end: time,
  list: z.boolean(),
  anytime: z.boolean(),
});
export type AgendaSettings = z.infer<typeof settings>;
export const initialSettings: AgendaSettings = {
  days: "Auto",
  zoom: "Comfortable",
  start: "07:00",
  end: "00:00",
  list: false,
  anytime: true,
};

function usePreference<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const stored = useStored(key);
  const value = useMemo(() => {
    try {
      return schema.parse(JSON.parse(stored.value ?? "null"));
    } catch {
      return initial;
    }
  }, [stored.value, schema, initial]);
  return { value, save: (next: T) => stored.save(JSON.stringify(next)), error: stored.failed };
}

const defaultCards = cardSettings.parse({});
export function useAgendaSettings(trip: Trip, traveler: string, person?: string) {
  const key = traveler + "." + trip.id;
  const agenda = usePreference("itinit.agenda." + key, settings, initialSettings);
  const cards = usePreference("itinit.cards." + traveler, cardSettings, defaultCards);
  const [mode, setReview] = useScoped<boolean | "everyone">(key, false);
  const [panel, setPanel] = useScoped<"hours" | "style" | undefined>(key, undefined);
  const [now, setNow] = useState<{ day: string; time: string }>();
  useEffect(() => {
    const landings = flightLandings(trip, undefined, person);
    function update() {
      const instant = new Date().toISOString();
      const zone = zoneAtInstant(trip.timeZone, landings, instant);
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
  }, [trip, person]);
  return {
    ...agenda.value,
    cards: cards.value,
    saveCards: cards.save,
    now,
    review: !!mode,
    everyone: mode === "everyone",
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
    change: (patch: Partial<AgendaSettings>) => agenda.save({ ...agenda.value, ...patch }),
  };
}

export type Controls = ReturnType<typeof useAgendaSettings>;
