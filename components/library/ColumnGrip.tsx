import { useRef } from "react";
import { sure } from "@/lib/sure";

const step = 16;

export function ColumnGrip({ label, resize }: { label: string; resize: (width: number) => void }) {
  const from = useRef<{ x: number; width: number }>(undefined);
  const widthOf = (grip: HTMLElement) => sure(grip.parentElement).offsetWidth;
  return (
    <button
      className="column-grip"
      aria-label={"Resize " + label}
      data-hint="Drag to resize"
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        resize(widthOf(event.currentTarget) + (event.key === "ArrowLeft" ? -step : step));
      }}
      onPointerDown={(event) => {
        from.current = { x: event.clientX, width: widthOf(event.currentTarget) };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (from.current) resize(from.current.width + event.clientX - from.current.x);
      }}
      onLostPointerCapture={() => {
        from.current = undefined;
      }}
    />
  );
}
