import { type PlacedActivity, timeMinutes } from "@/lib/model";
import { rangeLabel } from "../agenda/agendaLayout";
import { ListHeading } from "../ui/DetailLine";
import { ItemIcon } from "../ui/ItemIcon";
import { lookOf } from "../ui/items";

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
      <ListHeading words="Inside" add={add && { label: "Add an activity inside", disabled, onClick: add }} />
      {inside.length > 0 && (
        <ul className="detail-list">
          {inside.map((item) => (
            <li key={item.id}>
              <button type="button" className="detail-entry" onClick={() => open(item.id)}>
                <ItemIcon kind={lookOf(item)} subcategory={item.subcategory} size={16} />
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
