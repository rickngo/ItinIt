import { type ComponentProps, useRef, useState } from "react";

export const ADD_OWN = "Add your own";

export function OwnSubcategory({
  done,
  typing,
  ...input
}: {
  done: (typed: string, byKey: boolean) => void;
  typing?: (typed: string) => void;
} & Pick<ComponentProps<"input">, "id" | "aria-label">) {
  const [typed, setTyped] = useState("");
  const finished = useRef(false);
  function finish(name: string, byKey: boolean) {
    // Taking the field away also makes it lose the focus.
    if (finished.current) return;
    finished.current = true;
    done(name.trim(), byKey);
  }
  return (
    <input
      aria-label={ADD_OWN}
      {...input}
      autoFocus
      autoComplete="off"
      placeholder="Name"
      value={typed}
      onChange={(event) => {
        setTyped(event.target.value);
        typing?.(event.target.value);
      }}
      onBlur={() => finish(typed, false)}
      onKeyDown={(event) => {
        if ((event.key !== "Enter" && event.key !== "Escape") || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        finish(event.key === "Enter" ? typed : "", true);
      }}
    />
  );
}
