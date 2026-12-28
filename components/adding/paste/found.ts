import type { HotelStay } from "@/lib/model";
import type { LegDraft } from "../../transport/journeyDraft";

export type StayFields = Pick<HotelStay, "checkIn" | "checkOut"> & {
  name: string;
  type?: string;
  address: string;
  policyIn?: string;
  policyOut?: string;
  deadline?: string;
  reference: string;
};
export type FoundStay = { id: string; kind: "stay"; picked: boolean; stay: StayFields };
export type FoundTransport = {
  id: string;
  kind: "transport";
  picked: boolean;
  leg: LegDraft;
  connects: boolean;
  modeKnown: boolean;
};
export type Found = FoundStay | FoundTransport;

export type Paste = {
  text: string;
  read?: string;
  found: Found[];
  cutOff: boolean;
  step: "reply" | "found" | "fix";
  opened?: string;
};
export const emptyPaste: Paste = { text: "", found: [], cutOff: false, step: "reply" };
