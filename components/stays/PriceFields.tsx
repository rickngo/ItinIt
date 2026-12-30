"use client";

import { useId } from "react";
import type { NightlyPrice, StayOption } from "@/lib/model";

type QuoteBasis = NonNullable<StayOption["quote"]>["basis"];

export const taxesLabel = (fees: NightlyPrice["fees"]) =>
  fees === "unknown" ? "" : fees === "extra" ? " · Taxes extra" : " · Taxes included";

export function PriceFields({
  amount,
  setAmount,
  currency,
  setCurrency,
  fees,
  setFees,
  basis,
  setBasis,
  priceLabel = "Price",
  priceField = "price",
  currencyField = "currency",
  invalidField,
  errorId,
}: {
  amount: string;
  setAmount: (value: string) => void;
  currency: string;
  setCurrency: (value: string) => void;
  fees: NightlyPrice["fees"];
  setFees: (value: NightlyPrice["fees"]) => void;
  basis?: QuoteBasis;
  setBasis?: (value: QuoteBasis) => void;
  priceLabel?: string;
  priceField?: string;
  currencyField?: string;
  invalidField?: string;
  errorId?: string;
}) {
  const currencies = useId();
  const problem = (field: string) => ({
    "aria-invalid": invalidField === field || undefined,
    "aria-describedby": invalidField === field ? errorId : undefined,
  });
  const feesSelect = (
    <label>
      Taxes and fees
      <select value={fees} onChange={(event) => setFees(event.target.value as NightlyPrice["fees"])}>
        <option value="unknown">Unknown</option>
        <option value="included">Included</option>
        <option value="extra">Extra</option>
      </select>
    </label>
  );
  return (
    <>
      <div className="fields">
        <label>
          {priceLabel}
          <input
            type="number"
            step="any"
            min="0"
            data-field={priceField}
            placeholder="Optional"
            value={amount}
            {...problem(priceField)}
            onChange={(event) => setAmount(event.target.value)}
          />
        </label>
        <label>
          Currency
          <input
            data-field={currencyField}
            list={currencies}
            placeholder="USD"
            maxLength={3}
            value={currency}
            {...problem(currencyField)}
            onChange={(event) => setCurrency(event.target.value.toUpperCase())}
          />
        </label>
        <datalist id={currencies}>
          {Intl.supportedValuesOf("currency").map((code) => (
            <option key={code}>{code}</option>
          ))}
        </datalist>
      </div>
      {basis && setBasis ? (
        <div className="fields">
          <label>
            Rate
            <select value={basis} onChange={(event) => setBasis(event.target.value as QuoteBasis)}>
              <option value="total">Total</option>
              <option value="nightly">Per night</option>
            </select>
          </label>
          {feesSelect}
        </div>
      ) : (
        feesSelect
      )}
    </>
  );
}
