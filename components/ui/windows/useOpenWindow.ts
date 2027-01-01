import { useRef, useState } from "react";

export type OpenWindow<Name extends string> = {
  name?: Name;
  open: (name: Name) => void;
  close: () => void;
};

export function useOpenWindow<Name extends string>(first?: Name, closed?: () => void): OpenWindow<Name> {
  const [name, show] = useState(first);
  const now = useRef(first);
  const change = (next?: Name) => {
    now.current = next;
    show(next);
  };
  return {
    name,
    open: (next) => {
      if (!now.current) change(next);
    },
    close: () => {
      change();
      closed?.();
    },
  };
}
