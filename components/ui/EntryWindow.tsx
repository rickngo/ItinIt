"use client";

import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import type { useDetailsDraft } from "../library/activityDetails";
import { DetailWindow } from "./DetailLine";
import { clearMarks, markField } from "./markField";
import { message } from "./message";

/** Something wrong in one field, which the window then points at. */
export class FieldProblem extends Error {
  constructor(
    readonly field: string | undefined,
    message: string,
  ) {
    super(message);
  }
}

/** A window that edits one stay or journey. Its error stays until the values are right or put back. */
export function EntryWindow({
  label,
  dirty,
  ready,
  shared,
  wrong,
  close,
  keep,
  children,
}: {
  label: string;
  dirty: boolean;
  /** Opened filled in: Done keeps that as it is, and a click elsewhere doesn’t. */
  ready?: boolean;
  /** What the window also changes about the saved place itself. */
  shared?: ReturnType<typeof useDetailsDraft>;
  /** Something to correct that is known as it opens. */
  wrong?: { field?: string; error: string };
  close: () => void;
  /** Saves what was entered and closes the window, or throws what is wrong. */
  keep: () => Promise<void> | void;
  children: ReactNode;
}) {
  const [error, setError] = useState(wrong?.error ?? "");
  const errorId = useId();
  const [opened] = useState(wrong);
  const start = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (opened) markField(start.current?.closest("form"), opened.field, errorId);
  }, [opened, errorId]);
  return (
    <DetailWindow
      label={label}
      dirty={dirty || !!shared?.dirty}
      error={error}
      errorId={errorId}
      close={close}
      done={async (form, leaving) => {
        clearMarks(form, errorId);
        setError("");
        try {
          if (dirty || (ready && !leaving)) await keep();
          else close();
          shared?.commit(leaving);
        } catch (e) {
          setError(message(e, "Couldn’t save this. Try again."));
          if (e instanceof FieldProblem) markField(form, e.field, errorId);
        }
      }}
    >
      {opened && <div ref={start} hidden />}
      {children}
    </DetailWindow>
  );
}
