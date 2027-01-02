"use client";

import { use, useEffect, useRef } from "react";
import { Check, MessageSquareWarning } from "lucide-react";
import { FeedbackNow } from "./feedbackNow";

function useInFront() {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = button.current;
    element?.showPopover();
    return () => element?.hidePopover();
  }, []);
  return button;
}

function LitButton({ open, sent }: { open: () => void; sent: boolean }) {
  const button = useInFront();
  const Icon = sent ? Check : MessageSquareWarning;
  return (
    <>
      <button
        ref={button}
        popover="manual"
        type="button"
        className="lit-feedback"
        data-keeps-open
        aria-label="Send feedback"
        data-hint="Send feedback"
        onClick={open}
      >
        <Icon size={16} aria-hidden="true" />
      </button>
      <span role="status">{sent && "Feedback sent"}</span>
    </>
  );
}

export function LitFeedback({ covers }: { covers: "every header" | "the phone’s header" }) {
  const now = use(FeedbackNow);
  if (!now || (covers === "the phone’s header" && !now.phone)) return null;
  return <LitButton open={now.open} sent={now.sent} />;
}
