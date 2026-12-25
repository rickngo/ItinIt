import { BadgeAlert, BadgeCheck } from "lucide-react";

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
