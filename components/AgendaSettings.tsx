import { useEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, CheckCircle2, Clock3, Columns3, List, Maximize2, Minimize2, SlidersHorizontal } from "lucide-react";
import { createPortal } from "react-dom";
import { z } from "zod";
import { flightLandings, formatTime, localEndpoint, zoneAtInstant, type Trip } from "@/lib/model";
import { CardSample, cardSettings, type CardSettings } from "./AgendaCard";
import type { Palette } from "./CategoryColors";

const densities = ["Auto", "1", "3", "5", "7"] as const;
const zooms = ["Compact", "Comfortable", "Detailed", "Fit day"] as const;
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
  days: "Auto", zoom: "Comfortable", start: "07:00", end: "00:00", list: false, anytime: true,
};

function usePreference<T>(key: string, schema: z.ZodType<T>, initial: T) {
  const [stored, setStored] = useState<{ key: string; value: T }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    setError(false);
    try {
      const result = schema.safeParse(JSON.parse(localStorage.getItem(key) || "null"));
      setStored({ key, value: result.success ? result.data : initial });
    } catch {
      setStored({ key, value: initial });
    }
  }, [key, schema, initial]);
  function save(value: T) {
    setStored({ key, value });
    try {
      localStorage.setItem(key, JSON.stringify(value));
      setError(false);
    } catch {
      setError(true);
    }
  }
  return { value: stored?.key === key ? stored.value : initial, save, error };
}

