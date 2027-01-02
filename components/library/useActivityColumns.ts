import { usePreference } from "../ui/hooks/usePreference";
import { type ActivityGroup, type Column, columns, columnSettings, initialColumns } from "./activityRows";
import { keysOf } from "@/lib/keysOf";

const sizes = {
  name: "minmax(165px,1.7fr)",
  region: "minmax(103px,1fr)",
  category: "minmax(110px,1fr)",
  duration: "var(--duration-width, 98px)",
  interest: "var(--interest-width, 108px)",
  status: "minmax(140px,1.1fr)",
};
const keys = keysOf(columns);

export function useActivityColumns(viewer: string, field: ActivityGroup) {
  const { value, save, change, retry, error } = usePreference(
    "itinit.columns.activities." + viewer,
    columnSettings,
    initialColumns,
  );
  const { widths, hidden } = value;
  const visible = keys.filter((k) => !hidden.includes(k));
  return {
    visible,
    optional: keys.slice(1).map((key) => ({ key, shown: !hidden.includes(key) })),
    tracks: visible.map((k) => (widths[k] ? widths[k] + "px" : sizes[k])).join(" ") + " 44px",
    headers: {
      ...columns,
      region: field === "region" ? "Subregion" : field === "subRegion" ? "Region" : "Location",
      category: field === "category" ? "Subcategory" : "Category",
    },
    toggle: (key: Column) =>
      change((now) => ({
        ...now,
        hidden: [...now.hidden.filter((h) => h !== key), ...(hidden.includes(key) ? [] : [key])],
      })),
    resize: (key: Column, width: number) =>
      change((now) => ({
        ...now,
        widths: { ...now.widths, [key]: Math.max(key === "name" ? 160 : 98, Math.min(width, 580)) },
      })),
    reset: () => save(initialColumns),
    failed: !!error,
    retry,
  };
}
export type ActivityColumns = ReturnType<typeof useActivityColumns>;
