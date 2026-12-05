// Legacy FMG specs opt into `?legacy=1`: they drive the original menu and editors. The shell has its
// own astral-* specs, which keep the default sector-first boot.
import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export * from "@playwright/test";
export { expect };

/** Append the legacy flag to an app URL, keeping relative URLs relative. */
export function legacyUrl(url: string): string {
  const parsed = new URL(url, "http://localhost");
  parsed.searchParams.set("legacy", "1");
  return /^[a-z][a-z0-9+.-]*:/i.test(url)
    ? parsed.toString()
    : `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export const test = base.extend<{ page: Page }>({
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page);
    page.goto = ((url: string, options?: Parameters<Page["goto"]>[1]) =>
      goto(legacyUrl(url), options)) as Page["goto"];
    await use(page);
  }
});