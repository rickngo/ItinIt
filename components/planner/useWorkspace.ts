import { useLayoutEffect, useMemo, useState } from "react";
import { isCalendarDate } from "@/lib/model";
import type { LibrarySection } from "../library/Library";
import { useScoped } from "../ui/useScoped";
import { useStored } from "../ui/useStored";
import { libraryWidth, navigation, railWidth, timeGutter } from "./workspaceLayout";

export function useWorkspaceLayout() {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const page = document.documentElement;
    const measure = () => setWidth(page.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, []);
  return {
    navigation: navigation(width),
    style: {
      "--library-width": libraryWidth(width) + "px",
      "--rail-width": railWidth + "px",
      "--time-gutter": timeGutter + "px",
    } as React.CSSProperties,
  };
}

export type LibraryType = LibrarySection | "all";
const sections: LibraryType[] = ["activity", "hotel", "transport", "all"];

type Preferences = {
  day: string;
  section: LibraryType;
  collapsed: boolean;
};

function read(value: string | null): Preferences {
  let stored: Record<string, unknown> = {};
  try {
    stored = JSON.parse(value ?? "{}") ?? {};
  } catch {
    /* Start over. */
  }
  const { day, collapsed, section } = stored;
  return {
    day: typeof day === "string" && isCalendarDate(day) ? day : "",
    collapsed: collapsed === true,
    section: sections.find((s) => s === section) ?? "activity",
  };
}

export function useWorkspace(key: string, compact: boolean) {
  const [drawer, setDrawer] = useScoped(key, false);
  const stored = useStored(key);
  const current = useMemo(() => read(stored.value), [stored.value]);
  const change = (update: (current: Preferences) => Partial<Preferences>) =>
    stored.save((value) => {
      const latest = read(value);
      return JSON.stringify({ ...latest, ...update(latest) });
    });

  return {
    day: current.day,
    section: compact && current.section === "all" ? "activity" : current.section,
    open: compact ? drawer : !current.collapsed,
    focus: (day: string) => void change(() => ({ day })),
    select: (section: LibraryType) => void change(() => ({ section })),
    toggle: () =>
      compact ? setDrawer(!drawer) : void change(({ collapsed }) => ({ collapsed: !collapsed })),
    closeDrawer: () => setDrawer(false),
  };
}
