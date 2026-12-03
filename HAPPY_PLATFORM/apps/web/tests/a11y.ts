import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Run axe (WCAG 2.1 A/AA) once animations have settled. */
export async function expectAccessible(page: Page) {
  // Axe must inspect the settled interface, not a partially faded text colour.
  // Waiting also handles a workspace animation replaced during initial routing.
  await page.evaluate(async () => {
    await document.fonts.ready;
    while (true) {
      const animations = document
        .getAnimations()
        .filter(
          (animation) =>
            animation.playState === "running" &&
            Number.isFinite(animation.effect?.getComputedTiming().endTime),
        );
      if (!animations.length) break;
      await Promise.allSettled(
        animations.map((animation) => animation.finished),
      );
    }
  });
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(result.violations).toEqual([]);
}
