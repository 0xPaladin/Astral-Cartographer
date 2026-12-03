import { expect, test } from "@playwright/test";
import { waitForMap, waitForNextMap } from "./wait-for-map";

declare const FMG: {
  mapHistory: { seed: string }[];
  Services: {
    Save: {
      prepareMapData: () => string;
    };
  };
};

test("Big World: boots into 3D globe, toggles 2D mode, and persists compact Orogen spec across reload", async ({
  page
}) => {
  test.setTimeout(120000);

  await page.goto("/");
  await waitForMap(page, 120000);

  // 3-tab drawer and 3D globe canvas are active
  await expect(page.locator("#astral-drawer")).toBeVisible();
  await expect(page.locator('[data-tab="create"]')).toBeVisible();
  await expect(page.locator('[data-tab="layers"]')).toBeVisible();
  await expect(page.locator('[data-tab="editors"]')).toBeVisible();

  const globeCanvas = page.locator("#astral-viewport canvas.astral-globe-canvas");
  await expect(globeCanvas).toBeVisible();
  const box = await globeCanvas.boundingBox();
  expect(box && box.width > 200 && box.height > 200).toBe(true);

  // Collapse and re-expand the 3-tab menu like FMG
  await page.locator("#astral-drawer-hide").click();
  await expect(page.locator("#astral-drawer")).toBeHidden();
  await expect(page.locator("#astral-drawer-trigger")).toBeVisible();
  await page.locator("#astral-drawer-trigger").click();
  await expect(page.locator("#astral-drawer")).toBeVisible();

  // Switch 3D Globe -> 2D Map -> 3D Globe (the mode control lives in the Display tab)
  await page.locator('[data-tab="layers"]').click();
  await page.locator('[data-mode="map2d"]').click();
  await expect(globeCanvas).toBeHidden();
  await expect(page.locator("#map #orogenBackdrop image:not([data-sharp])")).toBeVisible();

  // Save in 2D Map mode still strips #orogenBackdrop and includes compact Orogen metadata
  const savedData = await page.evaluate(() => FMG.Services.Save.prepareMapData());
  expect(savedData).toContain("__ASTRAL_OROGEN_V1__:");
  expect(savedData).not.toContain('id="orogenBackdrop"');

  const astralLine = savedData.split(/\r?\n/).find(line => line.startsWith("__ASTRAL_OROGEN_V1__:"));
  expect(astralLine).toBeTruthy();
  expect(Buffer.byteLength(astralLine!, "utf8")).toBeLessThan(2048);

  await page.locator('[data-mode="globe3d"]').click();
  await expect(globeCanvas).toBeVisible();

  const savedGlobeData = await page.evaluate(() => FMG.Services.Save.prepareMapData());
  expect(savedGlobeData).toContain("__ASTRAL_OROGEN_V1__:");

  // Reload saved 2D-mode .map via file input -> restores map2d with Orogen backdrop from cache
  let prevCount = await page.evaluate(() => FMG.mapHistory.length);
  await page.locator("#mapToLoad").setInputFiles({
    name: "Astral2dRoundtrip.map",
    mimeType: "text/plain",
    buffer: Buffer.from(savedData, "utf8")
  });
  await waitForNextMap(page, prevCount, 120000);
  await expect(page.locator("#tooltip")).toContainText("Map is successfully loaded");
  await expect(page.locator("#map #orogenBackdrop image:not([data-sharp])")).toBeVisible();

  // Reload saved 3D-mode .map via file input -> restores globe3d with visible 3D canvas
  prevCount = await page.evaluate(() => FMG.mapHistory.length);
  await page.locator("#mapToLoad").setInputFiles({
    name: "Astral3dRoundtrip.map",
    mimeType: "text/plain",
    buffer: Buffer.from(savedGlobeData, "utf8")
  });
  await waitForNextMap(page, prevCount, 120000);
  await expect(page.locator("#tooltip")).toContainText("Map is successfully loaded");
  await expect(globeCanvas).toBeVisible();
});
