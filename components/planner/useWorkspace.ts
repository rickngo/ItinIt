import { useEffect, useLayoutEffect, useState } from "react";
import { isCalendarDate } from "@/lib/model";
import type { LibrarySection } from "../library/Library";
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

type Preferences = {
  day: string;
  section: LibraryType;
  collapsed: boolean;
};
const defaults: Preferences = { day: "", section: "activity", collapsed: false };

export function useWorkspace(key: string, compact: boolean) {
  const [drawer, setDrawer] = useState(false);
  const [state, setState] = useState({ key: "", ...defaults });
  const current = state.key === key ? state : defaults;

  useEffect(() => {
    setDrawer(false);
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "{}");
      setState({
        key,
        day: isCalendarDate(stored.day) ? stored.day : "",
        collapsed: stored.collapsed === true,
        section: ["hotel", "transport", "all"].includes(stored.section) ? stored.section : "activity",
      });
    } catch {
      setState({ key, ...defaults });
    }
  }, [key]);
  useEffect(() => {
    if (state.key !== key) return;
    const { day, section, collapsed } = state;
    try {
      localStorage.setItem(key, JSON.stringify({ day, section, collapsed }));
    } catch {
      // Device preferences are optional, even when the trip lives in the cloud.
    }
  }, [key, state]);

  return {
    loaded: state.key === key,
    day: current.day,
    section: compact && current.section === "all" ? "activity" : current.section,
    open: compact ? drawer : !current.collapsed,
    focus: (day: string) => setState((prev) => ({ ...prev, day })),
    select: (section: LibraryType) => setState((prev) => ({ ...prev, section })),
    toggle: () =>
      compact ? setDrawer(!drawer) : setState((prev) => ({ ...prev, collapsed: !prev.collapsed })),
    closeDrawer: () => setDrawer(false),
  };
}
