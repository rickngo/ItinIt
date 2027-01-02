import { newId } from "@/lib/model";
import type { Memory } from "../ui/hooks/memory";

export type Draft = { id: string; message: string; screenshot?: string };

export const feedbackSent = "Feedback sent. Thank you!";

export const emptyDraft: Draft = { id: "", message: "" };
export type FeedbackDrafts = Memory<Draft>;

export const changed = (changes: Partial<Omit<Draft, "id">>) => ({ ...changes, id: newId() });
