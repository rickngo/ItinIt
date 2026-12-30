import type { CSSProperties } from "react";
import { ChevronDown } from "lucide-react";
import {
  areaLabel,
  type AgendaItem,
  dateOf,
  dayOf,
  zoneOf,
  itemTitle,
  localEndpoint,
  type PlacedActivity,
  timeMinutes,
  clockLabel,
} from "@/lib/model";
import { zoneName } from "@/lib/timeZones";
import { dayName } from "../../ui/dayName";
import { visitBookingLabel } from "../cards/AgendaCard";
import { useDayWindow } from "../scrolling/useDayWindow";

function undecided(item: PlacedActivity) {
  return item.kind === "visit" && !!item.options?.length && !item.primaryOptionId;
}

export function dayPlaces(items: AgendaItem[]) {
  const byDay = new Map<string, PlacedActivity[]>();
  for (const plan of items) {
    if (plan.kind !== "visit" && (plan.kind !== "idea" || plan.parentId)) continue;
    const item =
      plan.kind === "visit" && plan.departure ? { ...plan, ...localEndpoint(plan.departure) } : plan;
    const day = dayOf(plan);
    const rows = byDay.get(day) ?? [];
    rows.push(item);
    byDay.set(day, rows);
  }
  for (const [day, rows] of byDay) {
    const minute = ({ date, time }: PlacedActivity) =>
      time ? timeMinutes(time) + (date > dateOf(day) ? 1440 : 0) : Infinity;
    rows.sort((a, b) => minute(a) - minute(b));
  }
  return byDay;
}

export function dayAreas(plans: PlacedActivity[]) {
  const areas = Array.from(
    new Set(
      plans
        .filter((item) => item.category !== "transport" && !undecided(item))
        .map((item) => item.region || item.location)
        .filter(Boolean),
    ),
  );
  const first = plans[0]!;
  return areas.length ? areas : [(!undecided(first) && first.location) || "Day plan"];
}

export function DayPlaces({
  day,
  plans,
  edit,
}: {
  day: string;
  plans: PlacedActivity[];
  edit?: (id: string) => void;
}) {
  const names = dayAreas(plans);
  const zone = zoneOf(day);
  const label = zone ? zoneName(zone) : names[0];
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
          aria-label={"Explore " + dayName(day) + " · " + names.join(", ")}
          aria-expanded={agenda}
          aria-controls={id}
          onClick={toggle}
        >
          <span>{label}</span>
          {others > 0 && <small>+{others}</small>}
          <ChevronDown size={14} />
        </button>
      ) : (
        <span className="ag-place" {...trigger}>
          <span>{label}</span>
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
            {names.map((name, i) => (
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
                        : item.category === "transport"
                          ? item.location
                          : areaLabel(item.region, item.subRegion)}
                    </small>
                    {item.kind === "visit" && item.booked && (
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
