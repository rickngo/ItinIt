"use client";

import type { TripSection } from "@/lib/address";
import { sendFeedback } from "@/lib/cloud";
import { useMemory } from "../ui/hooks/memory";
import { usePreload } from "../ui/hooks/usePreload";
import { useTask } from "../ui/hooks/useTask";
import { Dialog } from "../ui/windows/Dialog";
import { capturePage, loadCapture } from "./capturePage";
import { changed, emptyDraft, type FeedbackDrafts } from "./feedbackDraft";
import { FeedbackNow } from "./feedbackNow";
import { PageScreenshot } from "./PageScreenshot";

export function SendFeedback({
  drafts,
  trip,
  section,
  close,
  done,
}: {
  drafts: FeedbackDrafts;
  trip: string;
  section: TripSection;
  close: () => void;
  done: () => void;
}) {
  const [draft, change] = useMemory(drafts, "feedback", emptyDraft);
  const { busy, error, run } = useTask();
  const capture = useTask();
  const waiting = busy || capture.busy;
  usePreload(loadCapture);
  const discard = () => change({ ...emptyDraft, screenshot: undefined });
  return (
    <FeedbackNow.Provider value={null}>
      <Dialog
        title="Send feedback"
        onClose={() => {
          if (!busy) close();
        }}
      >
        <form
          className="form"
          noValidate
          aria-busy={busy}
          onSubmit={(e) => {
            e.preventDefault();
            if (waiting || !draft.message.trim()) return;
            void run(async () => {
              await sendFeedback({ ...draft, trip, section });
              discard();
              done();
            });
          }}
        >
          <label>
            What happened, or what’s your idea?
            <textarea
              data-autofocus
              className="feedback-message"
              maxLength={5000}
              value={draft.message}
              disabled={busy}
              onChange={(e) => change(changed({ message: e.target.value }))}
            />
          </label>
          <PageScreenshot
            picture={draft.screenshot}
            capture={capture}
            disabled={busy}
            take={() => void capture.run(async () => change(changed({ screenshot: await capturePage() })))}
            remove={() => change(changed({ screenshot: undefined }))}
          />
          <div className="feedback-note">
            {error ? (
              <p role="alert" className="error">
                {error}
              </p>
            ) : (
              <p>Feel free to ping Rick that you’ve sent feedback.</p>
            )}
          </div>
          <footer>
            <button
              className="outline-new"
              type="button"
              disabled={waiting}
              onClick={() => {
                discard();
                close();
              }}
            >
              Cancel
            </button>
            <button className="primary" disabled={waiting || !draft.message.trim()}>
              {busy ? "Sending…" : "Send"}
            </button>
          </footer>
        </form>
      </Dialog>
    </FeedbackNow.Provider>
  );
}
