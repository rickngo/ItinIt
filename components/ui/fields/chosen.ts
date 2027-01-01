import type { ChangeEvent } from "react";
import { sure } from "@/lib/sure";

export const chosen = <T extends string>({ target }: ChangeEvent<HTMLSelectElement>, options: readonly T[]) =>
  sure(options.find((option) => option === target.value));
