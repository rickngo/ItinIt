import {
  type ComponentProps,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export type Suggestion<Id extends string = string> = { id: Id; text: ReactNode; note?: string };

export type Suggesting<Id extends string> = {
  value: string;
  options: Suggestion<Id>[];
  empty?: string;
  whole?: { best?: Suggestion<Id> };
  onOpen?: () => void;
  onLeave?: () => void;
  onEnter?: () => void;
  onType: (value: string) => void;
  onPick: (id: Id) => void;
};

function useReplaceable(
  input: RefObject<HTMLInputElement | null>,
  typed: RefObject<boolean>,
  value: string,
  replaceable: boolean,
) {
  useLayoutEffect(() => {
    if (replaceable && !typed.current && document.activeElement === input.current) input.current?.select();
  }, [input, typed, replaceable, value]);
}

export function useSuggestions<Id extends string>({
  value,
  options,
  empty,
  whole,
  onOpen,
  onLeave,
  onEnter,
  onType,
  onPick,
}: Suggesting<Id>) {
  const id = useId();
  const listId = `${id}-options`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shown = open && (options.length > 0 || !!empty);
  const ref = useRef<HTMLInputElement>(null);
  const typed = useRef(false);
  const activeId = shown && options[active] ? `${listId}-${active}` : undefined;

  useReplaceable(ref, typed, value, !!whole);

  function start() {
    onOpen?.();
    setOpen(true);
    setActive(-1);
  }
  function pick(option: Suggestion<Id>) {
    typed.current = true;
    onPick(option.id);
    setOpen(false);
    setActive(-1);
  }

  const input: ComponentProps<"input"> = {
    id,
    role: "combobox",
    "aria-autocomplete": "list",
    "aria-expanded": shown,
    "aria-controls": shown ? listId : undefined,
    "aria-activedescendant": activeId,
    autoComplete: "off",
    autoCapitalize: whole ? "none" : undefined,
    spellCheck: false,
    value,
    onFocus: (event) => {
      typed.current = false;
      if (whole) event.target.select();
      start();
    },
    onBlur: () => {
      setOpen(false);
      onLeave?.();
    },
    onClick: () => {
      if (!open) start();
    },
    onChange: (event) => {
      typed.current = true;
      onType(event.target.value);
      setOpen(true);
      setActive(-1);
    },
    onKeyDown: (event) => {
      const move = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
      if (move) {
        event.preventDefault();
        if (!open) start();
        setActive(open ? Math.max(0, Math.min(options.length - 1, active + move)) : 0);
      } else if (shown && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      } else if (event.key === "Enter") {
        const selected = shown && (options[active] ?? whole?.best);
        if (!selected) return onEnter?.();
        event.preventDefault();
        pick(selected);
      }
    },
  };
  return { id, ref, input, listId, shown, active, pick };
}
