import { Sparkles } from "lucide-react";
import { type IdeaItem, rangeLabel, type VisitItem } from "@/lib/model";
import { iconLabel } from "../../ui/items";
import { itemIcon } from "../../ui/marks/itemIcons";
import type { AgendaState } from "../useAgenda";
import { CardMarks, visitBookingLabel } from "./AgendaCard";
import { CardTitle } from "./CardTitle";
import { visitInitials } from "./Initials";
import type { ParentLabel } from "./ParentHeader";

export const parentLabel = ({ category, subcategory, title }: VisitItem): ParentLabel => ({
  title,
  icon: itemIcon(category, subcategory),
  hint: iconLabel(category, subcategory),
});

export const stopsFor = ({ items }: AgendaState, parentId: string) =>
  items.filter((plan): plan is IdeaItem => plan.kind === "idea" && plan.parentId === parentId);

function StopsToggle({ agenda, item, id }: { agenda: AgendaState; item: VisitItem; id: string }) {
  const { canMove, openRegion, setOpenRegion, showAdd, trigger } = agenda;
  const expanded = openRegion === item.id;
  if (!showAdd && !canMove && !stopsFor(agenda, item.id).length) return null;
  return (
    <button
      type="button"
      className="ag-suggestions-toggle"
      ref={expanded ? trigger : undefined}
      aria-controls={id}
      aria-expanded={expanded}
      aria-label={`${expanded ? "Hide" : "Show"} suggestions for ${item.title}`}
      data-hint="Possible stops"
      onClick={() => setOpenRegion(expanded ? null : item.id)}
    >
      <Sparkles size={16} aria-hidden="true" />
    </button>
  );
}

export function ParentTitle({
  agenda,
  item,
  hours: { start, end },
  stopsId,
}: {
  agenda: AgendaState;
  item: VisitItem;
  hours: { start: number; end: number };
  stopsId: string;
}) {
  const { title, icon: Icon, hint } = parentLabel(item);
  const hours = rangeLabel(start, end);
  const booking = visitBookingLabel(item);
  const label = [title, "Parent activity", hours, booking, item.conflict && "Time conflict"]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="ag-region-header" {...(!agenda.list ? agenda.dragProps(item) : {})}>
      <CardTitle agenda={agenda} item={item} label={label}>
        <CardMarks
          booking={booking}
          mismatch={!!item.mismatchedBookings[0]?.ticketTime}
          conflict={item.conflict}
          initials={visitInitials(agenda, item)}
        />
        <span className="ag-event-name ag-activity-title">
          <Icon size={14} aria-hidden="true" data-hint={hint} />
          <span>{title}</span>
        </span>
        <span className="ag-event-time">{hours}</span>
      </CardTitle>
      <div className="ag-region-controls">
        <StopsToggle agenda={agenda} item={item} id={stopsId} />
      </div>
    </div>
  );
}
