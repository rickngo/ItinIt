import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import type { AddWindowState } from "./useAddWindow";
import { WindowForm } from "./WindowForm";

export type WindowStep = {
  back?: string;
  goBack?: () => void;
  main?: string;
  waiting?: boolean;
  submit: () => void;
  content: ReactNode;
};

export function StepsWindow({
  shown: { back, goBack, main, waiting, submit, content },
  ...window
}: {
  state: AddWindowState;
  anchor: string;
  label: string;
  step: string;
  error: string;
  errorId: string;
  leave: () => void;
  shown: WindowStep;
}) {
  return (
    <WindowForm
      {...window}
      steady
      footer={
        main && (
          <button className="primary" disabled={waiting}>
            {main}
          </button>
        )
      }
      submit={submit}
    >
      {back && (
        <button type="button" className="add-back" onClick={goBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          {back}
        </button>
      )}
      {content}
    </WindowForm>
  );
}
