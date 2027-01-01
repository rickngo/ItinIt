import { z } from "zod";

export const priceAmount = z.number().nonnegative().lt(1e12);
export const currencyCode = z.string().regex(/^[A-Z]{3}$/);

export function priceProblem(amount: string, currency: string) {
  const typed = amount.trim();
  if (!typed) return;
  if (!priceAmount.safeParse(Number(typed)).success)
    return { field: "amount" as const, problem: "Enter a price." };
  if (!currencyCode.safeParse(currency.trim()).success)
    return { field: "currency" as const, problem: "Enter a three-letter currency, such as JPY." };
}
