import { StickyNote } from "lucide-react";
import type { ComponentProps } from "react";
import { DetailLine } from "./DetailLine";

export const NotesLine = (
  props: Pick<ComponentProps<typeof DetailLine>, "text" | "expanded" | "disabled" | "onOpen" | "children">,
) => <DetailLine label="Notes" icon={<StickyNote size={16} />} {...props} />;
