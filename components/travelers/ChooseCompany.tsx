import { useId, useState } from "react";
import { Circle, CircleCheck } from "lucide-react";
import {
  agendaItems,
  itemTitle,
  type Path,
  pathFor,
  periodLabel,
  type Traveler,
  travelerNames,
  type Trip,
} from "@/lib/model";
import { joinPlans } from "@/lib/planning";
import { useItineraryNames } from "./ItineraryNames";
import { TravelerDialog, type TravelerScreen } from "./TravelerDialog";
import "./choose-company.css";

export function ChooseCompany({
  screen,
  me,
  go,
}: {
  screen: TravelerScreen;
  me: Traveler;
  go: (plan: () => Trip) => void;
}) {
  const { locked, show, trip } = screen;
  const labels = useItineraryNames();
  const group = useId();
  const [chosen, choose] = useState<Record<string, string>>({});
  const names = (path: Path) =>
    travelerNames(
      trip,
      path.travelerIds.filter((id) => id !== me.id),
      undefined,
      labels,
    ) || "Just you";
  const items = agendaItems(trip);
  const plans = (path: Path) =>
    items
      .filter((item) => item.kind === "visit" && path.visitIds.includes(item.id))
      .map(itemTitle)
      .join(", ") || "Nothing planned";
  const splits = trip.splits.toSorted(
    (a, b) => Date.parse(a.time.start.instant) - Date.parse(b.time.start.instant),
  );
  return (
    <TravelerDialog
      screen={screen}
      title="Who are you going with?"
      leave=""
      extra={
        <button className="activity-link footer-leading" disabled={locked} onClick={() => show("help")}>
          I’m just helping plan
        </button>
      }
      action={
        <button
          className="primary"
          disabled={locked}
          onClick={() => go(() => joinPlans(trip, me.id, chosen))}
        >
          Done
        </button>
      }
    >
      <p>
        You joined as <strong>{labels.get(me.id) ?? me.name}</strong>.
      </p>
      {splits.map((split) => (
        <fieldset key={split.id} className="company" disabled={locked}>
          <legend>{periodLabel(split.time)}</legend>
          {split.paths.map((path) => {
            const current = path.id === (chosen[split.id] ?? pathFor(split, me.id)?.id);
            const Mark = current ? CircleCheck : Circle;
            return (
              <label key={path.id}>
                <input
                  type="radio"
                  name={group + split.id}
                  checked={current}
                  onChange={() => choose({ ...chosen, [split.id]: path.id })}
                />
                <Mark size={18} aria-hidden="true" />
                <strong>{names(path)}</strong>
                <small>{plans(path)}</small>
              </label>
            );
          })}
        </fieldset>
      ))}
    </TravelerDialog>
  );
}
