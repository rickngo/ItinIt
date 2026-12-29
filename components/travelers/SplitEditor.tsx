"use client";

import { NewPlan } from "./NewPlan";
import { EditPlans } from "./EditPlans";
import { AttendanceDialog, EndPlans } from "./SplitModes";
import { type SplitFormProps, useSplitForm } from "./useSplitForm";

export default function SplitEditor(props: SplitFormProps) {
  const form = useSplitForm(props);
  const { initial } = props;
  const { visit } = form;
  const { mode } = form.draft;
  if (visit && initial && (mode === "attendance" || mode === "independent"))
    return <AttendanceDialog form={form} initial={initial} visit={visit} />;
  if (initial && mode === "edit") return <EditPlans form={form} initial={initial} />;
  if (initial && mode === "end") return <EndPlans form={form} initial={initial} />;
  return <NewPlan form={form} />;
}
