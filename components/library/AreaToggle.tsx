import { type AreaChoice, sameArea } from "./areaChoice";
import type { Values } from "./activityValues";

type Area = Pick<Values, "region" | "subRegion">;

export function AreaToggle({
  choice: { yours, googles },
  area,
  change,
}: {
  choice: AreaChoice;
  area: Area;
  change: (area: Area) => void;
}) {
  return (
    <div className="toggle footer-leading" role="group" aria-label="Region and subregion">
      <button type="button" aria-pressed={sameArea(area, yours)} onClick={() => change(yours)}>
        Yours
      </button>
      <button type="button" aria-pressed={sameArea(area, googles)} onClick={() => change(googles)}>
        Google’s
      </button>
    </div>
  );
}
