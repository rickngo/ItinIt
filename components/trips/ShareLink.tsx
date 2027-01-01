"use client";

import { useState } from "react";
import { Copy, Link2 } from "lucide-react";

export function ShareLink({
  name,
  note,
  url,
  pending,
  run,
  copy,
  create,
  reset,
  turnOff,
}: {
  name: string;
  note: string;
  url: string | undefined;
  pending: boolean;
  run: (action: () => Promise<string | void>) => Promise<void>;
  copy: (text: string, done: string) => void;
  create: () => Promise<void>;
  reset: () => Promise<void>;
  turnOff: () => Promise<void>;
}) {
  const [resetting, setResetting] = useState(false);
  return (
    <section className="share-link" aria-label={name}>
      <h3>{name}</h3>
      <p>{note}</p>
      <input
        readOnly
        aria-label={name}
        disabled={!url}
        placeholder={url === undefined ? "" : "Off"}
        value={url ?? ""}
        onFocus={(e) => e.target.select()}
      />
      {resetting ? (
        <div className="buttons" role="group" aria-label={"Reset " + name.toLowerCase()}>
          <span>The current link will stop working.</span>
          <button className="outline-new" disabled={pending} onClick={() => setResetting(false)}>
            Cancel
          </button>
          <button
            className="outline-new"
            disabled={pending}
            onClick={() =>
              void run(async () => {
                await reset();
                setResetting(false);
                return "New link created.";
              })
            }
          >
            Reset link
          </button>
        </div>
      ) : url ? (
        <div className="buttons">
          <button className="outline-new" disabled={pending} onClick={() => copy(url, name + " copied.")}>
            <Copy size={16} />
            Copy link
          </button>
          <button className="outline-new" disabled={pending} onClick={() => setResetting(true)}>
            Reset link…
          </button>
          <button
            className="outline-new"
            disabled={pending}
            onClick={() =>
              void run(async () => {
                await turnOff();
                return name + " turned off.";
              })
            }
          >
            Turn off
          </button>
        </div>
      ) : (
        <div className="buttons">
          <button
            className="outline-new"
            disabled={pending || url === undefined}
            onClick={() => void run(create)}
          >
            <Link2 size={16} />
            Create link
          </button>
        </div>
      )}
    </section>
  );
}
