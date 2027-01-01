import type { HTMLAttributes, ReactNode } from "react";
import type { TimedItem } from "@/lib/model";
import type { AgendaState } from "../useAgenda";
import { picking } from "../pickItem";

export function CardTitle({
  agenda,
  item,
  label,
  reading,
  children,
}: {
  agenda: AgendaState;
  item: TimedItem;
  label: string;
  reading?: HTMLAttributes<HTMLDivElement>;
  children: ReactNode;
}) {
  const { canEdit, onEdit } = agenda;
  return canEdit ? (
    <button
      type="button"
      className="ag-event-title"
      aria-label={label}
      {...picking(agenda, item.id)}
      onClick={() => onEdit?.(item.id)}
    >
      {children}
    </button>
  ) : (
    <div className="ag-event-title" {...reading}>
      {children}
      {item.conflict && <span className="ag-sr">Time conflict</span>}
    </div>
  );
}
