import { useEffect } from "react";
import { CalendarDays, List, Maximize2, Minimize2 } from "lucide-react";
import type { Palette } from "../ui/CategoryColors";
import type { Controls } from "./AgendaSettings";
import { ViewSettings } from "./ViewSettings";

/** Focus, the view settings and the switch between grid and list. */
export function AgendaControls({
  settings: s,
  colors,
  onReview,
}: {
  settings: Controls;
  colors: Palette;
  onReview: () => void;
}) {
  const { review, setReview } = s;
  useEffect(() => {
    if (!review) return;
    function escape(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !document.querySelector("dialog[open], :popover-open")
      )
        setReview(false);
    }
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [review, setReview]);
  const focus = s.everyone ? "Exit overview" : s.review ? "Exit focus mode" : "Focus mode";
  return (
    <>
      <button
        className="tool"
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
      <ViewSettings settings={s} colors={colors} />
      <div className="tools toggle" role="group" aria-label="Agenda view">
        <button
          className="tool"
          aria-label="Grid"
          data-hint="Grid"
          aria-pressed={!s.list}
          onClick={() => s.change({ list: false })}
        >
          <CalendarDays size={16} />
        </button>
        <button
          className="tool"
          aria-label="List"
          data-hint="List"
          aria-pressed={s.list}
          onClick={() => s.change({ list: true })}
        >
          <List size={16} />
        </button>
      </div>
    </>
  );
}
