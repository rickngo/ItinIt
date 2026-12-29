import { useRef } from "react";
import { GripVertical } from "lucide-react";
import { formatDate, type Transport, type Trip } from "@/lib/model";
import { useSidebarDrag } from "../agenda/dragging/useSidebarDrag";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { useInView } from "../ui/hooks/useInView";
import { TransportDeparture } from "./TransportDeparture";
import { type TransportRow, transportZones } from "./transportRows";

export function TransportItems({
  trip,
  rows,
  full,
  selected,
  disabled,
  onOpen,
}: {
  /** Given when it is everyone’s transport, to show who is on it. */
  trip?: Trip;
  rows: TransportRow[];
  full?: boolean;
  selected?: string;
  disabled: boolean;
  onOpen: (transport: Transport) => void;
}) {
  const sidebarDrag = useSidebarDrag("transport");
  const current = useRef<HTMLButtonElement>(null);
  useInView(() => current.current, selected);
  const zones = full && transportZones(rows).size > 1;
  return (
    <ol aria-label="Transport" className={full ? "leg-list" : "idea-list view-list"}>
      {rows.map((row, index) => {
        const { transport, first, title, modes, schedule, warning, timed } = row;
        const active = selected === transport.id;
        const drag = !full && !disabled && !timed;
        const heading = full && first.date !== rows[index - 1]?.first.date;
        return (
          <li key={transport.id} className={full ? undefined : "interest-row"}>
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
              data-transport={transport.id}
              aria-pressed={active}
              aria-description={schedule}
              ref={active ? current : undefined}
              onClick={() => onOpen(transport)}
              data-hint={drag ? "Drag to a time" : undefined}
              {...sidebarDrag(transport.id, drag)}
            >
              {full ? (
                <TransportDeparture trip={trip} row={row} zones={!!zones} />
              ) : (
                <>
                  {drag && <GripVertical className="library-grip" size={14} aria-hidden="true" />}
                  <span className="category-icon library-swatch" role="img" aria-label={modes}>
                    <ItemIcon kind="transport" subcategory={first.mode.type} size={16} />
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
