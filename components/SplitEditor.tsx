"use client";

import { NewPlan } from "./NewPlan";
import { AttendanceDialog, EditPlans, MovePlans, PlansPreview, RemovePlan } from "./SplitModes";
import { useSplitForm } from "./useSplitForm";
import type { SplitFormProps } from "./useSplitForm";

/** Everything about separate plans, one question at a time. */
export default function SplitEditor(props: SplitFormProps) {
  const form = useSplitForm(props);
  const { initial, mode, path, visit } = form;
  if (visit && initial && (mode === "attendance" || mode === "independent"))
    return <AttendanceDialog form={form} initial={initial} visit={visit} />;
  if (initial && mode === "preview") return <PlansPreview form={form} initial={initial} />;
  if (initial && mode === "move") return <MovePlans form={form} initial={initial} />;
  if (initial && path && mode === "remove") return <RemovePlan form={form} initial={initial} path={path} />;
  if (initial && path && mode === "edit") return <EditPlans form={form} initial={initial} path={path} />;
  return <NewPlan form={form} />;
}
