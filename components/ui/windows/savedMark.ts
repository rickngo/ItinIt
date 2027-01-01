import { createContext, use, useState } from "react";

export const AllSaved = createContext(false);

export function useSavedMark(value: string, expanded: boolean) {
  const settled = use(AllSaved);
  const [last, keep] = useState({ value, opened: expanded, marks: 0 });
  if (expanded && !last.opened) keep({ ...last, opened: true });
  else if (settled && !expanded && last.value !== value)
    keep({ value, opened: false, marks: last.marks + Number(last.opened) });
  return last.marks;
}
