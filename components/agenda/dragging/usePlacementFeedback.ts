import { type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import { placementPreview } from "../agendaPreview";
import type { DropTarget } from "./useAgendaDrag";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";

export function usePlacementFeedback(
  plan: AgendaPlan,
  dropTarget: DropTarget | null,
  preview: AgendaResize["preview"],
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const { dayAgenda, hourHeight, items, list, travelerId, trip } = plan;
  const feedback = useMemo(() => {
    if (preview) {
      const separatePlans = dayAgenda
        .flatMap((day) => day.windows)
        .find((w) => w.separatePlans.id === preview.id && w.last);
      return placementPreview(
        trip,
        items,
        separatePlans ? { ...preview, end: preview.end + separatePlans.offset } : preview,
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
  const proposal = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = scrollRef.current;
    const line = proposal.current;
    if (!box || !line || list) return;
    const update = () => {
      const top = line.getBoundingClientRect().top - box.getBoundingClientRect().top;
      const height = line.querySelector<HTMLElement>(".ag-feedback")?.offsetHeight ?? 0;
      line.classList.toggle("ag-last-slot", top + height + 6 > box.clientHeight);
    };
    update();
    box.addEventListener("scroll", update);
    return () => box.removeEventListener("scroll", update);
  }, [feedback, list, hourHeight, scrollRef]);
  return { feedback, proposal };
}
