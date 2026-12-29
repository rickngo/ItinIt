import { type PointerEvent, useRef, useState } from "react";
import { useEscape, useOutsidePress } from "../../ui/hooks/useListener";
import type { AgendaView } from "../agendaProps";
import type { AgendaPlan } from "../useAgendaPlan";

export function usePossibleStops({ settings }: AgendaPlan, reveal: AgendaView["reveal"]) {
  const [openRegion, setOpenRegion] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(settings.phone && settings.list ? reveal : undefined);
  if (reveal !== revealed) {
    setRevealed(reveal);
    if (reveal?.region) setOpenRegion(reveal.region);
  }
  const closing = useRef(false);
  function notePress(event: PointerEvent<HTMLElement>) {
    closing.current = Boolean(
      openRegion &&
      (event.target === event.currentTarget ||
        (event.target instanceof Element && event.target.closest(".ag-gap"))),
    );
  }
  const pressClosesStops = () => closing.current;
  function endPress() {
    closing.current = false;
  }
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function closeStops() {
    setOpenRegion(null);
    trigger.current?.focus();
  }
  useEscape(closeStops, !!openRegion);
  useOutsidePress(
    (target) => !!panel.current?.contains(target) || !!trigger.current?.contains(target),
    () => setOpenRegion(null),
    { active: !!openRegion, focus: true },
  );
  return { openRegion, setOpenRegion, closeStops, notePress, pressClosesStops, endPress, panel, trigger };
}
