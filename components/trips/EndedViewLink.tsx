"use client";

import { useEffect } from "react";
import { askedViewLink } from "@/lib/address";
import { eraseViewCopy, readViewCopy } from "@/lib/viewCopy";
import { Welcome } from "./WelcomePage";

function useErasedCopy() {
  useEffect(() => {
    if (readViewCopy(askedViewLink())) eraseViewCopy();
  }, []);
}

export function EndedViewLink() {
  useErasedCopy();
  return (
    <Welcome>
      <h1>This link no longer works</h1>
      <p>Ask the trip’s owner for the current one.</p>
    </Welcome>
  );
}
