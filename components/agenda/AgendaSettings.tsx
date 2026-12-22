import { type ReactNode, useEffect, useRef, useState } from "react";
import { CalendarDays, Check, ChevronRight, List, Maximize2, Minimize2 } from "lucide-react";
import { z } from "zod";
import { flightLandings, formatTime, localEndpoint, type Trip, zoneAtInstant } from "@/lib/model";
import type { SettingsPage } from "../planner/Appearance";
import type { Palette } from "../ui/CategoryColors";
import { CardSample, cardSettings, type CardSettings } from "./AgendaCard";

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
  days: "Auto",
  zoom: "Comfortable",
  start: "07:00",
  end: "00:00",
  list: false,
  anytime: true,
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
  const [mode, setReview] = useState<boolean | "everyone">(false);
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

type Controls = ReturnType<typeof useAgendaSettings>;

export function AgendaControls({ settings: s, onReview }: { settings: Controls; onReview: () => void }) {
  useEffect(() => {
    if (!s.review) return;
    function escape(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open], :popover-open")
      )
        s.setReview(false);
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [s.review, s.setReview]);
  const focus = s.everyone ? "Exit overview" : s.review ? "Exit focus mode" : "Focus mode";
  return (
    <div className="agenda-controls">
      <button
        className="outline-new ag-focus"
        aria-label={focus}
        data-hint={focus}
        aria-pressed={s.review}
        onClick={() => {
          s.setPanel(undefined);
          onReview();
        }}
      >
        {s.review ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
      <div className="seg ag-views" role="group" aria-label="Agenda view">
        <button
          aria-label="Grid"
          data-hint="Grid"
          aria-pressed={!s.list}
          onClick={() => s.change({ list: false })}
        >
          <CalendarDays size={14} />
        </button>
        <button
          aria-label="List"
          data-hint="List"
          aria-pressed={s.list}
          onClick={() => s.change({ list: true })}
        >
          <List size={14} />
        </button>
      </div>
    </div>
  );
}

/** The View rows of the settings menu. */
export function ViewSettings({ settings: s }: { settings: Controls }) {
  return (
    <div className="settings-group" role="group" aria-labelledby="view-heading">
      <h3 id="view-heading">View</h3>
      <label className="settings-row">
        <span>Visible days</span>
        <select
          aria-label="Visible days"
          value={s.days}
          onChange={(e) => s.change({ days: e.target.value as AgendaSettings["days"] })}
        >
          {densities.map((n) => (
            <option key={n} value={n}>
              {n === "Auto" ? n : n + (n === "1" ? " day" : " days")}
            </option>
          ))}
        </select>
      </label>
      {!s.list && (
        <label className="settings-row">
          <span>Grid zoom</span>
          <select
            aria-label="Grid zoom"
            value={s.zoom}
            onChange={(e) => s.change({ zoom: e.target.value as AgendaSettings["zoom"] })}
          >
            {zooms.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
      )}
      <button className="settings-row" aria-label="Planning hours" onClick={() => s.setPanel("hours")}>
        <span>Planning hours</span>
        <span className="settings-value">
          {formatTime(s.start)} – {formatTime(s.end)}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
      </button>
      <button className="settings-row" aria-label="Card style" onClick={() => s.setPanel("style")}>
        <span>Card style</span>
        <span className="settings-value">
          {s.cards.style}
          <ChevronRight size={16} aria-hidden="true" />
        </span>
      </button>
    </div>
  );
}

export function viewSettingsPage(s: Controls, colors: Palette): SettingsPage | undefined {
  const back = () => s.setPanel(undefined);
  function finish() {
    back();
    document.getElementById("settings-menu")?.hidePopover();
  }
  if (s.panel === "hours")
    return {
      title: "Planning hours",
      back,
      content: <Hours settings={s} cancel={back} finish={finish} />,
    };
  if (s.panel === "style")
    return {
      title: "Card style",
      back,
      content: (
        <Styles
          initial={s.cards}
          colors={colors}
          close={back}
          apply={(value) => {
            s.saveCards(value);
            finish();
          }}
        />
      ),
    };
}

function Actions({ close, children }: { close: () => void; children: ReactNode }) {
  return (
    <footer>
      <span>{children}</span>
      <button type="button" className="outline-new" onClick={close}>
        Cancel
      </button>
      <button className="primary">Apply</button>
    </footer>
  );
}

function Hours({ settings, cancel, finish }: { settings: Controls; cancel: () => void; finish: () => void }) {
  const [start, setStart] = useState(settings.start);
  const [end, setEnd] = useState(settings.end);
  return (
    <form
      className="ag-options ag-hours"
      aria-label="Planning hours"
      onSubmit={(e) => {
        e.preventDefault();
        settings.change({ start, end });
        finish();
      }}
    >
      <div>
        <label>
          Start{" "}
          <input autoFocus required type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label>
          End {end <= start && "(next day)"}{" "}
          <input required type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </div>
      <Actions close={cancel}>Earlier and later plans stay visible.</Actions>
    </form>
  );
}

const fields = {
  icon: "Activity icon",
  time: "Time range",
  duration: "Duration",
  category: "Category name",
  location: "Location or region",
  interest: "Traveler interest",
};
function Styles({
  initial,
  colors,
  close,
  apply,
}: {
  initial: CardSettings;
  colors: Palette;
  close: () => void;
  apply: (value: CardSettings) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const options = useRef<HTMLDivElement>(null);
  useEffect(() => {
    options.current?.scrollIntoView({ block: "nearest" });
  }, [draft.style]);
  return (
    <form
      className="ag-options ag-styles"
      aria-label="Card style"
      onSubmit={(e) => {
        e.preventDefault();
        apply(draft);
      }}
    >
      <div className="ag-style-content">
        <div className="ag-samples">
          {cardSettings.shape.style.unwrap().options.map((style) => (
            <button
              key={style}
              type="button"
              autoFocus={style === initial.style}
              aria-label={style}
              aria-pressed={draft.style === style}
              onClick={() => setDraft({ ...draft, style })}
            >
              <b>
                {style}
                {draft.style === style && <Check size={14} />}
              </b>
              <CardSample settings={{ ...draft, style }} colors={colors} />
            </button>
          ))}
        </div>
        {draft.style === "Custom" && (
          <div className="ag-fields" ref={options}>
            {(Object.keys(fields) as (keyof typeof fields)[]).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={draft[key]}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.checked })}
                />{" "}
                {fields[key]}
              </label>
            ))}
          </div>
        )}
      </div>
      <Actions close={close}>Applies to all your trips</Actions>
    </form>
  );
}
