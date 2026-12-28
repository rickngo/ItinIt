import { ClipboardPaste } from "lucide-react";

export function PasteRow({ start }: { start: () => void }) {
  return (
    <button type="button" className="add-choice" onClick={start}>
      <ClipboardPaste size={16} aria-hidden="true" />
      <span>Paste booking</span>
    </button>
  );
}
