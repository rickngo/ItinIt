import { periodLabel } from "@/lib/model";
import type { VisitAction } from "@/lib/planning";
import type { VisitsInside } from "./planChoices";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";
import { sure } from "@/lib/sure";
import { keysOf } from "@/lib/keysOf";
import { chosen } from "../ui/fields/chosen";

const actions = {
  fresh: "Start fresh",
  shared: "Keep shared",
  copy: "Make a copy",
  take: "Take into this plan",
};
const together = ["fresh", "shared", "copy"] as const;
const effects: Record<VisitAction, string> = {
  fresh: "Leave visits with the others.",
  shared: "Changes to a shared visit apply to all attendees.",
  copy: "Copies keep times and visit notes without booking details.",
  take: "Copies keep times and visit notes without booking details.",
};

type Props = { form: SeparatePlansFormState; visits: VisitsInside };

export function VisitsTogether({ form: { draft, fill, label }, visits: { booked, inside } }: Props) {
  const { action, keepBookings } = draft;
  if (!inside.length) return null;
  return (
    <>
      <div>
        <strong>
          {inside.length} existing {inside.length === 1 ? "activity" : "activities"}
        </strong>
        <small>{inside.map((v) => label(v.id)).join(" · ")}</small>
        <select
          aria-label="Existing activities"
          value={action}
          onChange={(e) => fill({ action: chosen(e, together) })}
        >
          {together.map((a) => (
            <option key={a} value={a}>
              {actions[a]}
            </option>
          ))}
        </select>
        <small>{effects[action]}</small>
      </div>
      {!!booked.length && action !== "shared" && (
        <div>
          <label className="check">
            <input
              type="checkbox"
              checked={keepBookings}
              onChange={(e) => fill({ keepBookings: e.target.checked })}
            />
            Keep and link confirmed bookings ({booked.length})
          </label>
          <small>
            {booked.map((v) => label(v.id)).join(", ")} ·{" "}
            {keepBookings ? "Shared" : "Reservation stays with the others"}
          </small>
        </div>
      )}
    </>
  );
}

export function VisitsOneByOne({ form: { change, draft, fill, label }, visits }: Props) {
  const { actionFor, affected, boundaries, crosses, custom } = visits;
  return (
    <>
      {!!boundaries.length && (
        <p>
          Crosses separate plans · {boundaries.map((v) => label(v.id)).join(", ")}. These visits stay shared.
          Adjust the period or reassign a whole visit under Customize.
        </p>
      )}
      {!!custom.length && (
        <div>
          {custom.map((v) => (
            <small key={v.id}>
              {label(v.id)}
              {v.bookings.length > 0 && " · Booked"}
              {crosses(v) && " · Crosses separate plans"} · {actions[sure(draft.choices[v.id])]}
            </small>
          ))}
          <button className="activity-link" onClick={() => fill({ choices: {} })}>
            Reset custom choices
          </button>
        </div>
      )}
      {!!affected.length && (
        <details>
          <summary>Customize</summary>
          <div className="extra">
            {affected.map((v) => (
              <label key={v.id}>
                {label(v.id)} · {periodLabel(v.time)}
                <select
                  value={actionFor(v)}
                  onChange={(e) =>
                    change({ type: "choose", visit: v.id, action: chosen(e, keysOf(actions)) })
                  }
                >
                  {Object.entries(actions).map(([value, title]) => (
                    <option key={value} value={value}>
                      {title}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </details>
      )}
    </>
  );
}
