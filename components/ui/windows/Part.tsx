"use client";

import { catchError, type ErrorInfo } from "next/error";
import { useProblem } from "../hooks/useProblem";
import { PanelHeader } from "../../library/PanelHeader";
import { Dialog } from "./Dialog";
import "./part.css";

function PartProblem({ name, error, retry }: { name: string; error: unknown; retry: () => void }) {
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
  <PartProblem name={name} error={error} retry={reset} />
));

type Closed = { close: () => void; retry: () => void; error: unknown };

export const PanelProblem = ({ close, ...problem }: Closed) => (
  <section role="dialog" aria-modal="false" aria-label="Details" className="activity-panel visit-panel">
    <PanelHeader title="" close={close} disabled={false} />
    <PartProblem name="These details" {...problem} />
  </section>
);

export const DialogProblem = ({ close, ...problem }: Closed) => (
  <Dialog title="Something went wrong" onClose={close}>
    <PartProblem name="This window" {...problem} />
  </Dialog>
);

const closing = ({ close }: { close: () => void }, { error, reset }: ErrorInfo): Closed => ({
  error,
  retry: reset,
  close: () => {
    close();
    reset();
  },
});

export const PanelPart = catchError((props: { close: () => void }, info: ErrorInfo) => (
  <PanelProblem {...closing(props, info)} />
));

export const DialogPart = catchError((props: { close: () => void }, info: ErrorInfo) => (
  <DialogProblem {...closing(props, info)} />
));
