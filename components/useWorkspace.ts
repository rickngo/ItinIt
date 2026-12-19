import { useEffect, useState, useSyncExternalStore } from "react";
import { isCalendarDate } from "@/lib/legacy";
import type { LibrarySection } from "./Library";

const narrow = "(max-width: 730px)";
const wrap = "(max-width: 1000px)";
function subscribe(onChange: () => void) {
  const queries = [matchMedia(narrow), matchMedia(wrap)];
  queries.forEach(media => media.addEventListener("change", onChange));
  return () => queries.forEach(media => media.removeEventListener("change", onChange));
}

function headerLayout() {
  return matchMedia(narrow).matches ? "compact" : matchMedia(wrap).matches ? "wrapped" : "wide";
}

type Preferences = {
  day: string;
  section: LibrarySection;
  collapsed: boolean;
};
const defaults: Preferences = { day: "", section: "activity", collapsed: false };

export function useWorkspace(key: string) {
  const header = useSyncExternalStore(subscribe, headerLayout, () => "wide");
  const compact = header === "compact";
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
        section: ["hotel", "transport"].includes(stored.section) ? stored.section : "activity",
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
    header,
    loaded: state.key === key,
    day: current.day,
    section: current.section,
    open: compact ? drawer : !current.collapsed,
    focus: (day: string) => setState(prev => ({ ...prev, day })),
    select: (section: LibrarySection) => setState(prev => ({ ...prev, section })),
    toggle: () => compact ? setDrawer(!drawer) : setState(prev => ({ ...prev, collapsed: !prev.collapsed })),
    closeDrawer: () => setDrawer(false),
  };
}
