import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
try {
  for (const width of [390, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 850 } });
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const button = name => page.getByRole("button", { name, exact: true });
    const editor = page.getByRole("textbox", { name: "Write a thought" });
    await page.goto("http://127.0.0.1:3179/");
    await page.locator("textarea:not([readonly])").waitFor();
    await page.locator('main a[href="#writing-area"]').last().click();
    assert(await editor.evaluate(el => el === document.activeElement && el.getBoundingClientRect().top < innerHeight));
    const draft = "The garden was quiet today. " + width;
    await editor.fill(draft);
    await page.reload();
    await page.locator("textarea:not([readonly])").waitFor();
    assert.equal(await editor.inputValue(), draft);
    await button("Clear draft").click();
    await button("Keep my writing").click();
    assert.equal(await editor.inputValue(), draft);
    await button("Clear draft").click();
    await button("Clear my draft").click();
    assert.equal(await editor.inputValue(), "");
    await editor.fill(draft);
    await button("Share thought").click();
    const dialog = page.getByRole("dialog");
    const token = await dialog.getByText(/^querencia-del-[a-f0-9]{32}$/).innerText();
    await dialog.getByRole("link", { name: "remove your thought" }).click();
    await page.getByLabel("Private deletion key").fill(token);
    await page.getByRole("main").getByRole("checkbox").check();
    await button("Remove my thought").click();
    await page.getByText("Your thought has been removed from the active service.").waitFor();
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Browser flow passed at width", width);
  }
} finally {
  await browser.close();
}
