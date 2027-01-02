"use client";

import { later } from "../ui/later";
import { DialogProblem } from "../ui/windows/Part";
import { MapNotice } from "./MapNotice";

const problem = ({ retry }: { retry: () => void }) => (
  <MapNotice retry={retry}>The map couldn’t be shown.</MapNotice>
);

export const DayMap = later(async () => (await import("./DayMap")).DayMap, { problem });
export const EditOnMap = later(async () => (await import("./EditOnMap")).EditOnMap, {
  problem: (problem, { close }) => <DialogProblem close={close} {...problem} />,
});
export const ActivityMap = later(async () => (await import("./ActivityMap")).ActivityMap, { problem });
