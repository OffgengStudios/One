import { expect, test } from "@playwright/test";
import { navigate } from "./navigation";

const password = process.env.HAPPY_E2E_PASSWORD;
test.skip(!password, "Run pnpm verify with the isolated browser API.");

test("region and district are linked dropdowns of Ghana's official list", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Email", { exact: true }).fill("demand@example.org");
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await navigate(page, "Employers");
  await page.getByRole("button", { name: "New employer", exact: true }).click();
  const form = page.getByRole("dialog", { name: "New employer", exact: true });
  const region = form.getByRole("combobox", { name: "Region", exact: true });
  const district = form.getByRole("combobox", {
    name: "District",
    exact: true,
  });

  await expect(region.locator("option")).toHaveCount(17); // 16 + "Choose"
  await expect(district).toBeDisabled();
  await region.selectOption("Greater Accra");
  await expect(district).toBeEnabled();
  await expect(district.locator("option")).toHaveCount(30); // 29 + "Choose"
  await district.selectOption("Accra Metropolitan");
  await expect(district).toHaveValue("Accra Metropolitan");

  // A district from another region is cleared when the region changes.
  await region.selectOption("Ashanti");
  await expect(district).toHaveValue("");
  await expect(
    district.locator("option", { hasText: "Kumasi Metropolitan" }),
  ).toHaveCount(1);
});
