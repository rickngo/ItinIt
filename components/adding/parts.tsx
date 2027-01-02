"use client";

import { later } from "../ui/later";
import { DialogProblem } from "../ui/windows/Part";

export const ImportWindow = later(async () => (await import("./mapList/ImportWindow")).ImportWindow, {
  problem: (problem, { onClose }) => <DialogProblem close={onClose} {...problem} />,
});

export const AddWindow = later(async () => (await import("./AddWindow")).AddWindow, {
  problem: (problem, { onClose }) => <DialogProblem close={onClose} {...problem} />,
});
