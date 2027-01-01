"use client";

import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import { Check, Plus } from "lucide-react";
import {
  type TravelerId,
  byId,
  agendaItems,
  attendees,
  hoursLabel,
  periodLabel,
  localEndpoint,
  type Path,
  type SeparatePlans,
  timeOverlaps,
  type TimeRange,
} from "@/lib/model";
import { ViewMenu } from "../ui/lists/ViewMenu";
import { lookOf } from "../ui/items";
import { Avatar, useTravelerPhotos } from "../ui/marks/Avatar";
import { ItemIcon } from "../ui/marks/ItemIcon";
import type { SeparatePlansFormState } from "./useSeparatePlansForm";
import { sure } from "@/lib/sure";

const planName = (index: number) => "Plan " + String.fromCharCode(65 + index);

function visitHours({ start, end }: TimeRange, dated: boolean) {
  const [from, to] = [localEndpoint(start), localEndpoint(end)];
  return dated || from.date !== to.date ? periodLabel({ start, end }) : hoursLabel(from.time, to.time);
}

function PlanActivities({
  form: { label, trip },
  initial,
  name,
  path,
}: {
  form: SeparatePlansFormState;
  initial: SeparatePlans;
  name: string;
  path?: Path;
}) {
  const looks = byId(agendaItems(trip));
  const visits = trip.visits
    .filter((v) => timeOverlaps(initial.time, v.time))
    .map((visit) => ({ visit, going: attendees(trip, visit) }))
    .filter(
      ({ visit, going }) =>
        (path && path.id === visit.pathId) || path?.travelerIds.some((id) => going.includes(id)),
    )
    .sort((a, b) => Date.parse(a.visit.time.start.instant) - Date.parse(b.visit.time.start.instant));
  const dated = localEndpoint(initial.time.start).date !== localEndpoint(initial.time.end).date;
  return (
    <ViewMenu
      label={`Activities in ${name}`}
      icon={null}
      text={name}
      className=""
      menuClass="plan-activities"
    >
      {!visits.length && <small>Nothing planned</small>}
      {visits.map(({ visit, going }) => {
        const item = sure(looks.get(visit.id));
        return (
          <div key={visit.id}>
            <ItemIcon kind={lookOf(item)} subcategory={item.subcategory} size={16} />
            <span>
              {label(visit.id)}
              <small>
                {visitHours(visit.time, dated)}
                {going.some((id) => !sure(path).travelerIds.includes(id)) && " · Shared"}
              </small>
            </span>
          </div>
        );
      })}
    </ViewMenu>
  );
}

export function PlanGrid({ form, initial }: { form: SeparatePlansFormState; initial: SeparatePlans }) {
  const { fill, people, selfId } = form;
  const { groups } = form.draft;
  const setGroups = (groups: TravelerId[][]) => fill({ groups });
  const photos = useTravelerPhotos();
  const row = useId();
  const scroller = useRef<HTMLDivElement>(null);
  const addPlan = () => {
    flushSync(() => setGroups([...groups, []]));
    sure(scroller.current).scrollLeft = sure(scroller.current).scrollWidth;
  };
  const put = (id: TravelerId, to: number) =>
    setGroups(
      groups.map((ids, i) => {
        const others = ids.filter((other) => other !== id);
        return i === to ? [...others, id] : others;
      }),
    );
  const dropped = initial.paths.flatMap((_, i) => (sure(groups[i]).length ? [] : [planName(i)]));
  const alone = groups.filter((ids) => ids.length).length < 2;
  return (
    <div>
      <div className="plan-grid" ref={scroller}>
        <table>
          <thead>
            <tr>
              <td />
              {groups.map((_, i) => (
                <th key={i} scope="col">
                  <PlanActivities form={form} initial={initial} name={planName(i)} path={initial.paths[i]} />
                </th>
              ))}
              <td>
                <button
                  type="button"
                  className="tool"
                  aria-label="Add a plan"
                  data-hint="Add a plan"
                  disabled={groups.length >= people.length}
                  onClick={addPlan}
                >
                  <Plus size={16} />
                </button>
              </td>
            </tr>
          </thead>
          <tbody>
            {people.map((person) => (
              <tr key={person.id}>
                <th scope="row">
                  <span>
                    <Avatar name={person.name} photo={photos.get(person.id)} />
                    <span>
                      {person.name}
                      {person.id === selfId && person.name !== "You" && " (you)"}
                    </span>
                  </span>
                </th>
                {groups.map((ids, i) => (
                  <td key={i}>
                    <label>
                      <input
                        type="radio"
                        name={row + person.id}
                        aria-label={`${person.name}, ${planName(i)}`}
                        checked={ids.includes(person.id)}
                        onChange={() => put(person.id, i)}
                      />
                      <Check size={16} aria-hidden="true" />
                    </label>
                  </td>
                ))}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <small className="plan-grid-note" role="status">
        {alone
          ? "Leave someone in another plan, or end separate plans."
          : dropped.length > 0 &&
            `${dropped.join(" and ")} will go away. What it holds will be for everyone.`}
      </small>
    </div>
  );
}
