"use client";

import { type ReactNode, useMemo } from "react";
import { isTimed } from "@/lib/model";
import { ParentCard } from "../cards/ParentCard";
import { planNames, SeparatePlansPeople } from "./SeparatePlansParts";
import { VisitCard } from "../cards/VisitCard";
import { daySpans, during, isParent, isVisit, type SeparatePlansSpan } from "../agendaLayout";
import { readOnlyPlan } from "../readOnlyPlan";
import type { AgendaState } from "../useAgenda";
import { pathItems } from "./useSeparatePlans";
import { sure } from "@/lib/sure";

export function OtherPlans({
  agenda,
  span,
  topMinute,
  initialsThatFit,
  children,
}: {
  agenda: AgendaState;
  span: SeparatePlansSpan;
  topMinute: number;
  initialsThatFit: number;
  children: ReactNode;
}) {
  const { cut, dates, dayStart, hourHeight, layoutDay, ownClock, settings, shownPath, trip } = agenda;
  const { separatePlans, day } = span;
  const current = shownPath(separatePlans);
  const plans = useMemo(
    () =>
      separatePlans.paths
        .filter((path) => path !== current)
        .map((path) => {
          const spans = daySpans(
            pathItems(trip, separatePlans, path, settings.follows, ownClock).filter(isTimed),
            dates,
            cut,
          );
          const { visible, regions } = layoutDay(day, spans, []);
          return { path, regions, rows: visible.filter((row) => during(row, span)) };
        }),
    [separatePlans, current, trip, settings.follows, ownClock, layoutDay, day, span, dates, cut],
  );
  const reading = readOnlyPlan(agenda);
  return (
    <div className="ag-separate-plans-others">
      {plans.map(({ path, regions, rows }) => (
        <section key={path.id} aria-label={planNames(agenda, path)}>
          <div className="ag-separate-plans-edge" data-hint={planNames(agenda, path)}>
            <span className="ag-separate-plans-mark">
              <SeparatePlansPeople agenda={agenda} path={path} initialsThatFit={initialsThatFit} />
            </span>
          </div>
          <div className="ag-separate-plans-plan">
            {!rows.length && <p className="shelf-caption">Nothing planned</p>}
            <div style={{ top: -((topMinute - dayStart) / 60) * hourHeight }}>
              {rows.map((row) => {
                const key = row.item.id + (row.legSegment ?? "");
                if (isParent(row))
                  return (
                    <ParentCard
                      key={key}
                      agenda={reading}
                      span={row}
                      layout={sure(regions.get(row.item.id))}
                    />
                  );
                return isVisit(row) && <VisitCard key={key} agenda={reading} span={row} />;
              })}
            </div>
          </div>
        </section>
      ))}
      {children}
    </div>
  );
}
