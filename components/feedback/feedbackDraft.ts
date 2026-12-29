import { newId } from "@/lib/model";
import { createMemory } from "../ui/hooks/memory";

type Draft = { id: string; message: string; screenshot?: string };

export const emptyDraft: Draft = { id: "", message: "" };
export const feedbackDrafts = createMemory<Draft>();

/** Something changed after a failed send is a new report, because the first one may have arrived. */
export const changed = (changes: Partial<Omit<Draft, "id">>) => ({ ...changes, id: newId() });
