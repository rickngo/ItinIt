import { type RefObject, useState } from "react";
import { useResize } from "./useResize";

const week = 7;

export function useColumns(
  box: RefObject<HTMLElement | null>,
  { narrowest, before = () => 0 }: { narrowest: number; before?: (width: number) => number },
  again?: string,
) {
  const [columns, setColumns] = useState(week);
  useResize(
    box,
    ({ clientWidth }) => {
      if (clientWidth)
        setColumns(Math.max(1, Math.min(week, Math.floor((clientWidth - before(clientWidth)) / narrowest))));
    },
    again,
  );
  return columns;
}
