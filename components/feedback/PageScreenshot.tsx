"use client";

import { Camera } from "lucide-react";
import type { useTask } from "../ui/hooks/useTask";
import { sure } from "@/lib/sure";

/** A browser refuses to open a data address in a tab of its own. */
function openLarge(picture: string) {
  const bytes = Uint8Array.from(atob(sure(picture.split(",")[1])), (c) => c.charCodeAt(0));
  window.open(URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })), "_blank");
}

export function PageScreenshot({
  picture,
  capture,
  disabled,
  take,
  remove,
}: {
  picture: string | undefined;
  capture: Pick<ReturnType<typeof useTask>, "busy" | "error">;
  disabled: boolean;
  take: () => void;
  remove: () => void;
}) {
  if (!picture)
    return (
      <div className="page-screenshot">
        <div>
          <button
            type="button"
            className="outline-new"
            autoFocus
            disabled={disabled || capture.busy}
            onClick={take}
          >
            <Camera size={16} aria-hidden="true" />
            {capture.busy ? "Taking screenshot…" : "Add screenshot of this page"}
          </button>
          {capture.error && <span role="alert">{capture.error}</span>}
        </div>
      </div>
    );
  return (
    <div className="page-screenshot">
      <button
        type="button"
        className="screenshot-picture"
        aria-label="Open screenshot"
        onClick={() => openLarge(picture)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- A small picture that is part of the data, so there is nothing to optimize. */}
        <img src={picture} alt="" />
      </button>
      <div>
        <strong role="status">Screenshot added</strong>
        <button
          type="button"
          className="activity-link"
          aria-label="Remove screenshot"
          autoFocus
          disabled={disabled}
          onClick={remove}
        >
          Remove
        </button>
      </div>
    </div>
  );
}
