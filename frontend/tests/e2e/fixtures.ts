import { test as base, expect } from '@playwright/test';

/**
 * Pages fetch their data client-side after hydration, so many assertions that
 * count elements right after `goto` raced the API. This fixture makes every
 * `page.goto` wait until the network is idle (data loaded) before returning.
 */
export const test = base.extend({
  page: async ({ page }, provide) => {
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      await page.waitForLoadState('networkidle').catch(() => undefined);
      return response;
    };
    await provide(page);
  },
});

export { expect };
