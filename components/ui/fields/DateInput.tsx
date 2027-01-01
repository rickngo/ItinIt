import type { ComponentProps } from "react";

type DateInputProps = Omit<ComponentProps<"input">, "type" | "value" | "onChange" | "onClickCapture"> & {
  value: string;
  onChange: (day: string) => void;
};

export function DateInput({ onChange, ...input }: DateInputProps) {
  return (
    <input
      {...input}
      type="date"
      onChange={(event) => onChange(event.target.value)}
      onClickCapture={(event) => {
        // Outside: Firefox’s own calendar button closes what is already open.
        event.preventDefault();
        event.currentTarget.showPicker();
      }}
    />
  );
}
