import { z } from "zod";

export const designs = {
  daybreak: "Daybreak",
  explorer: "Explorer",
  rosewood: "Rosewood",
};
export type Design = keyof typeof designs;

/** Choices that follow a person between devices. One that was never made is left out. */
export const accountSettings = z.object({
  // A theme that no longer exists counts as no choice.
  design: z
    .enum(Object.keys(designs) as [Design, ...Design[]])
    .optional()
    .catch(undefined),
  dark: z.boolean().optional(),
  illustration: z.boolean().optional(),
  homeZone: z.string().optional(),
  homeAirport: z.string().optional(),
});
export type AccountSettings = z.infer<typeof accountSettings>;
