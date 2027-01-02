"use client";

import { Import } from "lucide-react";
import { mapConfigured } from "@/lib/map/key";
import { useAnchoredWindow } from "../../ui/hooks/useAnchoredWindow";
import { ImportWindow } from "../parts";

const label = "Import Google Maps list";

export function ImportButton({ disabled }: { disabled: boolean }) {
  const importing = useAnchoredWindow("--import");
  if (!mapConfigured) return null;
  return (
    <>
      <button
        type="button"
        className="icon add-button"
        aria-label={label}
        data-hint={label}
        disabled={disabled}
        style={importing.style}
        {...importing.button}
      >
        <Import size={16} aria-hidden="true" />
      </button>
      {importing.open && <ImportWindow anchor={importing.anchor} onClose={importing.close} />}
    </>
  );
}
