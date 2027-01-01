import { newId } from "@/lib/model";
import type { Memory } from "../ui/hooks/memory";

export type Draft = { id: string; message: string; screenshot?: string };

export const emptyDraft: Draft = { id: "", message: "" };
/** What was written but not sent, kept while the planner is open. */
export type FeedbackDrafts = Memory<Draft>;

/** Something changed after a failed send is a new report, because the first one may have arrived. */
export const changed = (changes: Partial<Omit<Draft, "id">>) => ({ ...changes, id: newId() });
