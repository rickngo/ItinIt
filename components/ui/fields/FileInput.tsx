import type { Ref } from "react";

export function FileInput({
  ref,
  label,
  accept,
  choose,
}: {
  ref: Ref<HTMLInputElement>;
  label: string;
  accept: string;
  choose: (file: File) => void;
}) {
  return (
    <input
      ref={ref}
      type="file"
      accept={accept}
      hidden
      aria-label={label}
      onChange={(event) => {
        const chosen = event.target.files?.[0];
        // Outside: A browser says nothing when the same file is chosen again, unless the field was emptied.
        event.target.value = "";
        if (chosen) choose(chosen);
      }}
    />
  );
}
