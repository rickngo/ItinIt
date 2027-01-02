import { type RefObject, useState } from "react";
import { flushSync } from "react-dom";
import type { LegId } from "@/lib/model";
import { scrollIntoView } from "../ui/hooks/drawn";
import type { Legs } from "./useLegs";

function startLeg(list: HTMLElement | null, id: LegId) {
  const card = list?.querySelector<HTMLElement>(`[data-part="${id}"]`);
  const fields = [...(card?.querySelectorAll<HTMLInputElement>("[data-field=from], [data-field=to]") ?? [])];
  scrollIntoView(card ?? null);
  // Outside: The keyboard of a touch screen would cover the leg.
  if (!window.matchMedia("(hover: none)").matches)
    (fields.find((field) => !field.value) ?? fields[0])?.focus();
}

export function useOpenLegs({
  draft,
  list,
  first = [],
  alone = false,
  closed,
}: {
  draft: Legs;
  list: RefObject<HTMLElement | null>;
  first?: LegId[];
  alone?: boolean;
  closed?: () => void;
}) {
  const [open, setOpen] = useState(first);
  const show = (id: LegId) => setOpen((now) => (now.includes(id) ? now : [...now, id]));
  return {
    open,
    show,
    toggle(id: LegId) {
      setOpen((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id]));
      if (open.includes(id)) closed?.();
    },
    add(after?: LegId) {
      const id = flushSync(() => {
        const added = draft.insert(after);
        setOpen((now) => (alone ? [added] : [...now, added]));
        return added;
      });
      startLeg(list.current, id);
    },
  };
}
export type OpenLegs = ReturnType<typeof useOpenLegs>;
