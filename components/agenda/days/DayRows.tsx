import { Fragment } from "react";
import { sure } from "@/lib/sure";
import {
  type Gap,
  during,
  isParent,
  isVisit,
  type Positioned,
  type SeparatePlansSpan,
} from "../agendaLayout";
import { ParentCard } from "../cards/ParentCard";
import { VisitCard } from "../cards/VisitCard";
import { readOnlyPlan } from "../readOnlyPlan";
import { SeparatePlansList } from "../separatePlans/SeparatePlansList";
import { showsOpen } from "../separatePlans/useSeparatePlans";
import type { AgendaState } from "../useAgenda";
import type { AgendaPlan } from "../useAgendaPlan";
import { DayGap } from "./DayGap";
import { NowLine, nowMinute } from "./NowLine";
import { ZoneLine } from "./ZoneLine";

export const linesWithoutCard = ({ zones }: AgendaState, day: string) =>
  zones.filter((line) => line.day === day && !line.leg);

export function DayRows({
  agenda,
  layout: { day, regions, visible, windows: periods },
  gaps,
}: {
  agenda: AgendaState;
  layout: AgendaPlan["dayAgenda"][number];
  gaps: Gap[];
}) {
  const { cardMinimum, dayStart, guestPlan, guests, lifted, list, opened, placement } = agenda;
  const rows = [...visible, ...gaps].sort((a, b) => a.start - b.start);
  const current = nowMinute(agenda, day);
  const nowLine = current !== undefined && <NowLine agenda={agenda} minute={current} />;
  const active = list && current !== undefined ? rows.find((row) => row.end > current) : undefined;
  const reading = readOnlyPlan(agenda);
  function below(span: Positioned) {
    const { top, height } = placement(span, dayStart, cardMinimum(span));
    return Number(top) + Number(height) + 2;
  }
  function draw(row: (typeof rows)[number]) {
    const key = "item" in row ? row.item.id + (row.legSegment ?? "") : "gap" + row.start;
    const period = periods.find((w) => during(row, w));
    const raisedShare = opened?.side === "over" && period ? 1 / period.separatePlans.paths.length : 1;
    const span: typeof row = !list && period && showsOpen(opened, period) ? { ...row, raisedShare } : row;
    const own = "item" in row && guests.has(row.item.id) ? reading : agenda;
    const shown =
      "item" in row && period && period.separatePlans.id === lifted ? { ...own, lifted: row.item.id } : own;
    return (
      <Fragment key={key}>
        {active === row && nowLine}
        {isParent(span) && <ParentCard agenda={shown} span={span} layout={sure(regions.get(span.item.id))} />}
        {isVisit(span) && <VisitCard agenda={shown} span={span} />}
        {isVisit(span) && span.newZone && (
          <ZoneLine name={span.newZone} top={list ? undefined : below(span)} labeled={list} />
        )}
        {!("item" in span) && (
          <DayGap
            agenda={period && guestPlan(period.separatePlans) ? reading : agenda}
            day={day}
            gap={span}
            period={period}
            raised={!!period && !list && showsOpen(opened, period)}
          />
        )}
      </Fragment>
    );
  }
  function listed() {
    const inside = (row: { start: number }, w: SeparatePlansSpan) =>
      row.start >= w.start && row.start < w.end;
    const blocks = [
      ...linesWithoutCard(agenda, day).map(({ name, minute }) => ({
        start: minute,
        content: <ZoneLine key={name + minute} name={name} labeled />,
      })),
      ...rows
        .filter((row) => !periods.some((w) => inside(row, w)))
        .map((row) => ({ start: row.start, content: draw(row) })),
      ...periods.map((w) => ({
        start: w.start,
        content: (
          <SeparatePlansList key={w.separatePlans.id} agenda={agenda} span={w}>
            {rows.filter((row) => inside(row, w)).map(draw)}
          </SeparatePlansList>
        ),
      })),
    ];
    return blocks.sort((a, b) => a.start - b.start).map((block) => block.content);
  }
  return (
    <>
      {list ? listed() : rows.map(draw)}
      {!active && nowLine}
    </>
  );
}
