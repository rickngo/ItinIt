import type { CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import {
  type ItemId,
  areaLabel,
  type AgendaItem,
  dateOf,
  dayOf,
  itemTitle,
  localEndpoint,
  isTimed,
  type LegItem,
  type PlacedActivity,
  routeLabel,
  timeMinutes,
  clockLabel,
} from "@/lib/model";
import { dayName } from "../../ui/dayName";
import { visitBookingLabel } from "../cards/AgendaCard";
import { useDayWindow } from "../scrolling/useDayWindow";

export type DayPlan = PlacedActivity | LegItem;

export function undecided(item: DayPlan) {
  return item.kind === "visit" && !!item.options?.length && !item.primaryOptionId;
}

export function dayPlaces(items: AgendaItem[]) {
  const byDay = new Map<string, DayPlan[]>();
  for (const plan of items) {
    if (plan.kind === "stay" || (plan.kind === "idea" && plan.parentId)) continue;
    const item = plan.kind === "leg" ? { ...plan, ...localEndpoint(plan.departure) } : plan;
    const day = dayOf(plan);
    const rows = byDay.get(day) ?? [];
    rows.push(item);
    byDay.set(day, rows);
  }
  for (const [day, rows] of byDay) {
    const minute = ({ date, time }: DayPlan) =>
      time ? timeMinutes(time) + (date > dateOf(day) ? 1440 : 0) : Infinity;
    rows.sort((a, b) => minute(a) - minute(b));
  }
  return byDay;
}

export function DayPlaces({
  day,
  names,
  plans,
  edit,
}: {
  day: string;
  names: string[];
  plans: DayPlan[];
  edit?: (id: ItemId) => void;
}) {
  const others = names.length - 1;

  const { id, view, close, toggle, wrapper, trigger, panel } = useDayWindow(names);
  const agenda = view === "agenda";
  const position = { "--menu-anchor": "--" + id } as CSSProperties;

  return (
    <div {...wrapper} className="ag-place-window" style={position}>
      {edit ? (
        <button
          type="button"
          className="ag-place"
          {...trigger}
          aria-label={["Explore " + dayName(day), names.join(", ")].filter(Boolean).join(" · ")}
          aria-expanded={agenda}
          aria-controls={id}
          onClick={toggle}
        >
          <span>{names[0]}</span>
          {others > 0 && <small>+{others}</small>}
          <ChevronDown size={14} />
        </button>
      ) : (
        <span className="ag-place" {...trigger}>
          <span>{names[0]}</span>
        </span>
      )}
      <section
        ref={panel}
        popover="manual"
        id={id}
        className="day-places"
        data-view={view}
        aria-label={"Places on " + dayName(day)}
        aria-hidden={!agenda}
      >
        <div
          className="day-areas"
          aria-hidden="true"
          onMouseDown={(event) => event.preventDefault()}
          onClick={edit && toggle}
        >
          <ul>
            {(names.length ? names : [""]).map((name, i) => (
              <li key={name}>
                <span>{name}</span>
                {edit && i === 0 && (
                  <>
                    {others > 0 && <small>+{others}</small>}
                    <ChevronDown size={14} />
                  </>
                )}
              </li>
            ))}
          </ul>
        </div>
        {edit && view && (
          <div className="day-agenda" inert={!agenda}>
            <div>
              {plans.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => {
                    close();
                    edit(item.id);
                  }}
                >
                  <span>{item.time ? clockLabel(timeMinutes(item.time)) : "Anytime"}</span>
                  <span>
                    <b>{itemTitle(item)}</b>
                    <small>
                      {undecided(item)
                        ? "Undecided"
                        : item.kind === "leg"
                          ? routeLabel(item.route)
                          : areaLabel(item.region, item.subRegion)}
                    </small>
                    {isTimed(item) && item.booked && (
                      <small className={item.mismatchedBookings.length ? "booking-warning" : undefined}>
                        {visitBookingLabel(item)}
                      </small>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
