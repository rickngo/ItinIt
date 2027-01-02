"use client";

import { later } from "../ui/later";
import { MapNotice } from "./MapNotice";

const problem = ({ retry }: { retry: () => void }) => (
  <MapNotice retry={retry}>The map couldn’t be shown.</MapNotice>
);

export const DayMap = later(async () => (await import("./DayMap")).DayMap, { problem });
export const ActivityMap = later(async () => (await import("./ActivityMap")).ActivityMap, { problem });
