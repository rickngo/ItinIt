import { createLucideIcon } from "lucide-react";

/** Lucide’s front train with a plus in the corner, like its calendar with a plus. */
export const TrainPlus = createLucideIcon("train-plus", [
  ["path", { d: "M8 3.1V7a4 4 0 0 0 8 0V3.1", key: "window" }],
  ["path", { d: "m9 15-1-1", key: "light" }],
  ["path", { d: "M13 19H9c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v2", key: "body" }],
  ["path", { d: "m8 19-2 3", key: "track" }],
  ["path", { d: "M16 19h6", key: "plus-across" }],
  ["path", { d: "M19 16v6", key: "plus-down" }],
]);

/** Lucide’s split arrows turned to run down, as time does in the calendar. */
export const SplitDown = createLucideIcon("split-down", [
  ["path", { d: "M8 21H3v-5", key: "left-head" }],
  ["path", { d: "M16 21h5v-5", key: "right-head" }],
  ["path", { d: "M12 2v8.3a4 4 0 0 0 1.172 2.872L21 21", key: "stem" }],
  ["path", { d: "m9 15-6 6", key: "branch" }],
]);
