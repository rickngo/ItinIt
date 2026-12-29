import { useRef } from "react";
import { ArrowUp } from "lucide-react";
import { clockLabel, itemTitle } from "@/lib/model";
import { scrollBehavior } from "../scrolling/agendaViewport";
import { useScrolledPast } from "../scrolling/useScrolledPast";
import type { AgendaState } from "../useAgenda";
import type { EarliestPlan } from "./earliestPlans";

const nameHeight = 24;
const roomAbove = 12;

export function EarlierSign({ agenda, plan }: { agenda: AgendaState; plan: EarliestPlan }) {
  const { hourHeight } = agenda;
  const { span, minute } = plan;
  const sign = useRef<HTMLDivElement>(null);
  const nameTop = (span.start / 60) * hourHeight;
  const arrivalTop = (minute / 60) * hourHeight - nameHeight;
  const top = span.start === minute ? nameTop : Math.max(nameTop, arrivalTop);
  const hidden = useScrolledPast(sign, top + 4);

  function show() {
    const card = sign
      .current!.closest("[data-ag-day]")!
      .querySelector<HTMLElement>(`[data-ag-entry="${CSS.escape(span.item.id)}"] button`);
    sign
      .current!.closest(".ag-scroll")!
      .scrollTo({ top: Math.max(0, top - roomAbove), behavior: scrollBehavior() });
    card?.focus({ preventScroll: true });
  }
  return (
    <div className="ag-earlier" ref={sign}>
      {hidden && (
        <button
          type="button"
          aria-label={`Show ${clockLabel(minute)} ${itemTitle(span.item)}`}
          data-hint={itemTitle(span.item)}
          onClick={show}
        >
          <ArrowUp size={14} aria-hidden="true" />
          {clockLabel(minute)}
        </button>
      )}
    </div>
  );
}
