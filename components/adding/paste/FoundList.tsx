import { dateRange, nightsLabel } from "@/lib/stays";
import { formatDate, formatTime, isCalendarDate, periodLabel, type Trip } from "@/lib/model";
import type { LegCheck } from "../../transport/inspectLegs";
import { betweenLegs } from "../../transport/betweenLegs";
import { routeName } from "../../transport/transportDraft";
import { FoundRow } from "../FoundRow";
import { stayType } from "./addFound";
import { sure } from "@/lib/sure";
import type { Found } from "./found";
import { inTrip, transportIn, type Problem, zoneUnsure } from "./foundChecks";

function connections(found: Found[], checks: Map<string, LegCheck>) {
  const words = new Map<string, string>();
  for (const transport of transportIn(found))
    for (const [i, { leg }] of transport.slice(1).entries()) {
      const before = sure(transport[i]).leg;
      const { text } = betweenLegs(before, leg, checks.get(leg.id)?.connection ?? "");
      words.set(leg.id, "Connects · " + text);
    }
  return words;
}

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
  const connected = connections(found, checks);
  return (
    <>
      <p className="add-saved">{title}</p>
      <ul className="add-choices found-list" aria-label={title}>
        {found.map((each) => {
          const stay = each.kind === "stay";
          const name = (stay ? each.stay.name : routeName(each.leg)) || (stay ? "Stay" : "Transport");
          const connection = stay ? undefined : connected.get(each.leg.id);
          const problem = problemOf(each);
          const unsure = !stay && zoneUnsure(each);
          return (
            <FoundRow
              key={each.id}
              name={name}
              type={
                stay
                  ? { category: "stay", subcategory: stayType(each.stay) }
                  : { category: "transport", subcategory: each.leg.mode.type ?? "" }
              }
              picked={each.picked}
              joined={!!connection}
              first={each.id === last}
              pick={(picked) => pick(each.id, picked)}
              open={() => open(each)}
            >
              {connection && <small>{connection}</small>}
              <small>{details(each, checks.get(each.id)).filter(Boolean).join(" · ")}</small>
              {inTrip(trip, each) && <small>Already in your trip</small>}
              {(problem || unsure) && (
                <small className="found-problem">{problem?.short ?? "Check time zone"}</small>
              )}
            </FoundRow>
          );
        })}
      </ul>
    </>
  );
}
