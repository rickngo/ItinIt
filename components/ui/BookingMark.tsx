import { BadgeAlert, BadgeCheck } from "lucide-react";

/**
 * The one mark for a booking, on every screen. It turns into a warning when the plan
 * no longer matches the reservation. Give it a label wherever no words stand beside it.
 */
export function BookingMark({ mismatch, label }: { mismatch?: boolean; label?: string }) {
  const Icon = mismatch ? BadgeAlert : BadgeCheck;
  return (
    <span
      className="booking-mark"
      data-mismatch={!!mismatch}
      data-hint={label}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <Icon size={16} />
    </span>
  );
}
