import { noteProblem } from "./problems";

type Names = Record<string, string>;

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
