import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { isCalendarDate } from "@/lib/legacy";
import type { LibrarySection } from "./Library";
import { libraryWidth, navigation, railWidth, timeGutter } from "./workspaceLayout";

export function useWorkspaceLayout(density: string) {
  const itinerary = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, editor: 0 });
  useLayoutEffect(() => {
    const board = itinerary.current;
    const stage = board?.parentElement;
    if (!board || !stage) return;
    const measure = () => {
      const width = document.documentElement.clientWidth;
      // Both measurements exclude the rail. The board includes the Library.
      const editor = board.clientWidth ? stage.clientWidth - board.clientWidth : 0;
      setSize(prev => prev.width === width && prev.editor === editor ? prev : { width, editor });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(board);
    return () => observer.disconnect();
  }, []);
  return {
    itinerary,
    navigation: navigation(size.width, density, size.editor),
    style: {
      "--library-width": libraryWidth(size.width) + "px",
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
    focus: (day: string) => setState(prev => ({ ...prev, day })),
    select: (section: LibraryType) => setState(prev => ({ ...prev, section })),
    toggle: () => compact ? setDrawer(!drawer) : setState(prev => ({ ...prev, collapsed: !prev.collapsed })),
    closeDrawer: () => setDrawer(false),
  };
}
