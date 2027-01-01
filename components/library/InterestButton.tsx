import { useId, useRef, useState } from "react";
import { Heart } from "lucide-react";
import type { ActivityInterest } from "@/lib/cloud";
import { hintDelayMs } from "../ui/windows/Hints";
import { useTimer } from "../ui/hooks/useTimer";
import { useTooltip } from "../ui/hooks/useTooltip";

function InterestHeart({ active, current = false }: { active: boolean; current?: boolean }) {
  return (
    <span className="interest-heart" data-current={current} data-active={active}>
      <Heart size={23} />
    </span>
  );
}

export function InterestButton({
  people,
  viewer,
  name,
  disabled,
  onToggle,
}: {
  people: ActivityInterest[];
  viewer: string;
  name?: string;
  disabled: boolean;
  onToggle: () => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const tooltipId = useId();
  const timer = useTimer();
  const [open, setOpen] = useState(false);
  const current = people.find((p) => p.userId === viewer);
  const others = people.filter((p) => p.userId !== viewer);
  const active = Boolean(current);
  const hasInterest = people.length > 0;
  const visibleOthers = others.slice(0, 3);
  const hiddenCount = others.length - visibleOthers.length;

  const wait = () => timer.start(() => setOpen(true), hintDelayMs);
  const close = () => {
    timer.stop();
    setOpen(false);
  };
  useTooltip(button, tooltip, open && hasInterest, close, "below", people.length);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={"interest-button" + (name ? " compact" : " detail-action")}
        aria-label={name ? "Interested in " + name : "Interested"}
        aria-pressed={active}
        aria-describedby={hasInterest ? tooltipId : undefined}
        data-hint={name && !hasInterest ? "Interested" : undefined}
        disabled={disabled}
        onClick={onToggle}
        onPointerEnter={(event) => {
          if (event.pointerType !== "touch") wait();
        }}
        onPointerLeave={(event) => {
          if (
            (event.relatedTarget instanceof Node && tooltip.current?.contains(event.relatedTarget)) ||
            event.currentTarget.matches(":focus-visible")
          )
            return;
          close();
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) wait();
        }}
        onBlur={(event) => {
          if (!event.currentTarget.matches(":hover") && !tooltip.current?.matches(":hover")) close();
        }}
      >
        {hasInterest ? (
          <span className="interest-stack" aria-hidden="true">
            <InterestHeart active={active} current />
            {visibleOthers.map((person) => (
              <InterestHeart key={person.userId} active />
            ))}
          </span>
        ) : (
          <Heart size={18} aria-hidden="true" />
        )}
        {hiddenCount > 0 && (
          <span className="interest-extra" aria-hidden="true">
            +{hiddenCount}
          </span>
        )}
        {!name && "Interested"}
      </button>
      {hasInterest && (
        <div
          ref={tooltip}
          id={tooltipId}
          popover="manual"
          role="tooltip"
          className="interest-tooltip"
          onPointerLeave={(event) => {
            if (
              !(event.relatedTarget instanceof Node && button.current?.contains(event.relatedTarget)) &&
              !button.current?.matches(":focus-visible")
            )
              close();
          }}
        >
          <strong>Interested</strong>
          <ul>
            {current && <li>You</li>}
            {others.map((person) => (
              <li key={person.userId}>{person.name}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
