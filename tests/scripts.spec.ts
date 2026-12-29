import { expect } from "@playwright/test";
import { open, test } from "./app";

test("only the page’s own scripts run, and nothing goes to another site", async ({ page }) => {
  const refused: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) refused.push(message.text());
  });
  await open(page);
  await expect(page.locator(".ag-scroll")).toBeVisible();
  expect(refused).toEqual([]);

  const reached = await page.evaluate(async () => {
    const script = document.createElement("div");
    script.innerHTML = `<img src="data:," onerror="window.stolen = true">`;
    document.body.append(script);
    await new Promise((resolve) => setTimeout(resolve, 300));
    const sent = await fetch("https://elsewhere.example/").then(
      () => true,
      () => false,
    );
    return { ran: "stolen" in window, sent };
  });
  expect(reached).toEqual({ ran: false, sent: false });
  expect(refused).not.toEqual([]);
});
