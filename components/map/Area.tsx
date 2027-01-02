import type { Box } from "./boxes";

export const Area = ({ box: { left, top, right, bottom }, color }: { box: Box; color: string }) => (
  <rect
    className="map-area"
    x={left}
    y={top}
    width={Math.max(0, right - left)}
    height={Math.max(0, bottom - top)}
    style={{ color }}
  />
);
