import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const file = (path: string) => readFileSync(`.sample-vault/${path}`, "utf8");

test.beforeEach(({ page }) => {
  page.on("pageerror", (e) => { throw e; });
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) throw new Error(m.text()); });
});

test("captures a thought into the inbox, linked to what it mentions", async ({ page }, info) => {
  await page.goto("/");
  const thought = `Ask Priya N about croissants ${info.project.name}`;
  await page.getByLabel("What's on your mind?").fill(thought);
  await expect(page.getByRole("button", { name: "Don't link to Priya Nair" })).toBeVisible();
  await page.reload(); // an unsaved thought survives
  await page.getByRole("button", { name: "Save" }).click();
  await page.getByRole("link", { name: "open it" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(thought);
  const name = readdirSync(".sample-vault/00-Inbox").find((f) => f.includes(info.project.name))!;
  expect(file(`00-Inbox/${name}`)).toContain("- about [[Priya Nair]]");
});

test("searches, opens a note, edits it with a suggested link", async ({ page }, info) => {
  await page.goto("/notes");
  await page.getByLabel("Search your notes").fill("tide instead");
  await page.getByRole("link", { name: "Tide clock" }).click();
  await page.getByRole("button", { name: "Edit" }).click();
  const box = page.getByLabel("Edit Tide clock");
  await box.press("ControlOrMeta+End");
  await box.pressSequentially(`- ${info.project.name} [[brist`);
  await expect(page.getByRole("button", { name: "Bristol" })).toBeVisible();
  await box.press("Enter");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByLabel("Connections").getByRole("link", { name: "Bristol" })).toBeVisible();
  await expect.poll(() => file("30-Projects/Tide clock.md")).toContain(`- ${info.project.name} [[Bristol]]`);
});

test("asks before saving over a newer version", async ({ page }, info) => {
  await page.goto("/notes?q=northwind");
  await page.getByRole("link", { name: "Northwind Estates" }).first().click();
  await page.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit Northwind Estates").press("ControlOrMeta+End");
  await page.keyboard.type("mine");
  writeFileSync(".sample-vault/50-Organisations/Northwind Estates.md", `---\ntype: organisation\n---\nfrom an agent [[Bristol]] ${info.project.name}\n`);
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("This note changed while you were editing.")).toBeVisible();
  expect(file("50-Organisations/Northwind Estates.md")).toContain("from an agent");
  await page.getByRole("button", { name: "Drop mine and use the newer one" }).click();
  await expect(page.locator(".prose")).toContainText("from an agent");
});

test("ticks a task in the file", async ({ page }) => {
  await page.goto("/notes?q=harbour cafe&type=project");
  await page.getByRole("link", { name: "Harbour Cafe" }).click();
  const box = page.getByRole("checkbox", { name: "Choose a coffee supplier" });
  const was = await box.isChecked();
  await box.click();
  await expect.poll(() => file("30-Projects/Harbour Cafe.md")).toContain(`- [${was ? " " : "x"}] Choose a coffee supplier`);
  expect(file("30-Projects/Harbour Cafe.md")).toContain("- [x] Sign the lease");
});

test("adds a note from the vault's template, but not a second one for the same thing", async ({ page }, info) => {
  await page.goto("/notes");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByLabel("Name").fill("sam");
  await expect(page.getByText("You already have a note for this")).toBeVisible();
  await page.getByLabel("Name").fill(`Night market ${info.project.name}`);
  await page.getByRole("button", { name: "Create note" }).click();
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  expect(file(`60-Ideas/Night market ${info.project.name}.md`)).toContain("source: you");
});

test("treats note text as text: no scripts, unsafe links or outside images", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith("http://localhost:4173") && !r.url().startsWith("data:")) outside.push(r.url()); });
  await page.goto("/notes?q=speciality&type=topic");
  await page.getByRole("link", { name: "Speciality coffee" }).click();
  await expect(page.getByRole("link", { name: "good link" })).toHaveAttribute("rel", /noopener/);
  await expect(page.getByRole("link", { name: "bad link" })).toHaveCount(0);
  expect(await page.evaluate(() => "pwned" in window)).toBe(false);
  expect(outside).toEqual([]);
});

test("shows the graph, loose notes, and what agents are waiting for", async ({ page }) => {
  await page.goto("/graph");
  await expect(page.getByRole("img", { name: /connections/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Forgotten thought" })).toBeVisible();
  await page.goto("/agents");
  await expect(page.locator(".asks > li")).toHaveCount(2);
});

test("jumps to a note from the keyboard", async ({ page }) => {
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("priya n");
  await expect(page.getByRole("option", { selected: true })).toContainText("Priya Nair");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Priya Nair");
  await expect(page.getByRole("dialog")).toBeHidden();
});

test("opens offline with the notes already on the device", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByLabel("What's on your mind?")).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.getByLabel("What's on your mind?")).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("You're offline.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Recently changed" })).toBeVisible();
});

test("fits the screen", async ({ page }) => {
  for (const path of ["/", "/notes", "/graph", "/agents", "/settings"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
