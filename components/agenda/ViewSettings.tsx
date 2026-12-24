import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, CircleQuestionMark, Settings, X } from "lucide-react";
import { formatTime, timeMinutes } from "@/lib/model";
import { useItineraryNames } from "../travelers/ItineraryNames";
import type { Palette } from "../ui/CategoryColors";
import { timeString } from "../ui/items";
import { CardSample, cardSettings, type CardSettings } from "./AgendaCard";
import { type AgendaSettings, type Controls, densities, zooms } from "./AgendaSettings";

type Page = { title: string; content: ReactNode; back: () => void };

type Props = { settings: Controls; colors: Palette };

/** The button for the agenda's settings, and their window. */
export function ViewSettings(props: Props) {
  return (
    <>
      <button
        type="button"
        className="tool view-settings-toggle"
        aria-label="View settings"
        data-hint="View settings"
        popoverTarget="view-settings"
      >
        <Settings size={16} />
      </button>
      <ViewSettingsWindow {...props} />
    </>
  );
}

/** The agenda's settings. A page replaces the list until the traveler applies it or goes back. */
export function ViewSettingsWindow({ settings, colors }: Props) {
  const page = openPage(settings, colors);
  const menu = useRef<HTMLElement>(null);
  const opened = useRef<string>(undefined);
  const title = page?.title;
  useLayoutEffect(() => {
    // Going back removes the focused control, so return to the row that opened the page.
    if (!title && opened.current && menu.current?.matches(":popover-open"))
      menu.current.querySelector<HTMLElement>(`[aria-label="${opened.current}"]`)?.focus();
    opened.current = title;
  }, [title]);
  return (
    <>
      <section
        ref={menu}
        onToggle={(event) => {
          if (event.newState === "closed") settings.setPanel(undefined);
        }}
        popover="auto"
        id="view-settings"
        role="dialog"
        aria-labelledby="view-settings-heading"
      >
        <header>
          {page && (
            <button type="button" aria-label="Back to view settings" onClick={page.back}>
              <ChevronLeft size={16} />
            </button>
          )}
          <h2 id="view-settings-heading">{title ?? "View settings"}</h2>
          <button
            aria-label="Close view settings"
            data-hint="Close"
            popoverTarget="view-settings"
            popoverTargetAction="hide"
          >
            <X size={18} />
          </button>
        </header>
        {page ? page.content : <Rows settings={settings} />}
      </section>
    </>
  );
}

/** A question mark after a setting's name, with what it does as its hint. */
function Help({ children }: { children: string }) {
  return <CircleQuestionMark size={14} className="help-mark" role="img" tabIndex={0} aria-label={children} />;
}

/** Every half hour of a day that begins at `from`, and the chosen time if it lies in between. */
function times(from: number, chosen: string) {
  const after = (minutes: number) => (minutes - from + 1440) % 1440;
  const all = new Set([timeMinutes(chosen), ...Array.from({ length: 48 }, (_, i) => i * 30)]);
  return [...all]
    .sort((a, b) => after(a) - after(b))
    .map(timeString)
    .map((time) => (
      <option key={time} value={time}>
        {formatTime(time)}
      </option>
    ));
}

function Rows({ settings: s }: { settings: Controls }) {
  const names = useItineraryNames();
  return (
    <div className="settings-group">
      {/* A phone chooses its days in the View menu. */}
      {!s.phone && (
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
      )}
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
      <div className="settings-row" role="group" aria-label="Planning hours">
        <span>
          Planning hours
          <Help>Earlier and later plans stay visible.</Help>
        </span>
        <span className="settings-times">
          <select aria-label="Start" value={s.start} onChange={(e) => s.change({ start: e.target.value })}>
            {times(0, s.start)}
          </select>
          –
          <select aria-label="End" value={s.end} onChange={(e) => s.change({ end: e.target.value })}>
            {times(timeMinutes(s.start) + 30, s.end)}
          </select>
        </span>
      </div>
      <label className="settings-row">
        <span>
          Itinerary time
          <Help>The Everyone view shows the time where this traveler is.</Help>
        </span>
        <select
          aria-label="Itinerary time"
          value={s.follows ?? ""}
          disabled={!s.travelers.length}
          onChange={(e) => s.change({ follows: e.target.value })}
        >
          {s.travelers.map((t) => (
            <option key={t.id} value={t.id}>
              {names.get(t.id) ?? t.name}
            </option>
          ))}
        </select>
      </label>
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

function openPage(s: Controls, colors: Palette): Page | undefined {
  const back = () => s.setPanel(undefined);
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
            back();
            document.getElementById("view-settings")?.hidePopover();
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

const fields = {
  icon: "Activity icon",
  time: "Time range",
  duration: "Duration",
  category: "Category name",
  location: "Region",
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
