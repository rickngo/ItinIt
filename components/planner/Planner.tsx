"use client";

import { type ReactNode, useState } from "react";
import { askedInvite } from "@/lib/address";
import { cloudConfigured } from "@/lib/cloud/config";
import { mayBeSignedIn } from "@/lib/cloud/signedIn";
import { keepOfflineShell } from "../trips/offlineShell";
import { SignIn } from "../trips/SignIn";
import { NotLoaded, Opening } from "../trips/WelcomePage";
import { useOnDevice } from "../ui/hooks/useOnDevice";
import { usePreload } from "../ui/hooks/usePreload";
import { later } from "../ui/later";
import { useAppearance } from "./layout/Appearance";

function InOwnDesign({ children }: { children: ReactNode }) {
  useAppearance(null);
  return children;
}

const SignedInPlanner = later(async () => (await import("./SignedInPlanner")).SignedInPlanner, {
  waiting: (
    <InOwnDesign>
      <Opening />
    </InOwnDesign>
  ),
  problem: ({ retry }) => (
    <InOwnDesign>
      <NotLoaded retry={retry} />
    </InOwnDesign>
  ),
});

function SignedOut() {
  usePreload(keepOfflineShell);
  return (
    <InOwnDesign>
      <SignIn />
    </InOwnDesign>
  );
}

function Start() {
  const [account] = useState(() => cloudConfigured && (mayBeSignedIn() || !!askedInvite()));
  return account ? <SignedInPlanner /> : <SignedOut />;
}

/** The page for someone who isn't known to have an account. The planner loads only when they do. */
export default function Planner() {
  return useOnDevice() ? <Start /> : <Opening />;
}
