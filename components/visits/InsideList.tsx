import { AddWindow } from "../adding/AddWindow";
import { useAnchoredWindow } from "../ui/hooks/useAnchoredWindow";
import { type VisitId, type ItemId, hoursLabel, type PlacedActivity } from "@/lib/model";
import { LineHeading } from "../ui/windows/LineHeading";
import { ItemIcon } from "../ui/marks/ItemIcon";
import { lookOf } from "../ui/items";

export function InsideList({
  inside,
  disabled,
  open,
  parent,
}: {
  inside: PlacedActivity[];
  disabled: boolean;
  open: (id: ItemId) => void;
  parent?: { id: VisitId; date: string };
}) {
  const { anchor, button, close, open: adding } = useAnchoredWindow("--inside");
  return (
    <>
      <LineHeading
        words="Inside"
        add={
          parent && {
            label: "Add an activity inside",
            disabled,
            anchor,
            expanded: adding,
            onPointerDown: button.onPointerDown,
            onClick: button.onClick,
          }
        }
      />
      {parent && adding && (
        <AddWindow day={parent.date} parentId={parent.id} anchor={anchor} onClose={close} />
      )}
      {inside.length > 0 && (
        <ul className="detail-list">
          {inside.map((item) => (
            <li key={item.id}>
              <button type="button" className="detail-item" onClick={() => open(item.id)}>
                <ItemIcon kind={lookOf(item)} subcategory={item.subcategory} size={16} />
                <strong>{item.title}</strong>
                <span>{item.time ? hoursLabel(item.time, item.endTime) : "Possible stop"}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
