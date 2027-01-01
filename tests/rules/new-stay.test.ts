import { expect, test } from "vitest";
import type { VisitEditor } from "../../components/planner/panels/useVisitPanels";
import {
  changeNewStay,
  enteredStay,
  type NewStayDraft,
  openNewStay,
  pickPlaceToStay,
  renamePlaceToStay,
  settleNewStay,
} from "../../components/stays/newStayDraft";
import { blankItem } from "../../components/ui/items";
import { priceProblem } from "../../lib/price";
import { firstOf, sure } from "../../lib/sure";
import { lisbon, save } from "../trips";

const saved = save(lisbon("New stay"), "stay", "Casa Azul", "Pensão Lua");
const base = {
  ...saved,
  activities: saved.activities.map((place, i) => ({
    ...place,
    nightlyPrice: { amount: 100 + i, currency: "EUR", fees: "included" as const },
  })),
};
const [azul, lua] = [firstOf(base.activities).id, sure(base.activities[1]).id];
const editor: VisitEditor = {
  kind: "item",
  fresh: true,
  base,
  initial: blankItem("2027-05-05", null, "stay"),
};
const quotes = ({ plan }: NewStayDraft) => plan.stay.options.map(({ quote }) => quote?.amount);
const empty = openNewStay(editor);

test("picking a place to stay fills in its saved price, and another one swaps it", () => {
  expect(quotes(empty)).toEqual([undefined]);
  const first = pickPlaceToStay(empty, editor, azul);
  expect(quotes(first)).toEqual([100]);
  expect(first.plan).toMatchObject({ added: [], stay: { primaryActivityId: azul } });
  expect(quotes(pickPlaceToStay(first, editor, lua))).toEqual([101]);
});

test("a typed price stays when the place to stay changes", () => {
  const picked = pickPlaceToStay(empty, editor, azul);
  const option = firstOf(picked.plan.stay.options);
  const typed = { ...option, quote: { ...sure(option.quote), amount: 80 } };
  const draft = changeNewStay(picked, editor, {
    ...picked.plan,
    stay: { ...picked.plan.stay, options: [typed] },
  });
  expect(quotes(pickPlaceToStay(draft, editor, lua))).toEqual([80]);
  expect(quotes(renamePlaceToStay(draft, "Casa Nova"))).toEqual([80]);
});

test("new dates move a filled-in price along, and leave a typed one on its old dates", () => {
  const picked = pickPlaceToStay(empty, editor, azul);
  const longer = { ...picked.plan, stay: { ...picked.plan.stay, checkOut: "2027-05-08" } };
  const quote = (draft: NewStayDraft) => firstOf(draft.plan.stay.options).quote;
  expect(quote(changeNewStay(picked, editor, longer))?.dates.checkOut).toBe("2027-05-08");
  expect(quote(changeNewStay({ ...picked, prefilled: new Set() }, editor, longer))?.dates.checkOut).toBe(
    "2027-05-06",
  );
});

test("a typed name that one saved place has picks that place, and any other name makes a new one", () => {
  const typed = renamePlaceToStay(empty, " casa azul ");
  expect(typed.plan.added).toHaveLength(1);
  expect(settleNewStay(typed, editor).plan).toMatchObject({ added: [], stay: { primaryActivityId: azul } });
  const other = renamePlaceToStay(pickPlaceToStay(empty, editor, azul), "Casa Nova");
  expect(settleNewStay(other, editor).plan.added).toMatchObject([{ title: "Casa Nova" }]);
  expect(quotes(other)).toEqual([undefined]);
});

test("choosing everybody saves no list of guests", () => {
  expect(enteredStay(empty, { ...editor, guests: base.travelers.map((t) => t.id) }).stay.travelerIds).toBe(
    undefined,
  );
});

test("a price needs an amount of zero or more and a currency of three capitals, and no amount means no price", () => {
  expect(priceProblem(" ", "")).toBeUndefined();
  expect(priceProblem("0", "EUR")).toBeUndefined();
  expect([priceProblem("-1", "EUR"), priceProblem("ten", "EUR")].map((p) => p?.field)).toEqual([
    "amount",
    "amount",
  ]);
  expect(priceProblem("10", "euro")?.field).toBe("currency");
});
