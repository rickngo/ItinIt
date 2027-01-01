"use client";

import { useEffect, useRef } from "react";
import { Camera } from "lucide-react";
import type { useTask } from "../ui/hooks/useTask";
import { sure } from "@/lib/sure";

// Outside: A browser refuses to open a data address in a tab of its own.
function addressOf(picture: string) {
  const bytes = Uint8Array.from(atob(sure(picture.split(",")[1])), (c) => c.charCodeAt(0));
  return URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
}

function useOpenLarge() {
  const opened = useRef<string[]>([]);
  useEffect(() => {
    const addresses = opened.current;
    return () => addresses.forEach((address) => URL.revokeObjectURL(address));
  }, []);
  return (picture: string) => {
    const address = addressOf(picture);
    opened.current.push(address);
    window.open(address, "_blank");
  };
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
  const openLarge = useOpenLarge();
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
