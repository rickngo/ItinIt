import { ChevronRight } from "lucide-react";
import { dateRange, nightsLabel } from "@/lib/accommodation";
import { formatDate, formatTime, isCalendarDate, periodLabel, type Trip } from "@/lib/model";
import type { LegCheck } from "../../transport/inspectLegs";
import { routeName } from "../../transport/journeyDraft";
import { TypeIcon } from "../../library/TypePicker";
import { stayType } from "./addFound";
import type { Found } from "./found";
import { inTrip, type Problem, zoneUnsure } from "./foundChecks";

const day = (date: string) => isCalendarDate(date) && formatDate(date);

function details(found: Found, check?: LegCheck) {
  if (found.kind === "stay") {
    const { checkIn, checkOut } = found.stay;
    if (checkIn < checkOut && checkIn) return [dateRange(found.stay), nightsLabel(found.stay)];
    return [day(checkIn), checkOut && "Checkout " + formatDate(checkOut)];
  }
  const { start, service } = found.leg;
  if (check?.time) return [periodLabel(check.time), service];
  return [day(start.date), start.time && formatTime(start.time), service];
}

export function FoundList({
  title,
  trip,
  found,
  checks,
  problemOf,
  last,
  pick,
  open,
}: {
  title: string;
  trip: Trip;
  found: Found[];
  checks: Map<string, LegCheck>;
  problemOf: (found: Found) => Problem | undefined;
  last?: string;
  pick: (id: string, picked: boolean) => void;
  open: (found: Found) => void;
}) {
  return (
    <>
      <p className="add-saved">{title}</p>
      <ul className="add-choices found-bookings" aria-label={title}>
        {found.map((each) => {
          const stay = each.kind === "stay";
          const name = (stay ? each.stay.name : routeName(each.leg)) || (stay ? "Stay" : "Transport");
          const problem = problemOf(each);
          const unsure = !stay && zoneUnsure(each);
          return (
            <li key={each.id}>
              <label>
                <input
                  type="checkbox"
                  aria-label={"Add " + name}
                  checked={each.picked}
                  onChange={(event) => pick(each.id, event.target.checked)}
                />
              </label>
              <button type="button" data-first={each.id === last || undefined} onClick={() => open(each)}>
                <TypeIcon
                  category={stay ? "hotel" : "transport"}
                  subcategory={stay ? stayType(each.stay) : each.leg.mode.type}
                />
                <span>
                  <strong>{name}</strong>
                  <small>{details(each, checks.get(each.id)).filter(Boolean).join(" · ")}</small>
                  {inTrip(trip, each) && <small>Already in your trip</small>}
                  {(problem || unsure) && (
                    <small className="found-problem">{problem?.short ?? "Check time zone"}</small>
                  )}
                </span>
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
