import { z } from "zod";

export const designs = {
  daybreak: "Daybreak",
  explorer: "Explorer",
  rosewood: "Rosewood",
  calm: "Calm (accessible)",
};
export type Design = keyof typeof designs;

export const accountSettings = z.object({
  // A theme that no longer exists counts as no choice.
  design: z
    .enum(Object.keys(designs) as [Design, ...Design[]])
    .optional()
    .catch(undefined),
  dark: z.boolean().optional(),
  illustration: z.boolean().optional(),
  homeAirport: z.string().optional(),
  skipParentWarning: z.boolean().optional(),
});
export type AccountSettings = z.infer<typeof accountSettings>;
