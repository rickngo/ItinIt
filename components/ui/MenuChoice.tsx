import type { ReactNode } from "react";
import { Check } from "lucide-react";

export function MenuChoice({
  mark,
  chosen,
  disabled,
  choose,
  children,
}: {
  mark: ReactNode;
  chosen?: boolean;
  disabled?: boolean;
  choose: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={chosen}
      disabled={disabled}
      onClick={(event) => {
        event.currentTarget.closest<HTMLElement>("[popover]")?.hidePopover();
        if (!chosen) choose();
      }}
    >
      {mark}
      <span>{children}</span>
      {chosen && <Check className="menu-tick" size={16} aria-hidden="true" />}
    </button>
  );
}
