import { useState } from "react";
import { expect, test, vi } from "vitest";
import { useListener } from "../../components/ui/hooks/useListener";
import { render, waitFor } from "./app";

test("something that just closed no longer hears a press, however soon it comes", async () => {
  const heard = vi.fn();
  const pressed = vi.fn(() => document.dispatchEvent(new Event("pointerdown")));
  let close = () => {};
  function Open() {
    useListener("document", "pointerdown", heard);
    return <p>Open</p>;
  }
  function Page() {
    const [open, setOpen] = useState(true);
    close = () => setOpen(false);
    return open && <Open />;
  }
  render(<Page />);
  const closing = new MutationObserver(pressed);
  closing.observe(document.body, { childList: true, subtree: true });
  setTimeout(close);
  await waitFor(() => expect(pressed).toHaveBeenCalled());
  closing.disconnect();
  expect(heard).not.toHaveBeenCalled();
});
