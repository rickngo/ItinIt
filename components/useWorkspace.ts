import { useEffect, useState, useSyncExternalStore } from "react";
import { isCalendarDate } from "@/lib/legacy";
import type { LibrarySection } from "./Library";

const narrow = "(max-width: 730px)";
function subscribe(onChange: () => void) {
  const media = matchMedia(narrow);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

type Preferences = {
  day: string;
  section: LibrarySection;
  collapsed: boolean;
};
const defaults: Preferences = { day: "", section: "activity", collapsed: false };

export function useWorkspace(key: string) {
  const compact = useSyncExternalStore(subscribe, () => matchMedia(narrow).matches, () => false);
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

export function useAppearance() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    let preferred = matchMedia("(prefers-color-scheme: dark)").matches;
    try {
      const value = localStorage.getItem("itinit.appearance");
      if (value) preferred = value === "dark";
    } catch {}
    setDark(preferred);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    return () => { delete document.documentElement.dataset.theme; };
  }, [dark]);
  return {
    dark,
    toggle() {
      setDark(!dark);
      try {
        localStorage.setItem("itinit.appearance", dark ? "light" : "dark");
      } catch {}
    },
  };
}
