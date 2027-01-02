import { type ActivityId, asId } from "@/lib/model";
import { sure } from "@/lib/sure";
import type { AgendaPlan } from "../useAgendaPlan";
import { separatePlansCard } from "./cardCopy";
import type { Grab } from "./followCard";
import { isSeparatePlans, staysPut } from "./landing";

export function grabCard(
  { guests, items, trip }: AgendaPlan,
  isPlaceToStay: (id: ActivityId) => boolean,
  target: Element,
  touch: Touch,
): Grab | undefined {
  const saved = target.closest<HTMLElement>("[data-lift]");
  const free = target.closest<HTMLElement>("[data-separate-plans]")?.dataset.separatePlans;
  const card =
    saved ??
    target.closest<HTMLElement>("[data-ag-item]") ??
    (free ? separatePlansCard(target, free) : undefined);
  if (!card) return;
  if (["middle", "last"].includes(card.dataset.legSegment ?? "")) return;
  const plan = [...items, ...trip.separatePlans].find((row) => row.id === card.dataset.agItem);
  if (!saved && (!plan || guests.has(plan.id) || staysPut(plan))) return;
  const id = asId(saved ? sure(saved.dataset.liftId) : sure(plan).id);
  const kind = saved ? (saved.dataset.lift as "activity" | "transport") : "plan";
  const stay =
    kind === "activity" ? isPlaceToStay(id) : !!plan && !isSeparatePlans(plan) && plan.kind === "stay";
  const { clientX: x, clientY: y } = touch;
  const corner = card.getBoundingClientRect();
  return {
    what: { id, kind, stay, plan },
    night: card.closest<HTMLElement>("[data-ag-overnight]")?.dataset.agOvernight,
    card,
    from: { x, y },
    at: { x, y },
    offset: { x: x - corner.left, y: y - corner.top },
    lifted: false,
    moved: false,
    furthestRight: x,
  };
}
