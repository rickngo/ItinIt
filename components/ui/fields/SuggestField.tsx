"use client";

import type { ComponentProps, CSSProperties, ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { HelpMark } from "../marks/HelpMark";
import { PressArea } from "../PressArea";
import { RequiredLabel } from "./RequiredLabel";
import { hasAnchors, scrollIntoView, showPopover } from "../hooks/drawn";
import { type Suggesting, useSuggestions } from "./useSuggestions";

export function SuggestField<Id extends string>({
  label,
  help,
  field,
  dropdown,
  optional = dropdown,
  above,
  hideLabel,
  icon,
  credit,
  input: inputProps,
  ...suggesting
}: {
  label: string;
  help?: string;
  field?: string;
  dropdown?: boolean;
  optional?: boolean;
  above?: boolean;
  hideLabel?: boolean;
  icon?: ReactNode;
  credit?: string;
  input?: Pick<
    ComponentProps<"input">,
    "disabled" | "placeholder" | "autoFocus" | "aria-invalid" | "aria-describedby"
  > & {
    "data-autofocus"?: boolean;
  };
} & Suggesting<Id>) {
  const { id, ref, input, listId, shown, active, pick } = useSuggestions(suggesting);
  const { options, empty } = suggesting;
  const anchor = { "--suggest": "--suggest-" + id.replace(/\W/g, "") } as CSSProperties;
  return (
    <div className="search-field" data-dropdown={dropdown} data-above={above} style={anchor}>
      <label htmlFor={id} className={icon ? "search-input" : undefined}>
        {icon}
        {hideLabel ? null : optional ? (
          <span>
            {label}
            {help && <HelpMark>{help}</HelpMark>}
          </span>
        ) : (
          <RequiredLabel>{label}</RequiredLabel>
        )}
        <input
          {...inputProps}
          {...input}
          aria-label={hideLabel || help ? label : undefined}
          ref={ref}
          data-field={field}
          required={!optional}
        />
      </label>
      {dropdown && <ChevronDown size={16} aria-hidden="true" />}
      {shown && (
        <ul
          ref={hasAnchors ? showPopover : undefined}
          popover={hasAnchors ? "manual" : undefined}
          className="search-field-list"
          id={listId}
          role="listbox"
          aria-label={label}
        >
          {!options.length && <li role="presentation">{empty}</li>}
          {options.map((option, index) => (
            <PressArea
              as="li"
              key={option.id}
              id={`${listId}-${index}`}
              role="option"
              ref={index === active ? scrollIntoView : undefined}
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onPress={() => pick(option)}
            >
              {option.text}
              {option.note && <small>{option.note}</small>}
            </PressArea>
          ))}
          {credit && options.length > 0 && (
            <li role="presentation" className="search-field-credit">
              {credit}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