const defaultCards = cardSettings.parse({});
export function useAgendaSettings(trip: Trip, traveler: string, person?: string) {
  const key = traveler + "." + trip.id;
  const agenda = usePreference("itinit.agenda." + key, settings, initialSettings);
  const cards = usePreference("itinit.cards." + traveler, cardSettings, defaultCards);
  const [review, setReview] = useState(false);
  const [panel, setPanel] = useState<"hours" | "style">();
  const [now, setNow] = useState<{ day: string; time: string }>();
  useEffect(() => {
    setReview(false);
    setPanel(undefined);
  }, [key]);
  useEffect(() => {
    const landings = flightLandings(trip, undefined, person);
    function update() {
      const instant = new Date().toISOString();
      const zone = zoneAtInstant(trip.timeZone, landings, instant);
      const { date, time } = localEndpoint({ zone, instant });
      setNow(previous => {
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
    ...agenda.value, cards: cards.value, saveCards: cards.save, now, review, setReview, panel, setPanel,
    failedSettings: [agenda.error && "agenda layout", cards.error && "card style"].filter(Boolean).join(" and "),
    retry: () => {
      if (agenda.error) agenda.save(agenda.value);
      if (cards.error) cards.save(cards.value);
    },
    change: (patch: Partial<AgendaSettings>) => agenda.save({ ...agenda.value, ...patch }),
  };
}

type Controls = ReturnType<typeof useAgendaSettings>;

export function AgendaControls({ settings: s, onReview, colors, styleRow }: {
  styleRow: HTMLElement | null;
  settings: Controls;
  onReview: () => void;
  colors: Palette;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  function close() {
    s.setPanel(undefined);
    trigger.current?.focus();
  }
  useEffect(() => {
    if (!s.panel) return;
    function dismiss(e: Event) {
      if (!root.current?.contains(e.target as Node) && !styleRow?.contains(e.target as Node))
        s.setPanel(undefined);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [s.panel, s.setPanel, styleRow]);
  function toggle(panel: NonNullable<Controls["panel"]>, button: HTMLButtonElement) {
    trigger.current = button;
    s.setPanel(s.panel === panel ? undefined : panel);
  }
  return <div className="agenda-controls" ref={root} onKeyDown={e => {
    if (s.panel && e.key === "Escape") {
      e.preventDefault();
      close();
    }
  }}>
    {!s.review && <>
      <label className="day-select ag-density" title="Visible days">
        <Columns3 size={14} />
        <select aria-label="Visible days" value={s.days}
          onChange={e => s.change({ days: e.target.value as AgendaSettings["days"] })}>
          {densities.map(n => <option key={n} value={n}>{n === "Auto" ? n : n + (n === "1" ? " day" : " days")}</option>)}
        </select>
      </label>
      {!s.list && <label className="day-select ag-zoom" title="Vertical zoom">
        <select aria-label="Vertical zoom" value={s.zoom}
          onChange={e => s.change({ zoom: e.target.value as AgendaSettings["zoom"] })}>
          {zooms.map(z => <option key={z}>{z}</option>)}
        </select>
      </label>}
      <button className="outline-new ag-hint" aria-label="Planning hours"
        data-hint={`Planning hours · ${formatTime(s.start)} to ${formatTime(s.end)}`}
        aria-expanded={s.panel === "hours"} onClick={e => toggle("hours", e.currentTarget)}>
        <Clock3 size={15} />
      </button>
      {s.panel === "hours" && <Hours settings={s} close={close} />}
    </>}
    <button className="outline-new ag-focus ag-hint" data-hint={s.review ? undefined : "Focus mode"}
      aria-label={s.review ? "Exit focus mode" : "Focus mode"} aria-pressed={s.review}
      onClick={() => { s.setPanel(undefined); onReview(); }}>
      {s.review ? <><Minimize2 size={15} /> Exit focus</> : <Maximize2 size={15} />}
    </button>
    {!s.review && <>
      <button className="outline-new" aria-label="Card style" title="Card style"
        aria-expanded={s.panel === "style"} onClick={e => toggle("style", e.currentTarget)}>
        <SlidersHorizontal size={15} /> <span className="ag-style-label">Card style</span>
      </button>
      {s.panel === "style" && styleRow && createPortal(
        <Styles initial={s.cards} colors={colors} close={close} apply={value => { s.saveCards(value); close(); }} />,
        styleRow,
      )}
    </>}
    <div className="seg ag-views" role="group" aria-label="Agenda view">
      <button aria-pressed={!s.list} onClick={() => { s.setPanel(undefined); s.change({ list: false }); }}>
        <CalendarDays size={14} /> Grid
      </button>
      <button aria-pressed={s.list} onClick={() => { s.setPanel(undefined); s.change({ list: true }); }}>
        <List size={14} /> List
      </button>
    </div>
  </div>;
}

function Actions({ close, children }: { close: () => void; children: ReactNode }) {
  return <footer>
    <span>{children}</span>
    <button type="button" className="outline-new" onClick={close}>Cancel</button>
    <button className="primary">Apply</button>
  </footer>;
}

function Hours({ settings, close }: { settings: Controls; close: () => void }) {
  const [start, setStart] = useState(settings.start);
  const [end, setEnd] = useState(settings.end);
  return <form className="ag-options ag-hours" aria-label="Planning hours" onSubmit={e => {
    e.preventDefault();
    settings.change({ start, end });
    close();
  }}>
    <strong>Planning hours</strong>
    <div>
      <label>Start <input autoFocus required type="time" value={start} onChange={e => setStart(e.target.value)} /></label>
      <label>End {end <= start && "(next day)"} <input required type="time" value={end} onChange={e => setEnd(e.target.value)} /></label>
    </div>
    <Actions close={close}>Earlier and later plans stay visible.</Actions>
  </form>;
}

const fields = {
  icon: "Activity icon", time: "Time range", duration: "Duration", category: "Category name",
  location: "Location or region", booked: "Booked label", interest: "Traveler interest",
};
function Styles({ initial, colors, close, apply }: {
  initial: CardSettings; colors: Palette; close: () => void; apply: (value: CardSettings) => void;
}) {
  const [draft, setDraft] = useState(initial);
  return <form className="ag-options ag-styles" aria-label="Card style" onSubmit={e => {
    e.preventDefault();
    apply(draft);
  }}>
    <div className="ag-samples">
      {cardSettings.shape.style.unwrap().options.map(style => <button key={style}
        type="button" autoFocus={style === initial.style} aria-label={style} aria-pressed={draft.style === style}
        onClick={() => setDraft({ ...draft, style })}>
        <b>{style}{draft.style === style && <CheckCircle2 size={14} />}</b>
        <CardSample settings={{ ...draft, style }} colors={colors} />
      </button>)}
    </div>
    {draft.style === "Custom" && <div className="ag-fields">
      {(Object.keys(fields) as (keyof typeof fields)[]).map(key =>
        <label key={key}><input type="checkbox" checked={draft[key]}
          onChange={e => setDraft({ ...draft, [key]: e.target.checked })} /> {fields[key]}</label>)}
    </div>}
    <Actions close={close}>For all your trips on this device. The booking mark always stays visible.</Actions>
  </form>;
}
