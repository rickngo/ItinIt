import { Component, type RefObject } from "react";
import type { TravelerId, AgendaItem, Trip } from "@/lib/model";
import { changedPlans, movedPlans, type OwnEdit } from "./changedPlans";

type Props = {
  trip: Trip;
  items: AgendaItem[];
  travelerId?: TravelerId;
  ownEdit?: OwnEdit;
  board: RefObject<HTMLElement | null>;
};
type Places = Map<string, DOMRect[]>;

const glide = { duration: 240, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" };
const neutral = ".ag-separate-plans, .ag-separate-plans-list, .ag-stays .ag-chip";
const ringed = ':is(.ag-event, .ag-region, .ag-chip):not([data-held="true"])';

function cards(board: HTMLElement | null, id: string) {
  return [...(board?.querySelectorAll<HTMLElement>(`[data-ag-item="${CSS.escape(id)}"]`) ?? [])];
}

function highlight(card: HTMLElement, delay = 0) {
  const surface = card.querySelector(":scope > .ag-separate-plans-frame") ?? card;
  const isNeutral = card.matches(neutral);
  const accent = isNeutral ? "var(--ink)" : "var(--ag-accent)";
  const ring = (strength: string) =>
    card.matches(ringed) && { outline: `3px solid color-mix(in srgb, ${accent} ${strength}, transparent)` };
  const glow = {
    backgroundColor: isNeutral
      ? "color-mix(in srgb, var(--ink) 16%, var(--paper))"
      : "color-mix(in srgb, var(--ag-accent) var(--moved-fill), var(--ag-tint))",
    ...ring(isNeutral ? "25%" : "var(--moved-ring)"),
  };
  surface.animate([glow, { ...glow, offset: 0.35 }, { ...ring("0%") }], {
    duration: 1400,
    delay,
    easing: "ease-out",
  });
}

function glideFrom(card: HTMLElement, from: DOMRect) {
  const to = card.getBoundingClientRect();
  const size = ({ width, height }: DOMRect) => ({ width: width + "px", height: height + "px" });
  const zIndex = 8;
  card.animate(
    [
      { translate: `${from.left - to.left}px ${from.top - to.top}px`, ...size(from), zIndex },
      { translate: "0 0", ...size(to), zIndex },
    ],
    glide,
  );
}

export class PlanMotion extends Component<Props> {
  private change(before: Props) {
    const { trip, items, travelerId, ownEdit } = this.props;
    if (before.trip === trip || before.travelerId !== travelerId) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const own = ownEdit?.trip === trip ? ownEdit.kind : undefined;
    const find = own === "edited" ? movedPlans : changedPlans;
    const ids = find(
      { items: before.items, separatePlans: before.trip.separatePlans },
      { items, separatePlans: trip.separatePlans },
    );
    return { own, ids };
  }

  // Only a class can read the page just before it changes, which a glide needs.
  override getSnapshotBeforeUpdate(before: Props): Places | null {
    const change = this.change(before);
    if (change?.own !== "returned") return null;
    const { board } = this.props;
    return new Map(
      change.ids.map((id) => [id, cards(board.current, id).map((card) => card.getBoundingClientRect())]),
    );
  }

  override componentDidUpdate(before: Props, _: unknown, places: Places | null) {
    const change = this.change(before);
    if (!change) return;
    const found = change.ids.flatMap((id) =>
      cards(this.props.board.current, id).map((card, i) => ({ card, from: places?.get(id)?.[i] })),
    );
    for (const { card, from } of found) {
      if (found.some((other) => other.card !== card && other.card.contains(card))) continue;
      if (from) glideFrom(card, from);
      highlight(card, from && glide.duration);
    }
  }

  override render() {
    return null;
  }
}
