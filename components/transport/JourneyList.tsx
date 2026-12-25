import { useRef } from "react";
import { GripVertical } from "lucide-react";
import { formatDate, type Journey } from "@/lib/model";
import { useSidebarDrag } from "../agenda/dragging/useSidebarDrag";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { useInView } from "../ui/hooks/useInView";
import { JourneyDeparture } from "./JourneyDeparture";
import { type JourneyRow, journeyZones } from "./journeyRows";

export function JourneyList({
  rows,
  full,
  selected,
  disabled,
  onOpen,
}: {
  rows: JourneyRow[];
  full?: boolean;
  selected?: string;
  disabled: boolean;
  onOpen: (journey: Journey) => void;
}) {
  const sidebarDrag = useSidebarDrag("journey");
  const current = useRef<HTMLButtonElement>(null);
  useInView(() => current.current, selected);
  const zones = full && journeyZones(rows).size > 1;
  return (
    <ol aria-label="Transport" className={full ? "leg-list" : "idea-list view-list"}>
      {rows.map((row, index) => {
        const { journey, first, title, modes, schedule, warning, timed } = row;
        const active = selected === journey.id;
        const drag = !full && !disabled && !timed;
        const heading = full && first.date !== rows[index - 1]?.first.date;
        return (
          <li key={journey.id} className={full ? undefined : "interest-row"}>
            {heading && (
              <h3 className="departure-day">
                <time dateTime={first.date}>
                  {formatDate(first.date, { weekday: "short", month: "short", day: "numeric" })}
                </time>
              </h3>
            )}
            <button
              className={full ? undefined : "idea-card"}
              disabled={disabled}
              data-journey={journey.id}
              aria-pressed={active}
              aria-description={schedule}
              ref={active ? current : undefined}
              onClick={() => onOpen(journey)}
              data-hint={drag ? "Drag to a time" : undefined}
              {...sidebarDrag(journey.id, drag)}
            >
              {full ? (
                <JourneyDeparture row={row} zones={!!zones} />
              ) : (
                <>
                  {drag && <GripVertical className="library-grip" size={14} aria-hidden="true" />}
                  <span className="category-icon library-swatch" role="img" aria-label={modes}>
                    <ItemIcon kind="transport" subcategory={first.mode.subcategory} size={16} />
                  </span>
                  <span className="library-name">
                    <strong>{title}</strong>
                    <small className="compact-meta">{row.when}</small>
                    {warning && <small className="booking-warning">{warning}</small>}
                  </span>
                </>
              )}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
