"use client";

import { catchError, type ErrorInfo } from "next/error";
import { useProblem } from "../hooks/useProblem";
import { PanelHeader } from "../../library/PanelHeader";
import { Dialog } from "./Dialog";
import "./part.css";

function Message({ name, error, retry }: { name: string; error: unknown; retry: () => void }) {
  useProblem(name, error);
  return (
    <div className="part-problem" role="alert">
      <strong>{name} couldn’t be shown</strong>
      <button className="outline-new" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

/** Keeps a crash to one part of the page. */
export const Part = catchError(({ name }: { name: string }, { error, reset }: ErrorInfo) => (
  <Message name={name} error={error} retry={reset} />
));

export const PanelPart = catchError(({ close }: { close: () => void }, { error, reset }: ErrorInfo) => (
  <section role="dialog" aria-modal="false" aria-label="Details" className="activity-panel visit-panel">
    <PanelHeader
      title=""
      close={() => {
        close();
        reset();
      }}
      disabled={false}
    />
    <Message name="These details" error={error} retry={reset} />
  </section>
));

export const DialogPart = catchError(({ close }: { close: () => void }, { error, reset }: ErrorInfo) => (
  <Dialog
    title="Something went wrong"
    onClose={() => {
      close();
      reset();
    }}
  >
    <Message name="This window" error={error} retry={reset} />
  </Dialog>
));
