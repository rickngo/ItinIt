"use client";

import { later } from "../ui/later";
import { DialogProblem } from "../ui/windows/Part";

export const AddWindow = later(async () => (await import("./AddWindow")).AddWindow, {
  problem: (problem, { onClose }) => <DialogProblem close={onClose} {...problem} />,
});
