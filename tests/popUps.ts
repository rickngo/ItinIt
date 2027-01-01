/** What pop-ups and dialogs do here. It runs in a real browser and in the simulated page, which must agree. */
export async function popUpBehavior() {
  const host = document.createElement("div");
  host.innerHTML = `
    <button id="opener" popovertarget="first">Open</button><button id="other">Other</button>
    <div id="first" popover="auto"><input id="field" autofocus><div id="inner" popover="auto"><button id="deep">Deep</button></div></div>
    <div id="second" popover="auto"><button id="plain">Plain</button></div>
    <div id="manual" popover="manual"><button id="stays">Stays</button></div>
    <dialog id="dialog"><button id="in-dialog">In</button></dialog>`;
  document.body.append(host);
  const find = (id: string) => document.getElementById(id)!;
  const popups = ["first", "inner", "second", "manual"];
  const events: string[] = [];
  for (const id of popups)
    find(id).addEventListener("toggle", (event) => events.push(`${id} ${(event as ToggleEvent).newState}`));
  find("dialog").addEventListener("close", () => events.push("dialog closed"));
  const told: string[] = [];
  // A browser tells about a change only after the script that made it.
  async function after(step: string, act: () => void) {
    act();
    await new Promise((done) => setTimeout(done, 60));
    const open = popups.filter((id) => find(id).matches(":popover-open"));
    if (find("dialog").hasAttribute("open")) open.push("dialog");
    const shown = open.join(" and ") || "nothing";
    told.push(
      `${step}: ${shown} open, ${document.activeElement?.id || "nothing"} focused, ${events.splice(0).sort().join(", ")}`,
    );
  }
  await after("focus", () => find("opener").focus());
  await after("press its button", () => find("opener").click());
  await after("open one inside", () => find("inner").showPopover());
  await after("open another", () => find("second").showPopover());
  await after("close it", () => find("second").hidePopover());
  await after("open a manual one", () => find("manual").showPopover());
  await after("open an auto one beside it", () => find("second").showPopover());
  await after("close both", () =>
    popups.forEach((id) => find(id).matches(":popover-open") && find(id).hidePopover()),
  );
  await after("focus another button", () => find("other").focus());
  await after("open the dialog", () => (find("dialog") as HTMLDialogElement).showModal());
  await after("close the dialog", () => (find("dialog") as HTMLDialogElement).close());
  host.remove();
  return told;
}

/** What a real browser does, which tests/stand-ins.spec.ts keeps true. */
export const realPopUps = [
  "focus: nothing open, opener focused, ",
  "press its button: first open, field focused, first open",
  "open one inside: first and inner open, field focused, inner open",
  "open another: second open, nothing focused, first closed, inner closed, second open",
  "close it: nothing open, nothing focused, second closed",
  "open a manual one: manual open, nothing focused, manual open",
  "open an auto one beside it: second and manual open, nothing focused, second open",
  "close both: nothing open, nothing focused, manual closed, second closed",
  "focus another button: nothing open, other focused, ",
  "open the dialog: dialog open, in-dialog focused, ",
  "close the dialog: nothing open, other focused, dialog closed",
];
