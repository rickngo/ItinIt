import { formatDate, formatTime, type ItemDraft, type PlacedActivity } from "@/lib/model";
import { canUnplan } from "@/lib/planning";
import { Dialog } from "../ui/Dialog";

/** Where the activities inside go when their parent becomes a single activity. */
export function InsideQuestion({
  inside,
  close,
  answer,
}: {
  inside: PlacedActivity[];
  close: () => void;
  answer: (inside: NonNullable<ItemDraft["inside"]>) => void;
}) {
  const staying = inside.filter((item) => !canUnplan(item));
  return (
    <Dialog title="What about the activities inside?" onClose={close}>
      <div className="form">
        <ul className="overlap-commitments">
          {inside.map((item) => (
            <li key={item.id}>
              <strong>{item.title}</strong>
              <span>
                {formatDate(item.date)} ·{" "}
                {item.kind === "visit"
                  ? formatTime(item.time) + " – " + formatTime(item.endTime)
                  : "Possible stop"}
              </span>
            </li>
          ))}
        </ul>
        <small>
          Unplanned drops their times and visit notes.
          {staying.length > 0 &&
            " " + staying.map((item) => item.title).join(", ") + " will stay on the calendar."}
        </small>
        <footer>
          <button type="button" className="outline-new" onClick={() => answer("unplan")}>
            Move to Unplanned
          </button>
          <button type="button" className="primary" data-autofocus onClick={() => answer("keep")}>
            Keep on calendar
          </button>
        </footer>
      </div>
    </Dialog>
  );
}
