import { useLayoutEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import { placementPreview } from "./agendaPreview";
import type { DropTarget } from "./useAgendaDrag";
import type { AgendaPlan } from "./useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";

/** What the plan being dragged or resized would do there, and the line that shows it. */
export function usePlacementFeedback(
  plan: AgendaPlan,
  dropTarget: DropTarget | null,
  preview: AgendaResize["preview"],
  scrollRef: RefObject<HTMLDivElement | null>,
  pinned: RefObject<HTMLDivElement | null>,
) {
  const { dayAgenda, hourHeight, items, list, travelerId, trip } = plan;
  const feedback = useMemo(() => {
    if (preview) {
      const split = dayAgenda.flatMap((day) => day.windows).find((w) => w.split.id === preview.id && w.last);
      return placementPreview(
        trip,
        items,
        split ? { ...preview, end: preview.end + split.offset } : preview,
        travelerId,
      );
    }
    if (dropTarget?.minute === undefined) return;
    return placementPreview(
      trip,
      items,
      {
        ...dropTarget,
        minute: dropTarget.minute,
        id: dropTarget.sourceId,
      },
      travelerId,
    );
  }, [dropTarget, preview, trip, items, travelerId, dayAgenda]);
  // Keep the live range on screen even when the pointer is against the
  // pinned header or the bottom edge of the scrollport.
  const proposal = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const line = proposal.current;
    if (!box || !line || list) return;
    const update = () => {
      const top = line.getBoundingClientRect().top - box.getBoundingClientRect().top;
      const height = line.querySelector<HTMLElement>(".ag-feedback")?.offsetHeight ?? 0;
      line.classList.toggle("ag-first-slot", top < (pinned.current?.offsetHeight ?? 0) + 26);
      line.classList.toggle("ag-last-slot", top + height + 6 > box.clientHeight);
    };
    update();
    box.addEventListener("scroll", update);
    return () => box.removeEventListener("scroll", update);
  }, [feedback, list, hourHeight, scrollRef, pinned]);
  return { feedback, proposal };
}
