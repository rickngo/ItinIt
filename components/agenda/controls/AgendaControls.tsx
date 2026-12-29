import { CalendarDays, List, Maximize2, Minimize2 } from "lucide-react";
import type { Palette } from "../../ui/marks/CategoryColors";
import type { Controls } from "./AgendaSettings";
import { ViewSettings } from "./ViewSettings";
import { useEscape } from "../../ui/hooks/useListener";

export function AgendaControls({
  shown,
  settings: s,
  colors,
  onReview,
}: {
  shown: boolean;
  settings: Controls;
  colors: Palette;
  onReview: () => void;
}) {
  useEscape(() => s.setReview(false), shown && s.review);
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
      <div className="toggle" role="group" aria-label="Agenda view">
        <button
          aria-label="Grid"
          data-hint="Grid"
          aria-pressed={!s.list}
          onClick={() => s.change({ list: false })}
        >
          <CalendarDays size={16} />
        </button>
        <button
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
