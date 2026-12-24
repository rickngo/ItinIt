"use client";

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { RequiredLabel } from "./RequiredLabel";

export type Suggestion = { id: string; text: ReactNode };

/** A text field with a list of suggestions, for the mouse and the keyboard alike. */
export function SuggestField({
  label,
  value,
  options,
  field,
  placeholder,
  empty,
  autoFocus,
  below,
  whole,
  onOpen,
  onLeave,
  onType,
  onPick,
}: {
  label: string;
  value: string;
  options: Suggestion[];
  /** Lets a form find this input to report a problem with it. */
  field?: string;
  placeholder?: string;
  /** What the list says without suggestions. Left out, there is no list then. */
  empty?: string;
  autoFocus?: boolean;
  /** Opens the list under the field instead of over it. */
  below?: boolean;
  /** Only a suggestion will do: opening selects the text, and Enter takes the best match. */
  whole?: { best?: Suggestion };
  onOpen?: () => void;
  onLeave?: () => void;
  onType: (value: string) => void;
  onPick: (id: string) => void;
}) {
  const id = useId();
  const listId = `${id}-options`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const shown = open && (options.length > 0 || !!empty);
  const input = useRef<HTMLInputElement>(null);
  const typed = useRef(false);
  const activeId = shown && options[active] ? `${listId}-${active}` : undefined;

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  // A value that arrives while somebody is about to type is selected, so that typing replaces it.
  const replaceable = !!whole;
  useLayoutEffect(() => {
    if (replaceable && !typed.current && document.activeElement === input.current) input.current?.select();
  }, [replaceable, value]);

  function start() {
    onOpen?.();
    setOpen(true);
    setActive(-1);
  }
  function pick(option: Suggestion) {
    typed.current = true;
    onPick(option.id);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="search-field">
      <label htmlFor={id}>
        <RequiredLabel>{label}</RequiredLabel>
        <input
          ref={input}
          id={id}
          role="combobox"
          data-field={field}
          required
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={shown ? listId : undefined}
          aria-activedescendant={activeId}
          autoComplete="off"
          autoCapitalize={whole ? "none" : undefined}
          spellCheck={false}
          value={value}
          onFocus={(event) => {
            typed.current = false;
            if (whole) event.target.select();
            start();
          }}
          onBlur={() => {
            setOpen(false);
            onLeave?.();
          }}
          onClick={() => {
            if (!open) start();
          }}
          onChange={(event) => {
            typed.current = true;
            onType(event.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onKeyDown={(event) => {
            const move = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
            if (move) {
              event.preventDefault();
              if (!open) start();
              setActive(open ? Math.max(0, Math.min(options.length - 1, active + move)) : 0);
            } else if (shown && event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            } else if (shown && event.key === "Enter") {
              const selected = options[active] ?? whole?.best;
              if (selected) {
                event.preventDefault();
                pick(selected);
              }
            }
          }}
        />
      </label>
      {shown && (
        <ul
          className={"search-field-list" + (below ? " below" : "")}
          id={listId}
          role="listbox"
          aria-label={label}
        >
          {!options.length && <li role="presentation">{empty}</li>}
          {options.map((option, index) => (
            <li
              key={option.id}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option)}
            >
              {option.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
