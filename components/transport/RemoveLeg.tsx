import { Trash2 } from "lucide-react";

export function RemoveLeg({ disabled, remove }: { disabled?: boolean; remove: () => void }) {
  return (
    <button
      type="button"
      className="icon leg-remove"
      aria-label="Remove this leg"
      data-hint="Remove this leg"
      disabled={disabled}
      onClick={remove}
    >
      <Trash2 size={16} aria-hidden="true" />
    </button>
  );
}
