import { type RefObject, useLayoutEffect, useMemo, useRef } from "react";
import type { DropTarget } from "./landing";
import type { AgendaPlan } from "../useAgendaPlan";
import type { AgendaResize } from "./useAgendaResize";

export function usePlacementFeedback(
  plan: AgendaPlan,
  dropTarget: DropTarget | null,
  preview: AgendaResize["preview"],
  scrollRef: RefObject<HTMLDivElement | null>,
) {
  const { dayAgenda, hourHeight, items, list, previewPlacement, timed, travelerId, trip } = plan;
  const feedback = useMemo(() => {
    if (!previewPlacement) return;
    if (preview) {
      const separatePlans = dayAgenda
        .flatMap((day) => day.windows)
        .find((w) => (preview.start === undefined ? w.last : w.first) && w.separatePlans.id === preview.id);
      const span = separatePlans ? undefined : timed.find((s) => s.item.id === preview.id);
      const offset = separatePlans ? separatePlans.offset : -(span?.shift ?? 0);
      const adjusted = offset
        ? {
            ...preview,
            ...(preview.start === undefined ? {} : { start: preview.start + offset }),
            end: preview.end + offset,
          }
        : preview;
      return previewPlacement(trip, items, adjusted, travelerId);
    }
    if (dropTarget?.minute === undefined) return;
    return previewPlacement(
      trip,
      items,
      {
        ...dropTarget,
        minute: dropTarget.minute,
        id: dropTarget.sourceId,
      },
      travelerId,
    );
  }, [dropTarget, preview, trip, items, timed, travelerId, dayAgenda, previewPlacement]);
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
