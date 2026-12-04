import { expect, test } from "@playwright/test";

test("the foundation shell renders without errors or horizontal overflow", async ({
  page,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle("HAPPY Management Platform");
  // The sign-in page leads with the programme, not the environment.
  await expect(
    page.getByRole("heading", { level: 1, name: "HAPPY", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Harnessing Agricultural Productivity and Prosperity for Youth",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Sign in", exact: true }),
  ).toBeVisible();
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(fits).toBe(true);
  await expect(
    page.getByText("Forgot your password? Ask your HAPPY administrator."),
  ).toBeVisible();
  expect(errors).toEqual([]);
  await page.screenshot({
    path: testInfo.outputPath("foundation.png"),
    fullPage: true,
  });
});
