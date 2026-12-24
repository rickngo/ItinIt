import { Plus } from "lucide-react";
import { type PlacedActivity, timeMinutes } from "@/lib/model";
import { rangeLabel } from "../agenda/agendaLayout";
import { ItemIcon } from "../ui/ItemIcon";

/** What a parent activity holds. Each opens in the panel. */
export function InsideList({
  inside,
  disabled,
  open,
  add,
}: {
  inside: PlacedActivity[];
  disabled: boolean;
  open: (id: string) => void;
  add?: () => void;
}) {
  return (
    <>
      <div className="detail-line">
        <h3>Inside</h3>
        {add && (
          <span className="detail-end">
            <button
              type="button"
              className="icon"
              aria-label="Add an activity inside"
              data-hint="Add an activity inside"
              disabled={disabled}
              onClick={add}
            >
              <Plus size={18} aria-hidden="true" />
            </button>
          </span>
        )}
      </div>
      {inside.length > 0 && (
        <ul className="detail-list">
          {inside.map((item) => (
            <li key={item.id}>
              <button type="button" className="detail-entry" onClick={() => open(item.id)}>
                <ItemIcon kind={item.category} subcategory={item.subcategory} size={16} />
                <strong>{item.title}</strong>
                <span>
                  {item.time
                    ? rangeLabel(timeMinutes(item.time), timeMinutes(item.endTime))
                    : "Possible stop"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
