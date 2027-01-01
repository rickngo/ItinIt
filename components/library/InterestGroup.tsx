import type { ActivityId } from "@/lib/model";
import { InterestButton } from "./InterestButton";
import type { Interest } from "./useActivityInterest";

export function InterestGroup({
  interest,
  activityId,
  name,
  disabled,
}: {
  interest: Interest;
  activityId: ActivityId;
  name?: string;
  disabled: boolean;
}) {
  return (
    <div
      className="popup-interest"
      role="group"
      aria-label={name ? "Interest in " + name : "Activity interest"}
    >
      <InterestButton
        people={interest.byActivity.get(activityId) ?? []}
        viewer={interest.viewer}
        name={name}
        disabled={disabled || interest.disabled}
        onToggle={() => void interest.toggle(activityId)}
      />
      {interest.error && <span role="alert">{interest.error}</span>}
    </div>
  );
}
