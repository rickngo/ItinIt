import { noteProblem } from "./problems";

type Names = Record<string, string>;

/** A list that loads when something first needs it, because it is too large for every visit. Later calls try again. */
function listOf(ask: () => Promise<{ default: Names }>) {
  let names: Names | undefined;
  return {
    now: () => names,
    async load() {
      try {
        names ??= (await ask()).default;
      } catch (e) {
        noteProblem("Airports", e);
      }
    },
  };
}

export const airportCities = listOf(() => import("./data/airport-cities.json"));
export const airportZones = listOf(() => import("./data/airport-zones.json"));
