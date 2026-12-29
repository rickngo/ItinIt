"use client";

import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { Swallow } from "./TripArtwork";
import "./welcome.css";

export function Welcome({ children }: { children: ReactNode }) {
  return (
    <main className="planner welcome">
      <div className="wordmark">
        <Swallow />
      </div>
      <div className="welcome-body">{children}</div>
    </main>
  );
}

export function Opening() {
  return (
    <Welcome>
      <p role="status" className="welcome-status">
        <LoaderCircle size={16} aria-hidden="true" /> Opening your trips…
      </p>
    </Welcome>
  );
}

export function Unavailable({
  title = "Your trips didn’t load",
  message,
  retry,
}: {
  title?: string;
  message: string;
  retry: () => void | Promise<void>;
}) {
  return (
    <Welcome>
      <h1>{title}</h1>
      <p role="alert">{message}</p>
      <button className="primary" onClick={() => void retry()}>
        Try again
      </button>
    </Welcome>
  );
}

export const NotLoaded = ({ retry }: { retry: () => void }) => (
  <Unavailable message="Couldn’t connect. Check your connection and try again." retry={retry} />
);
