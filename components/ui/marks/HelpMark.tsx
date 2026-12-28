import { CircleQuestionMark } from "lucide-react";

export function HelpMark({ children }: { children: string }) {
  return <CircleQuestionMark size={14} className="help-mark" role="img" tabIndex={0} aria-label={children} />;
}
