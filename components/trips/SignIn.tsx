"use client";

import { useState } from "react";
import { cloudConfigured } from "@/lib/cloud/config";
import { ConnectionError } from "@/lib/cloud/errors";
import { usePreload } from "../ui/hooks/usePreload";
import { message } from "../ui/message";
import { Welcome } from "./WelcomePage";

const loadCloud = () =>
  import("@/lib/cloud").catch((cause: unknown) => {
    throw new ConnectionError({ cause });
  });

export function SignIn({ title = "Plan your trips together" }: { title?: string }) {
  const [error, setError] = useState("");
  usePreload(loadCloud);
  const start = async () => (await loadCloud()).signInGoogle();
  return (
    <Welcome>
      <h1>{title}</h1>
      {cloudConfigured ? (
        <>
          <button
            className="primary"
            onClick={() => void start().catch((e: unknown) => setError(message(e)))}
          >
            Continue with Google
          </button>
          <small>Google’s page will show a supabase.co address. That’s expected.</small>
        </>
      ) : (
        <p>Sign-in isn’t set up on this site yet.</p>
      )}
      {error && <p role="alert">{error}</p>}
    </Welcome>
  );
}
