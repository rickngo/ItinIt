"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { bookingPrompt } from "@/lib/bookingFormat";

export function PasteReply({
  text,
  change,
  failed,
}: {
  text: string;
  change: (text: string) => void;
  failed: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const Icon = copied ? Check : Copy;
  async function copy() {
    try {
      await navigator.clipboard.writeText(bookingPrompt);
      setCopied(true);
    } catch {
      failed();
    }
  }
  return (
    <div className="form add-fields numbered-steps paste-reply">
      <div>
        <span id="paste-prompt">1. Give your AI this prompt and your booking</span>
        <button
          type="button"
          className="outline-new"
          data-first
          aria-describedby="paste-prompt"
          onClick={() => void copy()}
        >
          <Icon size={16} aria-hidden="true" />
          <span role="status">{copied ? "Copied" : "Copy prompt"}</span>
        </button>
      </div>
      <label>
        2. Paste its reply
        <textarea
          data-field="reply"
          spellCheck={false}
          value={text}
          onChange={(event) => change(event.target.value)}
        />
      </label>
    </div>
  );
}
