import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, CircleQuestionMark, Settings, X } from "lucide-react";
import { formatTime } from "@/lib/model";
import { useItineraryNames } from "../travelers/ItineraryNames";
import type { Palette } from "../ui/CategoryColors";
import { CardSample, cardSettings, type CardSettings } from "./AgendaCard";
import { type AgendaSettings, type Controls, densities, zooms } from "./AgendaSettings";

type Page = { title: string; content: ReactNode; back: () => void };

/** The agenda's settings. A page replaces the list until the traveler applies it or goes back. */
export function ViewSettings({ settings, colors }: { settings: Controls; colors: Palette }) {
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
      <button
        type="button"
        className="tool view-settings-toggle"
        aria-label="View settings"
        data-hint="View settings"
        popoverTarget="view-settings"
      >
        <Settings size={16} />
      </button>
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

const timeHelp = "The Everyone view shows the time where this traveler is.";

function Rows({ settings: s }: { settings: Controls }) {
  const names = useItineraryNames();
  return (
    <div className="settings-group">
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
      <label className="settings-row">
        <span>
          Itinerary time
          <CircleQuestionMark size={14} className="help-mark" role="img" tabIndex={0} aria-label={timeHelp} />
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
    </div>
  );
}

function openPage(s: Controls, colors: Palette): Page | undefined {
  const back = () => s.setPanel(undefined);
  function finish() {
    back();
    document.getElementById("view-settings")?.hidePopover();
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
