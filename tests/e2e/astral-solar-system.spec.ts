import { expect, test } from "@playwright/test";
import { countMaps, waitForMap, waitForNextMap } from "./wait-for-map";

declare const FMG: {
  Services: {
    Save: {
      prepareMapData: () => string;
    };
  };
};

test("zooms out to the solar system, opens a sibling world, and returns home", async ({ page }) => {
  test.setTimeout(240000);
  await page.goto("/");
  await waitForMap(page, 120000);

  // Display → Solar System → zoom out
  await page.locator('[data-tab="layers"]').click();
  await page.locator('[data-action="system-zoom"]').click();

  const breadcrumb = page.locator("#astral-breadcrumb");
  await expect(breadcrumb).toBeVisible();
  await expect(breadcrumb).toContainText("Return to planet");

  // labels are DOM elements projected over the canvas
  await expect(page.locator(".astral-system-label").first()).toBeVisible();

  // the Display-tab list holds the planets; giants say they have no surface
  const rows = page.locator(".astral-body-list__row");
  await expect(rows.first()).toBeVisible();
  await expect(page.locator(".astral-body-list__badge", { hasText: "No surface" }).first()).toBeVisible();

  // open a sibling that has a surface (not the homeworld, not a giant)
  const sibling = rows.filter({ hasNotText: "Homeworld" }).filter({ hasNotText: "No surface" }).first();
  const before = await countMaps(page);
  await sibling.click();
  await waitForNextMap(page, before);

  // on the opened world: the breadcrumb leads home, and the inspector shows a body card
  await expect(breadcrumb).toContainText("Homeworld");
  await expect(page.locator("#astral-inspector")).toContainText("Habitability");

  // the save carries the system record beside the active world
  const saved = await page.evaluate(() => FMG.Services.Save.prepareMapData());
  expect(saved).toContain('"system":{');
  expect(saved).toContain('"systemSeed"');
  expect(saved).toContain('"activeBodyId"');

  // home again, restored from the session's park
  const homeBefore = await countMaps(page);
  await breadcrumb.locator('[data-action="system-return"]').click();
  await waitForNextMap(page, homeBefore);
  await expect(breadcrumb).toBeHidden();
});